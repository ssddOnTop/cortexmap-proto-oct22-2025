import { Mastra } from '@mastra/core';
import { PgVector } from '@mastra/pg';
import { createOllama } from 'ollama-ai-provider';
import dotenv from 'dotenv';

dotenv.config();

// Initialize Ollama provider
const ollama = createOllama({
  baseURL: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
});

// Initialize PgVector
const vectorDb = new PgVector({
  connectionString: process.env.DATABASE_URL!,
});

// Initialize Mastra
export const mastra = new Mastra({
  vectors: {
    pgVector: vectorDb,
  },
});

// Export models for easy access
export const models = {
  // Main LLM for generation (Ollama)
  chat: ollama(process.env.OLLAMA_CHAT_MODEL || 'gpt-oss:20b'),
  
  // Embedding configuration (we'll use Ollama API directly)
  embeddingModel: process.env.OLLAMA_EMBEDDING_MODEL || 'nomic-embed-text',
  embeddingBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
};

export { vectorDb, ollama };

