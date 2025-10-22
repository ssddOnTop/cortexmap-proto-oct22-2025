import { brainResearchAgent, queryResearchPapers } from './lib/agent.js';
import { ingestDirectory, ingestMarkdownFile } from './lib/ingestion.js';

export {
  // Agent
  brainResearchAgent,
  queryResearchPapers,
  
  // Ingestion
  ingestDirectory,
  ingestMarkdownFile,
};

// Example usage
async function example() {
  // Example query
  const response = await queryResearchPapers(
    'What are the main findings about neuroplasticity in adult brains?'
  );
  
  console.log(response.text);
}

// Paraventricular hypothalamic nucleus

// Uncomment to run example
// example();
