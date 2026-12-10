/**
 * Start the GitHub Actions sync workflow from the admin panel (optional).
 * Needs GITHUB_TOKEN (fine-grained PAT, "Actions: read and write" on this repo) and GITHUB_REPO=owner/name.
 */
export function githubConfigured(): boolean {
  return Boolean(process.env.GITHUB_TOKEN && process.env.GITHUB_REPO);
}

export async function dispatchWorkflow(workflow: "sync.yml" | "discover.yml", inputs: Record<string, string> = {}): Promise<{ ok: boolean; error?: string }> {
  if (!githubConfigured()) return { ok: false, error: "GitHub is not configured (GITHUB_TOKEN / GITHUB_REPO)" };
  const ref = process.env.GITHUB_REF_NAME || "main";
  const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPO}/actions/workflows/${workflow}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref, inputs }),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 204) return { ok: true };
  return { ok: false, error: `GitHub API ${res.status}: ${(await res.text()).slice(0, 200)}` };
}

export function actionsUrl(): string | null {
  return process.env.GITHUB_REPO ? `https://github.com/${process.env.GITHUB_REPO}/actions` : null;
}
