import { aiModel } from '../server/ai/client.ts';
import { answerPolicyQuestion, DONT_KNOW } from '../server/ai/policy.ts';

// Asks the real LLM 10 questions, 3 of which the policy does not answer.
// Run with: docker compose exec app npm run ask-policy

// Each question has the number of the section that answers it, or null if none does.
const questions: [string, number | null][] = [
  ['How many casual leave days do I get in a year?', 2],
  ['When is sick leave credited?', 3],
  ['I joined on 20 July. Do I get casual leave for July?', 4],
  ['Do public holidays count as leave days?', 5],
  ['Can I apply for leave from 30 December to 3 January in one request?', 6],
  ['Who approves my leave?', 8],
  ['Can I cancel approved leave after it has started?', 9],
  ['How many weeks of maternity leave do I get?', null],
  ['What is the notice period if I resign?', null],
  ['Can I work from home on Fridays?', null],
];

console.log(`Model: ${aiModel()}\n`);
let correct = 0;
for (const [question, expected] of questions) {
  const { answer, section, quote } = await answerPolicyQuestion(question);
  const passed = expected === null ? answer === DONT_KNOW : section?.startsWith(`${expected}. `) ?? false;
  if (passed) correct++;
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${question}\n      ${answer}`);
  if (section) console.log(`      Section ${section}: "${quote}"`);
}
console.log(`\n${correct} of ${questions.length} as expected`);
if (correct < questions.length) process.exitCode = 1;
