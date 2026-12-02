import assert from 'node:assert/strict';
import test from 'node:test';
import catalog from '../src/catalog.json';
import { analyze, availableMoves, bit, exactSolve, getCandidates, logicSteps, parsePuzzle, TECHNIQUES, type Technique } from '../src/engine';
import { applyHint, commit, createSession, editBoard, isComplete, redo, undo } from '../src/game';
import { fixturePosition, practiceFixtures, techniqueGroups } from '../src/learning';
import { archiveMonths, collections, dailyArchive, dailyPuzzle, publicationKey, utcDay } from '../src/publications';
import { uploadGame, type WorkspaceCloud } from '../src/sync';
import type { CloudSession } from '../src/storage';
import variantCatalog from '../src/variant-catalog.json';
import { nativeLink, parsePuzzleInput, puzzleFile, readStudioPuzzle } from '../src/puzzle-format';
import { solveVariant, variantCandidates, variantConflicts, visibleCells, readVariant, type Rule, type Variant } from '../src/variants';
import { generatePuzzles } from '../src/generator';
import { puzzleMarks, thickEdge } from '../src/variant-marks';
import { analyzeVariant } from '../src/variant-logic';
import { parseSessionBackup } from '../src/storage';

const empty = '0'.repeat(81);
const known = '530070000600195000098000060800060003400803001700020006060000280000419005000080079';

test('all published variants are unique and round-trip with rule and attribution data', () => {
  for (const fixture of Object.values(variantCatalog)) {
    const puzzle = readStudioPuzzle(fixture);
    const exact = solveVariant(puzzle.givens, puzzle.variant!);
    if (exact.status !== 'unique') throw new Error(`${puzzle.title} must have one solution`);
    const trace = analyzeVariant(puzzle.givens, [], puzzle.variant!);
    assert.ok(trace.steps.length, `${puzzle.title} should have at least one logical move`);
    for (const step of trace.steps) {
      for (const { cell, digit } of step.placements) assert.equal(exact.solution[cell], digit, puzzle.title);
      for (const { cell, digit } of step.eliminations) assert.notEqual(exact.solution[cell], digit, puzzle.title);
    }
    assert.deepEqual(parsePuzzleInput(nativeLink(puzzle, 'https://sudoku.example/')), puzzle);
    assert.deepEqual(parsePuzzleInput(JSON.stringify(puzzleFile(puzzle))), puzzle);
    if (puzzle.variant?.rules.some(rule => rule.kind !== 'entropy')) assert.ok(puzzleMarks(puzzle.variant).length > 0);
  }
  const latin = readStudioPuzzle(variantCatalog.futoshiki).variant!;
  assert.equal(thickEdge(2, 'right', latin), false);
  assert.throws(() => readVariant({ base: 'jigsaw', regions: Array(81).fill(0), rules: [] }), /nine cells/);
  assert.throws(() => parsePuzzleInput('SCv7_32_abcd'), /Sudoku Coach SCv format/);
});

test('local variant rules validate, prune candidates, and reveal fog only around correct entries', () => {
  const fill = exactSolve(parsePuzzle(known));
  if (fill.status !== 'unique') throw new Error('Missing reference');
  const rules: [Rule, number[], number, number][] = [
    [{ kind: 'odd', cells: [0] }, [5], 0, 4],
    [{ kind: 'even', cells: [5] }, [2], 5, 3],
    [{ kind: 'thermo', cells: [1, 2, 3, 4] }, [1, 2, 3, 4], 1, 9],
    [{ kind: 'renban', cells: [0, 1, 2] }, [2, 3, 4], 2, 8],
    [{ kind: 'difference', cells: [0, 1], value: 2 }, [1, 3], 1, 4],
    [{ kind: 'ratio', cells: [1, 2], value: 2 }, [2, 4], 2, 5],
    [{ kind: 'sum', cells: [5, 6], value: 17 }, [8, 9], 6, 7],
    [{ kind: 'sandwich', cells: [0, 1, 2, 3, 4, 5, 6, 7, 8], value: 3 }, [1, 3, 9], 1, 4],
  ];
  const grid = Array<number>(81).fill(0);
  const variant: Variant = { base: 'classic', rules: [rules[0][0]] };
  assert.equal(variantCandidates(grid, variant)[0] & bit(2), 0);
  assert.notEqual(variantCandidates(grid, variant)[0] & bit(5), 0);
  for (const [rule, allowed, cell, wrong] of rules) {
    const partial = readVariant({ base: 'classic', rules: [rule] });
    const position = grid.slice();
    allowed.forEach((digit, index) => { position[rule.cells[index]] = digit; });
    assert.equal(variantConflicts(position, partial).size, 0, rule.kind);
    position[cell] = wrong;
    assert.ok(variantConflicts(position, partial).size, rule.kind);
  }
  const fog = { base: 'classic', rules: [], fog: [0] } as const;
  const fogRules: Variant = { ...fog, rules: [], fog: [0] };
  assert.equal(visibleCells(fogRules, grid, fill.solution, grid)?.size, 1);
  grid[0] = fill.solution[0];
  assert.equal(visibleCells(fogRules, grid, fill.solution, Array(81).fill(0))?.size, 4);
});

