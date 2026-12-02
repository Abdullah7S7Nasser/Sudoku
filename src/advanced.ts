import { bit, box, BOXES, CELLS, COLUMNS, column, DIGITS, digits, FULL, PEERS, row, ROWS, UNITS, cellName } from './grid';
import { elimination, placement, unitName, type Move, type Step, type Technique } from './techniques';

type Context = { values: number[]; candidates: number[]; enabled: Set<Technique>; unique: boolean };
const sees = (a: number, b: number) => PEERS[a].includes(b);
const has = (candidates: number[], cell: number, digit: number) => Boolean(candidates[cell] & bit(digit));
const names = (cells: number[]) => cells.map(cellName).join(', ');

function* choose<T>(items: readonly T[], size: number, start = 0, selected: T[] = []): Generator<T[]> {
  if (selected.length === size) {
    yield selected;
    return;
  }
  for (let index = start; index <= items.length - size + selected.length; index++) {
    yield* choose(items, size, index + 1, [...selected, items[index]]);
  }
}

function* subsets({ candidates, enabled }: Context): Generator<Step> {
  for (const size of [3, 4]) {
    const naked = size === 3 ? 'naked-triple' : 'naked-quad';
    const hidden = size === 3 ? 'hidden-triple' : 'hidden-quad';
    if (!enabled.has(naked) && !enabled.has(hidden)) continue;
    for (const [index, unit] of UNITS.entries()) {
      if (enabled.has(naked)) {
        const eligible = unit.filter(cell => candidates[cell] && digits(candidates[cell]).length <= size);
        for (const cells of choose(eligible, size)) {
          const mask = cells.reduce((set, cell) => set | candidates[cell], 0);
          if (digits(mask).length !== size) continue;
          const moves = unit.filter(cell => !cells.includes(cell)).flatMap(cell => digits(candidates[cell] & mask).map(digit => ({ cell, digit })));
          if (moves.length) yield elimination(naked, moves, cells, `${names(cells)} reserve ${digits(mask).join(', ')} in ${unitName(index)}. Remove those digits from the other cells in that unit.`);
        }
      }
      if (enabled.has(hidden)) {
        const positions = DIGITS.map(digit => unit.filter(cell => has(candidates, cell, digit)));
        const eligible = DIGITS.filter(digit => positions[digit - 1].length && positions[digit - 1].length <= size);
        for (const selected of choose(eligible, size)) {
          const cells = [...new Set(selected.flatMap(digit => positions[digit - 1]))];
          if (cells.length !== size) continue;
          const mask = selected.reduce((set, digit) => set | bit(digit), 0);
          const moves = cells.flatMap(cell => digits(candidates[cell] & ~mask).map(digit => ({ cell, digit })));
          if (moves.length) yield elimination(hidden, moves, cells, `Only ${names(cells)} can hold ${selected.join(', ')} in ${unitName(index)}. Remove the other digits from those cells.`);
        }
      }
    }
  }
}

function* fish({ candidates, enabled }: Context): Generator<Step> {
  const regular = ['x-wing', 'swordfish', 'jellyfish'] as const;
  const finned = ['finned-x-wing', 'finned-swordfish', 'finned-jellyfish'] as const;
  for (const size of [2, 3, 4]) {
    const plain = regular[size - 2];
    const finnedType = finned[size - 2];
    if (!enabled.has(plain) && !enabled.has(finnedType)) continue;
    for (const [base, getBase, getCross] of [[ROWS, row, column], [COLUMNS, column, row]] as const) {
      for (const digit of DIGITS) {
        const positions = base.map(unit => unit.filter(cell => has(candidates, cell, digit)));
        const eligible = CELLS.slice(0, 9).filter(index => positions[index].length >= 2 && positions[index].length <= size + 3);
        for (const lines of choose(eligible, size)) {
          const evidence = lines.flatMap(index => positions[index]);
          const covers = [...new Set(evidence.map(getCross))];
          if (covers.length < size || covers.length > size + 3) continue;
          if (covers.length === size && enabled.has(plain)) {
            const moves = CELLS.filter(cell => has(candidates, cell, digit) && covers.includes(getCross(cell)) && !lines.includes(getBase(cell))).map(cell => ({ cell, digit }));
            if (moves.length) yield elimination(plain, moves, evidence, `The ${size} highlighted parallel lines need ${digit} in the same ${size} crossing lines. Those spots use up ${digit} in each crossing line.`);
            continue;
          }
          if (covers.length === size || !enabled.has(finnedType)) continue;
          for (const cover of choose(covers, size)) {
            const fins = evidence.filter(cell => !cover.includes(getCross(cell)));
            if (!fins.every(cell => getBase(cell) === getBase(fins[0]) && box(cell) === box(fins[0]))) continue;
            if (lines.some(line => !positions[line].some(cell => cover.includes(getCross(cell))))) continue;
            const moves = BOXES[box(fins[0])].filter(cell => has(candidates, cell, digit) && cover.includes(getCross(cell))
              && !lines.includes(getBase(cell)) && fins.every(fin => sees(cell, fin))).map(cell => ({ cell, digit }));
            if (!moves.length) continue;
            const sashimi = lines.some(line => positions[line].filter(cell => cover.includes(getCross(cell))).length === 1);
            yield elimination(finnedType, moves, evidence, `If the fin at ${names(fins)} is false, the highlighted lines form a ${sashimi ? 'sashimi' : 'regular'} fish. If a fin is true, it sees every target. Both cases eliminate ${digit} from the marked cells.`);
          }
        }
      }
    }
  }
}

