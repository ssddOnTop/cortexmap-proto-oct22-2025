import {Agent} from '@mastra/core/agent';
import {createVectorQueryTool} from '@mastra/rag';
import {models, vectorDb} from '../config/mastra.js';
import pg from 'pg';
import type { 
  VectorStoreRow, 
  QueryResponse, 
  OllamaMessage, 
  OllamaChatResponse, 
  OllamaEmbeddingResponse 
} from '../types/index.js';

const { Client } = pg;

/**
 * Generate embedding for query using Ollama directly
 */
async function generateQueryEmbedding(text: string): Promise<number[]> {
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
 * Brain Research Assistant Agent
 * Note: Currently using direct Ollama API instead of Agent framework
 * due to AI SDK v5 compatibility issues with ollama-ai-provider v1
 */
export const brainResearchAgent = new Agent({
    name: 'Brain Research Assistant',
    instructions: `You are an expert neuroscience research assistant with access to a database of brain research papers.

Your role is to:
1. Help users find relevant information from research papers
2. Provide accurate, well-cited answers based on the research
3. Explain complex neuroscience concepts clearly
4. Always cite the source papers when providing information
5. Acknowledge when information is not available in the database

When answering:
- Be precise and scientific in your language
- Quote relevant passages from papers when appropriate
- Mention the paper title or identifier if available in the context
- If multiple papers discuss the same topic, synthesize the information
- Clearly distinguish between established findings and ongoing research

If you're unsure or the information isn't in the database, say so clearly.`,

    model: models.chat,
    tools: {},
});

/**
 * Helper function to query the agent using direct Ollama API
 */
export async function queryResearchPapers(question: string): Promise<QueryResponse> {
    console.log('🔍 Generating embedding for query...');
    
    // Generate embedding for the query
    const queryEmbedding = await generateQueryEmbedding(question);
    
    console.log('🔎 Searching vector database...');
    
    // Search in vector database
    const client = new Client({
        connectionString: process.env.DATABASE_URL,
    });
    
    await client.connect();
    
    const result = await client.query<VectorStoreRow>(
        `SELECT id, metadata, 
         1 - (embedding::vector <=> $1::vector) as similarity
         FROM vector_store
         ORDER BY embedding::vector <=> $1::vector
         LIMIT 5`,
        [JSON.stringify(queryEmbedding)]
    );
    
    await client.end();
    
    console.log(`📚 Found ${result.rows.length} relevant chunks\n`);
    
    // Build context from search results
    const context = result.rows.map((row, idx) => {
        const meta = row.metadata;
        return `[${idx + 1}] ${meta.title || 'Unknown'}\n${meta.chunkText}\n(Similarity: ${(row.similarity * 100).toFixed(1)}%)`;
    }).join('\n\n---\n\n');
    
    console.log('🤖 Generating response...\n');
    
    // Prepare messages
    const messages: OllamaMessage[] = [
        {
            role: 'system',
            content: `You are an expert neuroscience research assistant with access to a database of brain research papers.

Your role is to:
1. Help users find relevant information from research papers
2. Provide accurate, well-cited answers based on the research
3. Explain complex neuroscience concepts clearly
4. Always cite the source papers when providing information
5. Acknowledge when information is not available in the database

When answering:
- Be precise and scientific in your language
- Quote relevant passages from papers when appropriate
- Mention the paper title or identifier if available in the context
- If multiple papers discuss the same topic, synthesize the information
- Clearly distinguish between established findings and ongoing research

If you're unsure or the information isn't in the database, say so clearly.`,
        },
        {
            role: 'user',
            content: `Based on the following research paper excerpts, please answer the question.

Research Context:
${context}

Question: ${question}

Please provide a comprehensive answer based on the research context above.`,
        },
    ];
    
    // Generate response using Ollama chat API
    const chatResponse = await fetch(`${models.embeddingBaseUrl}/api/chat`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            model: process.env.OLLAMA_CHAT_MODEL || 'qwen2.5:7b',
            messages,
            stream: false,
        }),
    });
    
    if (!chatResponse.ok) {
        throw new Error(`Ollama chat failed: ${chatResponse.statusText}`);
    }
    
    const chatData: OllamaChatResponse = await chatResponse.json();
    
    return {
        text: chatData.message.content,
        sources: result.rows.map(row => ({
            title: row.metadata.title,
            similarity: row.similarity,
        })),
    };
}
