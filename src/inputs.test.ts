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
    { limit: 50, reportPaths: ["reports/*.xml", "other.xml"], token: "token" },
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
