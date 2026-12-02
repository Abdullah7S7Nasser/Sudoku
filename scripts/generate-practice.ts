import { writeFileSync } from 'node:fs';
import catalog from '../src/catalog.json';
import { analyze, bit, box, CELLS, column, DIGITS, digits, exactSolve, getCandidates, logicSteps, parsePuzzle, PEERS, row, TECHNIQUES, UNITS,
  type Position, type Step, type Technique } from '../src/engine';

const ids = Object.keys(TECHNIQUES) as Technique[];
type Fixture = { id: string; puzzle: string; values: string; removed: [number, number][]; step: Step };
const fixtures = Object.fromEntries(ids.map(id => [id, [] as Fixture[]])) as Record<Technique, Fixture[]>;
let seed = 0x824737;
function shuffle<T>(input: readonly T[]) {
  const items = input.slice();
  for (let index = items.length - 1; index > 0; index--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const choice = seed % (index + 1);
    [items[choice], items[index]] = [items[index], items[choice]];
  }
  return items;
}

function capture(puzzle: string, solution: number[], position: Position, step: Step) {
  const bucket = fixtures[step.technique];
  if (bucket.length >= 3 || bucket.some(fixture => fixture.puzzle === puzzle)) return;
  if (step.placements.some(({ cell, digit }) => digit !== solution[cell])
    || step.eliminations.some(({ cell, digit }) => digit === solution[cell])) {
    throw new Error(`Unsound ${step.technique} on ${puzzle} at ${position.values.join('')}`);
  }
  bucket.push({
    id: `${step.technique}-${bucket.length + 1}`,
    puzzle,
    values: position.values.join(''),
    removed: position.removed.flatMap((mask, cell) => mask ? [[cell, mask] as [number, number]] : []),
    step,
  });
}

function scan(puzzle: string) {
  const values = parsePuzzle(puzzle);
  const exact = exactSolve(values);
  if (exact.status !== 'unique') return;
  const solution = exact.solution;
  const profile = { unique: true };
  const trace = analyze(values, [], profile);
  trace.steps.forEach((step, index) => capture(puzzle, solution, trace.frames[index], step));
  const positions = new Set([0, Math.max(0, trace.frames.length - 1), Math.floor(trace.frames.length * 0.45)]);
  const advanced = trace.steps.findIndex(step => TECHNIQUES[step.technique].rank >= 4);
  if (advanced >= 0) positions.add(advanced);
  for (const index of positions) {
    const position = trace.frames[index];
    if (position.values.filter(value => !value).length < 4) continue;
    const wanted = ids.filter(id => fixtures[id].length < 3 && !fixtures[id].some(fixture => fixture.puzzle === puzzle));
    if (!wanted.length) break;
    // Sample the position's alternate moves, including techniques the primary solve path bypasses.
    const remaining = new Set(wanted);
    for (const step of logicSteps(position.values, position.removed, { ...profile, techniques: wanted })) {
      if (!remaining.delete(step.technique)) continue;
      capture(puzzle, solution, position, step);
      if (!remaining.size) break;
    }
  }
}

// Type 5 positions are uncommon on the main solve path. Curate the four
// candidate lists of an original grid and verify that every removed mark
// disagrees with the independently verified unique solution.
function findRectangleExample(puzzle: string) {
  const values = parsePuzzle(puzzle);
  const exact = exactSolve(values);
  if (exact.status !== 'unique') return;
  const { solution } = exact;
  const candidates = getCandidates(values);
  for (const start of CELLS) {
    if (!candidates[start]) continue;
    for (const end of CELLS) {
      if (!candidates[end] || row(end) <= row(start) || column(end) <= column(start)) continue;
      const corners = [start, row(start) * 9 + column(end), row(end) * 9 + column(start), end];
      if (corners.some(cell => !candidates[cell]) || new Set(corners.map(box)).size !== 2) continue;
      for (const roofs of [[corners[0], corners[3]], [corners[1], corners[2]], ...corners.map(floor => corners.filter(cell => cell !== floor))]) {
        const floors = corners.filter(cell => !roofs.includes(cell));
        for (const a of DIGITS) for (const b of DIGITS.filter(value => value > a)) {
          const pair = bit(a) | bit(b);
          if (corners.some(cell => (candidates[cell] & pair) !== pair) || floors.some(cell => !(bit(solution[cell]) & pair))) continue;
          for (const extra of DIGITS.filter(value => !(bit(value) & pair))) {
            const roofsMask = pair | bit(extra);
            if (roofs.every(cell => solution[cell] !== extra)) continue;
            if (roofs.some(cell => !(candidates[cell] & bit(extra)) || !(bit(solution[cell]) & roofsMask))) continue;
            const target = PEERS[roofs[0]].find(cell => !corners.includes(cell) && roofs.every(roof => PEERS[roof].includes(cell)) && (candidates[cell] & bit(extra)));
            if (target === undefined) continue;
            const removed = CELLS.map(cell => floors.includes(cell) ? candidates[cell] & ~pair
              : roofs.includes(cell) ? candidates[cell] & ~roofsMask : 0);
            const step = logicSteps(values, removed, { unique: true, techniques: ['unique-rectangle-5'] }).next().value;
            if (step) {
              capture(puzzle, solution, { values, removed }, step);
              return;
            }
          }
        }
      }
    }
  }
}