type CellLink = { a: number; b: number; unit: number };
function strongLinks(candidates: number[], digit: number): CellLink[] {
  return UNITS.flatMap((unit, index) => {
    const cells = unit.filter(cell => has(candidates, cell, digit));
    return cells.length === 2 ? [{ a: cells[0], b: cells[1], unit: index }] : [];
  });
}

function* shortChains({ candidates, enabled }: Context): Generator<Step> {
  if (!['skyscraper', 'two-string-kite', 'crane', 'w-wing'].some(id => enabled.has(id as Technique))) return;
  const bivalue = CELLS.filter(cell => digits(candidates[cell]).length === 2);
  for (const digit of DIGITS) {
    const links = strongLinks(candidates, digit);
    for (const [first, second] of choose(links, 2)) {
      if (first.unit >= 18 && second.unit >= 18) continue;
      if (new Set([first.a, first.b, second.a, second.b]).size !== 4) continue;
      for (const a of [first.a, first.b]) {
        for (const b of [second.a, second.b]) {
          if (!sees(a, b)) continue;
          const x = a === first.a ? first.b : first.a;
          const y = b === second.a ? second.b : second.a;
          const sameAxis = (first.unit < 9) === (second.unit < 9);
          let technique: Technique;
          if (first.unit >= 18 || second.unit >= 18) technique = 'crane';
          else if (sameAxis && (row(a) === row(b) || column(a) === column(b))) technique = 'skyscraper';
          else if (!sameAxis && box(a) === box(b)) technique = 'two-string-kite';
          else continue;
          if (!enabled.has(technique)) continue;
          const evidence = [x, a, b, y];
          const moves = CELLS.filter(cell => has(candidates, cell, digit) && !evidence.includes(cell) && sees(cell, x) && sees(cell, y)).map(cell => ({ cell, digit }));
          if (!moves.length) continue;
          const step = elimination(technique, moves, evidence, `The inner candidates at ${cellName(a)} and ${cellName(b)} cannot both be ${digit}. One of the outer cells, ${cellName(x)} or ${cellName(y)}, must be ${digit}.`);
          step.links = evidence.slice(1).map((cell, index) => ({ from: { cell: evidence[index], digit }, to: { cell, digit }, strong: index !== 1 }));
          yield step;
        }
      }
    }
    if (!enabled.has('w-wing')) continue;
    for (const [first, second] of choose(bivalue.filter(cell => has(candidates, cell, digit)), 2)) {
      if (sees(first, second) || candidates[first] !== candidates[second]) continue;
      const other = digits(candidates[first] & ~bit(digit))[0];
      for (const { a, b } of links) {
        if ([a, b].includes(first) || [a, b].includes(second)) continue;
        if (!(sees(first, a) && sees(second, b)) && !(sees(first, b) && sees(second, a))) continue;
        const moves = PEERS[first].filter(cell => sees(cell, second) && has(candidates, cell, other)).map(cell => ({ cell, digit: other }));
        if (moves.length) yield elimination('w-wing', moves, [first, second, a, b], `The strong link on ${digit} at ${names([a, b])} blocks it in at least one of ${names([first, second])}. One of those two cells must therefore contain ${other}.`);
      }
    }
  }
}

