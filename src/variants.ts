import { CELLS, DIGITS, ROWS, COLUMNS, BOXES, FULL, bit, digits, row, column, cellName } from './grid';
import type { ExactResult } from './engine';

export const ruleLabels = {
  diagonal: 'Diagonal', windoku: 'Windoku', entropy: 'Entropy', consecutive: 'Consecutive (white dot)',
  difference: 'Difference', ratio: 'Ratio (black dot)', sum: 'XV sum', less: 'Inequality',
  odd: 'Odd', even: 'Even', thermo: 'Thermometer', renban: 'Renban', cage: 'Killer cage', sandwich: 'Sandwich clue',
} as const;
export type RuleKind = keyof typeof ruleLabels;
export type Rule = { kind: RuleKind; cells: number[]; value?: number };
export type Variant = { base: 'classic' | 'latin' | 'jigsaw'; regions?: number[]; rules: Rule[]; fog?: number[] };
export type StudioPuzzle = { givens: number[]; title?: string; setter?: string; variant?: Variant };
export const classicVariant: Variant = { base: 'classic', rules: [] };
export const windows = [1, 5].flatMap(r => [1, 5].map(c => CELLS.filter(cell => row(cell) >= r && row(cell) < r + 3 && column(cell) >= c && column(cell) < c + 3)));
export const diagonals = [CELLS.filter(cell => row(cell) === column(cell)), CELLS.filter(cell => row(cell) + column(cell) === 8)];
const entropySquares = CELLS.filter(cell => row(cell) < 8 && column(cell) < 8).map(cell => [cell, cell + 1, cell + 9, cell + 10]);

const pairs = ['consecutive', 'difference', 'ratio', 'sum', 'less'];
export const adjacent = (a: number, b: number) => Math.abs(row(a) - row(b)) + Math.abs(column(a) - column(b)) === 1;
const validCell = (cell: unknown): cell is number => typeof cell === 'number' && Number.isInteger(cell) && cell >= 0 && cell < 81;
const diagonalNeighbor = (a: number, b: number) => a !== b && Math.max(Math.abs(row(a) - row(b)), Math.abs(column(a) - column(b))) === 1;

function cellList(data: unknown, count: number, maximum = count): number[] {
  if (!Array.isArray(data) || data.length < count || data.length > maximum || !data.every(validCell) || new Set(data).size !== data.length) {
    throw new Error(count === maximum ? `Select exactly ${count} distinct cells.` : `Select ${count} to ${maximum} distinct cells.`);
  }
  return data.slice();
}

export function readRule(input: unknown): Rule {
  if (!input || typeof input !== 'object') throw new Error('Invalid puzzle rule.');
  const { kind, cells: positions, value } = input as Rule;
  if (!Object.hasOwn(ruleLabels, kind)) throw new Error('This file contains an unsupported rule.');
  let cells: number[] = [];
  if (pairs.includes(kind)) {
    cells = cellList(positions, 2);
    if (!adjacent(cells[0], cells[1])) throw new Error('Select two orthogonally adjacent cells for this clue.');
  } else if (kind === 'odd' || kind === 'even') cells = cellList(positions, 1);
  else if (kind === 'cage' || kind === 'thermo' || kind === 'renban') {
    cells = cellList(positions, kind === 'cage' ? 1 : 2, 9);
    if (kind === 'cage') {
      const reached = [cells[0]];
      for (const cell of reached) for (const next of cells) if (adjacent(cell, next) && !reached.includes(next)) reached.push(next);
      if (reached.length !== cells.length) throw new Error('A cage must be connected.');
    } else if (!cells.slice(1).every((cell, index) => diagonalNeighbor(cell, cells[index]))) {
      throw new Error('Select a continuous path in order.');
    }
  } else if (kind === 'sandwich') {
    cells = cellList(positions, 9);
    const unit = [...ROWS, ...COLUMNS].find(line => line.every(cell => cells.includes(cell)));
    if (!unit) throw new Error('A sandwich clue needs a full row or column.');
    cells = unit.slice();
  }
  if (kind === 'diagonal') {
    if (value !== 1 && value !== 2 && value !== 3) throw new Error('Choose one or both diagonals.');
    return { kind, cells, value };
  }
  const bounds = { difference: [1, 8], ratio: [2, 9], sum: [3, 17], cage: [1, 45], sandwich: [0, 35] };
  if (Object.hasOwn(bounds, kind)) {
    const [minimum, maximum] = bounds[kind as keyof typeof bounds];
    if (value === undefined || !Number.isInteger(value) || value < minimum || value > maximum) throw new Error(`Enter a number from ${minimum} to ${maximum}.`);
    return { kind, cells, value };
  }
  return { kind, cells };
}

