import { bit, CELLS, conflicts, type Step, applyStep, getCandidates } from './engine';
import type { CatalogRef } from './publications';
import { variantCandidates, variantConflicts, type StudioPuzzle, type Variant } from './variants';

export type Difficulty = 'Easy' | 'Medium' | 'Hard' | 'Custom';
export type Puzzle = StudioPuzzle & { difficulty: Difficulty; solution?: number[] };
export type InputMode = 'digit' | 'center' | 'corner';
export type ErrorMode = 'collision' | 'immediate' | 'finish';
export type Settings = { auto: boolean; errors: ErrorMode; theme: 'light' | 'dark'; notation: 'inline' | 'grid' };
export const DEFAULT_SETTINGS: Settings = { auto: false, errors: 'collision', theme: 'light', notation: 'inline' };

export type BoardState = {
  values: number[];
  center: number[];
  corner: number[];
  removed: number[];
};
export type History = { past: BoardState[]; board: BoardState; future: BoardState[] };
export type Session = {
  id: string; puzzle: Puzzle; history: History; elapsed: number; updated: number; version: number;
  campaignId?: string; catalogRef?: CatalogRef;
};

export function createSession(puzzle: Puzzle): Session {
  const empty = () => Array<number>(81).fill(0);
  const board = { values: puzzle.givens.slice(), center: empty(), corner: empty(), removed: empty() };
  return { id: crypto.randomUUID(), puzzle, history: { past: [], board, future: [] }, elapsed: 0, updated: Date.now(), version: 0 };
}

export function editBoard(board: BoardState, givens: number[], selection: number[], mode: InputMode, digit: number): BoardState {
  const targets = selection.filter(cell => !givens[cell] && (mode === 'digit' || !board.values[cell]));
  if (!targets.length) return board;
  if (mode !== 'digit') {
    const mask = digit ? bit(digit) : 0;
    const shouldRemove = digit && targets.every(cell => board[mode][cell] & mask);
    const marks = board[mode].slice();
    for (const cell of targets) marks[cell] = !digit ? 0 : shouldRemove ? marks[cell] & ~mask : marks[cell] | mask;
    return marks.some((mark, cell) => mark !== board[mode][cell]) ? { ...board, [mode]: marks } : board;
  }
  const values = board.values.slice();
  const center = board.center.slice();
  const corner = board.corner.slice();
  for (const cell of digit ? targets.slice(-1) : targets) {
    if (values[cell] === digit) {
      if (!digit) {
        center[cell] = 0;
        corner[cell] = 0;
      }
      continue;
    }
    values[cell] = digit;
    if (digit) {
      center[cell] = 0;
      corner[cell] = 0;
    }
  }
  const changedValues = values.some((value, cell) => value !== board.values[cell]);
  if (!changedValues && !targets.some(cell => center[cell] !== board.center[cell] || corner[cell] !== board.corner[cell])) return board;
  const revisedPlacement = targets.some(cell => board.values[cell] && board.values[cell] !== values[cell]);
  const removed = revisedPlacement ? CELLS.map(() => 0) : board.removed;
  return { values, center, corner, removed };
}

export function applyHint(board: BoardState, step: Step): BoardState {
  const result = applyStep(board.values, board.removed, step);
  const center = board.center.slice();
  const corner = board.corner.slice();
  for (const { cell } of step.placements) {
    center[cell] = 0;
    corner[cell] = 0;
  }
  for (const { cell, digit } of step.eliminations) {
    center[cell] &= ~bit(digit);
    corner[cell] &= ~bit(digit);
  }
  return { ...result, center, corner };
}

export function fillNotes(board: BoardState, variant?: Variant, visible?: Set<number>): BoardState {
  const generated = variant ? variantCandidates(board.values, variant, board.removed) : getCandidates(board.values, board.removed);
  if (visible) return board;
  const center = generated.map((mask, cell) => mask | board.center[cell]);
  return center.some((mask, cell) => mask !== board.center[cell]) ? { ...board, center } : board;
}

export function commit(history: History, board: BoardState): History {
  if (history.board === board) return history;
  return { past: [...history.past.slice(-199), history.board], board, future: [] };
}

export function undo({ past, board, future }: History): History {
  if (!past.length) return { past, board, future };
  return { past: past.slice(0, -1), board: past.at(-1)!, future: [board, ...future] };
}

export function redo({ past, board, future }: History): History {
  if (!future.length) return { past, board, future };
  return { past: [...past, board], board: future[0], future: future.slice(1) };
}

export const isComplete = (board: BoardState, variant?: Variant) => board.values.every(Boolean)
  && (variant ? variantConflicts(board.values, variant) : conflicts(board.values)).size === 0;