function* wings({ candidates, enabled }: Context): Generator<Step> {
  if (!enabled.has('y-wing') && !enabled.has('xyz-wing') && !enabled.has('wxyz-wing')) return;
  for (const pivot of CELLS) {
    const count = digits(candidates[pivot]).length;
    if (count !== 2 && count !== 3) continue;
    const technique = count === 2 ? 'y-wing' : 'xyz-wing';
    if (!enabled.has(technique)) continue;
    const pincers = PEERS[pivot].filter(cell => digits(candidates[cell]).length === 2);
    for (const [a, b] of choose(pincers, 2)) {
      const common = candidates[a] & candidates[b];
      if (digits(common).length !== 1) continue;
      if (count === 2 && (common & candidates[pivot] || ((candidates[a] | candidates[b]) & ~common) !== candidates[pivot])) continue;
      if (count === 3 && ((candidates[a] | candidates[b]) !== candidates[pivot])) continue;
      const digit = digits(common)[0];
      const moves = PEERS[a].filter(cell => cell !== pivot && sees(cell, b) && (count === 2 || sees(cell, pivot)) && has(candidates, cell, digit)).map(cell => ({ cell, digit }));
      if (moves.length) yield elimination(technique, moves, [pivot, a, b], `With ${cellName(pivot)} as the pivot, at least one of the marked ${digit} candidates must be true. Remove ${digit} from cells that see all those candidates.`);
    }
  }
  if (!enabled.has('wxyz-wing')) return;
  const eligible = CELLS.filter(cell => {
    const size = digits(candidates[cell]).length;
    return size >= 2 && size <= 4;
  });
  for (const pivot of eligible) {
    const nearby = PEERS[pivot].filter(cell => cell > pivot && eligible.includes(cell));
    for (const rest of choose(nearby, 3)) {
      const cells = [pivot, ...rest];
      const pool = digits(cells.reduce((mask, cell) => mask | candidates[cell], 0));
      if (pool.length !== 4 || cells.every(cell => digits(candidates[cell]).length === 2)) continue;
      const repeatable = pool.filter(digit => {
        const locations = cells.filter(cell => has(candidates, cell, digit));
        return locations.some((a, index) => locations.slice(index + 1).some(b => !sees(a, b)));
      });
      if (repeatable.length !== 1) continue;
      const [digit] = repeatable;
      const locations = cells.filter(cell => has(candidates, cell, digit));
      const moves = PEERS[locations[0]].filter(cell => !cells.includes(cell) && has(candidates, cell, digit) && locations.every(location => sees(location, cell))).map(cell => ({ cell, digit }));
      if (moves.length) yield elimination('wxyz-wing', moves, cells, `Four cells share four digits. Only ${digit} can occur twice. Without ${digit} there would be only three placements for four cells, so at least one of its marked candidates must be true.`);
    }
  }
}

