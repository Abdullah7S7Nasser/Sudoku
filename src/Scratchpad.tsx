import { useEffect, useState } from 'react';
import Board from './Board';
import { CELLS, column, DIGITS, digits, row } from './engine';
import { editBoard, type BoardState, type InputMode } from './game';
import { parsePuzzleInput } from './puzzle-format';
import { errorMessage } from './ui';
import { exportBoardImage, type Mark } from './variant-marks';

const blank = CELLS.map(() => 0);
const colors = ['#a7d7c475', '#f3d47180', '#bcb4e480', '#f2a6a080', '#91c7ef80'];
type Diagram = { board: BoardState; labels: string[]; shades: number[]; links: { from: number; to: number; dashed: boolean }[] };
const fresh: Diagram = {
  board: { values: blank, center: blank, corner: blank, removed: blank }, labels: CELLS.map(() => ''), shades: blank, links: [],
};

export default function Scratchpad({ scope, back }: { scope?: string; back: () => void }) {
  const key = `sudoku-studio-scratchpad:${scope ?? 'guest'}`;
  const [diagram, setDiagram] = useState<Diagram>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (stored?.board?.values?.length === 81 && stored.labels?.length === 81 && stored.shades?.length === 81 && Array.isArray(stored.links)) return stored;
    } catch { /* Start with a blank diagram if this device cannot restore it. */ }
    return fresh;
  });
  const [history, setHistory] = useState<Diagram[]>([]);
  const [selected, setSelected] = useState([0]);
  const [mode, setMode] = useState<InputMode>('digit');
  const [text, setText] = useState('');
  const [paste, setPaste] = useState('');
  const [error, setError] = useState('');
  const [links, setLinks] = useState(true);
  const [multi, setMulti] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(diagram)); } catch { /* The scratchpad remains usable during this visit. */ }
  }, [key, diagram]);

  function update(next: Diagram) {
    setHistory(previous => [...previous.slice(-49), diagram]);
    setDiagram(next);
    setError('');
  }
  function put(digit: number, selection = selected) {
    if (!selection.length) return;
    const board = editBoard(diagram.board, blank, selection, mode, digit);
    update({ ...diagram, board, labels: mode === 'digit' && digit ? diagram.labels.map((label, cell) => selection.includes(cell) ? '' : label) : diagram.labels });
  }
  function link(dashed: boolean) {
    if (selected.length !== 2) return;
    update({ ...diagram, links: [...diagram.links, { from: selected[0], to: selected[1], dashed }] });
  }

  const marks: Mark[] = [];
  for (const cell of CELLS) {
    const { shades, labels } = diagram;
    if (shades[cell]) marks.push({ type: 'rect', x: column(cell) + .04, y: row(cell) + .04, width: .92, height: .92,
      color: colors[shades[cell] - 1], fill: true });
    if (labels[cell]) marks.push({ type: 'text', x: column(cell) + .5, y: row(cell) + .5, text: labels[cell], size: .35, color: '#264338' });
  }
  if (links) for (const { from, to, dashed } of diagram.links) marks.push({ type: 'line', x: column(from) + .5, y: row(from) + .5,
    toX: column(to) + .5, toY: row(to) + .5, width: .045, color: '#226e65a8', dashed });
  const noteMarks: Mark[] = CELLS.flatMap(cell => {
    if (diagram.board.values[cell]) return [];
    const centered = digits(diagram.board.center[cell]).join(' ');
    const color = '#264338';
    const notes: Mark[] = digits(diagram.board.corner[cell]).map(digit => ({
      type: 'text', x: column(cell) + ((digit - 1) % 3 + .5) / 3, y: row(cell) + (Math.floor((digit - 1) / 3) + .5) / 3,
      text: String(digit), size: .17, color,
    }));
    if (centered) notes.push({ type: 'text', x: column(cell) + .5, y: row(cell) + .5, text: centered, size: .17, color });
    return notes;
  });
  return <main className="workspace constructor-page" id="main-content" tabIndex={-1}>
    <div className="workspace-heading"><div><h1>Edit diagram</h1><p>Use a separate scratchpad for notes and solving diagrams.</p></div>
      <button className="button secondary" onClick={back}>Back to Constructor</button></div>
    <div className="workspace-body">
      <section className="board-section">
        <Board board={diagram.board} givens={blank} selection={selected}
          onSelect={(cell, extend) => setSelected(previous => extend || multi ? previous.includes(cell) ? previous.filter(item => item !== cell) : [...previous, cell] : [cell])}
          onKey={(event, cell) => { if (/^[0-9]$/.test(event.key)) { event.preventDefault(); put(Number(event.key), selected.includes(cell) ? selected : [cell]); } }}
          annotations={marks} label="Diagram board" />
      </section>
      <aside className="controls">
        <section className="tool-card coaching-card">
          <div className="card-heading"><h2>Mark the grid</h2><button className="selection-button" aria-pressed={multi} onClick={() => setMulti(!multi)}>Multi-select</button></div>
          <div className="mode-control">
            {(['digit', 'center', 'corner'] as const).map(item => <button key={item} aria-pressed={mode === item} className={mode === item ? 'current' : ''}
              onClick={() => setMode(item)}>{{ digit: 'Digits', center: 'Center', corner: 'Corner' }[item]}</button>)}
          </div>
          <div className="number-pad">{DIGITS.map(digit => <button key={digit} aria-label={`Mark ${digit}`} onClick={() => put(digit)}>{digit}</button>)}</div>
          <div className="utility-actions">
            <button className="text-button" onClick={() => put(0)}>Erase</button>
            <button className="text-button" disabled={!history.length} onClick={() => { setDiagram(history.at(-1)!); setHistory(history.slice(0, -1)); }}>Undo</button>
          </div>
          <label className="constructor-field">Cell label<input value={text} maxLength={4} onChange={event => setText(event.target.value)} /></label>
          <button className="text-button" onClick={() => update({ ...diagram,
            board: editBoard(diagram.board, blank, selected, 'digit', 0),
            labels: diagram.labels.map((label, cell) => selected.includes(cell) ? text : label) })}>Apply label</button>
          <div className="shade-options" role="group" aria-label="Cell color">
            {colors.map((color, index) => <button key={color} className="icon-button" style={{ background: color }} aria-label={`Apply color ${index + 1}`}
              onClick={() => update({ ...diagram, shades: diagram.shades.map((shade, cell) => selected.includes(cell) ? index + 1 : shade) })} />)}
          </div>
          <div className="utility-actions">
            <button className="text-button" disabled={selected.length !== 2} onClick={() => link(false)}>Draw strong link</button>
            <button className="text-button" disabled={selected.length !== 2} onClick={() => link(true)}>Draw weak link</button>
            <button className="text-button" aria-pressed={!links} onClick={() => setLinks(!links)}>{links ? 'Hide links' : 'Show links'}</button>
          </div>
        </section>
        <section className="tool-card coaching-card">
          <label className="constructor-field">Load digits or Studio puzzle<textarea rows={3} value={paste} onChange={event => setPaste(event.target.value)} /></label>
          <div className="utility-actions">
            <button className="text-button" onClick={() => {
              try { update({ ...fresh, board: { ...fresh.board, values: parsePuzzleInput(paste).givens } }); } catch (error) { setError(errorMessage(error)); }
            }}>Load digits</button>
            <button className="text-button" onClick={() => exportBoardImage(diagram.board.values, undefined, undefined, undefined, undefined, [...marks, ...noteMarks])}>Save diagram PNG</button>
            <button className="text-button" onClick={() => { if (window.confirm('Clear this diagram?')) update(fresh); }}>Clear</button>
          </div>
          {error && <p role="alert">{error}</p>}
        </section>
      </aside>
    </div>
  </main>;
}
