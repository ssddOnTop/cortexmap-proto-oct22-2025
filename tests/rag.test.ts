import {queryResearchPapers} from '../src/lib/agent.js';
import {readFile} from 'fs/promises';
import {join} from 'path';
import type {QueryResponse} from '../src/types/index.js';

interface TestCase {
    query: string;
    must_have: string[];
    nice_to_have: string[];
    expected_answer: string;
    notes: string;
}

interface TestResult {
    query: string;
    passed: boolean;
    mustHaveScore: number;
    niceToHaveScore: number;
    missingMustHave: string[];
    foundNiceToHave: string[];
    response: string;
    notes: string;
}

/**
 * Check if text contains a phrase (case-insensitive, flexible whitespace)
 * Supports OR logic: "A or B" matches if either A or B is found
 */
function containsPhrase(text: string, phrase: string): boolean {
    const normalizedText = text.toLowerCase().replace(/\s+/g, ' ');

    // Handle "or" logic: split by " or " and check if any part matches
    if (phrase.toLowerCase().includes(' or ')) {
        const parts = phrase.toLowerCase().split(/\s+or\s+/);
        return parts.some(part => {
            const normalizedPart = part.trim().replace(/\s+/g, ' ');
            return normalizedText.includes(normalizedPart);
        });
    }

    const normalizedPhrase = phrase.toLowerCase().replace(/\s+/g, ' ');
    return normalizedText.includes(normalizedPhrase);
}

/**
 * Run a single test case
 */
async function runTest(testCase: TestCase): Promise<TestResult> {
    console.log(`\n🧪 Testing: ${testCase.query}`);
    console.log(`   Notes: ${testCase.notes}`);

    try {
        const response: QueryResponse = await queryResearchPapers(testCase.query);
        const responseText = response.text;

        // Check must_have terms
        const missingMustHave: string[] = [];
        let mustHaveFound = 0;

        for (const term of testCase.must_have) {
            if (containsPhrase(responseText, term)) {
                mustHaveFound++;
            } else {
                missingMustHave.push(term);
            }
        }

        // Check nice_to_have terms
        const foundNiceToHave: string[] = [];

        for (const term of testCase.nice_to_have) {
            if (containsPhrase(responseText, term)) {
                foundNiceToHave.push(term);
            }
        }

        const mustHaveScore = (mustHaveFound / testCase.must_have.length) * 100;
        const niceToHaveScore = testCase.nice_to_have.length > 0
            ? (foundNiceToHave.length / testCase.nice_to_have.length) * 100
            : 0;

        // Test passes if all must_have terms are present
        const passed = missingMustHave.length === 0;

        const result = passed ? '✅ PASS' : '❌ FAIL';
        console.log(`   ${result} - Must-have: ${mustHaveScore.toFixed(0)}% | Nice-to-have: ${niceToHaveScore.toFixed(0)}%`);

        if (!passed) {
            console.log(`   Missing: ${missingMustHave.join(', ')}`);
        }

        return {
            query: testCase.query,
            passed,
            mustHaveScore,
            niceToHaveScore,
            missingMustHave,
            foundNiceToHave,
            response: responseText,
            notes: testCase.notes,
        };
    } catch (error) {
        console.log(`   ❌ ERROR: ${(error as Error).message}`);
        return {
            query: testCase.query,
            passed: false,
            mustHaveScore: 0,
            niceToHaveScore: 0,
            missingMustHave: testCase.must_have,
            foundNiceToHave: [],
            response: `Error: ${(error as Error).message}`,
            notes: testCase.notes,
        };
    }
}

/**
 * Main test runner
 */
async function main() {
    console.log('🧪 RAG System Test Suite');
    console.log('========================\n');

    // Load test cases
    const testFilePath = join(process.cwd(), 'tests', 'test.json');
    const testContent = await readFile(testFilePath, 'utf-8');
    const testCases: TestCase[] = JSON.parse(testContent);

    console.log(`📋 Loaded ${testCases.length} test cases\n`);

    // Allow filtering tests via command line
    const testFilter = process.argv[2];
    const filteredTests = testFilter
        ? testCases.filter((tc, idx) =>
            tc.query.toLowerCase().includes(testFilter.toLowerCase()) ||
            (idx + 1).toString() === testFilter
        )
        : testCases;

    if (testFilter) {
        console.log(`🔍 Running ${filteredTests.length} filtered tests (filter: "${testFilter}")\n`);
    }

    // Run tests
    const results: TestResult[] = [];

    for (let i = 0; i < filteredTests.length; i++) {
        const testCase = filteredTests[i];
        const result = await runTest(testCase);
        results.push(result);

        // Add delay to avoid overwhelming Ollama
        if (i < filteredTests.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
    }

    // Print summary
    console.log('\n\n📊 Test Summary');
    console.log('===============\n');

    const passed = results.filter(r => r.passed).length;
    const failed = results.filter(r => !r.passed).length;
    const passRate = (passed / results.length) * 100;

    console.log(`Total Tests:    ${results.length}`);
    console.log(`Passed:         ${passed} (${passRate.toFixed(1)}%)`);
    console.log(`Failed:         ${failed}`);

    const avgMustHave = results.reduce((sum, r) => sum + r.mustHaveScore, 0) / results.length;
    const avgNiceToHave = results.reduce((sum, r) => sum + r.niceToHaveScore, 0) / results.length;

    console.log(`\nAvg Must-Have Coverage:  ${avgMustHave.toFixed(1)}%`);
    console.log(`Avg Nice-To-Have Coverage: ${avgNiceToHave.toFixed(1)}%`);

    // List failed tests
    if (failed > 0) {
        console.log('\n❌ Failed Tests:');
        results.filter(r => !r.passed).forEach((r, idx) => {
            console.log(`\n${idx + 1}. ${r.query}`);
            console.log(`   Missing: ${r.missingMustHave.join(', ')}`);
            console.log(`   Coverage: ${r.mustHaveScore.toFixed(0)}%`);
        });
    }

    // Save detailed results
    const detailedResults = {
        summary: {
            total: results.length,
            passed,
            failed,
            passRate: `${passRate.toFixed(1)}%`,
            avgMustHaveScore: `${avgMustHave.toFixed(1)}%`,
            avgNiceToHaveScore: `${avgNiceToHave.toFixed(1)}%`,
            timestamp: new Date().toISOString(),
        },
        results,
    };

    const {writeFile} = await import('fs/promises');
    const outputPath = join(process.cwd(), 'tests', 'results.json');
    await writeFile(outputPath, JSON.stringify(detailedResults, null, 2));

    console.log(`\n📝 Detailed results saved to: ${outputPath}`);

    // Exit with error code if tests failed
    if (failed > 0) {
        process.exit(1);
    }
}

main().catch(error => {
    console.error('Test suite failed:', error);
    process.exit(1);
});
