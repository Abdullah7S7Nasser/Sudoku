import { parsePuzzle } from './engine';
import { readVariant, variantConflicts, type StudioPuzzle } from './variants';

const version = 'sudoku-studio-puzzle';
const limit = 65_000;

function metadata(input: unknown) {
  return typeof input === 'string' ? input.trim().slice(0, 80) || undefined : undefined;
}

export function readStudioPuzzle(data: unknown): StudioPuzzle {
  if (!data || typeof data !== 'object') throw new Error('This file does not contain a Sudoku puzzle.');
  const { givens, title, setter, variant: raw } = data as StudioPuzzle;
  if (!Array.isArray(givens) || givens.length !== 81 || !givens.every(value => Number.isInteger(value) && value >= 0 && value <= 9)) {
    throw new Error('Puzzle data needs 81 digits; use zero for blanks.');
  }
  const variant = raw ? readVariant(raw) : undefined;
  if (variant) {
    if (variantConflicts(givens, variant).size) throw new Error('Some givens conflict with the puzzle rules.');
  } else parsePuzzle(givens.join(''));
  return { givens: givens.slice(), title: metadata(title), setter: metadata(setter), variant };
}

export function puzzleFile(puzzle: StudioPuzzle) {
  const { givens, title, setter, variant } = puzzle;
  return { format: version, version: 1, puzzle: { givens, title, setter, variant } };
}

function decode(text: string) {
  if (text.length > limit || !/^[A-Za-z0-9_-]+$/.test(text)) throw new Error('This Studio puzzle link is invalid or too long.');
  let json: string;
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('This Studio puzzle link is invalid.');
  }
  return parsePuzzleInput(json);
}

export function parsePuzzleInput(input: string): StudioPuzzle {
  const text = input.trim();
  if (text.length > limit) throw new Error('This puzzle input is too large.');
  if (text.startsWith('{')) {
    const data = JSON.parse(text);
    if (data?.format !== version || data.version !== 1) throw new Error('Choose a supported Sudoku Studio puzzle file.');
    return readStudioPuzzle(data.puzzle);
  }
  if (/^https?:\/\//i.test(text)) {
    const url = new URL(text);
    const encoded = url.searchParams.get('studio');
    if (encoded) return decode(encoded);
    if (/\/SCv\d+_/i.test(url.pathname)) throw new Error('This link uses the Sudoku Coach SCv format. Paste a classic 81-character grid or a Studio puzzle file.');
  }
  if (/^SCv\d+_/i.test(text)) throw new Error('This uses the Sudoku Coach SCv format. Paste a classic 81-character grid or a Studio puzzle file.');
  return { givens: parsePuzzle(text) };
}

export function nativeLink(puzzle: StudioPuzzle, origin: string) {
  const url = new URL(origin);
  url.hash = '';
  url.search = '';
  const data = new TextEncoder().encode(JSON.stringify(puzzleFile(puzzle)));
  const encoded = btoa(Array.from(data, value => String.fromCharCode(value)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  if (encoded.length > limit) throw new Error('This puzzle is too large to share as a link. Export it as a file.');
  url.searchParams.set('studio', encoded);
  return url.href;
}
