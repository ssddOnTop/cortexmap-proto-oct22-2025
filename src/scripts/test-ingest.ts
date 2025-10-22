import { ingestMarkdownFile } from '../lib/ingestion.js';
import { join } from 'path';

async function main() {
  const papersDir = join(process.cwd(), 'data', 'papers');
  const testPaper = join(papersDir, 'Bai_2025_[Mechanisms by Which Paraventricular Hypothalamic Nucleus Participates in the Acupuncture Treatment of Diseases]..md');
  
  console.log('🧪 Testing ingestion with one paper...\n');
  
  try {
    await ingestMarkdownFile(testPaper, {
      paperIndex: 1,
      totalPapers: 1,
    });
    console.log('\n✅ Test completed successfully!');
  } catch (error) {
    console.error('❌ Test failed:', error);
    process.exit(1);
  }
}

main();
