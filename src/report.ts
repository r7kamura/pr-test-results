#!/usr/bin/env node

import {
  type Dirent,
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import path from "node:path";

type XmlNode = {
  attrs: Record<string, string>;
  children: XmlNode[];
  name: string;
  text: string;
};

type TestStatus = "failed" | "passed" | "skipped";

type TestCase = {
  classname: string;
  message: string;
  name: string;
  status: TestStatus;
  time: number;
};

export type Report = {
  failedCount: number;
  fileCount: number;
  html: string;
  testCaseCount: number;
};

export function generateReport(reportPaths: string[], limit: number): Report {
  const files = expandPatterns(reportPaths);
  if (files.length === 0) {
    throw new Error(`No JUnit XML files matched: ${reportPaths.join(" ")}`);
  }
  const testCases = files.flatMap(parseJunit);
  return {
    failedCount: testCases.filter((testCase) => testCase.status === "failed")
      .length,
    fileCount: files.length,
    html: renderHtml("Test results", testCases, limit),
    testCaseCount: testCases.length,
  };
}

function globToRegExp(pattern: string): RegExp {
  let expression = "";
  for (let i = 0; i < pattern.length; i++) {
    const character = pattern[i];
    if (character === "*") {
      if (pattern[i + 1] === "*") {
        i++;
        if (pattern[i + 1] === "/") {
          i++;
          expression += "(?:.*/)?";
        } else {
          expression += ".*";
        }
      } else {
        expression += "[^/]*";
      }
    } else if (character === "?") {
      expression += "[^/]";
    } else {
      expression += character.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${expression}$`);
}

function walk(directory: string, out: string[]): void {
  let entries: Dirent[];
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
}

function expandPatterns(patterns: string[]): string[] {
  const files = new Set<string>();
  for (const raw of patterns) {
    if (!/[*?]/.test(raw)) {
      if (existsSync(raw) && statSync(raw).isFile()) files.add(raw);
      continue;
    }
    const normalized = raw.replace(/^\.\//, "");
    const firstGlob = normalized.search(/[*?]/);
    const base = normalized.slice(0, firstGlob).replace(/[^/]*$/, "") || ".";
    const re = globToRegExp(normalized);
    const all: string[] = [];
    walk(base, all);
    for (const file of all) {
      const rel = file.split(path.sep).join("/");
      if (re.test(rel)) files.add(file);
    }
  }
  return [...files].sort();
}

function decodeEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g,
    (whole, entity) => {
      switch (entity) {
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "amp":
          return "&";
        case "quot":
          return '"';
        case "apos":
          return "'";
      }
      const code =
        entity[1] === "x"
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
      try {
        return String.fromCodePoint(code);
      } catch {
        return whole;
      }
    },
  );
}

function parseAttributes(value: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  const expression = /([^\s=/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match = expression.exec(value);
  while (match) {
    attributes[match[1]] = decodeEntities(
      match[2] !== undefined ? match[2] : match[3],
    );
    match = expression.exec(value);
  }
  return attributes;
}

function parseXml(xml: string): XmlNode {
  const root: XmlNode = { name: "#root", attrs: {}, children: [], text: "" };
  const stack: XmlNode[] = [root];
  const expression =
    /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g;
  let match = expression.exec(xml);
  while (match) {
    const top = stack[stack.length - 1];
    if (match[1] !== undefined) {
      top.text += match[1];
    } else if (match[2] !== undefined) {
      if (stack.length > 1) stack.pop();
    } else if (match[3] !== undefined) {
      const node = {
        name: match[3],
        attrs: parseAttributes(match[4]),
        children: [],
        text: "",
      };
      top.children.push(node);
      if (!match[5]) stack.push(node);
    } else if (match[6] !== undefined) {
      top.text += decodeEntities(match[6]);
    }
    match = expression.exec(xml);
  }
  return root;
}

function collect(node: XmlNode, name: string, out: XmlNode[]): XmlNode[] {
  if (node.name === name) out.push(node);
  for (const child of node.children) collect(child, name, out);
  return out;
}

function parseNumber(value: string | undefined): number {
  const number = parseFloat(value ?? "");
  return Number.isFinite(number) ? number : 0;
}

function parseJunit(file: string): TestCase[] {
  const tree = parseXml(readFileSync(file, "utf8"));
  const testCases: TestCase[] = [];
  for (const testCaseNode of collect(tree, "testcase", [])) {
    let status: TestStatus = "passed";
    let message = "";
    for (const child of testCaseNode.children) {
      if (child.name === "failure" || child.name === "error") {
        status = "failed";
        const head = child.attrs.message || child.attrs.type || "";
        const body = child.text.trim();
        message = [head, body && body !== head ? body : ""]
          .filter(Boolean)
          .join("\n\n");
      } else if (child.name === "skipped" && status !== "failed") {
        status = "skipped";
        message = child.attrs.message || child.text.trim();
      }
    }
    testCases.push({
      status,
      name: testCaseNode.attrs.name || "(unnamed)",
      classname: testCaseNode.attrs.file || testCaseNode.attrs.classname || "",
      time: parseNumber(testCaseNode.attrs.time),
      message,
    });
  }
  return testCases;
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatTime(seconds: number): string {
  return `${seconds.toFixed(3)} s`;
}

const STYLE = `
:root{color-scheme:light dark;--bg:#fff;--fg:#1f2328;--muted:#656d76;--line:#d0d7de;--pass:#1a7f37;--fail:#cf222e;--skip:#9a6700;--card:#f6f8fa}
@media (prefers-color-scheme:dark){:root{--bg:#0d1117;--fg:#e6edf3;--muted:#8d96a0;--line:#30363d;--pass:#3fb950;--fail:#f85149;--skip:#d29922;--card:#161b22}}
body{font:14px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--fg);margin:0;padding:24px}
h1{font-size:20px;margin:0 0 16px}
.summary{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:8px 16px;min-width:90px;font:inherit;color:inherit;text-align:left}
button.card{cursor:pointer}
button.card[aria-pressed=true]{border-color:var(--fg);outline:1px solid var(--fg)}
.card b{display:block;font-size:22px}
.card span{color:var(--muted);font-size:12px}
.card.passed b{color:var(--pass)}.card.failed b{color:var(--fail)}.card.skipped b{color:var(--skip)}
.controls{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.controls button,.controls input{font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:4px 12px}
.controls button[aria-pressed=true]{border-color:var(--fg);font-weight:600}
.controls input[type=radio]{position:absolute;opacity:0;pointer-events:none}
.controls label{cursor:pointer;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:4px 12px}
body:has(#f-all:checked) label[for=f-all],body:has(#f-failed:checked) label[for=f-failed],body:has(#f-passed:checked) label[for=f-passed],body:has(#f-skipped:checked) label[for=f-skipped]{border-color:var(--fg);font-weight:600}
body:has(#f-failed:checked) tbody tr:not([data-status=failed]),body:has(#f-passed:checked) tbody tr:not([data-status=passed]),body:has(#f-skipped:checked) tbody tr:not([data-status=skipped]){display:none}
body:has(#s-default:checked) label[for=s-default],body:has(#s-duration:checked) label[for=s-duration],body:has(#s-name:checked) label[for=s-name]{border-color:var(--fg);font-weight:600}
table.sort-duration,table.sort-name{display:none}
body:has(#s-duration:checked) table.sort-default,body:has(#s-name:checked) table.sort-default{display:none}
body:has(#s-duration:checked) table.sort-duration,body:has(#s-name:checked) table.sort-name{display:table}
.controls .sep{color:var(--muted);align-self:center}
.controls input[type=search]{font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:4px 12px;min-width:220px}
.row{display:grid;grid-template-columns:84px minmax(0,1fr) 84px;gap:10px;padding:7px 10px;border-bottom:1px solid var(--line);align-items:start}
.row.head{background:var(--card);font-weight:600}
.row.head button{all:unset;cursor:pointer}
.sort-icon{color:var(--muted);font-size:12px}
.row .name{overflow-wrap:anywhere}
.row .class{display:block;color:var(--muted);overflow-wrap:anywhere}
.copy{color:var(--muted);background:none;border:none;padding:2px;cursor:pointer;vertical-align:-2px}
.copy:hover{color:var(--fg)}
.row .class .path{cursor:pointer;position:relative}
.copied-tip{position:absolute;left:0;bottom:100%;margin-bottom:4px;background:var(--fg);color:var(--bg);border-radius:6px;padding:2px 8px;font-size:12px;white-space:nowrap;z-index:1}
.row .time{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.badge{font-weight:600}
.badge.passed{color:var(--pass)}.badge.failed{color:var(--fail)}.badge.skipped{color:var(--skip)}
details{margin-top:2px}
details summary{cursor:pointer;font-size:13px;list-style:none}
details summary::-webkit-details-marker{display:none}
details summary::before{content:'▶';display:inline-block;margin-right:6px;font-size:10px;transition:transform .15s}
details[open] summary::before{transform:rotate(90deg)}
pre{font-size:12px;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:8px 12px;overflow:auto;white-space:pre-wrap;word-break:break-word;margin:6px 0 0}
@media (max-width:640px){body{padding:8px}.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.card{min-width:0;padding:8px 10px}.row{grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;padding:7px 4px}.row .badge{grid-column:1}.row .time{grid-column:2;grid-row:1}.row .name{grid-column:1/-1}.row.head{grid-template-columns:auto 1fr auto}.row.head span:nth-child(2){grid-column:2;grid-row:1}.row.head .time{grid-column:3;grid-row:1}}
`;

function renderHtml(
  title: string,
  testCases: TestCase[],
  limit: number,
): string {
  const count = (status: TestStatus) =>
    testCases.filter((testCase) => testCase.status === status).length;
  const total = testCases.length;
  const cardData: [string, number, string][] = [
    ["total", total, "Total"],
    ["passed", count("passed"), "Passed"],
    ["failed", count("failed"), "Failed"],
    ["skipped", count("skipped"), "Skipped"],
  ];
  const cards = cardData
    .map(
      ([className, value, label]) =>
        `<button type="button" class="card ${className}" data-filter="${className === "total" ? "all" : className}" aria-pressed="${className === "total"}" onclick="setFilter(this)"><b>${value}</b><span>${label}</span></button>`,
    )
    .join("");

  const row = (testCase: TestCase) => {
    const detail = testCase.message
      ? `<details><summary>${testCase.status === "failed" ? "Failure message" : "Reason"}</summary><pre>${escapeHtml(testCase.message)}</pre></details>`
      : "";
    return (
      `<div class="row" data-status="${testCase.status}" data-name="${escapeHtml(`${testCase.classname} ${testCase.name}`.toLowerCase())}" data-time="${testCase.time}">` +
      `<span class="badge ${testCase.status}">${testCase.status}</span>` +
      `<span class="name">${escapeHtml(testCase.name)}<span class="class"><span class="path" onclick="copyPath(this)" data-path="${escapeHtml(testCase.classname)}">${escapeHtml(testCase.classname)}</span></span>${detail}</span>` +
      `<span class="time">${escapeHtml(formatTime(testCase.time))}</span></div>`
    );
  };
  const slowestOf = (status: TestStatus) =>
    testCases
      .filter((testCase) => testCase.status === status)
      .sort((a, b) => b.time - a.time)
      .slice(0, limit);
  const shown = [
    ...slowestOf("passed"),
    ...slowestOf("failed"),
    ...slowestOf("skipped"),
  ].sort((a, b) => b.time - a.time);
  const note =
    shown.length < testCases.length
      ? `<p style="color:var(--muted)">Showing the ${limit} slowest tests for each status out of ${total}.</p>`
      : "";
  const table = `<div class="row head"><span><button type="button" onclick="sortRows('status')">Status <span class="sort-icon">&#x21C5;</span></button></span><span><button type="button" onclick="sortRows('name')">File <span class="sort-icon">&#x21C5;</span></button></span><span class="time"><button type="button" onclick="sortRows('time')">Time <span class="sort-icon">&#x21C5;</span></button></span></div>
<div id="rows">
${shown.map(row).join("")}
</div>`;

  const summaryCards = cards;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style></head>
<body>
<h1>${escapeHtml(title)}</h1>
<div class="summary">${summaryCards}</div>
${table}
${note}
<textarea id="code" hidden>
var filter = 'all', sortKey = null, sortDir = 1;
var LIMIT = ${limit};
function applyFilter() {
  var rows = Array.prototype.slice.call(document.querySelectorAll('#rows .row'));
  var matching = rows
    .filter(function (r) { return filter === 'all' || r.dataset.status === filter; })
    .sort(function (a, b) { return parseFloat(b.dataset.time) - parseFloat(a.dataset.time); })
    .slice(0, LIMIT);
  rows.forEach(function (r) {
    r.style.display = matching.indexOf(r) >= 0 ? '' : 'none';
  });
}
applyFilter();
function setFilter(button) {
  filter = button.dataset.filter;
  document.querySelectorAll('details[open]').forEach(function (d) { d.removeAttribute('open'); });
  document.querySelectorAll('[data-filter]').forEach(function (b) {
    b.setAttribute('aria-pressed', String(b === button));
  });
  applyFilter();
}
function copyPath(button) {
  var path = button.dataset.path;
  function done() {
    if (!button.classList.contains('copy')) {
      var originalText = button.textContent;
      button.textContent = 'Copied!';
      setTimeout(function () { button.textContent = originalText; }, 1200);
      return;
    }
    var original = button.innerHTML; button.innerHTML = '<svg aria-hidden="true" height="12" viewBox="0 0 16 16" width="12" fill="currentColor"><path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/></svg>'; setTimeout(function () { button.innerHTML = original; }, 1500); }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(path).then(done, function () { fallback(); });
  } else { fallback(); }
  function fallback() {
    var area = document.createElement('textarea');
    area.value = path;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); done(); } catch (e) {}
    area.remove();
  }
}
function sortRows(key) {
  sortDir = sortKey === key ? -sortDir : (key === 'time' ? -1 : 1);
  sortKey = key;
  var tbody = document.getElementById('rows');
  var rows = Array.prototype.slice.call(tbody.children);
  rows.sort(function (a, b) {
    var x = a.dataset[key], y = b.dataset[key];
    var order = { passed: 0, failed: 1, skipped: 2 };
    var c = key === 'time' ? parseFloat(x) - parseFloat(y)
      : key === 'status' ? order[x] - order[y]
      : x.localeCompare(y);
    return c * sortDir;
  });
  rows.forEach(function (r) { tbody.appendChild(r); });
}
</textarea>
<img src="x" alt="" hidden onerror="var s=document.createElement('script');s.textContent=document.getElementById('code').value;document.body.appendChild(s);this.remove()">
</body></html>
`;
}
