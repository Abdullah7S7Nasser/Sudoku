import fixtures from './practice-fixtures.json';
import { CELLS, TECHNIQUES, type Step, type Technique } from './engine';
import catalog from './catalog.json';

export type PracticeFixture = {
  id: string;
  puzzle: string;
  values: string;
  removed: [number, number][];
  step: Step;
};

export const practiceFixtures = fixtures as unknown as Record<Technique, PracticeFixture[]>;
export const isTechnique = (id: string | undefined): id is Technique => typeof id === 'string' && Object.hasOwn(TECHNIQUES, id);

export const techniqueGroups: { title: string; items: Technique[] }[] = [
  { title: 'Singles', items: ['full-house', 'hidden-single-box', 'hidden-single-line', 'naked-single'] },
  { title: 'Groups and intersections', items: ['locked-candidates', 'naked-pair', 'hidden-pair', 'naked-triple', 'hidden-triple', 'naked-quad', 'hidden-quad'] },
  { title: 'Fish', items: ['x-wing', 'swordfish', 'jellyfish', 'finned-x-wing', 'finned-swordfish', 'finned-jellyfish'] },
  { title: 'Wings and short chains', items: ['skyscraper', 'two-string-kite', 'crane', 'empty-rectangle', 'y-wing', 'xyz-wing', 'wxyz-wing', '5-y-wing', '6-y-wing', '7-y-wing', '8-y-wing', 'w-wing'] },
  { title: 'Uniqueness', items: ['unique-rectangle-1', 'unique-rectangle-2', 'unique-rectangle-3', 'unique-rectangle-4', 'unique-rectangle-5', 'bug-plus-one'] },
  { title: 'Coloring, chains, and forcing', items: ['simple-coloring', 'x-chain', 'grouped-x-chain', 'xy-chain', 'medusa', 'aic', 'nishio', 'cell-forcing-chain', 'region-forcing-chain', 'cell-forcing', 'region-forcing'] },
];

export type Lesson = { title: string; rule: string; watch: string; prerequisite?: Technique };
export const basics: Record<string, Lesson> = {
  rules: {
    title: 'Classic Sudoku rules',
    rule: 'A classic Sudoku is a 9×9 grid. Every row, every column, and every outlined 3×3 box contains each digit from 1 to 9 exactly once. An original clue is a given. You can use it to rule out its digit in each of the three units that contain it.',
    watch: 'Each empty cell belongs to three units at once. A digit that fits the row can still be ruled out by the column or box.',
  },
  notation: {
    title: 'Candidates and pencil marks',
    rule: 'A candidate is a digit still possible in an empty cell. Center notes can record the full list you are considering. Corner notes can track a separate idea, such as the only places a digit can go inside a box. A logic step can eliminate a candidate even when there is no duplicate digit on the board.',
    watch: 'A partial pencil list records what you were looking at. Turn on automatic candidates when you want to see the full legal list.',
  },
  uniqueness: {
    title: 'What a unique solution means',
    rule: 'A well-formed classic published puzzle usually has exactly one completed grid. Ordinary Sudoku deductions hold for every valid completion. Uniqueness deductions also rely on knowing there cannot be a second completion, allowing you to rule out a pattern that would let two digits swap.',
    watch: 'For an imported puzzle, check the original givens in Solver before using a uniqueness technique.',
  },
  links: {
    title: 'Strong and weak links',
    rule: 'A strong link says at least one of two candidates is true. For two remaining places for one digit in a house, ruling out either place forces the other. A weak link says the candidates cannot both be true. Two candidates in one cell are weakly linked, as are matching digits in the same house.',
    watch: 'Follow a false candidate across a strong link to find a true one. Follow a true candidate across a weak link to find a false one.',
  },
  ratings: {
    title: 'How Studio rates a puzzle',
    rule: 'Studio replays a deterministic solve path. The hardest technique supplies the peak difficulty and the sum of squared move ranks estimates total work. The solver labels those values with its rating profile so you can compare results produced by the same rules.',
    watch: 'Changing the allowed techniques changes the solve path. An unfinished path has no standard difficulty rating.',
  },
};

