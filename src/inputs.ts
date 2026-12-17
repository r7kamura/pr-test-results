export type Inputs = {
  limit: number;
  reportPaths: string[];
  token: string;
};

export function parseInputs(environment: NodeJS.ProcessEnv): Inputs {
  const reportPaths = (environment["INPUT_REPORT-PATHS"] ?? "")
    .split(/\s+/)
    .filter(Boolean);
  if (reportPaths.length === 0) {
    throw new Error("report-paths input is required.");
  }
  const token = environment.INPUT_TOKEN?.trim() ?? "";
  if (!token) {
    throw new Error("token input is required.");
  }
  return { limit: parseLimit(environment.INPUT_LIMIT), reportPaths, token };
}

function parseLimit(value: string | undefined): number {
  const limit = Number(value?.trim() || "100");
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error("limit input must be a positive integer.");
  }
  return limit;
}
