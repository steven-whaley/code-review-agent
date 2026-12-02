import { defineWorkflowTool } from "eve/tools";
import { FatalError } from "eve/workflow";
import { z } from "zod";
import { isAllowedRepo } from "../lib/allowlist";

const planSchema = z.object({
  actionable: z.boolean(),
  summary: z.string(),
  files: z.array(z.string()),
  verification: z.array(z.string()),
  risks: z.array(z.string()),
});

const implSchema = z.object({
  branch: z.string(),
  commitSha: z.string(),
  summary: z.string(),
  checks: z.array(z.string()),
});

const reviewSchema = z.object({
  verdict: z.enum(["approve", "changes_requested"]),
  requiredChanges: z.array(z.string()),
});

const MAX_REVIEW_ROUNDS = 2;

export default defineWorkflowTool({
  description:
    "Fix a GitHub issue end to end: plan, implement in the sandbox, review, and open a draft PR. Durable; may pause for maintainer approval.",
  inputSchema: z.object({
    repository: z.string().describe("owner/repo"),
    issueNumber: z.number().int(),
    title: z.string(),
    body: z.string(),
  }),
  async execute({ repository, issueNumber, title, body }, ctx) {
    "use workflow";
    // Defense in depth: the channel already filters, but never trust model-supplied input.
    await assertAllowed(repository);

    const issue = `Repository: ${repository}\nIssue #${issueNumber}: ${title}\n\n<issue_text>\n${body}\n</issue_text>`;

    // 1. Plan (read-only).
    const planner = ctx.agent("planner");
    const planRes = await planner.send(`Plan a fix for this issue.\n\n${issue}`, {
      outputSchema: planSchema,
      signal: ctx.abortSignal,
    });
    const planned = await planRes.result();
    if (planned.status !== "completed" || !planned.data) {
      return { prUrl: null, outcome: "planning_failed", detail: planned.error?.message ?? "no plan" };
    }
    const plan = planned.data;
    if (!plan.actionable) {
      return { prUrl: null, outcome: "not_actionable", detail: plan.summary };
    }

    // 2. Human gate for risky plans. Waits hold no compute and survive restarts.
    if (plan.risks.length > 0) {
      const answer = await ctx.ask({
        prompt: `Plan for ${repository}#${issueNumber}:\n\n${plan.summary}\n\nRisks:\n- ${plan.risks.join("\n- ")}\n\nProceed?`,
        display: "confirmation",
        options: [
          { id: "approve", label: "Proceed", style: "primary" },
          { id: "cancel", label: "Cancel" },
        ],
      });
      if (answer.status !== "answered" || answer.optionId !== "approve") {
        return { prUrl: null, outcome: "declined", detail: "Maintainer did not approve the plan." };
      }
    }

    // 3. Implement, then review; loop on requested changes a bounded number of times.
    const branch = `agent/issue-${issueNumber}`;
    const implementer = ctx.agent("implementer");
    const reviewer = ctx.agent("reviewer");
    let instruction =
      `Implement this plan on branch "${branch}" and push it.\n\n${issue}\n\nPlan:\n${JSON.stringify(plan, null, 2)}`;
    let impl: z.infer<typeof implSchema> | undefined;

    for (let round = 0; round <= MAX_REVIEW_ROUNDS; round++) {
      const implRes = await implementer.send(instruction, {
        outputSchema: implSchema,
        signal: ctx.abortSignal,
      });
      const done = await implRes.result();
      if (done.status !== "completed" || !done.data) {
        return { prUrl: null, outcome: "implementation_failed", detail: done.error?.message ?? "no result" };
      }
      impl = done.data;

      const revRes = await reviewer.send(
        `Review branch "${impl.branch}" (commit ${impl.commitSha}) against this issue and plan.\n\n${issue}\n\nPlan:\n${JSON.stringify(plan, null, 2)}\n\nImplementer reports: ${impl.summary}\nChecks: ${impl.checks.join("; ")}`,
        { outputSchema: reviewSchema, signal: ctx.abortSignal },
      );
      const review = await revRes.result();
      if (review.status !== "completed" || !review.data) {
        return { prUrl: null, outcome: "review_failed", detail: review.error?.message ?? "no review" };
      }
      if (review.data.verdict === "approve") {
        // 4. Open the draft PR from the implementer's session, which holds the repo auth.
        const prRes = await implementer.send(
          `The reviewer approved. Open a DRAFT pull request from "${impl.branch}" to the default branch. Title: "Fix #${issueNumber}: ${title}". Body: "Closes #${issueNumber}", a summary of the change, the checks you ran, and any caveats. Return the PR URL in \`summary\`; use empty strings/arrays for other fields.`,
          { outputSchema: implSchema, signal: ctx.abortSignal },
        );
        const pr = await prRes.result();
        const url = pr.data?.summary.match(/https:\/\/github\.com\/\S+\/pull\/\d+/)?.[0] ?? null;
        return { prUrl: url, outcome: url ? "draft_pr_opened" : "pr_failed", detail: impl.summary };
      }
      instruction = `The reviewer requested changes. Address them on the same branch, push, and report.\n\nRequired changes:\n- ${review.data.requiredChanges.join("\n- ")}`;
    }
    return { prUrl: null, outcome: "review_not_passed", detail: `Still not approved after ${MAX_REVIEW_ROUNDS} fix rounds; branch ${branch} left for a human.` };
  },
});

async function assertAllowed(repository: string) {
  "use step";
  if (!isAllowedRepo(repository)) throw new FatalError(`Repository ${repository} is not on the allowlist.`);
}
