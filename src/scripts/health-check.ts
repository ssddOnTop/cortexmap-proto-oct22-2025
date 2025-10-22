#!/usr/bin/env tsx

import { Client } from 'pg';
import dotenv from 'dotenv';
import type { OllamaModelsResponse } from '../types/index.js';

dotenv.config();

/**
 * System Health Check Script
 * 
 * Verifies all components are working:
 * - PostgreSQL connection
 * - pgvector extension
 * - Ollama availability
 * - Vector store status
 */

async function checkDatabase() {
  console.log('🔍 Checking PostgreSQL connection...');
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('  ✅ PostgreSQL connected');

    // Check pgvector extension
    const extResult = await client.query(
      "SELECT * FROM pg_extension WHERE extname = 'vector'"
    );
    
    if (extResult.rows.length > 0) {
      console.log('  ✅ pgvector extension installed');
    } else {
      console.log('  ❌ pgvector extension NOT installed');
      return false;
    }

    // Check if table exists
    const tableResult = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'vector_store'
      );
    `);

    if (tableResult.rows[0].exists) {
      console.log('  ✅ vector_store table exists');
      
      // Count documents
      const countResult = await client.query(
        'SELECT COUNT(*) as count FROM vector_store'
      );
      console.log(`  📊 Documents in database: ${countResult.rows[0].count}`);
    } else {
      console.log('  ⚠️  vector_store table does not exist (run: npm run setup-db)');
    }

    await client.end();
    return true;
  } catch (error) {
    console.log('  ❌ PostgreSQL connection failed:', (error as Error).message);
    return false;
  }
}

async function checkOllama() {
  console.log('\n🔍 Checking Ollama...');
  
  try {
    const response = await fetch(
      `${process.env.OLLAMA_BASE_URL || 'http://localhost:11434'}/api/tags`
    );
    
    if (response.ok) {
      const data: OllamaModelsResponse = await response.json();
      console.log('  ✅ Ollama is running');
      
      if (data.models && data.models.length > 0) {
        console.log('  📦 Available models:');
        data.models.forEach(model => {
          console.log(`     - ${model.name}`);
        });
      } else {
        console.log(`  ⚠️  No models found (run: ollama pull ${process.env.OLLAMA_CHAT_MODEL || 'qwen2.5:7b'})`);
      }
      
      return true;
    } else {
      console.log('  ❌ Ollama API returned error');
      return false;
    }
  } catch (error) {
    console.log('  ❌ Cannot connect to Ollama:', (error as Error).message);
    console.log('     Make sure Ollama is running: ollama serve');
    return false;
  }
}


async function checkDataDirectory() {
  console.log('\n🔍 Checking data directory...');
  
  try {
    const { readdir } = await import('fs/promises');
    const { join } = await import('path');
    
    const papersDir = join(process.cwd(), 'data', 'papers');
    const files = await readdir(papersDir);
    const mdFiles = files.filter(f => f.endsWith('.md'));
    
    if (mdFiles.length > 0) {
      console.log(`  ✅ Found ${mdFiles.length} markdown file(s)`);
      console.log('  📄 Files:');
      mdFiles.forEach(file => console.log(`     - ${file}`));
    } else {
      console.log('  ⚠️  No markdown files found in data/papers/');
      console.log('     Add your research papers as .md files');
    }
    
    return true;
  } catch (error) {
    console.log('  ❌ data/papers/ directory not found');
    return false;
  }
}

async function main() {
  console.log('🏥 Brain Research RAG - System Health Check');
  console.log('==========================================\n');

  const checks = {
    database: await checkDatabase(),
    ollama: await checkOllama(),
    data: await checkDataDirectory(),
  };

  console.log('\n📋 Summary:');
  console.log('===========');
  console.log(`Database:  ${checks.database ? '✅' : '❌'}`);
  console.log(`Ollama:    ${checks.ollama ? '✅' : '❌'}`);
  console.log(`Data:      ${checks.data ? '✅' : '⚠️'}`);

  const allCritical = checks.database && checks.ollama;
  
  if (allCritical) {
    console.log('\n✅ All critical systems operational!');
    console.log('   Ready to ingest and query papers.');
    console.log('\n   Next steps:');
    console.log('   1. Add papers to data/papers/');
    console.log('   2. Run: npm run ingest');
    console.log('   3. Run: npm run query');
  } else {
    console.log('\n❌ Some critical systems need attention.');
    console.log('   See error messages above for details.');
    process.exit(1);
  }
}

main();
