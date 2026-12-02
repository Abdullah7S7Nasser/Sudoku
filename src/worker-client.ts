import type { ExactResult, SolveOptions, Step, analyze, availableMoves } from './engine';
import type { GenerateOptions, Generated } from './generator';
import type { StudioPuzzle, Variant } from './variants';
import type { analyzeVariant } from './variant-logic';

export type EngineOptions = SolveOptions & { variant?: Variant; generation?: { template: StudioPuzzle; config: GenerateOptions } };
type Results = {
  hint: { exact: ExactResult; step?: Step };
  validate: ExactResult;
  analysis: { exact: ExactResult; trace?: ReturnType<typeof analyze> | ReturnType<typeof analyzeVariant> };
  moves: ReturnType<typeof availableMoves>;
  generate: Generated;
};

export function runEngine<M extends keyof Results>(mode: M, values: number[], removed?: number[], signal?: AbortSignal, options?: EngineOptions): Promise<Results[M]> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Canceled', 'AbortError'));
      return;
    }
    const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
    function dispose() {
      worker.terminate();
      signal?.removeEventListener('abort', abort);
    }
    function abort() {
      dispose();
      reject(new DOMException('Canceled', 'AbortError'));
    }
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => {
      dispose();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = () => {
      dispose();
      reject(new Error('The Sudoku engine could not load. Please try again.'));
    };
    worker.postMessage({ id: 1, mode, values, removed, options });
  });
}
