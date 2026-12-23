import { readFileSync } from "node:fs";
import { publishArtifact } from "./github.ts";
import { parseInputs } from "./inputs.ts";
import { generateReport } from "./report.ts";

type PullRequestEvent = {
  pull_request?: {
    head?: { sha?: string };
    number?: number;
  };
};

async function run(): Promise<void> {
  const inputs = parseInputs(process.env);
  const report = generateReport(inputs.reportPaths, inputs.limit);
  if (!report) {
    console.log(
      `::warning::No JUnit XML files matched: ${inputs.reportPaths.join(" ")}; skipping publish.`,
    );
    return;
  }
  console.log(
    `Parsed ${report.fileCount} file(s), ${report.testCaseCount} test case(s), ${report.failedCount} failed.`,
  );
  if (process.env.GITHUB_EVENT_NAME !== "pull_request") {
    console.log(
      `Event is '${process.env.GITHUB_EVENT_NAME}', not pull_request; generated the report but skipping publish.`,
    );
    return;
  }
  const pullRequest = readPullRequestEvent();
  await publishArtifact({
    apiUrl: process.env.GITHUB_API_URL || "https://api.github.com",
    artifactName: inputs.artifactName,
    commitOid: pullRequest.headSha,
    html: report.html,
    pullRequestNumber: pullRequest.number,
    repository: readEnvironmentVariable("GITHUB_REPOSITORY"),
    token: inputs.token,
  });
  console.log("Published the Test results artifact.");
}

function readPullRequestEvent(): { headSha: string; number: number } {
  const eventPath = readEnvironmentVariable("GITHUB_EVENT_PATH");
  const event = JSON.parse(readFileSync(eventPath, "utf8")) as PullRequestEvent;
  const number = event.pull_request?.number;
  const headSha = event.pull_request?.head?.sha;
  if (number === undefined || !headSha) {
    throw new Error("Event payload does not contain a pull request.");
  }
  return { headSha, number };
}

function readEnvironmentVariable(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set.`);
  }
  return value;
}

run().catch((error: unknown) => {
  console.error(
    `::error::${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