function* uniqueness({ candidates, enabled, unique }: Context): Generator<Step> {
  if (!unique) return;
  if (enabled.has('bug-plus-one')) {
    const open = CELLS.filter(cell => candidates[cell]);
    const exceptional = open.filter(cell => digits(candidates[cell]).length !== 2);
    if (exceptional.length === 1 && digits(candidates[exceptional[0]]).length === 3) {
      const [target] = exceptional;
      for (const digit of digits(candidates[target])) {
        const valid = UNITS.every(unit => DIGITS.every(value => {
          const count = unit.filter(cell => has(candidates, cell, value)).length;
          return count === 0 || count === (unit.includes(target) && value === digit ? 3 : 2);
        }));
        if (valid) yield placement('bug-plus-one', target, digit, [target, ...PEERS[target].filter(cell => has(candidates, cell, digit))], `Without ${digit} at ${cellName(target)}, the remaining candidate pairs admit a second solution. The puzzle has a verified unique solution, so ${digit} belongs there.`);
      }
    }
  }
  if (!['unique-rectangle-1', 'unique-rectangle-2', 'unique-rectangle-3', 'unique-rectangle-4', 'unique-rectangle-5'].some(id => enabled.has(id as Technique))) return;
  const indexes = CELLS.slice(0, 9);
  for (const [top, bottom] of choose(indexes, 2)) {
    for (const [left, right] of choose(indexes, 2)) {
      const cells = [top * 9 + left, top * 9 + right, bottom * 9 + left, bottom * 9 + right];
      if (new Set(cells.map(box)).size !== 2) continue;
      const pair = cells.reduce((mask, cell) => mask & candidates[cell], FULL);
      if (digits(pair).length !== 2) continue;
      const roof = cells.filter(cell => candidates[cell] !== pair);
      if (roof.length === 1 && enabled.has('unique-rectangle-1')) {
        yield elimination('unique-rectangle-1', digits(pair).map(digit => ({ cell: roof[0], digit })), cells,
          `Using either rectangle digit at ${cellName(roof[0])} would allow both digits to swap among the four corners. The verified unique solution requires an extra digit there.`);
      }
      const extra = roof.reduce((mask, cell) => mask | (candidates[cell] & ~pair), 0);
      const diagonal = roof.length === 2 && row(roof[0]) !== row(roof[1]) && column(roof[0]) !== column(roof[1]);
      if ((diagonal || roof.length === 3) && digits(extra).length === 1 && enabled.has('unique-rectangle-5')) {
        const [digit] = digits(extra);
        const moves = PEERS[roof[0]].filter(cell => !cells.includes(cell) && roof.every(corner => sees(cell, corner))
          && has(candidates, cell, digit)).map(cell => ({ cell, digit }));
        if (moves.length) yield elimination('unique-rectangle-5', moves, cells, `At least one of ${names(roof)} needs the extra digit ${digit} to prevent a rectangle swap. Every marked target sees all such corners.`);
      }
      if (roof.length !== 2) continue;
      const units = UNITS.filter(unit => roof.every(cell => unit.includes(cell)) && unit.filter(cell => cells.includes(cell)).length === 2);
      if (!units.length) continue;
      if (digits(extra).length === 1 && enabled.has('unique-rectangle-2')) {
        const [digit] = digits(extra);
        const moves = PEERS[roof[0]].filter(cell => !cells.includes(cell) && sees(cell, roof[1]) && has(candidates, cell, digit)).map(cell => ({ cell, digit }));
        if (moves.length) yield elimination('unique-rectangle-2', moves, cells, `One of the two roofs must use the shared extra digit ${digit} to prevent a rectangle swap. Remove it from common peers.`);
      }
      for (const unit of units) {
        if (enabled.has('unique-rectangle-4')) {
          for (const strong of digits(pair)) {
            if (unit.filter(cell => has(candidates, cell, strong)).length !== 2) continue;
            const [digit] = digits(pair & ~bit(strong));
            yield elimination('unique-rectangle-4', roof.map(cell => ({ cell, digit })), cells, `${strong} must go in one roof. Using ${digit} in the other roof creates a swappable rectangle, so remove ${digit} from both roofs.`);
          }
        }
        if (!enabled.has('unique-rectangle-3') || digits(extra).length > 4) continue;
        const choices = unit.filter(cell => !cells.includes(cell) && candidates[cell] && digits(candidates[cell]).length <= 4);
        for (const size of [2, 3, 4]) {
          for (const subset of choose(choices, size - 1)) {
            const mask = subset.reduce((set, cell) => set | candidates[cell], extra);
            if (digits(mask).length !== size) continue;
            const moves = unit.filter(cell => !cells.includes(cell) && !subset.includes(cell)).flatMap(cell => digits(candidates[cell] & mask).map(digit => ({ cell, digit })));
            if (moves.length) yield elimination('unique-rectangle-3', moves, [...cells, ...subset], `At least one roof uses an extra digit. Consider the roofs one virtual cell: together with ${names(subset)}, they reserve ${digits(mask).join(', ')} in their shared house.`);
          }
        }
      }
    }
  }
}

const largeWings = ['5-y-wing', '6-y-wing', '7-y-wing', '8-y-wing'] as const;

function* largeYWings({ candidates, enabled }: Context): Generator<Step> {
  for (const [index, technique] of largeWings.entries()) {
    if (!enabled.has(technique)) continue;
    const size = index + 5;
    const lines = [...ROWS, ...COLUMNS, ...BOXES];
    const open = CELLS.filter(cell => candidates[cell]);
    let examined = 0;
    for (const line of lines) {
      const base = line.filter(cell => digits(candidates[cell]).length >= 2);
      if (base.length < size - 1) continue;
      for (const rest of choose(base, size - 1)) {
        const pool = rest.reduce((mask, cell) => mask | candidates[cell], 0);
        if (digits(pool).length > size) continue;
        for (const pivot of open) {
          if (++examined > 16_000) break;
          if (line.includes(pivot) || !rest.some(cell => sees(cell, pivot)) || digits(candidates[pivot]).length < 2) continue;
          const all = digits(pool | candidates[pivot]);
          if (all.length !== size) continue;
          // All members on the base line see one another. Only candidates
          // shared with the off-line cell can occur in more than one place.
          const repeatable = digits(candidates[pivot] & pool).filter(value => rest.some(cell => has(candidates, cell, value) && !sees(cell, pivot)));
          if (repeatable.length !== 1) continue;
          const [digit] = repeatable;
          const cells = [...rest, pivot];
          const locations = cells.filter(cell => has(candidates, cell, digit));
          const moves = PEERS[pivot].filter(cell => !cells.includes(cell) && has(candidates, cell, digit)
            && locations.every(location => sees(location, cell))).map(cell => ({ cell, digit }));
          if (moves.length) yield elimination(technique, moves, cells, `These ${size} cells share ${size} digits. All digits except ${digit} can appear at most once. Removing ${digit} from the entire pattern would leave too few digits, so targets that see every marked ${digit} can eliminate it.`);
        }
        if (examined > 16_000) break;
      }
      if (examined > 16_000) break;
    }
  }
}