test('seeded generation returns a verified batch with forced and blocked clues', () => {
  const result = generatePuzzles({ givens: Array(81).fill(0) }, { count: 2, clues: 40, seed: 430, forced: [2], empty: [0] });
  assert.equal(result.puzzles.length, 2);
  assert.notDeepEqual(result.puzzles[0].givens, result.puzzles[1].givens);
  for (const puzzle of result.puzzles) {
    assert.equal(puzzle.givens[0], 0);
    assert.ok(puzzle.givens[2]);
    assert.equal(puzzle.givens.filter(Boolean).length, 40);
    assert.equal(exactSolve(puzzle.givens).status, 'unique');
  }
});

test('dated publications use UTC and retain valid puzzles and stable progress IDs', () => {
  const day = utcDay(new Date('2026-12-03T01:55:00+02:00'));
  assert.equal(day, '2026-12-02');
  assert.equal(dailyPuzzle('2026-02-29', day), undefined);
  assert.equal(dailyPuzzle('2026-12-03', day), undefined);
  assert.equal(dailyPuzzle('2025-12-31', day), undefined);
  const puzzle = dailyPuzzle(day, day)!;
  assert.equal(dailyPuzzle(day, '2027-01-01')?.grid, puzzle.grid);
  assert.equal(publicationKey(puzzle.ref), 'daily:2026-12-02');
  assert.equal(dailyArchive('2026-12', day).length, 2);
  assert.equal(dailyArchive('2026-11', day).length, 30);
  assert.equal(archiveMonths(day).length, 12);
  const published = [...collections.flatMap(item => item.puzzles), ...dailyArchive('2026-11', day)];
  assert.equal(new Set(published.map(item => publicationKey(item.ref))).size, published.length);
  for (const item of published) assert.equal(exactSolve(parsePuzzle(item.grid)).status, 'unique');
});

test('sync retries the same operation and preserves concurrent boards as a stable fork', async () => {
  const sessions = new Map<string, CloudSession>();
  const cloud: WorkspaceCloud = {
    allSessions: async () => [...sessions.values()],
    getSession: async id => sessions.get(id),
    insertSession: async row => {
      if (sessions.has(row.session.id)) return false;
      sessions.set(row.session.id, row);
      return true;
    },
    replaceSession: async (row, expected) => {
      if (sessions.get(row.session.id)?.revision !== expected) return false;
      sessions.set(row.session.id, row);
      return true;
    },
    getProgress: async () => ({}),
    insertProgress: async () => {},
  };
  const session = createSession({ givens: parsePuzzle(known), difficulty: 'Easy' });
  await uploadGame(cloud, { session, change: 'base' });
  await uploadGame(cloud, { session: { ...session, elapsed: 10 }, change: 'first', cloud: 'base' });
  const second = { session: { ...session, elapsed: 20 }, change: 'second', cloud: 'base' };
  const result = await uploadGame(cloud, second);
  assert.equal(result.remote.session.elapsed, 10);
  assert.equal(result.fork?.session.elapsed, 20);
  assert.equal((await uploadGame(cloud, second)).fork?.session.id, result.fork?.session.id);
  assert.equal(sessions.size, 2);
});

test('validates text, playable URLs and each exact solution status', () => {
  const grid = parsePuzzle(known);
  assert.deepEqual(parsePuzzle(known.replaceAll('0', '.').match(/.{9}/g)!.join('\n')), grid);
  assert.deepEqual(parsePuzzle(`https://sudoku.coach/en/play/${known}`), grid);
  assert.deepEqual(parsePuzzle(`https://example.com/?puzzle=${known}`), grid);
  assert.throws(() => parsePuzzle('5' + known.slice(0, 80)), /repeated/);
  assert.throws(() => parsePuzzle(known.slice(1)), /81/);
  assert.throws(() => parsePuzzle('https://example.com/not-a-puzzle'), /supported/);
  assert.equal(exactSolve(grid).status, 'unique');
  assert.equal(exactSolve(parsePuzzle(empty)).status, 'multiple');
  assert.equal(exactSolve(grid, 1).status, 'limit');
  const impossible = grid.slice();
  impossible[2] = 1;
  assert.equal(exactSolve(impossible).status, 'none');
});

