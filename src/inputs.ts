export type Inputs = {
  artifactName: string;
  limit: number;
  reportPaths: string[];
  token: string;
};

const defaultArtifactName = "test-results.html";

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
  return {
    artifactName: parseArtifactName(environment["INPUT_ARTIFACT-NAME"]),
    limit: parseLimit(environment.INPUT_LIMIT),
    reportPaths,
    token,
  };
}

function parseArtifactName(value: string | undefined): string {
  const artifactName = value?.trim() || defaultArtifactName;
  if (
    [...artifactName].length > 231 ||
    !/^[\p{L}\p{N}](?:[\p{L}\p{N}\p{M} ._-]*[\p{L}\p{N}\p{M}])?$/u.test(
      artifactName,
    ) ||
    /^[0-9]+$/.test(artifactName)
  ) {
    throw new Error(
      "artifact-name input must start with a letter or number, end with a letter, number, or combining mark, contain only letters, numbers, combining marks, spaces, periods, hyphens, and underscores, be at most 231 characters long, and not consist of only digits.",
    );
  }
  return artifactName;
}

function parseLimit(value: string | undefined): number {
  const limit = Number(value?.trim() || "100");
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error("limit input must be a positive integer.");
  }
  return limit;
}
