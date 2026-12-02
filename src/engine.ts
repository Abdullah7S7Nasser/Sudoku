import { CELLS, DIGITS, ROWS, COLUMNS, BOXES, UNITS, PEERS, FULL, bit, box, row, column, digits, cellName, conflicts, getCandidates } from './grid';
import { TECHNIQUES, type Technique, type Step, type Move, placement, elimination, unitName } from './techniques';
import { advancedSteps } from './advanced';

export * from './grid';
export { TECHNIQUES, type Technique, type Step, type Move } from './techniques';

export function parsePuzzle(input: string) {
  let grid = input.trim();
  if (/^https?:\/\//i.test(grid)) {
    const url = new URL(grid);
    const ownLink = url.searchParams.get('puzzle');
    if (ownLink) grid = ownLink;
    else if (url.hostname === 'sudoku.coach' && /^\/(?:[a-z-]+\/)?play\/[0-9.]{81}\/?$/i.test(url.pathname)) {
      grid = url.pathname.replace(/\/$/, '').split('/').at(-1)!;
    } else throw new Error('This link does not contain a supported classic puzzle.');
  }
  grid = grid.replace(/\s/g, '');
  if (!/^[0-9.]{81}$/.test(grid)) throw new Error('Enter exactly 81 digits or dots. Use a zero or dot for each empty cell.');
  const values = [...grid].map(character => character === '.' ? 0 : Number(character));
  if (conflicts(values).size) throw new Error('Some givens are repeated in a row, column, or box.');
  return values;
}

export type ExactResult =
  | { status: 'invalid' | 'none' | 'multiple' | 'limit' }
  | { status: 'unique'; solution: number[] };

export function exactSolve(values: number[], budget = 150_000, removed: number[] = []): ExactResult {
  if (conflicts(values).size) return { status: 'invalid' };
  const board = values.slice();
  const rows = Array<number>(9).fill(0);
  const columns = Array<number>(9).fill(0);
  const boxes = Array<number>(9).fill(0);
  for (const cell of CELLS) {
    if (!board[cell]) continue;
    const mask = bit(board[cell]);
    rows[row(cell)] |= mask;
    columns[column(cell)] |= mask;
    boxes[box(cell)] |= mask;
  }
  let remaining = budget;
  let count = 0;
  let solution: number[] = [];
  function visit() {
    if (count >= 2 || remaining <= 0) return;
    remaining--;
    let best = -1;
    let choices = 0;
    let fewest = 10;
    for (const cell of CELLS) {
      if (board[cell]) continue;
      const mask = FULL & ~(rows[row(cell)] | columns[column(cell)] | boxes[box(cell)] | (removed[cell] ?? 0));
      if (!mask) return;
      const size = digits(mask).length;
      if (size < fewest) {
        fewest = size;
        best = cell;
        choices = mask;
        if (size === 1) break;
      }
    }
    if (best < 0) {
      count++;
      if (count === 1) solution = board.slice();
      return;
    }
    const r = row(best);
    const c = column(best);
    const b = box(best);
    for (const digit of digits(choices)) {
      const mask = bit(digit);
      board[best] = digit;
      rows[r] |= mask;
      columns[c] |= mask;
      boxes[b] |= mask;
      visit();
      board[best] = 0;
      rows[r] ^= mask;
      columns[c] ^= mask;
      boxes[b] ^= mask;
      if (count >= 2 || remaining <= 0) break;
    }
  }
  visit();
  if (count >= 2) return { status: 'multiple' };
  if (remaining <= 0) return { status: 'limit' };
  if (!count) return { status: 'none' };
  return { status: 'unique', solution };
}

