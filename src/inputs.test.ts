import assert from "node:assert/strict";
import { test } from "node:test";
import { parseInputs } from "./inputs.ts";

test("returns parsed inputs", () => {
  assert.deepEqual(
    parseInputs({
      "INPUT_REPORT-PATHS": " reports/*.xml  other.xml ",
      INPUT_LIMIT: " 50 ",
      INPUT_TOKEN: " token ",
    }),
    {
      artifactName: "test-results.html",
      limit: 50,
      reportPaths: ["reports/*.xml", "other.xml"],
      token: "token",
    },
  );
});

test("defaults limit to 100", () => {
  assert.equal(
    parseInputs({ "INPUT_REPORT-PATHS": "a.xml", INPUT_TOKEN: "token" }).limit,
    100,
  );
});

test("requires report-paths", () => {
  assert.throws(() => parseInputs({ INPUT_TOKEN: "token" }), {
    message: "report-paths input is required.",
  });
});

test("requires a positive integer limit", () => {
  assert.throws(
    () =>
      parseInputs({
        "INPUT_REPORT-PATHS": "a.xml",
        INPUT_LIMIT: "0",
        INPUT_TOKEN: "token",
      }),
    { message: "limit input must be a positive integer." },
  );
});

test("returns the artifact name", () => {
  assert.equal(
    parseInputs({
      "INPUT_ARTIFACT-NAME": " vitest-results.html ",
      "INPUT_REPORT-PATHS": "a.xml",
      INPUT_TOKEN: "token",
    }).artifactName,
    "vitest-results.html",
  );
});

test("defaults artifact name to test-results.html", () => {
  assert.equal(
    parseInputs({
      "INPUT_ARTIFACT-NAME": "  ",
      "INPUT_REPORT-PATHS": "a.xml",
      INPUT_TOKEN: "token",
    }).artifactName,
    "test-results.html",
  );
});

test("accepts an artifact name with spaces and non-ASCII letters", () => {
  assert.equal(
    parseInputs({
      "INPUT_ARTIFACT-NAME": "Vitest テスト結果.html",
      "INPUT_REPORT-PATHS": "a.xml",
      INPUT_TOKEN: "token",
    }).artifactName,
    "Vitest テスト結果.html",
  );
});

for (const artifactName of [
  "../results.html",
  "reports/results.html",
  "-results.html",
  "results.html.",
  "123",
  `${"a".repeat(232)}.html`,
]) {
  test(`rejects the artifact name ${JSON.stringify(artifactName)}`, () => {
    assert.throws(
      () =>
        parseInputs({
          "INPUT_ARTIFACT-NAME": artifactName,
          "INPUT_REPORT-PATHS": "a.xml",
          INPUT_TOKEN: "token",
        }),
      {
        message:
          "artifact-name input must start with a letter or number, end with a letter, number, or combining mark, contain only letters, numbers, combining marks, spaces, periods, hyphens, and underscores, be at most 231 characters long, and not consist of only digits.",
      },
    );
  });
}