function* rectangleGroups(candidates: number[], digit: number): Generator<[number[], number[]]> {
  for (const unit of BOXES) {
    const positions = unit.filter(cell => has(candidates, cell, digit));
    if (positions.length < 3) continue;
    for (const r of new Set(positions.map(row))) {
      for (const c of new Set(positions.map(column))) {
        const horizontal = positions.filter(cell => row(cell) === r);
        const vertical = positions.filter(cell => column(cell) === c);
        if (!horizontal.some(cell => column(cell) !== c) || !vertical.some(cell => row(cell) !== r)) continue;
        if (positions.some(cell => row(cell) !== r && column(cell) !== c)) continue;
        yield [horizontal, vertical.filter(cell => row(cell) !== r)];
        if (horizontal.some(cell => column(cell) === c)) yield [horizontal.filter(cell => column(cell) !== c), vertical];
      }
    }
  }
}

function* emptyRectangles(candidates: number[]): Generator<Step> {
  for (const digit of DIGITS) {
    const lines = strongLinks(candidates, digit).filter(link => link.unit < 18);
    for (const [first, second] of rectangleGroups(candidates, digit)) {
      for (const [near, far] of [[first, second], [second, first]]) {
        for (const link of lines) {
          for (const [end, joint] of [[link.a, link.b], [link.b, link.a]]) {
            if (box(end) === box(near[0]) || box(joint) === box(near[0]) || !far.every(cell => sees(cell, joint))) continue;
            const evidence = [...near, ...far, joint, end];
            const moves = PEERS[end].filter(cell => !evidence.includes(cell) && near.every(member => sees(cell, member))
              && has(candidates, cell, digit)).map(cell => ({ cell, digit }));
            if (moves.length) yield elimination('empty-rectangle', moves, evidence, `The box must put ${digit} on one of the two highlighted arms. One arm directly sees the targets. The other forces ${digit} at ${cellName(end)} through the line link, which also rules out the targets.`);
          }
        }
      }
    }
  }
}

function* groupedChains(candidates: number[]): Generator<Step> {
  for (const digit of DIGITS) {
    const groups = CELLS.filter(cell => has(candidates, cell, digit)).map(cell => [cell]);
    const identity = new Map(groups.map(([cell], index) => [String(cell), index]));
    const strong: Set<number>[] = groups.map(() => new Set<number>());
    function locate(group: number[]) {
      const sorted = group.slice().sort((a, b) => a - b);
      const key = sorted.join(',');
      const existing = identity.get(key);
      if (existing !== undefined) return existing;
      const index = groups.length;
      groups.push(sorted);
      strong.push(new Set());
      identity.set(key, index);
      return index;
    }
    function connect(first: number[], second: number[]) {
      const a = locate(first);
      const b = locate(second);
      strong[a].add(b);
      strong[b].add(a);
    }
    const singleCount = groups.length;
    for (const unit of UNITS) {
      const positions = unit.filter(cell => has(candidates, cell, digit));
      if (positions.length === 2) connect([positions[0]], [positions[1]]);
      if (positions.length < 3 || positions.length > 6) continue;
      for (const axis of [row, column, box]) {
        for (const segment of new Set(positions.map(axis))) {
          const first = positions.filter(cell => axis(cell) === segment);
          const second = positions.filter(cell => axis(cell) !== segment);
          if (second.length && first.length <= 3 && second.length <= 3) connect(first, second);
        }
      }
    }
    for (const [first, second] of rectangleGroups(candidates, digit)) connect(first, second);
    if (groups.length === singleCount) continue;
    const weak = groups.map(first => groups.flatMap((second, index) => first.every(a => second.every(b => sees(a, b))) ? [index] : []));
    for (let index = 0; index < singleCount; index++) {
      const start = index * 4 + 1;
      const path = implicationPath(start, state => {
        const current = Math.floor(state / 4);
        const truth = state % 2;
        const usedGroup = Boolean(state & 2);
        const links = truth ? weak[current] : [...strong[current]];
        return links.map(next => next * 4 + (usedGroup || next >= singleCount ? 2 : 0) + (truth ? 0 : 1));
      }, 11, index * 4 + 2);
      if (!path) continue;
      const [cell] = groups[index];
      const evidence = [...new Set(path.flatMap(state => groups[Math.floor(state / 4)]))];
      yield elimination('grouped-x-chain', [{ cell, digit }], evidence, `Assume ${digit} at ${cellName(cell)}. Follow the highlighted links, treating each shared group as “at least one candidate is true.” The chain forces the original candidate false.`);
    }
  }
}

