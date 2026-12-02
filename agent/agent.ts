import { defineAgent } from "eve";

// Intake agent: OpenAI is the default; AI Gateway fails over in order if it errors or is unavailable.
export default defineAgent({
  model: "openai/gpt-4o-mini",
  modelOptions: {
    providerOptions: {
      gateway: {
        models: ["google/gemini-2.5-flash-lite", "alibaba/qwen3.7-flash"],
      },
    },
  },
});
