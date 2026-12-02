/** Repos the agent may act on, from AGENT_REPOS="owner/repo,owner/other". Empty = deny all. */
export function isAllowedRepo(fullName: string): boolean {
  const allowed = (process.env.AGENT_REPOS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(fullName.toLowerCase());
}

/** Label a maintainer applies to hand an issue to the agent. */
export const TRIGGER_LABEL = process.env.AGENT_TRIGGER_LABEL ?? "agent-fix";
