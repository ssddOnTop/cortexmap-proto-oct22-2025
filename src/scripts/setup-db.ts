#!/usr/bin/env tsx

import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Client } = pg;

/**
 * Database Setup Script
 * 
 * This creates the necessary PostgreSQL tables for pgvector
 * 
 * Usage:
 *   npm run setup-db
 */

async function setupDatabase() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('📦 Connected to PostgreSQL');

    // Enable pgvector extension
    console.log('📦 Enabling pgvector extension...');
    await client.query('CREATE EXTENSION IF NOT EXISTS vector;');
    
    console.log('📦 Creating vector_store table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS vector_store (
        id TEXT PRIMARY KEY,
        embedding vector(768),
        metadata JSONB,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    console.log('📦 Creating index for similarity search...');
    await client.query(`
      CREATE INDEX IF NOT EXISTS vector_store_embedding_idx 
      ON vector_store 
      USING ivfflat (embedding vector_cosine_ops)
      WITH (lists = 100);
    `);

    console.log('✅ Database setup completed successfully!');
  } catch (error) {
    console.error('❌ Database setup failed:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

setupDatabase();