type LinkGraph = { moves: Move[]; strong: number[][]; weak: number[][] };

function makeGraph(candidates: number[]): LinkGraph {
  const moves = CELLS.flatMap(cell => digits(candidates[cell]).map(digit => ({ cell, digit })));
  const slots = new Map(moves.map((move, index) => [move.cell * 9 + move.digit, index]));
  const strong = moves.map(() => new Set<number>());
  const weak = moves.map(() => new Set<number>());
  function connect(list: Set<number>[], a: number, b: number) {
    list[a].add(b);
    list[b].add(a);
  }
  for (const cell of CELLS) {
    const positions = digits(candidates[cell]).map(digit => slots.get(cell * 9 + digit)!);
    for (const [a, b] of choose(positions, 2)) connect(weak, a, b);
    if (positions.length === 2) connect(strong, ...positions as [number, number]);
  }
  for (const unit of UNITS) {
    for (const digit of DIGITS) {
      const positions = unit.filter(cell => has(candidates, cell, digit)).map(cell => slots.get(cell * 9 + digit)!);
      for (const [a, b] of choose(positions, 2)) connect(weak, a, b);
      if (positions.length === 2) connect(strong, ...positions as [number, number]);
    }
  }
  return { moves, strong: strong.map(items => [...items]), weak: weak.map(items => [...items]) };
}

function* coloring(graph: LinkGraph, mode: 'simple-coloring' | 'medusa'): Generator<Step> {
  const { strong, weak, moves } = graph;
  const single = mode === 'simple-coloring';
  const visited = new Set<number>();
  for (const [root, move] of moves.entries()) {
    if (visited.has(root)) continue;
    const colors = new Map([[root, 0]]);
    const queue = [root];
    for (const index of queue) {
      for (const next of strong[index]) {
        if (colors.has(next) || (single && moves[next].digit !== move.digit)) continue;
        colors.set(next, 1 - colors.get(index)!);
        queue.push(next);
      }
    }
    queue.forEach(index => visited.add(index));
    if (queue.length < 3 || (!single && new Set(queue.map(index => moves[index].digit)).size < 2)) continue;
    const groups = [0, 1].map(color => queue.filter(index => colors.get(index) === color));
    const evidence = [...new Set(queue.map(index => moves[index].cell))];
    for (const group of groups) {
      const clashes = group.some(index => weak[index].some(peer => group.includes(peer)));
      if (clashes) {
        yield elimination(mode, group.map(index => moves[index]), evidence, 'Each strong link puts its ends in opposite groups. Two candidates in one highlighted group conflict, so every candidate in that group is false.');
      }
    }
    const trapped = moves.filter((_, index) => !colors.has(index) && groups.every(group => weak[index].some(peer => group.includes(peer))));
    if (trapped.length) yield elimination(mode, trapped, evidence, 'One highlighted group must be true. Each marked target conflicts with a member of both groups, so the target cannot be true.');
  }
}

function implicationPath(start: number, linked: (state: number) => number[], maxDepth: number, target = start ^ 1) {
  const queue = [start];
  const parents = new Map<number, number>([[start, -1]]);
  const depths = new Map<number, number>([[start, 0]]);
  for (const state of queue) {
    if (depths.get(state)! >= maxDepth) continue;
    for (const next of linked(state)) {
      if (parents.has(next)) continue;
      parents.set(next, state);
      if (next === target) {
        const path = [next];
        while (path.at(-1) !== start) path.push(parents.get(path.at(-1)!)!);
        return path.reverse();
      }
      depths.set(next, depths.get(state)! + 1);
      queue.push(next);
    }
  }
}

