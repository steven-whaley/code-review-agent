import { defineAgent } from "eve";

export default defineAgent({
  description: "Implements an approved plan in the sandbox checkout, tests it, and pushes a branch.",
  model: "openai/gpt-5.2",
  // AI Gateway fails over to this model if OpenAI errors or is unavailable.
  modelOptions: { providerOptions: { gateway: { models: ["alibaba/qwen3.6-plus"] } } },
  tool: false,
});
