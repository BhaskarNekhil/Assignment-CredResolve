import app from "./app.js";
import { config } from "./config.js";

app.listen(config.port, () => {
  console.log(`IssuePilot API running at http://localhost:${config.port}`);
  console.log(config.openAiKey ? "OpenAI agent enabled" : "Demo mode enabled: set OPENAI_API_KEY for live reasoning");
});

