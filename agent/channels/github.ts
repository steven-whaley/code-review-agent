import { connectGitHubCredentials } from "@vercel/connect/eve";
import { defaultGitHubAuth, githubChannel } from "eve/channels/github";
import { TRIGGER_LABEL, isAllowedRepo } from "../lib/allowlist";

const BOT_NAME = "swvercel-code-review-agent";

export default githubChannel({
  botName: BOT_NAME,
  credentials: connectGitHubCredentials("github/code-review-agent"),

  // Only labeling an issue starts work. Applying a label needs triage/write access,
  // so it doubles as the human authorization step.
  onIssue: (ctx, issue) => {
    if (!isAllowedRepo(ctx.repository.fullName)) return null;
    // `issue.raw` is the issue object only (the top-level `label` of the webhook is not
    // included), so check its `labels` array for the trigger label.
    if (issue.action !== "labeled" && issue.action !== "opened") return null;
    const labels = (issue.raw as { labels?: { name?: string }[] }).labels ?? [];
    if (!labels.some((l) => l.name === TRIGGER_LABEL)) return null;
    return {
      auth: defaultGitHubAuth(ctx),
      title: `Fix ${ctx.repository.fullName}#${issue.issueNumber}`,
      context: [
        `Issue ${ctx.repository.fullName}#${issue.issueNumber} has the "${TRIGGER_LABEL}" label. Call fix_issue to address it.`,
      ],
    };
  },
  // Comments are only honored on allowlisted repos, from the repository owner, and when they @mention the bot.
  // This also ignores the bot's own comments and anyone else who can comment on the issue.
  onComment: (ctx, comment) => {
    if (!isAllowedRepo(ctx.repository.fullName)) return null;
    const author = comment.author;
    if (!author || author.type === "Bot") return null;
    if (author.login.toLowerCase() !== ctx.repository.owner.toLowerCase()) return null;
    if (!comment.body.toLowerCase().includes(`@${BOT_NAME}`)) return null;
    return { auth: defaultGitHubAuth(ctx) };
  },
});
