import { MDocument } from '@mastra/rag';
import { vectorDb, models } from '../config/mastra.js';
import { readFile, readdir } from 'fs/promises';
import { join, extname } from 'path';
import { z } from 'zod';
import pg from 'pg';
import type { ChunkMetadata, IngestionResult, OllamaEmbeddingResponse } from '../types/index.js';

const { Client } = pg;

/**
 * Generate a single embedding using Ollama
 */
async function generateEmbedding(text: string): Promise<number[]> {
  const response = await fetch(`${models.embeddingBaseUrl}/api/embeddings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: models.embeddingModel,
      prompt: text,
    }),
  });

  if (!response.ok) {
    throw new Error(`Ollama embedding failed: ${response.statusText}`);
  }

  const data: OllamaEmbeddingResponse = await response.json();
  return data.embedding;
}

/**
 * Generate embeddings in parallel batches using Ollama directly
 */
async function generateEmbeddings(texts: string[], batchSize: number = 5): Promise<number[][]> {
  const embeddings: number[][] = [];
  
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, Math.min(i + batchSize, texts.length));
    const batchPromises = batch.map(text => generateEmbedding(text));
    
    const batchResults = await Promise.all(batchPromises);
    embeddings.push(...batchResults);
    
    // Show progress
    const progress = Math.min(i + batchSize, texts.length);
    process.stdout.write(`   Progress: ${progress}/${texts.length} embeddings...\r`);
  }
  
  // Clear progress line
  process.stdout.write('   ' + ' '.repeat(50) + '\r');

  return embeddings;
}

/**
 * Metadata schema for research papers
 */
const PaperMetadataSchema = z.object({
  title: z.string().optional(),
  authors: z.array(z.string()).optional(),
  year: z.number().optional(),
  doi: z.string().optional(),
  topic: z.string().optional(),
  methodology: z.string().optional(),
  filename: z.string(),
  sourceType: z.literal('research_paper'),
});

export type PaperMetadata = z.infer<typeof PaperMetadataSchema>;

/**
 * Extract metadata from markdown content
 * Looks for YAML frontmatter or extracts from content
 */
function extractMetadata(content: string, filename: string): PaperMetadata {
  const metadata: PaperMetadata = {
    filename,
    sourceType: 'research_paper',
  };

  // Try to extract YAML frontmatter
  const yamlMatch = content.match(/^---\n([\s\S]*?)\n---/);
  if (yamlMatch) {
    const yamlContent = yamlMatch[1];
    
    // Simple YAML parsing (for basic fields)
    const titleMatch = yamlContent.match(/title:\s*(.+)/);
    if (titleMatch) metadata.title = titleMatch[1].trim().replace(/['"]/g, '');
    
    const yearMatch = yamlContent.match(/year:\s*(\d+)/);
    if (yearMatch) metadata.year = parseInt(yearMatch[1]);
    
    const topicMatch = yamlContent.match(/topic:\s*(.+)/);
    if (topicMatch) metadata.topic = topicMatch[1].trim().replace(/['"]/g, '');
  }

  // Fallback: try to extract title from first heading
  if (!metadata.title) {
    const headingMatch = content.match(/^#\s+(.+)$/m);
    if (headingMatch) {
      metadata.title = headingMatch[1].trim();
    }
  }

  return metadata;
}

/**
 * Ingest a single markdown file
 */
export async function ingestMarkdownFile(
  filePath: string,
  options: {
    chunkSize?: number;
    chunkOverlap?: number;
    paperIndex?: number;
    totalPapers?: number;
  } = {}
) {
  const { chunkSize = 800, chunkOverlap = 100, paperIndex, totalPapers } = options;

  const startTime = Date.now();
  const prefix = paperIndex && totalPapers ? `[${paperIndex}/${totalPapers}] ` : '';
  console.log(`\n${prefix}📄 Ingesting: ${filePath}`);

  // Read file
  const content = await readFile(filePath, 'utf-8');
  
  // Extract metadata
  const metadata = extractMetadata(content, filePath);
  
  console.log(`   Title: ${metadata.title || 'Unknown'}`);

  // Create document
  const doc = MDocument.fromText(content, {
    metadata: metadata as Record<string, unknown>,
  });

  // Chunk the document
  const chunks = await doc.chunk({
    strategy: 'markdown',
    maxSize: chunkSize,
    overlap: chunkOverlap,
  });

  console.log(`   Created ${chunks.length} chunks`);

  // Generate embeddings using Ollama
  const chunkTexts = chunks.map(chunk => chunk.text);
  console.log(`   Generating embeddings...`);
  const embeddings = await generateEmbeddings(chunkTexts);

  console.log(`   Generated ${embeddings.length} embeddings`);
  console.log(`   Storing in database...`);

  // Insert directly into PostgreSQL
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });
  
  try {
    await client.connect();
    
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const embedding = embeddings[i];
      
      await client.query(
        `INSERT INTO vector_store (id, embedding, metadata, created_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (id) DO UPDATE
         SET embedding = $2, metadata = $3, created_at = NOW()`,
        [
          `${metadata.filename}_chunk_${i}`,
          JSON.stringify(embedding),
          JSON.stringify({
            ...metadata,
            filepath: filePath,
            chunkIndex: i,
            chunkText: chunk.text,
            chunkSize: chunk.text.length,
          } as ChunkMetadata),
        ]
      );
    }
    
    await client.end();
  } catch (error) {
    await client.end();
    throw error;
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`✅ Done in ${duration}s`);

  return {
    filename: metadata.filename,
    chunks: chunks.length,
    metadata: {
      ...metadata,
      filepath: filePath,
    },
  };
}

/**
 * Ingest all markdown files from a directory
 */
export async function ingestDirectory(
  directoryPath: string,
  options: {
    recursive?: boolean;
    chunkSize?: number;
    chunkOverlap?: number;
  } = {}
): Promise<IngestionResult[]> {
  const { recursive = true, chunkSize = 800, chunkOverlap = 100 } = options;

  console.log(`\n🔍 Scanning directory: ${directoryPath}`);

  const files = await readdir(directoryPath, { withFileTypes: true });
  const mdFiles = files.filter(file => file.isFile() && extname(file.name) === '.md');
  const totalPapers = mdFiles.length;
  
  console.log(`📊 Found ${totalPapers} papers to ingest\n`);
  
  const results: IngestionResult[] = [];
  let paperIndex = 0;

  for (const file of files) {
    const fullPath = join(directoryPath, file.name);

    if (file.isDirectory() && recursive) {
      const subResults: IngestionResult[] = await ingestDirectory(fullPath, options);
      results.push(...subResults);
    } else if (file.isFile() && extname(file.name) === '.md') {
      paperIndex++;
      try {
        const result = await ingestMarkdownFile(fullPath, {
          chunkSize,
          chunkOverlap,
          paperIndex,
          totalPapers,
        });
        results.push(result);
      } catch (error) {
        console.error(`❌ Error ingesting ${fullPath}:`, error);
      }
    }
  }

  return results;
}

/**
 * Clear all documents from the vector database
 */
export async function clearVectorDatabase() {
  console.log('🗑️  Clearing vector database...');
  // Note: Implement based on your needs
  // This is a placeholder - you might want to add a clear method to PgVector
  console.log('⚠️  Manual clearing required - run SQL: DELETE FROM vector_store;');
}
