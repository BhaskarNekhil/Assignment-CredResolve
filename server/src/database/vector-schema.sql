CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS case_embeddings (
  case_id TEXT PRIMARY KEY REFERENCES cases(id) ON DELETE CASCADE,
  embedding vector(1536) NOT NULL,
  source_text TEXT NOT NULL,
  model TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