function* basicSteps(values: number[], candidates: number[]): Generator<Step> {
  for (const [index, cells] of UNITS.entries()) {
    const empty = cells.filter(cell => !values[cell]);
    if (empty.length === 1) {
      const cell = empty[0];
      const [digit] = digits(candidates[cell]);
      yield placement('full-house', cell, digit, cells, `${unitName(index)} is missing only ${digit}. Place it in ${cellName(cell)}.`);
    }
  }
  for (const [cells, offset, technique] of [[BOXES, 18, 'hidden-single-box'], [[...ROWS, ...COLUMNS], 0, 'hidden-single-line']] as const) {
    for (const [index, group] of cells.entries()) {
      for (const digit of DIGITS) {
        const options = group.filter(cell => candidates[cell] & bit(digit));
        if (options.length === 1) {
          const cell = options[0];
          const name = unitName(index + offset);
          const blockers = group.flatMap(other => PEERS[other].filter(peer => values[peer] === digit));
          yield placement(technique, cell, digit, [...new Set([...group, ...blockers])], `${cellName(cell)} is the only cell in ${name} that can contain ${digit}.`);
        }
      }
    }
  }
  for (const cell of CELLS) {
    const options = digits(candidates[cell]);
    if (options.length === 1) {
      yield placement('naked-single', cell, options[0], [cell, ...PEERS[cell].filter(peer => values[peer])],
        `${cellName(cell)} has only one candidate left. Place ${options[0]} there.`);
    }
  }
  for (const [source, cells] of UNITS.entries()) {
    for (const digit of DIGITS) {
      const options = cells.filter(cell => candidates[cell] & bit(digit));
      if (options.length < 2) continue;
      for (const [target, group] of UNITS.entries()) {
        if ((source >= 18) === (target >= 18) || !options.every(cell => group.includes(cell))) continue;
        const moves = group.filter(cell => !cells.includes(cell) && (candidates[cell] & bit(digit))).map(cell => ({ cell, digit }));
        if (moves.length) yield elimination('locked-candidates', moves, options,
          `In ${unitName(source)}, every possible ${digit} is also in ${unitName(target)}. Remove ${digit} from the other cells in ${unitName(target)}.`);
      }
    }
  }
  for (const [index, cells] of UNITS.entries()) {
    for (const first of cells) {
      const pair = digits(candidates[first]);
      if (pair.length !== 2) continue;
      const matches = cells.filter(cell => candidates[cell] === candidates[first]);
      if (matches.length !== 2 || matches[0] !== first) continue;
      const moves = cells.filter(cell => !matches.includes(cell)).flatMap(cell => pair.filter(digit => candidates[cell] & bit(digit)).map(digit => ({ cell, digit })));
      if (moves.length) yield elimination('naked-pair', moves, matches,
        `${matches.map(cellName).join(' and ')} reserve ${pair.join(' and ')} in ${unitName(index)}. Remove those digits from the other cells in that unit.`);
    }
  }
  for (const [index, cells] of UNITS.entries()) {
    for (const first of DIGITS) {
      const positions = cells.filter(cell => candidates[cell] & bit(first));
      if (positions.length !== 2) continue;
      for (const second of DIGITS) {
        if (second <= first) continue;
        const other = cells.filter(cell => candidates[cell] & bit(second));
        if (other.length !== 2 || !other.every(cell => positions.includes(cell))) continue;
        const pair = bit(first) | bit(second);
        const moves = positions.flatMap(cell => digits(candidates[cell] & ~pair).map(digit => ({ cell, digit })));
        if (moves.length) yield elimination('hidden-pair', moves, positions,
          `${first} and ${second} can only go in ${positions.map(cellName).join(' and ')} in ${unitName(index)}. Remove the other candidates from those two cells.`);
      }
    }
  }
}

export type SolveOptions = { techniques?: Technique[]; unique?: boolean; advanced?: boolean };
export const RATING_PROFILE = 'Studio Classic 2';

export function* logicSteps(values: number[], removed: number[] = [], options: SolveOptions = {}): Generator<Step> {
  const candidates = getCandidates(values, removed);
  if (conflicts(values).size || CELLS.some(cell => !values[cell] && !candidates[cell])) return;
  if (UNITS.some(unit => (unit.reduce((mask, cell) => mask | (values[cell] ? bit(values[cell]) : candidates[cell]), 0)) !== FULL)) return;
  const enabled = new Set(options.techniques ?? (Object.keys(TECHNIQUES) as Technique[]));
  for (const step of basicSteps(values, candidates)) if (enabled.has(step.technique)) yield step;
  if (options.advanced !== false) yield* advancedSteps(values, candidates, enabled, options.unique === true);
}

export function nextStep(values: number[], removed: number[] = [], options: SolveOptions = {}): Step | undefined {
  return logicSteps(values, removed, options).next().value;
}

export function availableMoves(values: number[], removed: number[] = [], options: SolveOptions = {}) {
  const results: Step[] = [];
  const seen = new Set<string>();
  for (const step of logicSteps(values, removed, options)) {
    const key = JSON.stringify([step.technique, step.placements, step.eliminations]);
    if (seen.has(key)) continue;
    results.push(step);
    seen.add(key);
    if (results.length === 120) return { moves: results, truncated: true };
  }
  return { moves: results, truncated: false };
}

export function applyStep(values: number[], removed: number[], step: Step) {
  const nextValues = values.slice();
  const nextRemoved = CELLS.map(cell => removed[cell] ?? 0);
  for (const { cell, digit } of step.placements) nextValues[cell] = digit;
  for (const { cell, digit } of step.eliminations) nextRemoved[cell] |= bit(digit);
  return { values: nextValues, removed: nextRemoved };
}

export type Position = ReturnType<typeof applyStep>;

export function analyze(values: number[], removed: number[] = [], options: SolveOptions = {}) {
  let position: Position = { values, removed };
  const frames = [position];
  const steps: Step[] = [];
  let rank = 0;
  while (position.values.some(value => !value) && steps.length < 810) {
    const step = nextStep(position.values, position.removed, options);
    if (!step) break;
    rank = Math.max(rank, TECHNIQUES[step.technique].rank);
    position = applyStep(position.values, position.removed, step);
    steps.push(step);
    frames.push(position);
  }
  const solved = position.values.every(Boolean) && !conflicts(position.values).size;
  const difficulty = solved ? (['Easy', 'Easy', 'Medium', 'Hard', 'Challenging', 'Expert', 'Master', 'Extreme'] as const)[rank] : null;
  const work = steps.reduce((total, step) => total + TECHNIQUES[step.technique].rank ** 2, 0);
  return { frames, steps, solved, difficulty, peak: rank, work, profile: RATING_PROFILE };
}
