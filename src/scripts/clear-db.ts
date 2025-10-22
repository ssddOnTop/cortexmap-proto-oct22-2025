#!/usr/bin/env tsx

import { Client } from 'pg';
import dotenv from 'dotenv';
import readline from 'readline';

dotenv.config();

/**
 * Clear Database Script
 * 
 * Removes all documents from the vector store
 * Use with caution!
 */

function question(prompt: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

async function clearDatabase() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('📦 Connected to database');

    // Count documents
    const countResult = await client.query(
      'SELECT COUNT(*) as count FROM vector_store'
    );
    const count = parseInt(countResult.rows[0].count);

    if (count === 0) {
      console.log('\n✅ Database is already empty (0 documents)');
      await client.end();
      return;
    }

    console.log(`\n⚠️  Found ${count} document(s) in the database`);
    
    const answer = await question('\n🗑️  Are you sure you want to delete ALL documents? (yes/no): ');

    if (answer.toLowerCase() !== 'yes') {
      console.log('\n❌ Cancelled. No documents were deleted.');
      await client.end();
      return;
    }

    console.log('\n🗑️  Deleting all documents...');
    await client.query('DELETE FROM vector_store');

    console.log('✅ All documents deleted successfully!');
    console.log('\n   To re-ingest your papers, run: npm run ingest');

    await client.end();
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

async function main() {
  console.log('🗑️  Clear Database Script');
  console.log('========================\n');

  await clearDatabase();
}

main();
