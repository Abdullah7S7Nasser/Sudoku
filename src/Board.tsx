import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { bit, box, CELLS, column, DIGITS, digits, row, type Step } from './engine';
import type { BoardState } from './game';
import { puzzleMarks, thickEdge, type Mark } from './variant-marks';
import type { Variant } from './variants';

type Props = {
  board: BoardState;
  givens: number[];
  selection: number[];
  onSelect: (cell: number, extend: boolean) => void;
  onKey?: (event: KeyboardEvent<HTMLButtonElement>, cell: number) => void;
  candidates?: number[];
  errors?: Set<number>;
  step?: Step;
  label?: string;
  readOnly?: boolean;
  notation?: 'inline' | 'grid';
  variant?: Variant;
  visible?: Set<number>;
  annotations?: Mark[];
};

export default function Board({ board, givens, selection, onSelect, onKey, candidates, errors, step, label = 'Sudoku board', readOnly,
  notation = 'inline', variant, visible, annotations }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selectedCell = selection.at(-1) ?? 0;
  const active = visible && !visible.has(selectedCell) ? visible.values().next().value ?? selectedCell : selectedCell;
  const target = board.values[active];
  const evidence = new Set(step?.evidence);
  const deductions = new Set([...(step?.placements ?? []), ...(step?.eliminations ?? [])].map(item => item.cell));

  function handleKey(event: KeyboardEvent<HTMLButtonElement>, cell: number) {
    const offset: Record<string, number> = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 };
    if (event.key in offset) {
      event.preventDefault();
      const next = cell + offset[event.key];
      if (next < 0 || next > 80 || Math.abs(column(next) - column(cell)) > 1) return;
      onSelect(next, event.shiftKey);
      refs.current[next]?.focus();
      return;
    }
    onKey?.(event, cell);
  }

  return (
    <div className="board" role="grid" aria-label={label} aria-rowcount={9} aria-colcount={9}>
      {DIGITS.map(r => (
        <div role="row" className="board-row" key={r}>
          {CELLS.slice((r - 1) * 9, r * 9).map(cell => {
            const c = column(cell);
            const fogged = visible && !visible.has(cell);
            const value = board.values[cell];
            const selected = !readOnly && selection.includes(cell);
            const peer = !readOnly && selection.length > 0 && (row(cell) === row(active) || c === column(active) || box(cell) === box(active));
            const match = !readOnly && target && value === target;
            const isError = errors?.has(cell);
            const corner = board.corner[cell];
            const center = board.center[cell];
            const auto = candidates?.[cell] ?? 0;
            const display = center || auto;
            const eliminated = step?.eliminations.filter(move => move.cell === cell).map(move => move.digit) ?? [];
            const className = [
              'cell', givens[cell] && 'given', selected && 'selected', peer && 'peer', match && 'match',
              evidence.has(cell) && 'evidence', deductions.has(cell) && 'deduction', isError && 'error',
              thickEdge(cell, 'right', variant) && 'box-right', thickEdge(cell, 'bottom', variant) && 'box-bottom', fogged && 'fogged',
              c === 8 && 'last-column', r === 9 && 'last-row',
            ].filter(Boolean).join(' ');
            const details = [value ? `${value}${givens[cell] ? ', given' : ''}` : 'empty'];
            if (center) details.push(`center notes ${digits(center).join(', ')}`);
            if (corner) details.push(`corner notes ${digits(corner).join(', ')}`);
            if (!center && auto) details.push(`candidates ${digits(auto).join(', ')}`);
            if (isError) details.push('conflict');
            if (evidence.has(cell)) details.push('hint evidence');
            if (deductions.has(cell)) details.push('hint target');
            return (
              <button type="button" key={cell} ref={node => { refs.current[cell] = node; }} className={className}
                role="gridcell" aria-rowindex={r} aria-colindex={c + 1} aria-selected={selected}
                aria-label={`Row ${r}, column ${c + 1}, ${fogged ? 'hidden by fog' : details.join(', ')}`}
                tabIndex={!readOnly && !fogged && cell === active ? 0 : -1} disabled={readOnly || fogged}
                onClick={event => onSelect(cell, event.shiftKey || event.ctrlKey || event.metaKey)}
                onKeyDown={event => handleKey(event, cell)}>
                {!fogged && value > 0 && <span className="cell-value" aria-hidden>{value}</span>}
                {!fogged && !value && !!(corner || eliminated.length || notation === 'grid' && display) && (
                  <span className="corner-notes" aria-hidden>
                    {DIGITS.map(digit => {
                      const shown = (corner | (notation === 'grid' ? display : 0)) & bit(digit);
                      const className = eliminated.includes(digit) ? 'eliminated' : notation === 'grid' && center & bit(digit) ? 'grid-center-note' : undefined;
                      return <span key={digit} className={className}>{shown || eliminated.includes(digit) ? digit : ''}</span>;
                    })}
                  </span>
                )}
                {!fogged && !value && !!display && notation === 'inline' && <span className={`center-notes ${center ? '' : 'automatic'}`} aria-hidden>{digits(display).join(' ')}</span>}
                {!fogged && isError && <span className="conflict-mark" aria-hidden>!</span>}
              </button>
            );
          })}
        </div>
      ))}
      {(variant || annotations?.length) ? <div className="variant-marks" aria-hidden>{[...puzzleMarks(variant, visible), ...(annotations ?? [])].map((mark, index) => {
        const start = { left: `${mark.x / .09}%`, top: `${mark.y / .09}%`, color: mark.color };
        if (mark.type === 'text') return <span key={index} className="variant-label" style={{ ...start, fontSize: `${mark.size / .09}cqw` }}>{mark.text}</span>;
        if (mark.type === 'line') {
          const dx = mark.toX - mark.x, dy = mark.toY - mark.y;
          return <span key={index} className="variant-line" style={{ ...start, width: `${Math.hypot(dx, dy) / .09}%`,
            borderTop: `${mark.width / .09}cqw ${mark.dashed ? 'dashed' : 'solid'} currentColor`, transform: `rotate(${Math.atan2(dy, dx)}rad)` }} />;
        }
        const painted = mark.fill ? { background: mark.color } : { border: '1px solid currentColor' };
        return mark.type === 'circle' ? <span key={index} className="variant-circle" style={{
          ...start, ...painted, width: `${mark.radius * 2 / .09}%`, height: `${mark.radius * 2 / .09}%`,
        }} /> : <span key={index} style={{ ...start, ...painted, width: `${mark.width / .09}%`, height: `${mark.height / .09}%` }} />;
      })}</div> : null}
      {step?.links?.length ? <div className="proof-links" aria-hidden>
        {step.links.map(({ from, to, strong }, index) => {
          const point = (cell: number, digit: number) => {
            const x = column(cell) + ((digit - 1) % 3 + .5) / 3;
            const y = row(cell) + (Math.floor((digit - 1) / 3) + .5) / 3;
            return [x / 9 * 100, y / 9 * 100] as const;
          };
          const [x, y] = point(from.cell, from.digit);
          const [endX, endY] = point(to.cell, to.digit);
          const style: CSSProperties = {
            left: `${x}%`, top: `${y}%`, width: `${Math.hypot(endX - x, endY - y)}%`,
            transform: `rotate(${Math.atan2(endY - y, endX - x)}rad)`,
          };
          return <span key={index} style={style} className={strong ? 'proof-strong' : 'proof-weak'} />;
        })}
      </div> : null}
    </div>
  );
}