function* inference(graph: LinkGraph, enabled: Set<Technique>): Generator<Step> {
  const { strong, weak, moves } = graph;
  for (const technique of ['x-chain', 'xy-chain', 'aic'] as const) {
    if (!enabled.has(technique)) continue;
    for (const [index, move] of moves.entries()) {
      for (const assume of [1, 0]) {
        const start = index * 2 + assume;
        const path = implicationPath(start, state => {
          const truth = state % 2;
          const current = Math.floor(state / 2);
          const here = moves[current];
          const links = truth ? weak[current] : strong[current];
          return links.filter(next => {
            if (technique === 'x-chain') return moves[next].digit === move.digit;
            if (technique === 'xy-chain') return truth ? here.digit === moves[next].digit : here.cell === moves[next].cell;
            return true;
          }).map(next => next * 2 + (truth ? 0 : 1));
        }, technique === 'aic' ? 15 : 11);
        if (!path || path.length < 4) continue;
        const evidence = [...new Set(path.map(state => moves[Math.floor(state / 2)].cell))];
        const reasoning = `Assuming ${move.digit} at ${cellName(move.cell)} is ${assume ? 'true' : 'false'} forces a chain of ${path.length - 1} implications back to the opposite result. The assumption cannot hold.`;
        const step = assume ? elimination(technique, [move], evidence, reasoning)
          : placement(technique, move.cell, move.digit, evidence, reasoning);
        step.links = path.slice(1).map((state, i) => ({ from: moves[Math.floor(path[i] / 2)], to: moves[Math.floor(state / 2)], strong: path[i] % 2 === 0 }));
        yield step;
      }
    }
  }
}

type Branch = { values: number[]; candidates: number[]; evidence: number[]; contradiction: boolean };
function propagate(values: number[], candidates: number[], assumption: Move): Branch {
  const board = values.slice();
  const possible = candidates.slice();
  const evidence = [assumption.cell];
  let next: Move | undefined = assumption;
  for (let index = 0; index < 50 && next; index++) {
    const { cell, digit }: Move = next;
    board[cell] = digit;
    possible[cell] = 0;
    for (const peer of PEERS[cell]) possible[peer] &= ~bit(digit);
    next = undefined;
    for (const position of CELLS) {
      if (board[position]) continue;
      if (!possible[position]) return { values: board, candidates: possible, evidence: [...evidence, position], contradiction: true };
      if (!next && (possible[position] & (possible[position] - 1)) === 0) next = { cell: position, digit: digits(possible[position])[0] };
    }
    if (!next) {
      for (const unit of UNITS) {
        let missing = FULL;
        for (const member of unit) if (board[member]) missing &= ~bit(board[member]);
        for (const value of digits(missing)) {
          const locations = unit.filter(member => has(possible, member, value));
          if (!locations.length) return { values: board, candidates: possible, evidence: [...new Set([...evidence, ...unit])], contradiction: true };
          if (!next && locations.length === 1) next = { cell: locations[0], digit: value };
        }
      }
    }
    if (next) evidence.push(next.cell);
  }
  return { values: board, candidates: possible, evidence, contradiction: false };
}