export function readVariant(data: unknown): Variant {
  if (!data || typeof data !== 'object') throw new Error('Invalid rule set.');
  const { base, regions, rules, fog } = data as Variant;
  if (!['classic', 'latin', 'jigsaw'].includes(base) || !Array.isArray(rules) || rules.length > 180) throw new Error('Invalid or oversized rule set.');
  if (base === 'jigsaw') {
    if (!Array.isArray(regions) || regions.length !== 81 || !regions.every(value => Number.isInteger(value) && value >= 0 && value < 9)) {
      throw new Error('Give all 81 cells a region number from 1 to 9.');
    }
    for (const digit of DIGITS) {
      const cells = CELLS.filter(cell => regions[cell] === digit - 1);
      if (cells.length !== 9) throw new Error('Each Jigsaw region must contain exactly nine cells.');
      const reached = [cells[0]];
      for (const cell of reached) for (const other of cells) if (adjacent(cell, other) && !reached.includes(other)) reached.push(other);
      if (reached.length !== 9) throw new Error('Each Jigsaw region must be connected.');
    }
  }
  return { base, ...(base === 'jigsaw' ? { regions: regions!.slice() } : {}), rules: rules.map(readRule), ...(fog ? { fog: cellList(fog, 1, 81) } : {}) };
}

function validLocal(rule: Rule, board: number[]): boolean {
  const list = rule.cells.map(cell => board[cell]);
  const assigned = list.filter(Boolean);
  const [a, b] = list;
  const target = rule.value ?? 0;
  switch (rule.kind) {
    case 'odd': return !a || a % 2 === 1;
    case 'even': return !a || a % 2 === 0;
    case 'less': return ((!a || a < 9) && (!b || b > 1)) && (!a || !b || a < b);
    case 'sum': return (!a || DIGITS.includes((target - a) as typeof DIGITS[number])) && (!b || DIGITS.includes((target - b) as typeof DIGITS[number])) && (!a || !b || a + b === target);
    case 'consecutive': return !a || !b || Math.abs(a - b) === 1;
    case 'difference': return !a || !b || Math.abs(a - b) === target;
    case 'ratio':
      return (!a || a * target <= 9 || a % target === 0) && (!b || b * target <= 9 || b % target === 0) && (!a || !b || Math.max(a, b) === Math.min(a, b) * target);
    case 'thermo':
      return list.every((value, index) => !value || (value >= index + 1 && value <= 10 - list.length + index
        && list.slice(index + 1).every((next, offset) => !next || next - value >= offset + 1)));
    case 'renban':
      return assigned.length < 2 || (new Set(assigned).size === assigned.length && Math.max(...assigned) - Math.min(...assigned) < list.length);
    case 'cage': {
      if (new Set(assigned).size !== assigned.length) return false;
      const blanks = list.length - assigned.length;
      const total = assigned.reduce((sum, digit) => sum + digit, 0);
      const free = DIGITS.filter(digit => !assigned.includes(digit));
      return total + free.slice(0, blanks).reduce((sum, digit) => sum + digit, 0) <= target
        && total + (blanks ? free.slice(-blanks).reduce((sum, digit) => sum + digit, 0) : 0) >= target;
    }
    case 'sandwich': {
      const one = list.indexOf(1);
      const nine = list.indexOf(9);
      if (one < 0 || nine < 0) return true;
      const inner = list.slice(Math.min(one, nine) + 1, Math.max(one, nine));
      const sum = inner.reduce((total, digit) => total + digit, 0);
      const gaps = inner.filter(digit => !digit).length;
      return gaps ? sum + gaps * 2 <= target && sum + gaps * 8 >= target : sum === target;
    }
    case 'entropy':
      return new Set(assigned.map(value => Math.floor((value - 1) / 3))).size + list.length - assigned.length >= 3;
    default: return true;
  }
}

export function compile(variant: Variant) {
  const units = [...ROWS, ...COLUMNS];
  if (variant.base === 'classic') units.push(...BOXES);
  if (variant.base === 'jigsaw') units.push(...DIGITS.map(digit => CELLS.filter(cell => variant.regions![cell] === digit - 1)));
  const rules: Rule[] = [];
  for (const rule of variant.rules) {
    if (rule.kind === 'windoku') units.push(...windows);
    else if (rule.kind === 'diagonal') diagonals.forEach((unit, index) => { if ((rule.value ?? 3) & (1 << index)) units.push(unit); });
    else if (rule.kind === 'entropy') rules.push(...entropySquares.map(cells => ({ kind: 'entropy' as const, cells })));
    else rules.push(rule);
  }
  const unitFor = CELLS.map(cell => units.flatMap((unit, index) => unit.includes(cell) ? [index] : []));
  const rulesFor = CELLS.map(cell => rules.filter(rule => rule.cells.includes(cell)));
  return { units, unitFor, rules, rulesFor };
}

