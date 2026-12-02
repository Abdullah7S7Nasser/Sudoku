export const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export const CELLS = Array.from({ length: 81 }, (_, index) => index);
export const FULL = 511;
export const bit = (digit: number) => 1 << (digit - 1);
export const digits = (mask: number) => DIGITS.filter(digit => mask & bit(digit));
export const row = (cell: number) => Math.floor(cell / 9);
export const column = (cell: number) => cell % 9;
export const box = (cell: number) => Math.floor(row(cell) / 3) * 3 + Math.floor(column(cell) / 3);
export const cellName = (cell: number) => `R${row(cell) + 1}C${column(cell) + 1}`;
const unit = (get: (cell: number) => number) => DIGITS.map((_, index) => CELLS.filter(cell => get(cell) === index));
export const ROWS = unit(row);
export const COLUMNS = unit(column);
export const BOXES = unit(box);
export const UNITS = [...ROWS, ...COLUMNS, ...BOXES];
export const PEERS = CELLS.map(cell => [...new Set([...ROWS[row(cell)], ...COLUMNS[column(cell)], ...BOXES[box(cell)]])].filter(peer => peer !== cell));

export function conflicts(values: number[]) {
  return new Set(CELLS.filter(cell => values[cell] && PEERS[cell].some(peer => values[peer] === values[cell])));
}

export function getCandidates(values: number[], removed?: number[]) {
  return CELLS.map(cell => values[cell] ? 0 : PEERS[cell].reduce(
    (mask, peer) => values[peer] ? mask & ~bit(values[peer]) : mask,
    FULL & ~(removed?.[cell] ?? 0),
  ));
}