function* forcing({ values, candidates, enabled }: Context): Generator<Step> {
  const nishio = enabled.has('nishio');
  const cellNet = enabled.has('cell-forcing');
  const regionNet = enabled.has('region-forcing');
  const cellChain = enabled.has('cell-forcing-chain');
  const regionChain = enabled.has('region-forcing-chain');
  if (!nishio && !cellNet && !regionNet && !cellChain && !regionChain) return;
  const graph = cellChain || regionChain || cellNet || regionNet ? makeGraph(candidates) : undefined;
  const moveIndex = new Map(graph?.moves.map((move, index) => [move.cell * 9 + move.digit, index]));
  const reachableBy = new Map<number, Set<number>>();
  function implications(move: Move) {
    if (!graph) return new Set<number>();
    const start = 2 * moveIndex.get(move.cell * 9 + move.digit)! + 1;
    let reached = reachableBy.get(start);
    if (reached) return reached;
    reached = new Set([start]);
    const queue = [start];
    for (const state of queue) {
      const truth = state & 1;
      const index = Math.floor(state / 2);
      for (const next of truth ? graph.weak[index] : graph.strong[index]) {
        const literal = next * 2 + (truth ? 0 : 1);
        if (reached.has(literal)) continue;
        reached.add(literal);
        queue.push(literal);
      }
    }
    reachableBy.set(start, reached);
    return reached;
  }
  const branches = new Map<number, Branch>();
  function branch(move: Move) {
    const key = move.cell * 9 + move.digit;
    let result = branches.get(key);
    if (!result && branches.size < 150) {
      result = propagate(values, candidates, move);
      branches.set(key, result);
    }
    return result;
  }
  function* check(technique: 'cell-forcing' | 'region-forcing', starts: Move[]): Generator<Step> {
    const chain = technique === 'cell-forcing' ? 'cell-forcing-chain' : 'region-forcing-chain';
    const results = starts.map(branch);
    if (!results.every((result): result is Branch => result !== undefined)) return;
    if (nishio) {
      for (const [index, result] of results.entries()) {
        if (!result.contradiction) continue;
        const { cell, digit } = starts[index];
        yield elimination('nishio', [{ cell, digit }], result.evidence, `If ${cellName(cell)} contains ${digit}, forced singles reach a cell with no candidate or a house with no position for a digit. Eliminate the starting assumption.`);
      }
    }
    const viable = results.filter(result => !result.contradiction);
    if (viable.length < 2 || !graph || (!enabled.has(technique) && !enabled.has(chain))) return;
    const reached = starts.map(implications);
    const startingCells = starts.map(move => move.cell);
    function showProof(move: Move, truth: boolean, profile: typeof technique | typeof chain) {
      const conclusion = `${move.digit} at ${cellName(move.cell)}`;
      const explanation = profile === chain
        ? `Every starting choice has a chain of implications proving ${conclusion} ${truth ? 'true' : 'false'}.`
        : `Every viable starting choice makes ${conclusion} ${truth ? 'true' : 'false'}. At least one branch combines independent implications to reach the conclusion.`;
      return truth ? placement(profile, move.cell, move.digit, evidence, explanation)
        : elimination(profile, [move], evidence, explanation);
    }
    const evidence = [...new Set(results.flatMap(result => result.evidence))];
    let chainFound = false;
    let netFound = false;
    for (const cell of CELLS) {
      if (!candidates[cell] || startingCells.includes(cell)) continue;
      const digit = viable[0].values[cell];
      if (digit && viable.every(result => result.values[cell] === digit)) {
        const literal = moveIndex.get(cell * 9 + digit)! * 2 + 1;
        const linear = reached.every(states => states.has(literal));
        if (linear && enabled.has(chain) && !chainFound) {
          chainFound = true;
          yield showProof({ cell, digit }, true, chain);
        }
        if (!linear && enabled.has(technique) && !netFound) {
          netFound = true;
          yield showProof({ cell, digit }, true, technique);
        }
      }
      const moves = digits(candidates[cell]).filter(value => viable.every(result => result.values[cell] ? result.values[cell] !== value : !has(result.candidates, cell, value))).map(digit => ({ cell, digit }));
      for (const move of moves) {
        const literal = moveIndex.get(cell * 9 + move.digit)! * 2;
        const linear = reached.every(states => states.has(literal));
        if (linear && enabled.has(chain) && !chainFound) {
          chainFound = true;
          yield showProof(move, false, chain);
        }
        if (!linear && enabled.has(technique) && !netFound) {
          netFound = true;
          yield showProof(move, false, technique);
        }
      }
      if ((!enabled.has(chain) || chainFound) && (!enabled.has(technique) || netFound)) return;
    }
  }
  const open = CELLS.filter(cell => candidates[cell]).sort((a, b) => digits(candidates[a]).length - digits(candidates[b]).length);
  if (nishio || cellNet || cellChain) {
    for (const cell of open) {
      const choices = digits(candidates[cell]);
      if (choices.length < 2 || choices.length > 4) continue;
      yield* check('cell-forcing', choices.map(digit => ({ cell, digit })));
    }
  }
  if (regionNet || regionChain) {
    for (const unit of UNITS) {
      for (const digit of DIGITS) {
        const cells = unit.filter(cell => has(candidates, cell, digit));
        if (cells.length >= 2 && cells.length <= 4) yield* check('region-forcing', cells.map(cell => ({ cell, digit })));
      }
    }
  }
}

export function* advancedSteps(values: number[], candidates: number[], enabled: Set<Technique>, unique: boolean): Generator<Step> {
  const context = { values, candidates, enabled, unique };
  yield* subsets(context);
  yield* fish(context);
  yield* shortChains(context);
  if (enabled.has('empty-rectangle')) yield* emptyRectangles(candidates);
  yield* wings(context);
  yield* uniqueness(context);
  if (['simple-coloring', 'medusa', 'x-chain', 'xy-chain', 'aic'].some(technique => enabled.has(technique as Technique))) {
    const graph = makeGraph(candidates);
    if (enabled.has('simple-coloring')) yield* coloring(graph, 'simple-coloring');
    if (enabled.has('medusa')) yield* coloring(graph, 'medusa');
    yield* inference(graph, enabled);
  }
  if (enabled.has('grouped-x-chain')) yield* groupedChains(candidates);
  yield* largeYWings(context);
  yield* forcing(context);
}
