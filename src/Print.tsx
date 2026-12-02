import { useState } from 'react';
import { Printer } from 'lucide-react';
import Board from './Board';
import catalog from './catalog.json';
import { CELLS } from './engine';
import { parsePuzzleInput } from './puzzle-format';
import { ruleLabels, type StudioPuzzle } from './variants';
import { errorMessage } from './ui';

const bands = ['Easy', 'Medium', 'Hard'] as const;
const blank = CELLS.map(() => 0);

export default function Print() {
  const [mode, setMode] = useState<'single' | 'mixed' | 'custom'>('single');
  const [difficulty, setDifficulty] = useState<(typeof bands)[number]>('Easy');
  const [perPage, setPerPage] = useState(2);
  const [pages, setPages] = useState(1);
  const [paper, setPaper] = useState('A4');
  const [input, setInput] = useState('');
  const [custom, setCustom] = useState<StudioPuzzle[]>([]);
  const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const puzzles = mode === 'custom' ? custom : Array.from({ length: perPage * pages }, (_, index): StudioPuzzle => {
    const band = mode === 'mixed' ? bands[index % bands.length] : difficulty;
    const position = mode === 'mixed' ? Math.floor(index / bands.length) : index;
    const grid = catalog[band][(position + offset) % catalog[band].length];
    return { givens: [...grid].map(Number), title: band };
  });
  const sheets = Array.from({ length: Math.ceil(puzzles.length / perPage) }, (_, index) => puzzles.slice(index * perPage, (index + 1) * perPage));

  function load(text: string) {
    try {
      let entries: StudioPuzzle[];
      if (text.trim().startsWith('[')) {
        const data = JSON.parse(text);
        if (!Array.isArray(data) || data.length > 72) throw new Error('Choose a batch with up to 72 puzzles.');
        entries = data.map(item => parsePuzzleInput(JSON.stringify(item)));
      } else {
        const source = text.trim().startsWith('{') ? [text] : text.split('\n').map(line => line.trim()).filter(Boolean);
        if (source.length > 72) throw new Error('Enter up to 72 puzzles.');
        entries = source.map(parsePuzzleInput);
      }
      if (!entries.length) throw new Error('Enter at least one puzzle.');
      if (entries.some(puzzle => puzzle.variant?.fog)) throw new Error('Fog puzzles rely on interactive reveal. Choose a puzzle without fog for paper.');
      setCustom(entries);
      setError('');
    } catch (error) {
      setError(errorMessage(error));
    }
  }

  return <main className="workspace print-page" id="main-content" tabIndex={-1}>
    <div className="workspace-heading print-settings"><div><h1>Print Sudoku</h1><p>Set up a puzzle sheet for paper or PDF.</p></div>
      <button className="button primary" disabled={!sheets.length} onClick={() => window.print()}><Printer size={18} /> Print</button></div>
    <section className="tool-card print-settings" aria-label="Print settings">
      <div className="print-fields">
        <label className="constructor-field">Puzzle selection<select value={mode} onChange={event => setMode(event.target.value as typeof mode)}>
          <option value="single">Single difficulty</option><option value="mixed">Mixed difficulty</option><option value="custom">Custom puzzles</option></select></label>
        {mode === 'single' && <label className="constructor-field">Difficulty<select value={difficulty} onChange={event => setDifficulty(event.target.value as typeof difficulty)}>
          {bands.map(band => <option key={band}>{band}</option>)}</select></label>}
        <label className="constructor-field">Puzzles per page<select value={perPage} onChange={event => setPerPage(Number(event.target.value))}>
          {[1, 2, 6].map(value => <option key={value}>{value}</option>)}</select></label>
        {mode !== 'custom' && <label className="constructor-field">Pages<select value={pages} onChange={event => setPages(Number(event.target.value))}>
          {[1, 2, 3, 4, 5, 6].map(value => <option key={value}>{value}</option>)}</select></label>}
        <label className="constructor-field">Paper<select value={paper} onChange={event => setPaper(event.target.value)}>
          <option>A4</option><option>Letter</option></select></label>
      </div>
      {mode !== 'custom' ? <button className="text-button" onClick={() => setOffset(value => (value + perPage * pages) % catalog.Easy.length)}>Pick different puzzles</button> :
        <div className="print-custom">
          <label className="constructor-field">Puzzles<textarea rows={4} value={input} onChange={event => setInput(event.target.value)}
            placeholder="One classic grid or Studio link per line" /></label>
          <button className="button secondary" onClick={() => load(input)}>Load custom puzzles</button>
          <label className="constructor-field">Upload a puzzle or batch<input type="file" accept=".json,.txt,application/json,text/plain" onChange={async event => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 1_000_000) { setError('Choose a file under 1 MB.'); return; }
            load(await file.text());
          }} /></label>
        </div>}
      {error && <p role="alert">{error}</p>}
    </section>
    <style>{`@page { size: ${paper} portrait; margin: 12mm; }`}</style>
    <section className="print-preview" aria-label="Print preview">
      {sheets.map((sheet, index) => <article className={`print-sheet print-layout-${perPage}`} key={index}>
        {sheet.map((puzzle, position) => <figure className="print-puzzle" key={position}>
          <figcaption><strong>{puzzle.title ?? 'Sudoku'}</strong>{puzzle.setter && <span>by {puzzle.setter}</span>}</figcaption>
          <Board readOnly board={{ values: puzzle.givens, center: blank, corner: blank, removed: blank }} givens={puzzle.givens} variant={puzzle.variant}
            selection={[]} onSelect={() => {}} label={`Printable puzzle ${index * perPage + position + 1}`} />
          {puzzle.variant && <p className="print-rule-caption">
            {puzzle.variant.base === 'latin' ? 'Rows and columns use digits 1–9. ' :
              puzzle.variant.base === 'jigsaw' ? 'Rows, columns, and irregular regions use digits 1–9. ' : ''}
            {[...new Set(puzzle.variant.rules.map(rule => rule.kind === 'entropy' ? 'Each 2×2 includes low, middle, and high digits.' : ruleLabels[rule.kind]))].join(' · ')}
          </p>}
        </figure>)}
      </article>)}
    </section>
  </main>;
}
