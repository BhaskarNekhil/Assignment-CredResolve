import OpenAI from "openai";
import { config } from "../config.js";

const client = config.openAiKey ? new OpenAI({ apiKey: config.openAiKey }) : null;

export async function createEmbedding(text) {
  if (!client || !text?.trim()) return null;
  const response = await client.embeddings.create({
    model: config.embeddingModel,
    input: text.trim(),
    dimensions: config.embeddingDimensions
  });
  return response.data[0]?.embedding || null;
}

export function embeddingModel() {
  return config.embeddingModel;
}

