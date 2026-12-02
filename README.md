# code-review-agent

An [eve](https://eve.dev) agent, deployed on Vercel, that turns labeled GitHub issues into draft pull requests. It never merges.

## How it works

1. A maintainer adds the `agent-fix` label to an issue in an allowlisted repository.
2. GitHub sends a webhook, through [Vercel Connect](https://vercel.com/docs/connect), to `/eve/v1/github`.
3. The intake agent triages the issue. It either asks for clarification or calls the `fix_issue` workflow.
4. The durable workflow runs three subagents that share one sandbox checkout of the repository:
   - **Planner** analyzes the issue and writes a plan. If the plan lists risks, the workflow pauses for approval.
   - **Implementer** makes the change, runs checks, and pushes `agent/issue-<number>`.
   - **Reviewer** reviews the branch. It can request changes for up to two fix rounds.
5. On approval, the implementer opens a **draft** pull request, and the agent reports the result on the issue.

## Who can trigger it

- **Labels:** applying the trigger label starts a run. GitHub limits labeling to people with triage access or higher.
- **Comments:** only comments that are written by the repository owner and mention `@swvercel-code-review-agent`. For organization-owned repositories no individual matches, so comments are ignored.
- **Repositories:** only those listed in `AGENT_REPOS`.

## Models

All models are called through the Vercel AI Gateway, with failover in the order shown.

| Agent | Default | Fallbacks |
| --- | --- | --- |
| Intake | `openai/gpt-4o-mini` | `google/gemini-2.5-flash-lite`, `alibaba/qwen3.7-flash` |
| Planner, implementer, reviewer | `openai/gpt-5.2` | `alibaba/qwen3.6-plus` |

## Configuration

| Variable | Purpose |
| --- | --- |
| `AGENT_REPOS` | Comma-separated `owner/repo` allowlist. Empty denies everything. |
| `AGENT_TRIGGER_LABEL` | Label that starts a run. Defaults to `agent-fix`. |

GitHub credentials come from the Vercel Connect connector `github/code-review-agent`. Its GitHub App must be installed on each allowlisted repository. The bot name and connector are set in `agent/channels/github.ts`.

## Layout

| Path | Contents |
| --- | --- |
| `agent/agent.ts`, `agent/instructions.md` | Intake agent |
| `agent/channels/github.ts` | Webhook handling and trigger rules |
| `agent/tools/fix_issue.ts` | Plan, implement, review, draft PR workflow |
| `agent/subagents/` | Planner, implementer, reviewer |
| `agent/lib/allowlist.ts` | Repository allowlist and trigger label |

## Development

Requires Node.js 24 or later.

```bash
npm install
```

```bash
npm run typecheck
```

```bash
npm run dev
```

The repository checkout needs the Vercel sandbox firewall, so it is skipped when running locally.

```bash
npm run deploy
```

## Known limitations

- A model error can leave a run parked without any comment on the issue.
- The planner's and reviewer's read-only roles are set by instructions. The shared sandbox does not enforce them.
- Adding another label to an issue that already has `agent-fix` triggers the agent again.
