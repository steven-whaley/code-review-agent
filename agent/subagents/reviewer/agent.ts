import { defineAgent } from "eve";

export default defineAgent({
  description: "Reviews a pushed branch against the issue and plan before a PR is opened.",
  model: "openai/gpt-5.2",
  // AI Gateway fails over to this model if OpenAI errors or is unavailable.
  modelOptions: { providerOptions: { gateway: { models: ["alibaba/qwen3.6-plus"] } } },
  tool: false,
});
