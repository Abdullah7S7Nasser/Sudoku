export const TECHNIQUES = {
  'full-house': { name: 'Full house', rank: 1, cue: 'Look for a row, column, or box with only one empty cell.' },
  'hidden-single-box': { name: 'Hidden single in a box', rank: 1, cue: 'Look for a digit that has only one possible cell in a box.' },
  'hidden-single-line': { name: 'Hidden single in a line', rank: 2, cue: 'Look for a digit that has only one possible cell in a row or column.' },
  'naked-single': { name: 'Naked single', rank: 2, cue: 'Look for a cell with only one possible digit.' },
  'locked-candidates': { name: 'Locked candidates', rank: 3, cue: 'Look for a digit confined to the overlap between a box and a line.' },
  'naked-pair': { name: 'Naked pair', rank: 3, cue: 'Look for two cells in a unit that share the same two candidates.' },
  'hidden-pair': { name: 'Hidden pair', rank: 3, cue: 'Look for two digits that occur only in the same two cells of a unit.' },
  'naked-triple': { name: 'Naked triple', rank: 3, cue: 'Find three cells in one unit whose candidates are limited to the same three digits.' },
  'hidden-triple': { name: 'Hidden triple', rank: 3, cue: 'Find three digits that fit only in the same three cells of a unit.' },
  'naked-quad': { name: 'Naked quadruple', rank: 4, cue: 'Find four cells in one unit that together hold exactly four possible digits.' },
  'hidden-quad': { name: 'Hidden quadruple', rank: 4, cue: 'Find four digits confined to four cells in a unit.' },
  'x-wing': { name: 'X-Wing', rank: 4, cue: 'Look for one digit restricted to two crossing lines in two parallel lines.' },
  'swordfish': { name: 'Swordfish', rank: 4, cue: 'Look for three parallel lines whose candidates for a digit fit within three crossing lines.' },
  'jellyfish': { name: 'Jellyfish', rank: 5, cue: 'Look for four parallel lines whose candidates for a digit fit within four crossing lines.' },
  'finned-x-wing': { name: 'Finned X-Wing', rank: 5, cue: 'Find a nearly complete X-Wing and a target that sees every extra candidate.' },
  'finned-swordfish': { name: 'Finned Swordfish', rank: 5, cue: 'Find a nearly complete Swordfish and a target that sees all its extra candidates.' },
  'finned-jellyfish': { name: 'Finned Jellyfish', rank: 6, cue: 'Look for a four-line fish with extra candidates in one box.' },
  'skyscraper': { name: 'Skyscraper', rank: 4, cue: 'Find two parallel strong links for one digit where one end of each link shares a crossing line.' },
  'two-string-kite': { name: 'Two-string kite', rank: 4, cue: 'Find a row and column strong link joined by two candidates in the same box.' },
  'crane': { name: 'Crane', rank: 4, cue: 'Find a strong link in a box and another in a line, joined by a weak link.' },
  'empty-rectangle': { name: 'Empty Rectangle', rank: 5, cue: 'Find a box whose candidates for one digit all fit along two intersecting arms.' },
  'y-wing': { name: 'Y-Wing', rank: 4, cue: 'Find a two-candidate pivot and two pincers that share a third digit.' },
  'xyz-wing': { name: 'XYZ-Wing', rank: 5, cue: 'Find a three-candidate pivot and two two-candidate pincers that share a digit with it.' },
  'wxyz-wing': { name: 'WXYZ-Wing', rank: 5, cue: 'Look for four cells with four possible digits, only one of which can recur.' },
  '5-y-wing': { name: '5-Y-Wing', rank: 6, cue: 'Look for five cells with five possible digits and one repeatable digit.' },
  '6-y-wing': { name: '6-Y-Wing', rank: 6, cue: 'Look for six cells with six possible digits and one repeatable digit.' },
  '7-y-wing': { name: '7-Y-Wing', rank: 7, cue: 'Look for seven cells with seven possible digits and one repeatable digit.' },
  '8-y-wing': { name: '8-Y-Wing', rank: 7, cue: 'Look for eight cells with eight possible digits and one repeatable digit.' },
  'w-wing': { name: 'W-Wing', rank: 5, cue: 'Find two cells with matching candidates connected through a strong link on one of their digits.' },
  'simple-coloring': { name: 'Simple coloring', rank: 5, cue: 'Color the opposite ends of conjugate links for one digit.' },
  'unique-rectangle-1': { name: 'Unique Rectangle type 1', rank: 5, cue: 'Look for three corners restricted to the same pair and a fourth corner with extras.' },
  'unique-rectangle-2': { name: 'Unique Rectangle type 2', rank: 5, cue: 'Look for two roofs that both carry the same extra candidate.' },
  'unique-rectangle-3': { name: 'Unique Rectangle type 3', rank: 6, cue: 'Treat the extra digits in two roofs as one virtual cell in their shared house.' },
  'unique-rectangle-4': { name: 'Unique Rectangle type 4', rank: 6, cue: 'Find a strong link on one rectangle digit between the two roofs.' },
  'unique-rectangle-5': { name: 'Unique Rectangle type 5', rank: 6, cue: 'Look for a single shared extra digit in diagonal corners or three corners.' },
  'bug-plus-one': { name: 'BUG+1', rank: 5, cue: 'Look for an almost entirely bivalue grid with one cell that has three candidates.' },
  'x-chain': { name: 'X-Chain', rank: 5, cue: 'Follow alternating links between candidates of one digit.' },
  'grouped-x-chain': { name: 'Grouped X-Chain', rank: 6, cue: 'Treat a bundle of same-digit candidates sharing a house as one statement.' },
  'xy-chain': { name: 'XY-Chain', rank: 5, cue: 'Follow bivalue cells connected by shared candidates.' },
  'medusa': { name: '3D Medusa', rank: 6, cue: 'Color a network connected by conjugate links and bivalue cells.' },
  'aic': { name: 'Alternating inference chain', rank: 6, cue: 'Follow alternating implications across cells and digits.' },
  'nishio': { name: 'Nishio forcing chain', rank: 7, cue: 'Test whether placing a candidate forces a contradiction on the grid.' },
  'cell-forcing-chain': { name: 'Cell forcing chain', rank: 7, cue: 'Follow separate chains from every candidate in a single cell and look for a shared conclusion.' },
  'region-forcing-chain': { name: 'Region forcing chain', rank: 7, cue: 'Follow separate chains from every location for one digit in a house.' },
  'cell-forcing': { name: 'Cell forcing net', rank: 7, cue: 'Check whether every possible digit in one cell leads to the same conclusion.' },
  'region-forcing': { name: 'Region forcing net', rank: 7, cue: 'Check whether every possible position of a digit in a house leads to the same conclusion.' },
} as const;

export type Technique = keyof typeof TECHNIQUES;
export type Move = { cell: number; digit: number };
export type Step = {
  technique: Technique;
  placements: Move[];
  eliminations: Move[];
  evidence: number[];
  explanation: string;
  links?: { from: Move; to: Move; strong: boolean }[];
};

export function placement(technique: Technique, cell: number, digit: number, evidence: number[], explanation: string): Step {
  return { technique, placements: [{ cell, digit }], eliminations: [], evidence, explanation };
}

export function elimination(technique: Technique, eliminations: Move[], evidence: number[], explanation: string): Step {
  return { technique, placements: [], eliminations, evidence, explanation };
}

export const unitName = (index: number) => index < 9 ? `row ${index + 1}` : index < 18 ? `column ${index - 8}` : `box ${index - 17}`;