const details: Record<Technique, Omit<Lesson, 'title'>> = {
  'full-house': { rule: 'Scan units with eight digits already placed. Compare their digits to 1–9. The missing digit belongs in the last empty cell.', watch: 'Check the given digits in the whole unit before entering the last value.' },
  'hidden-single-box': { rule: 'Pick an unplaced digit in a box. Cross out the rows and columns that already contain it. If one empty cell survives, the box must put that digit there.', watch: 'The target cell may still have several pencil marks. Count locations for the chosen digit.', prerequisite: 'full-house' },
  'hidden-single-line': { rule: 'Pick one digit missing from a row or column. Use the perpendicular lines and boxes to rule out cells. The only remaining cell supplies the required digit for the entire line.', watch: 'The comparison is between cells for one digit. Include every empty cell in the line.', prerequisite: 'hidden-single-box' },
  'naked-single': { rule: 'Read the candidate list for an empty cell. When its row, column, box, and prior deductions have removed eight digits, the last candidate is forced.', watch: 'Use a complete list of candidates before deciding a cell has only one option.', prerequisite: 'hidden-single-line' },
  'locked-candidates': { rule: 'If every candidate for a digit in a box lies on one row or column, that line uses the digit within the box. Remove the digit from the rest of the line. The same argument also works from a line back into a box.', watch: 'Check all empty cells in the source house, including candidates outside the intersection.', prerequisite: 'naked-single' },
  'naked-pair': { rule: 'Two cells in the same house contain only candidates A and B. Since both cells need different digits, they use up A and B. Remove the pair from every other cell in that house.', watch: 'Both cells need exactly that pair. Apply the removal only in houses that contain both.', prerequisite: 'locked-candidates' },
  'hidden-pair': { rule: 'Two missing digits appear only in the same two cells of a house. Those two cells must hold the pair, so you can remove their other candidates.', watch: 'Count occurrences of each digit across the whole house before removing marks from the pair cells.', prerequisite: 'naked-pair' },
  'naked-triple': { rule: 'Three cells in one house collectively have just three candidates. Together they use all three, even if some of the cells show only two. Remove those digits from the other cells in the house.', watch: 'Take the union of the three candidate lists. The lists can differ.', prerequisite: 'naked-pair' },
  'hidden-triple': { rule: 'Three digits occur only in the same set of three cells in a house. Keep those digits as options for those cells and clear the extra candidates there.', watch: 'Search by digit first and check the union of their positions.', prerequisite: 'hidden-pair' },
  'naked-quad': { rule: 'Four cells sharing one house are restricted to a pool of exactly four digits. All four digits must be placed inside that group, which rules them out in the rest of the house.', watch: 'A fifth candidate anywhere in the group breaks the deduction.', prerequisite: 'naked-triple' },
  'hidden-quad': { rule: 'Find four digits whose positions in one house are limited to four cells. Those cells must place the selected digits and can drop every extra mark.', watch: 'An occurrence of any selected digit outside the group would invalidate it.', prerequisite: 'hidden-triple' },
  'x-wing': { rule: 'Choose a digit. In two rows, its only candidates lie in the same two columns. Each row needs one occurrence and the two cannot use the same column, so the occurrences occupy both columns. Rows and columns can trade roles.', watch: 'Other occurrences may remain in the cover columns. Those are the elimination targets.', prerequisite: 'locked-candidates' },
  swordfish: { rule: 'For one digit, the candidates in three rows fit inside three columns. Each row places the digit once and each column holds it at most once, so all three columns are occupied by the pattern.', watch: 'Individual rows can use fewer than three columns. Check the union of their columns.', prerequisite: 'x-wing' },
  jellyfish: { rule: 'Four parallel base lines need a digit and confine all of its possible positions to four crossing lines. Those crossing lines have no room for the digit outside the base lines.', watch: 'Check that the base lines have no candidates outside the chosen covers.', prerequisite: 'swordfish' },
  'finned-x-wing': { rule: 'Start with an X-Wing shape plus extra candidates, called fins. If every fin is false, the ordinary fish eliminates a target in a cover line. If a fin is true, that same target is eliminated when it sees every fin.', watch: 'Only mark a target that is covered in both cases. A sashimi shape can have a missing corner.', prerequisite: 'x-wing' },
  'finned-swordfish': { rule: 'Set aside the extra candidates in the fin box and verify the three-line fish. Now restore the extras. A target outside the base lines must lie in a cover line and see each extra candidate.', watch: 'An extra candidate that the target cannot see leaves an uncovered case.', prerequisite: 'swordfish' },
  'finned-jellyfish': { rule: 'Four base lines confine the chosen digit to four covers once the fins are ignored. Only remove covered targets that also share a house with every fin.', watch: 'Trace the no-fin and fin-true cases separately across all four lines.', prerequisite: 'jellyfish' },
  skyscraper: { rule: 'Find two parallel strong links for one digit. Join inner ends that see each other along a crossing line. At least one outer end must be true, so remove the digit wherever both outer ends are visible.', watch: 'Use the unjoined ends when looking for targets.', prerequisite: 'x-wing' },
  'two-string-kite': { rule: 'Join a row strong link to a column strong link through two inner candidates that share a box. Since the two inner candidates cannot both be true, at least one outer candidate is true.', watch: 'A target must see both outer ends. The overlap box is where the inner ends connect.', prerequisite: 'skyscraper' },
  crane: { rule: 'Join two same-digit strong links. One is in a line and the other is in a box. The connecting ends cannot both be true, which forces at least one outer end to carry the digit.', watch: 'Verify the exact two positions in the box as well as the line.', prerequisite: 'two-string-kite' },
  'empty-rectangle': { rule: 'Every candidate for a digit inside a box lies on a horizontal arm or a vertical arm. One arm rules out a target directly. If the other arm holds the digit, it forces the opposite end of a strong link, which rules out the same target.', watch: 'Check that both arms cover every candidate in the box and that the outside link is strong.', prerequisite: 'crane' },
  'y-wing': { rule: 'A pivot has A or B. It sees two pincers, A/C and B/C. Whichever digit the pivot takes rules it out in one pincer and forces C there. Remove C from cells that see both pincers.', watch: 'The target needs to see the two pincers. The pincers can be in different houses.', prerequisite: 'naked-pair' },
  'xyz-wing': { rule: 'The pivot has A, B, or C. Its pincers have A/C and B/C. If the pivot takes A or B, one pincer takes C. If the pivot takes C, the pivot itself supplies C.', watch: 'This time a target must see the pivot as well as both pincers.', prerequisite: 'y-wing' },
  'wxyz-wing': { rule: 'Four cells have a union of four digits. Three of those digits are restricted because all their occurrences see each other. The fourth must occur at least once, so remove it from cells that see every occurrence of that digit in the pattern.', watch: 'Check visibility separately for every digit in the pool.', prerequisite: 'xyz-wing' },
  '5-y-wing': { rule: 'Start with four cells in a line or box and a fifth cell outside it. Their candidate union contains five digits. Only one of those digits can occur in both places without conflict, so it must occur at least once.', watch: 'Look for targets that see the outside cell as well as every base occurrence of the repeated digit.', prerequisite: 'wxyz-wing' },
  '6-y-wing': { rule: 'Use five cells in one house and an outside cell. They share a pool of six digits. If only one digit can repeat, there are too few available choices without it and the pattern forces an occurrence.', watch: 'The union of the candidate lists matters more than their individual sizes.', prerequisite: '5-y-wing' },
  '7-y-wing': { rule: 'Group six cells in one house with a seventh cell outside it. Find seven digits in total and show that six of them can be used only once. You can then eliminate the seventh wherever its possible occurrences are all seen.', watch: 'When assessing each digit, compare the outside occurrence to every place it can be used in the group.', prerequisite: '6-y-wing' },
  '8-y-wing': { rule: 'Eight cells share eight digits, with only one digit allowed to occur twice. The other seven digits could fill only seven cells on their own. Remove the required digit from cells that see all its appearances in the group.', watch: 'Check visibility against all occurrences of the repeated digit, especially the one outside the base house.', prerequisite: '7-y-wing' },
  'w-wing': { rule: 'Two cells have the same pair A/B. A strong link on A connects peers of those cells, so at least one cell cannot use A and must use B. Remove B from their common peers.', watch: 'Check the strong link joins opposite sides of the arrangement.', prerequisite: 'y-wing' },
  'simple-coloring': { rule: 'Choose a digit and give opposite colors to the ends of each strong link. Follow connected links. If two same-color candidates see each other, that color is false. An outside candidate that sees both colors is false too.', watch: 'Keep separate networks separate unless a proven link connects them.', prerequisite: 'two-string-kite' },
  'unique-rectangle-1': { rule: 'Three corners of a two-box rectangle have the same pair, and the fourth contains that pair plus extras. If the fourth uses a pair digit, all four digits can swap with one another. A verified unique solution forces an extra at that corner.', watch: 'The rectangle must occupy exactly two boxes, and uniqueness must be established for the original givens.', prerequisite: 'naked-pair' },
  'unique-rectangle-2': { rule: 'Two floors are restricted to a pair. Both roofs have the pair plus the same extra digit. At least one roof uses the extra to break the swap, so a target seeing both roofs can remove it.', watch: 'Both roofs need the same single extra.', prerequisite: 'unique-rectangle-1' },
  'unique-rectangle-3': { rule: 'At least one roof must use an extra to avoid a swappable rectangle. In a house containing both roofs, treat their extras as one virtual cell. If it completes a naked group with other cells in that house, remove the group digits from the remaining cells.', watch: 'Only the extras enter the virtual cell. Use a house that contains both roofs.', prerequisite: 'unique-rectangle-2' },
  'unique-rectangle-4': { rule: 'Two roofs share a strong link on one rectangle digit. That digit is forced in one roof. The other rectangle digit in the opposite roof would allow a swap, so remove it from both roofs.', watch: 'The strong link must be on one of the rectangle digits.', prerequisite: 'unique-rectangle-2' },
  'unique-rectangle-5': { rule: 'A two-box rectangle can have the same extra digit in two diagonal corners or in three corners. A unique puzzle must use that digit in at least one marked corner to break the swap. Eliminate it in cells that see all the marked corners.', watch: 'Keep the rectangle itself out of the target list. Verify the original puzzle is unique.', prerequisite: 'unique-rectangle-2' },
  'bug-plus-one': { rule: 'Every open cell is bivalue except one trivalued cell. If dropping its extra candidate leaves each unplaced digit exactly twice in every house, the resulting bivalue pattern would permit a second completion. The extra is therefore forced.', watch: 'Check the counts across all houses. The original puzzle must be unique.', prerequisite: 'unique-rectangle-1' },
  'x-chain': { rule: 'Follow alternating strong and weak links for one digit. If an assumption eventually forces its opposite, discard that assumption. This can eliminate the digit or prove its placement.', watch: 'Every strong link must guarantee its alternative in the current position.', prerequisite: 'simple-coloring' },
  'grouped-x-chain': { rule: 'Treat a group of candidates as the statement that at least one of them is true. If a house confines a digit to two such groups, one must be true. A weak link to a target requires every member of the group to see it.', watch: 'Two groups that overlap may both be true. Check strong and weak relationships independently.', prerequisite: 'x-chain' },
  'xy-chain': { rule: 'A false candidate in a bivalue cell forces its partner true. Follow that digit to a peer, where it is false, then switch to the other digit in the peer. The sequence can show an assumption contradicts itself.', watch: 'Every switch between digits uses a two-candidate cell.', prerequisite: 'y-wing' },
  medusa: { rule: 'Extend coloring across digits by also giving opposite colors to the two candidates of a bivalue cell. A contradiction rules out an entire color group. An outside candidate that conflicts with both colors is ruled out as well.', watch: 'Two different candidates in one cell can conflict just like two equal digits in a house.', prerequisite: 'simple-coloring' },
  aic: { rule: 'Alternate strong and weak links across the candidate graph. A false candidate forces the true end of a strong link. A true one forces the false end of a weak link. A proof can start by testing a target and finish when the target flips.', watch: 'A link describes a logical relationship. Check each link even when two candidates are far apart visually.', prerequisite: 'xy-chain' },
  nishio: { rule: 'Assume a candidate is true and place every resulting forced single you can justify. If a cell loses all candidates or a house loses every position for a required digit, the starting choice is impossible.', watch: 'A branch that merely gets stuck does not prove the candidate false.', prerequisite: 'aic' },
  'cell-forcing-chain': { rule: 'Start a separate chain by assuming each candidate of one cell is true. If all chains reach a particular candidate in the same truth state, that state follows before you know which branch is correct.', watch: 'Every candidate in the source cell needs a chain with the same conclusion.', prerequisite: 'nishio' },
  'region-forcing-chain': { rule: 'A particular digit has to occur somewhere in its house. Start a chain from each possible location. A candidate proved true or false in every chain can be settled immediately.', watch: 'List all the source positions before following the first chain.', prerequisite: 'cell-forcing-chain' },
  'cell-forcing': { rule: 'Take a cell with a short candidate list. Explore each candidate as a separate branch and propagate forced moves. A result common to every viable branch follows from the original position.', watch: 'Cover every initial candidate and discard a branch only when it reaches a contradiction.', prerequisite: 'nishio' },
  'region-forcing': { rule: 'Take a digit that must appear in a particular house. Use each remaining location as a branch. A placement or removal forced in every viable branch is valid before you know the final location.', watch: 'Ensure the chosen list includes all remaining locations for the digit in the house.', prerequisite: 'cell-forcing' },
};

