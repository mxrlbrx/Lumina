import { isJsonValue, isSupportedGrading } from './catalog.ts';
import type { CardSolution } from './card-presentation.ts';

export type AnswerResult = {
  status: 'correct' | 'incorrect' | 'empty' | 'needs_review';
  strategy: string;
  matchedAnswer?: string;
  reason?: 'invalid_input' | 'different_value';
};
const normalText = (value: string, kind: string) => {
  const normalized = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
  return kind === 'sentence' ? normalized : normalized.toLowerCase();
};
const normalCode = (value: string) => value.trim().replace(/\r\n?/g, '\n');
function jsonEqual(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Number.isFinite(a) && Number.isFinite(b) && a === b;
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((value, i) => jsonEqual(value, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const first = Object.keys(a), second = Object.keys(b);
    return first.length === second.length && first.every(key => Object.hasOwn(b, key) && jsonEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
  }
  return false;
}
export function checkAnswer(solution: CardSolution, input: string): AnswerResult {
  if (!solution || typeof input !== 'string' || typeof solution.grading !== 'string' || !Array.isArray(solution.acceptedAnswers) || !solution.acceptedAnswers.every(a => typeof a === 'string') || typeof solution.answer !== 'string') throw new Error('Invalid answer input');
  const strategy = solution.grading;
  if (!isSupportedGrading(solution.answerType, strategy)) throw new Error('Invalid answer type or grading strategy');
  if (!input.trim()) return { status: 'empty', strategy };
  if (strategy === 'self_review') return { status: 'needs_review', strategy };
  if (strategy === 'typed_value') {
    const types = ['number', 'string', 'boolean', 'array', 'object', 'null', 'undefined'];
    if (solution.answerType !== 'javascript_value') throw new Error('Invalid answer type');
    if (!solution.resultType || !types.includes(solution.resultType)) throw new Error('Invalid expected type');
    if (solution.resultType === 'undefined') {
      if ('expectedValue' in solution) throw new Error('Invalid undefined value');
      return { status: input.trim() === 'undefined' ? 'correct' : 'incorrect', strategy };
    }
    if (!('expectedValue' in solution)) throw new Error('Missing expected value');
    const expected = solution.expectedValue;
    const valid = solution.resultType === 'null' ? expected === null
      : solution.resultType === 'array' ? Array.isArray(expected)
      : solution.resultType === 'object' ? !!expected && typeof expected === 'object' && !Array.isArray(expected)
      : typeof expected === solution.resultType && (typeof expected !== 'number' || Number.isFinite(expected));
    if (!valid || !isJsonValue(expected)) throw new Error('Invalid expected value');
    let actual: unknown;
    try { actual = JSON.parse(input); } catch { return { status: 'incorrect', strategy, reason: 'invalid_input' }; }
    const matches = jsonEqual(actual, solution.expectedValue);
    return { status: matches ? 'correct' : 'incorrect', strategy, ...(matches ? {} : { reason: 'different_value' as const }) };
  }
  const normalize = strategy === 'text_with_review' ? (value: string) => normalText(value, solution.kind) : normalCode;
  const accepted = [solution.answer, ...solution.acceptedAnswers];
  const match = accepted.find(answer => normalize(answer) === normalize(input));
  return match === undefined ? { status: 'needs_review', strategy } : { status: 'correct', strategy, matchedAnswer: match };
}
