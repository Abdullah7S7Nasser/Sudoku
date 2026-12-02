import { CELLS, row, column, box } from './grid';
import { diagonals, windows, type Variant } from './variants';

export type Mark =
  | { type: 'line'; x: number; y: number; toX: number; toY: number; color: string; width: number; dashed?: boolean }
  | { type: 'circle'; x: number; y: number; radius: number; color: string; fill?: boolean }
  | { type: 'rect'; x: number; y: number; width: number; height: number; color: string; fill?: boolean }
  | { type: 'text'; x: number; y: number; text: string; size: number; color: string };

const center = (cell: number) => ({ x: column(cell) + .5, y: row(cell) + .5 });
export function thickEdge(cell: number, side: 'right' | 'bottom', variant?: Variant) {
  if (side === 'right' ? column(cell) === 8 : row(cell) === 8) return false;
  const neighbor = cell + (side === 'right' ? 1 : 9);
  if (variant?.base === 'latin') return false;
  if (variant?.base === 'jigsaw') return variant.regions?.[cell] !== variant.regions?.[neighbor];
  return box(cell) !== box(neighbor);
}

export function puzzleMarks(variant?: Variant, visible?: Set<number>) {
  const marks: Mark[] = [];
  if (!variant) return marks;
  const clear = (cell: number) => !visible || visible.has(cell);
  const line = (a: number, b: number, color: string, width: number) => {
    if (!clear(a) || !clear(b)) return;
    const first = center(a);
    const next = center(b);
    marks.push({ type: 'line', ...first, toX: next.x, toY: next.y, color, width });
  };
  const label = (x: number, y: number, text: string, size = .27, color = '#263e35') => marks.push({ type: 'text', x, y, text, size, color });
  for (const rule of variant.rules) {
    const cells = rule.cells;
    if (rule.kind === 'entropy') continue;
    if (rule.kind === 'windoku') {
      for (const cell of windows.flat()) if (clear(cell)) marks.push({ type: 'rect', x: column(cell), y: row(cell), width: 1, height: 1, color: '#437d9b25', fill: true });
    } else if (rule.kind === 'diagonal') {
      diagonals.forEach((cells, index) => {
        if (!(rule.value! & (1 << index))) return;
        cells.slice(1).forEach((cell, offset) => line(cells[offset], cell, '#5596a56b', .055));
      });
    } else if (rule.kind === 'thermo' || rule.kind === 'renban') {
      const color = rule.kind === 'thermo' ? '#89969ca0' : '#9676b988';
      cells.slice(1).forEach((cell, index) => line(cells[index], cell, color, .17));
      if (rule.kind === 'thermo' && clear(cells[0])) marks.push({ type: 'circle', ...center(cells[0]), radius: .31, color, fill: true });
    } else if (rule.kind === 'cage') {
      const cage = new Set(cells);
      const color = '#46685e';
      for (const cell of cells) {
        if (!clear(cell)) continue;
        const x = column(cell), y = row(cell);
        const left = x > 0 && cage.has(cell - 1), right = x < 8 && cage.has(cell + 1);
        const above = y > 0 && cage.has(cell - 9), below = y < 8 && cage.has(cell + 9);
        const edges = [
          [above, x + (left ? 0 : .09), y + .09, x + (right ? 1 : .91), y + .09],
          [below, x + (left ? 0 : .09), y + .91, x + (right ? 1 : .91), y + .91],
          [left, x + .09, y + (above ? 0 : .09), x + .09, y + (below ? 1 : .91)],
          [right, x + .91, y + (above ? 0 : .09), x + .91, y + (below ? 1 : .91)],
        ] as const;
        for (const [inside, x, y, toX, toY] of edges) if (!inside) marks.push({ type: 'line', x, y, toX, toY, color, width: .025, dashed: true });
      }
      const anchor = Math.min(...cells);
      if (clear(anchor)) label(column(anchor) + .26, row(anchor) + .23, String(rule.value), .23);
    } else if (rule.kind === 'odd' || rule.kind === 'even') {
      if (!clear(cells[0])) continue;
      if (rule.kind === 'odd') marks.push({ type: 'circle', ...center(cells[0]), radius: .30, color: '#82978d88', fill: true });
      else marks.push({ type: 'rect', x: column(cells[0]) + .22, y: row(cells[0]) + .22, width: .56, height: .56, color: '#82978d88', fill: true });
    } else if (rule.kind === 'sandwich') {
      if (clear(cells[0])) label(column(cells[0]) + .25, row(cells[0]) + .23, `S${rule.value}`, .23, '#76532a');
    } else if (cells.length === 2 && cells.every(clear)) {
      const [a, b] = cells.map(center);
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      if (rule.kind === 'ratio' || rule.kind === 'consecutive') {
        marks.push({ type: 'circle', x, y, radius: .10, color: rule.kind === 'ratio' ? '#253f36' : '#fff', fill: true });
        marks.push({ type: 'circle', x, y, radius: .10, color: '#253f36' });
        if (rule.kind === 'ratio' && rule.value !== 2) label(x, y + .21, `×${rule.value}`, .19);
      } else {
        const value = rule.kind === 'less' ? (a.y === b.y ? a.x < b.x ? '<' : '>' : a.y < b.y ? '∧' : '∨') :
          rule.kind === 'sum' ? rule.value === 5 ? 'V' : rule.value === 10 ? 'X' : `${rule.value}` : `Δ${rule.value}`;
        marks.push({ type: 'rect', x: x - .16, y: y - .13, width: .32, height: .26, color: '#ffffff', fill: true });
        label(x, y, value, .23);
      }
    }
  }
  return marks;
}