function* choose<T>(items: T[], count: number, start = 0, picked: T[] = []): Generator<T[]> {
  if (picked.length === count) {
    yield picked;
    return;
  }
  for (let index = start; index <= items.length - count + picked.length; index++) {
    yield* choose(items, count, index + 1, [...picked, items[index]]);
  }
}

function findWingExample(puzzle: string, technique: '5-y-wing' | '6-y-wing' | '7-y-wing' | '8-y-wing') {
  const values = parsePuzzle(puzzle);
  const exact = exactSolve(values);
  if (exact.status !== 'unique') return;
  const { solution } = exact;
  const candidates = getCandidates(values);
  const size = Number(technique[0]);
  for (const unit of UNITS) {
    const eligible = unit.filter(cell => digits(candidates[cell]).length >= 2);
    for (const base of choose(eligible, size - 1)) {
      const placed = base.reduce((mask, cell) => mask | bit(solution[cell]), 0);
      for (const pivot of CELLS) {
        if (unit.includes(pivot) || !base.some(cell => PEERS[pivot].includes(cell)) || digits(candidates[pivot]).length < 2) continue;
        for (const z of digits(candidates[pivot])) {
          for (const y of digits(candidates[pivot] & ~bit(z))) {
            const pair = bit(z) | bit(y);
            const pool = pair | placed;
            if (!(pair & bit(solution[pivot])) || digits(pool).length !== size) continue;
            for (const target of PEERS[pivot]) {
              if (base.includes(target) || !(candidates[target] & bit(z)) || solution[target] === z) continue;
              const masks = base.map(cell => {
                const allowed = pool & (PEERS[pivot].includes(cell) ? pool : ~bit(y)) & (PEERS[target].includes(cell) ? pool : ~bit(z));
                return candidates[cell] & allowed;
              });
              if (base.some((cell, index) => digits(masks[index]).length < 2 || !(masks[index] & bit(solution[cell])))) continue;
              if (!base.some((cell, index) => !PEERS[pivot].includes(cell) && (masks[index] & bit(z)))) continue;
              const removed = CELLS.map(() => 0);
              base.forEach((cell, index) => { removed[cell] = candidates[cell] & ~masks[index]; });
              removed[pivot] = candidates[pivot] & ~pair;
              const step = logicSteps(values, removed, { unique: true, techniques: [technique] }).next().value;
              if (step) {
                capture(puzzle, solution, { values, removed }, step);
                return;
              }
            }
          }
        }
      }
    }
  }
}

for (const puzzle of [...catalog.Hard, ...catalog.Medium.slice(0, 12), ...catalog.Easy.slice(0, 9)]) scan(puzzle);
const groups = [0, 1, 2];
const order = () => shuffle(groups).flatMap(group => shuffle(groups).map(offset => group * 3 + offset));
for (let attempt = 0; attempt < 180 && ids.some(id => fixtures[id].length < 3); attempt++) {
  const symbols = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const columns = order();
  const solution = order().flatMap(row => columns.map(column => symbols[(row * 3 + Math.floor(row / 3) + column) % 9]));
  const values = solution.slice();
  for (const cell of shuffle(Array.from({ length: 81 }, (_, i) => i))) {
    values[cell] = 0;
    if (exactSolve(values).status !== 'unique') values[cell] = solution[cell];
  }
  scan(values.join(''));
  if (fixtures['unique-rectangle-5'].length < 3) findRectangleExample(values.join(''));
  for (const technique of ['5-y-wing', '6-y-wing', '7-y-wing', '8-y-wing'] as const) {
    if (fixtures[technique].length < 3 && !fixtures[technique].some(fixture => fixture.puzzle === values.join(''))) {
      findWingExample(values.join(''), technique);
    }
  }
}
for (const id of ids) console.log(`${id}: ${fixtures[id].length}`);
writeFileSync(new URL('../src/practice-fixtures.json', import.meta.url), JSON.stringify(fixtures));
