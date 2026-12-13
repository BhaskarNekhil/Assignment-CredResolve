import app from "./app.js";
import { config } from "./config.js";
import { initializeStore } from "./store/index.js";

async function start() {
  await initializeStore();
  const server = app.listen(config.port, () => {
    console.log(`IssuePilot API running at http://localhost:${config.port}`);
    console.log(config.openAiKey ? "OpenAI agent enabled" : "Demo mode enabled: set OPENAI_API_KEY for live reasoning");
  });
  return server;
}

start().catch((error) => {
  console.error("Unable to start IssuePilot", error);
  process.exitCode = 1;
});