test('catalog has 30 unique puzzles per band and all deductions preserve the unique solution', () => {
  const seen = new Set<string>();
  const covered = new Set<string>();
  for (const [band, entries] of Object.entries(catalog)) {
    assert.equal(entries.length, 30);
    for (const grid of entries) {
      assert.ok(!seen.has(grid));
      seen.add(grid);
      const values = parsePuzzle(grid);
      const exact = exactSolve(values);
      assert.equal(exact.status, 'unique');
      if (exact.status !== 'unique') throw new Error('Catalog puzzle has no unique solution');
      const trace = analyze(values);
      assert.equal(trace.difficulty, band);
      assert.deepEqual(trace.frames.at(-1)?.values, exact.solution);
      for (const step of trace.steps) {
        covered.add(step.technique);
        for (const { cell, digit } of step.placements) assert.equal(exact.solution[cell], digit);
        for (const { cell, digit } of step.eliminations) assert.notEqual(exact.solution[cell], digit);
      }
    }
  }
  assert.deepEqual([...covered].sort(), [
    'full-house', 'hidden-pair', 'hidden-single-box', 'hidden-single-line', 'locked-candidates', 'naked-pair', 'naked-single',
  ]);
});

test('every coaching position and deduction agrees with the original unique completion', () => {
  const ids = Object.keys(TECHNIQUES) as Technique[];
  assert.deepEqual(techniqueGroups.flatMap(group => group.items).sort(), ids.slice().sort());
  const fixtureIds = new Set();
  for (const technique of ids) {
    assert.ok(practiceFixtures[technique].length, `${technique} needs a practice position`);
    for (const fixture of practiceFixtures[technique]) {
      assert.ok(!fixtureIds.has(fixture.id));
      fixtureIds.add(fixture.id);
      const givens = parsePuzzle(fixture.puzzle);
      const exact = exactSolve(givens);
      if (exact.status !== 'unique') throw new Error(`${fixture.id} puzzle must be unique`);
      const { values, removed } = fixturePosition(fixture);
      const masks = getCandidates(values, removed);
      for (const [cell, value] of values.entries()) {
        if (givens[cell]) assert.equal(value, givens[cell]);
        if (value) assert.equal(value, exact.solution[cell]);
        else assert.ok(masks[cell] & bit(exact.solution[cell]), `${fixture.id} excludes the correct candidate`);
      }
      const options = { unique: true, techniques: [technique] };
      const steps = [...logicSteps(values, removed, options)];
      assert.ok(steps.some(step => JSON.stringify(step) === JSON.stringify(fixture.step)), `${fixture.id} is not reproducible`);
      for (const step of steps) {
        for (const { cell, digit } of step.placements) assert.equal(exact.solution[cell], digit, fixture.id);
        for (const { cell, digit } of step.eliminations) {
          assert.ok(masks[cell] & bit(digit), fixture.id);
          assert.notEqual(exact.solution[cell], digit, fixture.id);
        }
      }
      if (technique.startsWith('unique-') || technique === 'bug-plus-one') {
        assert.deepEqual(availableMoves(values, removed, { techniques: [technique] }).moves, []);
      }
    }
  }
});

test('commits both pencil modes, hint moves and undo history without changing givens', () => {
  const givens = parsePuzzle(known);
  const session = createSession({ givens, difficulty: 'Easy' });
  const firstBlank = givens.indexOf(0);
  const original = session.history;
  assert.equal(editBoard(original.board, givens, [0], 'digit', 6), original.board);
  const notes = commit(original, editBoard(original.board, givens, [firstBlank, firstBlank + 1], 'center', 4));
  assert.equal(notes.board.center[firstBlank], bit(4));
  const mixed = commit(notes, editBoard(notes.board, givens, [firstBlank], 'corner', 9));
  assert.equal(mixed.board.corner[firstBlank], bit(9));
  assert.deepEqual(undo(mixed).board, notes.board);
  assert.deepEqual(redo(undo(mixed)).board, mixed.board);
  assert.equal(commit(undo(mixed), editBoard(notes.board, givens, [firstBlank], 'digit', 4)).future.length, 0);

  let solved = original.board;
  for (const step of analyze(givens).steps) solved = applyHint(solved, step);
  assert.ok(isComplete(solved));
  const recovery = parseSessionBackup(JSON.stringify({ format: 'sudoku-studio-session', schema: 1, session: { ...session, history: mixed } }));
  assert.deepEqual(recovery.history.board, mixed.board);
  assert.throws(() => parseSessionBackup(JSON.stringify({ format: 'sudoku-studio-session', schema: 1, session: {
    ...session, history: { ...mixed, board: { ...mixed.board, values: [8, ...mixed.board.values.slice(1)] } },
  } })), /changed an original given/);
});
