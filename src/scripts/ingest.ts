#!/usr/bin/env tsx

import { ingestDirectory, ingestMarkdownFile } from '../lib/ingestion.js';
import { join } from 'path';
import type { IngestionResult } from '../types/index.js';

/**
 * Ingestion Script
 * 
 * Usage:
 *   npm run ingest
 * 
 * This will ingest all markdown files from the data/papers directory
 */

async function main() {
  const papersDir = join(process.cwd(), 'data', 'papers');
  
  console.log('🚀 Starting Brain Research Papers Ingestion');
  console.log('==========================================\n');

  try {
    const results = await ingestDirectory(papersDir, {
      recursive: true,
      chunkSize: 800,
      chunkOverlap: 100,
    });

    console.log('\n📊 Ingestion Summary:');
    console.log('===================');
    console.log(`Total papers processed: ${results.length}`);
    console.log(`Total chunks created: ${results.reduce((sum: number, r: IngestionResult) => sum + r.chunks, 0)}`);
    
    console.log('\n📚 Papers ingested:');
    results.forEach((result: IngestionResult, index: number) => {
      console.log(`${index + 1}. ${result.metadata.title || result.filename} (${result.chunks} chunks)`);
    });

    console.log('\n✅ Ingestion completed successfully!');
  } catch (error) {
    console.error('\n❌ Ingestion failed:', error);
    process.exit(1);
  }
}

main();
