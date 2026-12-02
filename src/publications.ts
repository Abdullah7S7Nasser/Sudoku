import original from './publications-v1.json';
import { column, row } from './grid';
import type { Difficulty } from './game';

const DAY = 86_400_000;
export const FIRST_DAY = '2026-01-01';
const first = Date.parse(FIRST_DAY);
const bands = ['Easy', 'Medium', 'Hard'] as const;

function symbolsFor(cycle: number) {
  const remaining = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const symbols = [];
  let code = cycle;
  while (remaining.length) {
    symbols.push(remaining.splice(code % remaining.length, 1)[0]);
    code = Math.floor(code / (remaining.length + 1));
  }
  return symbols;
}

export type CatalogRef = { kind: 'daily'; date: string } | { kind: 'collection'; id: string; puzzle: string };
export type PublishedPuzzle = { title: string; grid: string; difficulty: Exclude<Difficulty, 'Custom'>; ref: CatalogRef };

export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function dateNumber(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const time = Date.parse(date);
  return Number.isFinite(time) && utcDay(new Date(time)) === date ? time : NaN;
}

export function dailyPuzzle(date: string, today = utcDay()): PublishedPuzzle | undefined {
  const time = dateNumber(date);
  if (!Number.isFinite(time) || time < first || time > dateNumber(today)) return;
  const days = (time - first) / DAY;
  const difficulty = bands[days % bands.length];
  const turns = Math.floor(days / bands.length);
  const cycle = Math.floor(turns / original[difficulty].length);
  const grid = original[difficulty][turns % original[difficulty].length];
  const symbols = symbolsFor(cycle);
  // Published schedules use this fixed input and transform. A future content pack can start on a new date.
  const shifted = [...grid].map((_, index) => {
    const r = row(index);
    const c = column(index);
    const cell = cycle % 2 ? c * 9 + r : index;
    const digit = Number(grid[cell]);
    return digit ? String(symbols[digit - 1]) : '0';
  }).join('');
  return { grid: shifted, title: 'Daily Sudoku', difficulty, ref: { kind: 'daily', date } };
}

export function dailyArchive(month: string, today = utcDay()) {
  if (!/^\d{4}-\d{2}$/.test(month) || !Number.isFinite(dateNumber(month + '-01'))) return [];
  const start = Date.parse(month + '-01');
  const result: PublishedPuzzle[] = [];
  for (let offset = 0; offset < 31; offset++) {
    const date = utcDay(new Date(start + offset * DAY));
    if (!date.startsWith(month)) break;
    const puzzle = dailyPuzzle(date, today);
    if (puzzle) result.push(puzzle);
  }
  return result.reverse();
}

export function archiveMonths(today = utcDay()) {
  const values = [];
  const cursor = new Date(today.slice(0, 7) + '-01T00:00:00.000Z');
  while (utcDay(cursor).slice(0, 7) >= FIRST_DAY.slice(0, 7)) {
    values.push(utcDay(cursor).slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() - 1);
  }
  return values;
}

type Collection = { id: string; title: string; description: string; tone: 'mint' | 'blue' | 'amber' | 'plum'; puzzles: PublishedPuzzle[] };

function makeCollection(id: string, difficulty: Exclude<Difficulty, 'Custom'>, titles: string[], start: number) {
  return titles.map((title, index): PublishedPuzzle => ({
    title, difficulty, grid: original[difficulty][start + index],
    ref: { kind: 'collection', id, puzzle: String(index + 1) },
  }));
}

export const collections: Collection[] = [
  { id: 'morning-light', title: 'Morning Light', description: 'Ease into the grid with straightforward singles.', tone: 'mint',
    puzzles: makeCollection('morning-light', 'Easy', ['First Light', 'Open Window', 'Quiet Street', 'Garden Path', 'Sunroom', 'Blue Sky'], 4) },
  { id: 'pencil-and-paper', title: 'Pencil & Paper', description: 'Build the habit of checking candidates before placing a digit.', tone: 'blue',
    puzzles: makeCollection('pencil-and-paper', 'Medium', ['Margin Notes', 'Soft Lead', 'On the Line', 'Field Notes', 'Paper Trail', 'Clean Copy'], 4) },
  { id: 'after-hours', title: 'After Hours', description: 'Take your time with boxes, lines, and pairs that hide in plain sight.', tone: 'plum',
    puzzles: makeCollection('after-hours', 'Hard', ['Still Life', 'Late Train', 'Lamplight', 'Quiet Hour', 'Night Shift', 'Last Stop'], 4) },
  { id: 'slow-sunday', title: 'Slow Sunday', description: 'A short set of easy classics for a quiet break.', tone: 'amber',
    puzzles: makeCollection('slow-sunday', 'Easy', ['Coffee Break', 'Porch Swing', 'Past Noon', 'An Open Book', 'Sunday Walk', 'Home Again'], 16) },
];

export function getPublication(ref: CatalogRef): PublishedPuzzle | undefined {
  if (ref.kind === 'daily') return dailyPuzzle(ref.date);
  return collections.find(collection => collection.id === ref.id)?.puzzles.find(
    puzzle => puzzle.ref.kind === 'collection' && puzzle.ref.puzzle === ref.puzzle,
  );
}

export function publicationKey(ref: CatalogRef) {
  return ref.kind === 'daily' ? `daily:${ref.date}` : `collection:${ref.id}:${ref.puzzle}`;
}

export function publicationRoute(ref: CatalogRef) {
  return ref.kind === 'daily' ? { view: 'daily' as const, detail: ref.date }
    : { view: 'collections' as const, detail: `${ref.id}/${ref.puzzle}` };
}

export function formatDay(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00.000Z'));
}

export function formatMonth(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(value + '-01T00:00:00.000Z'));
}
