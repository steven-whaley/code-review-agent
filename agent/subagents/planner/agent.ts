import { defineAgent } from "eve";

export default defineAgent({
  description: "Read-only analysis of an issue against the repo; produces a plan.",
  model: "openai/gpt-5.2",
  // AI Gateway fails over to this model if OpenAI errors or is unavailable.
  modelOptions: { providerOptions: { gateway: { models: ["alibaba/qwen3.6-plus"] } } },
  tool: false,
});