export function variantConflicts(board: number[], variant: Variant) {
  const { units, rules } = compile(variant);
  const found = new Set<number>();
  for (const unit of units) for (const cell of unit) {
    if (board[cell] && unit.some(other => cell !== other && board[cell] === board[other])) found.add(cell);
  }
  for (const rule of rules) if (!validLocal(rule, board)) for (const cell of rule.cells) if (board[cell]) found.add(cell);
  return found;
}

export function variantCandidates(values: number[], variant: Variant, removed: number[] = []) {
  const { units, unitFor, rulesFor } = compile(variant);
  const board = values.slice();
  return CELLS.map(cell => {
    if (board[cell]) return 0;
    let mask = 0;
    for (const digit of DIGITS) {
      if ((removed[cell] ?? 0) & bit(digit)) continue;
      if (unitFor[cell].some(index => units[index].some(peer => board[peer] === digit))) continue;
      board[cell] = digit;
      if (rulesFor[cell].every(rule => validLocal(rule, board))) mask |= bit(digit);
      board[cell] = 0;
    }
    return mask;
  });
}

export function solveVariant(values: number[], variant: Variant, budget = 100_000, removed: number[] = [], seed?: number, firstOnly = false): ExactResult {
  if (variantConflicts(values, variant).size) return { status: 'invalid' };
  const { units, unitFor, rulesFor } = compile(variant);
  const board = values.slice();
  const used = units.map(unit => unit.reduce((mask, cell) => mask | (board[cell] ? bit(board[cell]) : 0), 0));
  const order = CELLS.slice();
  let random = seed ?? 0;
  function shuffle<T>(array: T[]) {
    if (seed === undefined) return array;
    for (let index = array.length - 1; index > 0; index--) {
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      const target = random % (index + 1);
      [array[index], array[target]] = [array[target], array[index]];
    }
    return array;
  }
  shuffle(order);
  let solution: number[] | undefined;
  let count = 0;
  let interrupted = false;
  function visit() {
    if (count >= (firstOnly ? 1 : 2) || interrupted) return;
    if (budget-- <= 0) { interrupted = true; return; }
    let best = -1;
    let choices: number[] = [];
    for (const cell of order) {
      if (board[cell]) continue;
      const available = unitFor[cell].reduce((mask, index) => mask & ~used[index], FULL & ~(removed[cell] ?? 0));
      const options = digits(available).filter(digit => {
        board[cell] = digit;
        const valid = rulesFor[cell].every(rule => validLocal(rule, board));
        board[cell] = 0;
        return valid;
      });
      if (!options.length) return;
      if (best < 0 || options.length < choices.length) {
        best = cell;
        choices = options;
        if (choices.length === 1) break;
      }
    }
    if (best < 0) {
      count++;
      solution ??= board.slice();
      return;
    }
    for (const digit of shuffle(choices)) {
      board[best] = digit;
      for (const index of unitFor[best]) used[index] |= bit(digit);
      visit();
      for (const index of unitFor[best]) used[index] &= ~bit(digit);
      board[best] = 0;
      if (count >= (firstOnly ? 1 : 2) || interrupted) break;
    }
  }
  visit();
  if (count > 1) return { status: 'multiple' };
  if (interrupted) return { status: 'limit' };
  return solution ? { status: 'unique', solution } : { status: 'none' };
}

export function ruleText(rule: Rule) {
  switch (rule.kind) {
    case 'diagonal': return 'The marked diagonals use each digit once.';
    case 'windoku': return 'Each shaded window uses all digits once.';
    case 'entropy': return 'Each 2×2 square contains at least one low (1–3), middle (4–6), and high (7–9) digit.';
    case 'cage': return `The outlined cage totals ${rule.value} and its digits are distinct.`;
    case 'thermo': return 'Digits increase from the bulb along each thermometer.';
    case 'renban': return 'Digits on a renban line are consecutive in any order, with no repeats.';
    case 'sandwich': return `Digits between 1 and 9 in the marked line total ${rule.value}.`;
    case 'less': return `${cellName(rule.cells[0])} is smaller than ${cellName(rule.cells[1])}.`;
    case 'odd': case 'even': return `${cellName(rule.cells[0])} contains an ${rule.kind} digit.`;
    case 'consecutive': return 'Digits on either side of a white dot differ by one. Unmarked pairs have no added rule.';
    case 'sum': return `The marked pair totals ${rule.value}.`;
    case 'ratio': return `The larger marked digit is ${rule.value} times the smaller.`;
    case 'difference': return `The marked digits differ by ${rule.value}.`;
  }
}

export function visibleCells(variant: Variant | undefined, entries: number[], solution?: number[], givens?: number[]) {
  if (!variant?.fog || !solution) return undefined;
  const visible = new Set(variant.fog);
  // Reveal around correct player entries that have themselves been reached.
  for (const cell of visible) {
    if (givens?.[cell] || entries[cell] !== solution[cell]) continue;
    for (const next of CELLS) if (diagonalNeighbor(cell, next)) visible.add(next);
  }
  return visible;
}
