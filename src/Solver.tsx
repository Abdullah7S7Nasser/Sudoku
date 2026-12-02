import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ListChecks, Upload } from 'lucide-react';
import { CELLS, FULL, getCandidates, TECHNIQUES, type Step, type Technique } from './engine';
import type { Session } from './game';
import { runEngine } from './worker-client';
import { errorMessage } from './ui';
import Board from './Board';
import { variantCandidates, visibleCells } from './variants';

type Analysis = Awaited<ReturnType<typeof runEngine<'analysis'>>>;
type Moves = Awaited<ReturnType<typeof runEngine<'moves'>>>;
const allTechniques = Object.keys(TECHNIQUES) as Technique[];
const clear = CELLS.map(() => 0);

export default function Solver({ session, onPlay, onImport, onLearn }: {
  session: Session; onPlay: () => void; onImport: () => void; onLearn: (technique: Technique) => void;
}) {
  const [source, setSource] = useState<'current' | 'original'>('current');
  const [result, setResult] = useState<Analysis>();
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [selection, setSelection] = useState([0]);
  const [tab, setTab] = useState<'summary' | 'list' | 'moves'>('summary');
  const [selected, setSelected] = useState<Step>();
  const [available, setAvailable] = useState<Moves>();
  const [movesError, setMovesError] = useState('');
  const [enabled, setEnabled] = useState(allTechniques);
  const [useNotes, setUseNotes] = useState(false);
  const values = source === 'current' ? session.history.board.values : session.puzzle.givens;
  const removed = useMemo(() => {
    if (source === 'original') return clear;
    const { removed, center } = session.history.board;
    if (!useNotes) return removed;
    return removed.map((mask, cell) => center[cell] ? mask | (FULL & ~center[cell]) : mask);
  }, [session.history.board, source, useNotes]);
  const unique = Boolean(session.puzzle.solution);
  const variant = session.puzzle.variant;
  const profile = useMemo(() => ({ unique, techniques: enabled, variant }), [enabled, unique, variant]);
  const custom = enabled.length !== allTechniques.length || (source === 'current' && useNotes);

  useEffect(() => {
    const controller = new AbortController();
    setResult(undefined);
    setError('');
    setIndex(0);
    if (variant?.fog) return;
    runEngine('analysis', values, removed, controller.signal, profile).then(setResult).catch(error => {
      if (!controller.signal.aborted) setError(errorMessage(error));
    });
    return () => controller.abort();
  }, [profile, removed, values, variant]);

  const trace = result?.trace;
  const position = trace?.frames[index];
  const step = tab === 'moves' ? selected : trace?.steps[index];
  useEffect(() => {
    setSelected(undefined);
    setAvailable(undefined);
    setMovesError('');
    if (tab !== 'moves' || !position) return;
    const controller = new AbortController();
    runEngine('moves', position.values, position.removed, controller.signal, profile).then(setAvailable).catch(error => {
      if (!controller.signal.aborted) setMovesError(errorMessage(error));
    });
    return () => controller.abort();
  }, [position, profile, tab]);

  const board = { ...(position ?? { values, removed }), center: clear, corner: clear };
  const counts = trace?.steps.reduce<Partial<Record<Technique, number>>>((total, item) => {
    total[item.technique] = (total[item.technique] ?? 0) + 1;
    return total;
  }, {});
  const exactLabel = { unique: 'Unique solution', multiple: 'Multiple solutions', none: 'No solution', invalid: 'Conflicting digits', limit: 'Analysis limit reached' };

  return (
    <main className="workspace solver" id="main-content" tabIndex={-1}>
      <div className="workspace-heading">
        <div><h1>Sudoku solver</h1><p>Explore the logic one move at a time.</p></div>
        <div className="heading-actions">
          <button className="button secondary" onClick={onImport}><Upload size={17} /> Import</button>
          <button className="button secondary" onClick={onPlay}>Back to play</button>
        </div>
      </div>
      <div className="workspace-body">
        <section className="board-section" aria-label="Solver grid">
          <Board board={board} givens={session.puzzle.givens} selection={selection} onSelect={cell => setSelection([cell])}
            candidates={variant ? variant.fog ? undefined : variantCandidates(board.values, variant, board.removed) : getCandidates(board.values, board.removed)}
            variant={variant} visible={visibleCells(variant, session.history.board.values, session.puzzle.solution, session.puzzle.givens)}
            notation="grid" step={step} label="Solver board" />
          <div className="board-footer">
            <span>{trace?.steps.length ?? 0} logic steps</span>
            <label className="source-picker">Analyze <select aria-label="Analyze" value={source} onChange={event => setSource(event.target.value as typeof source)}>
              <option value="current">Current position</option><option value="original">Original puzzle</option>
            </select></label>
          </div>
        </section>
        <aside className="controls">
          <section className="tool-card solver-card" aria-label="Solve timeline">
            <div className="card-heading"><ListChecks size={19} /><h2>Solve path</h2></div>
            <p role="status">{variant?.fog ? 'Play to reveal the clues. Solver analysis is hidden for fog puzzles.' : error || (result ? exactLabel[result.exact.status] : 'Analyzing puzzle…')}</p>
            {!variant?.fog && <p>{session.puzzle.givens.filter(Boolean).length} givens</p>}
            {variant && !variant.fog && <p>Solution count uses this puzzle’s full rule set. The variant timeline shows the deductions supported for this position.</p>}
            {trace && <>
              <div className="mode-control" role="group" aria-label="Solver view">
                {(['summary', 'list', 'moves'] as const).map(item => <button key={item} aria-pressed={tab === item} className={tab === item ? 'current' : ''}
                  onClick={() => setTab(item)}>{{ summary: 'Summary', list: 'Move list', moves: 'Available' }[item]}</button>)}
              </div>
              <div className="timeline">
                <button className="icon-button" aria-label="Previous step" disabled={index === 0} onClick={() => setIndex(index - 1)}><ChevronLeft size={19} /></button>
                <input type="range" aria-label="Solve step" min={0} max={trace.steps.length} value={index} onChange={event => setIndex(Number(event.target.value))} />
                <button className="icon-button" aria-label="Next step" disabled={index >= trace.steps.length} onClick={() => setIndex(index + 1)}><ChevronRight size={19} /></button>
              </div>
              <p className="step-count">Move {index} of {trace.steps.length}</p>
              <div className="hint-details" aria-live="polite">
                {step ? <><strong>{TECHNIQUES[step.technique].name}</strong><p>{step.explanation}</p>
                  <button className="text-button" onClick={() => onLearn(step.technique)}>Read the lesson</button></>
                  : <p>{tab === 'moves' && index < trace.steps.length ? 'Select an available deduction to see its evidence.' :
                    trace.solved ? 'The puzzle is complete.' : enabled.length ? 'No further deductions were found with this profile.' : 'Enable at least one technique to continue.'}</p>}
              </div>
              {tab === 'summary' && <>
                {trace.difficulty && <p>{custom ? 'Custom-path difficulty' : 'Difficulty from this position'} · {trace.difficulty}</p>}
                <p>{custom ? 'Custom profile' : trace.profile} · {trace.work} work points</p>
                {counts && <ul className="solver-counts">{Object.entries(counts).map(([id, count]) => <li key={id}>{TECHNIQUES[id as Technique].name} <strong>{count}</strong></li>)}</ul>}
              </>}
              {tab === 'list' && <ol className="solver-moves">{trace.steps.map((item, stepIndex) => <li key={stepIndex}>
                <button className="topic-link" aria-current={index === stepIndex ? 'step' : undefined} onClick={() => setIndex(stepIndex)}>
                  <span>{stepIndex + 1}. {TECHNIQUES[item.technique].name}</span></button>
              </li>)}</ol>}
              {tab === 'moves' && <>
                <p role="status">{movesError || (available ? `${available.moves.length} deductions found${available.truncated ? ' · result limit reached' : ''}` : 'Looking for available deductions…')}</p>
                {available && <ul className="solver-moves">{available.moves.map((item, moveIndex) => <li key={moveIndex}>
                  <button className="topic-link" aria-pressed={item === selected} onClick={() => setSelected(item)}>
                    {TECHNIQUES[item.technique].name}<span className="topic-count">{item.placements.length || item.eliminations.length}</span></button>
                </li>)}</ul>}
              </>}
            </>}
          </section>
          {!variant && <details className="tool-card solver-options">
            <summary>Analysis options</summary>
            {source === 'current' && <label><input type="checkbox" checked={useNotes} onChange={event => setUseNotes(event.target.checked)} /> Treat center notes as complete candidate lists</label>}
            <div className="utility-actions">
              <button className="text-button" onClick={() => setEnabled(allTechniques)}>Enable all</button>
              <button className="text-button" onClick={() => setEnabled([])}>Clear all</button>
            </div>
            <div className="technique-options">{allTechniques.map(id => <label key={id}><input type="checkbox" checked={enabled.includes(id)} onChange={event => {
              setEnabled(event.target.checked ? [...enabled, id] : enabled.filter(item => item !== id));
            }} />{TECHNIQUES[id].name}</label>)}</div>
          </details>}
        </aside>
      </div>
    </main>
  );
}
