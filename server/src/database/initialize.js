import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./pool.js";

const schemaPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "schema.sql");

export async function initializePostgres() {
  const schema = await fs.readFile(schemaPath, "utf8");
  await pool.query(schema);
  await pool.query("SELECT 1");
  console.log("PostgreSQL memory store connected");
}