export function exportBoardImage(values: number[], variant?: Variant, title?: string, setter?: string, visible?: Set<number>, annotations: Mark[] = []) {
  const canvas = document.createElement('canvas');
  const side = 900;
  const inset = 20;
  const top = title || setter ? 87 : inset;
  canvas.width = side + inset * 2;
  canvas.height = side + top + inset;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#253f36';
  ctx.textAlign = 'left';
  ctx.font = '700 34px system-ui';
  if (title) ctx.fillText(title, inset, 43, side);
  ctx.font = '20px system-ui';
  if (setter) ctx.fillText(`by ${setter}`, inset, title ? 72 : 44, side);
  ctx.translate(inset, top);
  const unit = side / 9;
  for (const cell of CELLS) {
    const x = column(cell) * unit, y = row(cell) * unit;
    ctx.fillStyle = visible && !visible.has(cell) ? '#72827a' : '#ffffff';
    ctx.fillRect(x, y, unit, unit);
    ctx.beginPath();
    ctx.strokeStyle = thickEdge(cell, 'right', variant) ? '#253f36' : '#a7b8af';
    ctx.lineWidth = thickEdge(cell, 'right', variant) ? 3 : 1;
    ctx.moveTo(x + unit, y); ctx.lineTo(x + unit, y + unit); ctx.stroke();
    ctx.beginPath();
    ctx.strokeStyle = thickEdge(cell, 'bottom', variant) ? '#253f36' : '#a7b8af';
    ctx.lineWidth = thickEdge(cell, 'bottom', variant) ? 3 : 1;
    ctx.moveTo(x, y + unit); ctx.lineTo(x + unit, y + unit); ctx.stroke();
  }
  ctx.strokeStyle = '#253f36'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, side, side);
  for (const mark of [...puzzleMarks(variant, visible), ...annotations]) {
    const x = mark.x * unit, y = mark.y * unit;
    ctx.fillStyle = ctx.strokeStyle = mark.color;
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    if (mark.type === 'line') {
      ctx.beginPath();
      ctx.lineWidth = Math.max(1, mark.width * unit);
      ctx.setLineDash(mark.dashed ? [5, 4] : []);
      ctx.moveTo(x, y); ctx.lineTo(mark.toX * unit, mark.toY * unit); ctx.stroke();
    } else if (mark.type === 'circle') {
      ctx.beginPath(); ctx.arc(x, y, mark.radius * unit, 0, Math.PI * 2);
      if (mark.fill) ctx.fill(); else ctx.stroke();
    } else if (mark.type === 'rect') {
      if (mark.fill) ctx.fillRect(x, y, mark.width * unit, mark.height * unit);
      else ctx.strokeRect(x, y, mark.width * unit, mark.height * unit);
    } else {
      ctx.font = `700 ${mark.size * unit}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(mark.text, x, y);
    }
  }
  ctx.font = '650 55px system-ui'; ctx.fillStyle = '#152921'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const cell of CELLS) if (values[cell] && (!visible || visible.has(cell))) {
    const { x, y } = center(cell);
    ctx.fillText(String(values[cell]), x * unit, y * unit);
  }
  canvas.toBlob(blob => {
    if (!blob) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'sudoku-studio-board.png';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
}
