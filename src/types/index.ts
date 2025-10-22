/**
 * Type definitions for the Brain Research RAG system
 */

/**
 * Extended metadata including chunk information
 */
export interface ChunkMetadata {
  title?: string;
  authors?: string | string[];
  year?: string | number;
  topic?: string;
  doi?: string;
  methodology?: string;
  filename: string;
  filepath: string;
  sourceType?: string;
  chunkIndex: number;
  chunkText: string;
  chunkSize: number;
  [key: string]: string | number | string[] | undefined;
}

/**
 * Result from ingesting a single file
 */
export interface IngestionResult {
  filename: string;
  chunks: number;
  metadata: {
    title?: string;
    authors?: string | string[];
    year?: string | number;
    topic?: string;
    doi?: string;
    methodology?: string;
    filename: string;
    filepath: string;
    sourceType?: string;
    [key: string]: string | number | string[] | undefined;
  };
}

/**
 * Database row from vector_store table
 */
export interface VectorStoreRow {
  id: string;
  metadata: ChunkMetadata;
  embedding: number[];
  similarity: number;
  created_at?: Date;
}

/**
 * Source citation in query response
 */
export interface QuerySource {
  title?: string;
  similarity: number;
}

/**
 * Response from queryResearchPapers function
 */
export interface QueryResponse {
  text: string;
  sources: QuerySource[];
}

/**
 * Ollama chat message
 */
export interface OllamaMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * Ollama chat response
 */
export interface OllamaChatResponse {
  message: {
    content: string;
    role: string;
  };
  done: boolean;
}

/**
 * Ollama embedding response
 */
export interface OllamaEmbeddingResponse {
  embedding: number[];
}

/**
 * Ollama models list response
 */
export interface OllamaModelsResponse {
  models: Array<{
    name: string;
    [key: string]: unknown;
  }>;
}