export const lessons = Object.fromEntries(
  Object.entries(details).map(([key, lesson]) => [key, { ...lesson, title: TECHNIQUES[key as Technique].name }]),
) as Record<Technique, Lesson>;

export function fixturePosition(fixture: PracticeFixture) {
  return {
    values: Array.from(fixture.values, Number),
    removed: CELLS.map(cell => fixture.removed.find(([index]) => index === cell)?.[1] ?? 0),
  };
}

export type CampaignNode =
  | { id: string; title: string; needs?: string; kind: 'lesson'; lesson: string }
  | { id: string; title: string; needs?: string; kind: 'drill'; technique: Technique }
  | { id: string; title: string; needs?: string; kind: 'puzzle'; puzzle: string };

export const campaign: { title: string; nodes: CampaignNode[] }[] = [
  { title: 'Find your first digits', nodes: [
    { id: 'rules', title: 'Read the board', kind: 'lesson', lesson: 'rules' },
    { id: 'last-digit', title: 'Place the last digit', kind: 'drill', technique: 'full-house', needs: 'rules' },
    { id: 'box-lesson', title: 'Find a hidden single', kind: 'lesson', lesson: 'hidden-single-box', needs: 'last-digit' },
    { id: 'box-drill', title: 'Practice hidden singles', kind: 'drill', technique: 'hidden-single-box', needs: 'box-lesson' },
    { id: 'first-puzzle', title: 'Solve a classic puzzle', kind: 'puzzle', puzzle: catalog.Easy[0], needs: 'box-drill' },
  ] },
  { title: 'Work with candidates', nodes: [
    { id: 'notes', title: 'Read pencil marks', kind: 'lesson', lesson: 'notation', needs: 'box-drill' },
    { id: 'single-drill', title: 'Find the only candidate', kind: 'drill', technique: 'naked-single', needs: 'notes' },
    { id: 'locked', title: 'Use the box-line intersection', kind: 'drill', technique: 'locked-candidates', needs: 'single-drill' },
    { id: 'pairs', title: 'Find a naked pair', kind: 'drill', technique: 'naked-pair', needs: 'locked' },
    { id: 'medium-puzzle', title: 'Solve a medium puzzle', kind: 'puzzle', puzzle: catalog.Medium[0], needs: 'pairs' },
  ] },
  { title: 'Spot advanced patterns', nodes: [
    { id: 'fish', title: 'Learn the X-Wing', kind: 'lesson', lesson: 'x-wing', needs: 'pairs' },
    { id: 'fish-drill', title: 'Practice the X-Wing', kind: 'drill', technique: 'x-wing', needs: 'fish' },
    { id: 'wing', title: 'Find a Y-Wing', kind: 'drill', technique: 'y-wing', needs: 'fish-drill' },
    { id: 'links', title: 'Read strong and weak links', kind: 'lesson', lesson: 'links', needs: 'wing' },
    { id: 'chains', title: 'Follow an inference chain', kind: 'drill', technique: 'aic', needs: 'links' },
  ] },
  { title: 'Bonus puzzles', nodes: [
    { id: 'easy-bonus', title: 'Another easy classic', kind: 'puzzle', puzzle: catalog.Easy[1], needs: 'last-digit' },
    { id: 'hard-bonus', title: 'A hard classic', kind: 'puzzle', puzzle: catalog.Hard[0], needs: 'pairs' },
  ] },
];

export const campaignNodes = campaign.flatMap(chapter => chapter.nodes);
