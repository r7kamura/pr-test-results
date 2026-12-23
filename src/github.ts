export async function publishArtifact({
  apiUrl,
  artifactName,
  commitOid,
  html,
  pullRequestNumber,
  repository,
  token,
}: {
  apiUrl: string;
  artifactName: string;
  commitOid: string;
  html: string;
  pullRequestNumber: number;
  repository: string;
  token: string;
}): Promise<void> {
  const path = `/repos/${repository}/pulls/${pullRequestNumber}/artifacts/${encodeURIComponent(artifactName)}`;
  const response = await fetch(`${apiUrl}${path}`, {
    body: JSON.stringify({
      body: html,
      commit_oid: commitOid,
      type: "embedded_html",
    }),
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    method: "PUT",
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `PUT ${path} failed with status ${response.status}${text ? `: ${text}` : ""}`,
    );
  }
}
