import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./pool.js";

const schemaPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "schema.sql");
const vectorSchemaPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "vector-schema.sql");

export async function initializePostgres() {
  const schema = await fs.readFile(schemaPath, "utf8");
  await pool.query(schema);
  await pool.query("SELECT 1");
  console.log("PostgreSQL memory store connected");
  try {
    const vectorSchema = await fs.readFile(vectorSchemaPath, "utf8");
    await pool.query(vectorSchema);
    console.log("pgvector semantic memory enabled");
    return { semanticSearchAvailable: true };
  } catch (error) {
    if (!["0A000", "42704"].includes(error.code)) throw error;
    console.warn("pgvector is not installed; continuing with PostgreSQL lexical memory.");
    return { semanticSearchAvailable: false };
  }
}

