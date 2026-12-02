import { analyze, availableMoves, exactSolve, nextStep } from './engine';
import { generatePuzzles } from './generator';
import { analyzeVariant, variantStep } from './variant-logic';
import { solveVariant, visibleCells } from './variants';
import type { EngineOptions } from './worker-client';

type Request = { id: number; mode: 'hint' | 'validate' | 'analysis' | 'moves' | 'generate'; values: number[]; removed?: number[]; options?: EngineOptions };
self.onmessage = ({ data }: MessageEvent<Request>) => {
  const { id, mode, values, removed, options } = data;
  try {
    if (mode === 'generate') {
      if (!options?.generation) throw new Error('Generation options are required.');
      const { template, config } = options.generation;
      self.postMessage({ id, result: generatePuzzles(template, config) });
      return;
    }
    const variant = options?.variant;
    const exact = variant ? solveVariant(values, variant, 100_000, removed) : exactSolve(values, 150_000, removed);
    if (mode === 'validate' && variant?.fog && exact.status === 'unique'
      && visibleCells(variant, exact.solution, exact.solution, values)?.size !== 81) {
      self.postMessage({ id, error: 'The starting fog leaves cells that cannot be revealed. Add more starting cells.' });
      return;
    }
    const profile = { ...options, unique: options?.unique === true && exact.status === 'unique' };
    const viable = exact.status === 'unique' || exact.status === 'multiple';
    let result: unknown = exact;
    if (mode === 'hint') result = { exact, step: viable ? variant ? variantStep(values, removed, variant) : nextStep(values, removed, profile) : undefined };
    if (mode === 'analysis') result = { exact, trace: viable ? variant ? analyzeVariant(values, removed, variant) : analyze(values, removed, profile) : undefined };
    if (mode === 'moves') {
      if (!viable) result = { moves: [], truncated: false };
      else if (variant) {
        const step = variantStep(values, removed, variant);
        result = { moves: step ? [step] : [], truncated: false };
      } else result = availableMoves(values, removed, profile);
    }
    self.postMessage({ id, result });
  } catch {
    self.postMessage({ id, error: 'The Sudoku engine could not finish this request.' });
  }
};
