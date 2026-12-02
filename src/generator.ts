import { analyze, CELLS, exactSolve, type Technique } from './engine';
import { classicVariant, solveVariant, type StudioPuzzle } from './variants';

export type GenerateOptions = { count: number; clues: number; seed: number; forced: number[]; empty: number[];
  difficulty?: 'Easy' | 'Medium' | 'Hard'; required?: Technique; minimum?: number; maximum?: number };
export type Generated = { puzzles: StudioPuzzle[]; tried: number };

export function generatePuzzles(template: StudioPuzzle, config: GenerateOptions): Generated {
  const count = Math.max(1, Math.min(12, config.count));
  const clues = Math.max(17, Math.min(81, config.clues));
  const forced = new Set([...config.forced, ...CELLS.filter(cell => template.givens[cell])]);
  const empty = new Set(config.empty);
  if (forced.size > clues || [...forced].some(cell => empty.has(cell))) return { puzzles: [], tried: 0 };
  const variant = template.variant ?? classicVariant;
  const result: StudioPuzzle[] = [];
  let random = config.seed >>> 0;
  const next = () => (random = (Math.imul(random, 1664525) + 1013904223) >>> 0);
  const check = (values: number[]) => template.variant ? solveVariant(values, variant, 12_000) : exactSolve(values, 40_000);
  let tried = 0;
  for (; tried < count * 10 && result.length < count; tried++) {
    const filled = solveVariant(template.givens, variant, 24_000, [], next(), true);
    if (filled.status !== 'unique') continue;
    const givens = filled.solution.slice();
    for (const cell of empty) givens[cell] = 0;
    if (check(givens).status !== 'unique') continue;
    const order = CELLS.filter(cell => !forced.has(cell) && !empty.has(cell)).map(cell => ({ cell, rank: next() })).sort((a, b) => a.rank - b.rank);
    let remaining = 81 - empty.size;
    for (const { cell } of order) {
      if (remaining <= clues) break;
      const value = givens[cell];
      givens[cell] = 0;
      if (check(givens).status === 'unique') remaining--;
      else givens[cell] = value;
    }
    if (remaining !== clues || result.some(item => item.givens.join('') === givens.join(''))) continue;
    if (!template.variant && (config.difficulty || config.required)) {
      const trace = analyze(givens, [], { unique: true, advanced: Boolean(config.required) });
      if (config.difficulty && config.difficulty !== trace.difficulty) continue;
      if (config.required) {
        const occurrences = trace.steps.filter(step => step.technique === config.required).length;
        if (occurrences < (config.minimum ?? 1) || occurrences > (config.maximum ?? 810)) continue;
      }
    }
    result.push({ givens, title: template.title || `Generated puzzle ${result.length + 1}`, setter: template.setter, variant: template.variant });
  }
  return { puzzles: result, tried };
}
