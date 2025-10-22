#!/usr/bin/env tsx

import { queryResearchPapers } from '../lib/agent.js';
import readline from 'readline';

/**
 * Interactive Query Script
 * 
 * Usage:
 *   npm run query
 * 
 * This starts an interactive session where you can ask questions
 * about your brain research papers
 */

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function question(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

async function main() {
  console.log('🧠 Brain Research Assistant');
  console.log('===========================\n');
  console.log('Ask questions about your brain research papers.');
  console.log('Type "exit" or "quit" to stop.\n');

  while (true) {
    const query = await question('You: ');
    
    if (query.toLowerCase() === 'exit' || query.toLowerCase() === 'quit') {
      console.log('\n👋 Goodbye!');
      rl.close();
      process.exit(0);
    }

    if (!query.trim()) {
      continue;
    }

    try {
      console.log('\n🤔 Searching...\n');
      
      const response = await queryResearchPapers(query);
      
      console.log('Assistant:', response.text);
      console.log('\n---\n');
    } catch (error) {
      console.error('❌ Error:', error);
      console.log('\n---\n');
    }
  }
}

main();
