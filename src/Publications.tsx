import { useEffect, useState } from 'react';
import { CalendarDays, Check, ChevronRight, Grid2X2, Layers, Share2 } from 'lucide-react';
import Board from './Board';
import { CELLS } from './engine';
import {
  archiveMonths, collections, dailyArchive, dailyPuzzle, formatDay, formatMonth, publicationKey, publicationRoute, utcDay,
  type PublishedPuzzle,
} from './publications';
import type { LearningProgress } from './storage';

type PublicationView = 'daily' | 'collections';
type Props = {
  view: PublicationView;
  detail?: string;
  progress: LearningProgress;
  navigate: (view: PublicationView, detail?: string) => void;
  open: (puzzle: PublishedPuzzle) => void;
};

const clear = CELLS.map(() => 0);

function useToday() {
  const [today, setToday] = useState(utcDay);
  useEffect(() => {
    const update = () => setToday(utcDay());
    const timer = window.setInterval(update, 10_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return today;
}

function PuzzlePreview({ puzzle, solved, open }: { puzzle: PublishedPuzzle; solved: boolean; open: () => void }) {
  const values = [...puzzle.grid].map(Number);
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const date = puzzle.ref.kind === 'daily' ? formatDay(puzzle.ref.date) : undefined;
  const route = publicationRoute(puzzle.ref);
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = `${route.view}/${route.detail}`;
  return (
    <section className="publication-preview" aria-label={puzzle.title}>
      <div className="board-section">
        <Board board={{ values, center: clear, corner: clear, removed: clear }} givens={values} selection={[]} onSelect={() => {}}
          label="Puzzle preview" readOnly />
      </div>
      <div className="publication-description">
        {date && <p className="publication-date">{date}</p>}
        <h2>{puzzle.title}</h2>
        <div className="publication-meta">
          <span className={`difficulty difficulty-${puzzle.difficulty.toLowerCase()}`}>{puzzle.difficulty}</span>
          {solved && <span className="completed-label"><Check size={15} /> Solved</span>}
        </div>
        <button className="button primary" onClick={open}>{solved ? 'Open solved puzzle' : 'Play puzzle'}</button>
        <div className="publication-share">
          <button className="text-button" onClick={async () => {
            try { await navigator.clipboard.writeText(url.href); setCopied(true); }
            catch { setShowLink(true); }
          }}><Share2 size={16} />{copied ? 'Link copied' : 'Copy puzzle link'}</button>
          {showLink && <input className="text-field full-width" aria-label="Puzzle link" readOnly value={url.href} onFocus={event => event.currentTarget.select()} />}
        </div>
      </div>
    </section>
  );
}

function puzzleRow(puzzle: PublishedPuzzle, label: string, solved: boolean, navigate: Props['navigate']) {
  const route = publicationRoute(puzzle.ref);
  return <button key={publicationKey(puzzle.ref)} className="topic-link publication-row" onClick={() => navigate(route.view, route.detail)}>
    <span>{label}<small>{puzzle.difficulty}</small></span>
    {solved && <span className="completed-label"><Check size={15} /> Solved</span>}
    <ChevronRight size={17} />
  </button>;
}

function Archive({ selected, progress, navigate, today }: { selected?: string; progress: LearningProgress; navigate: Props['navigate']; today: string }) {
  const [month, setMonth] = useState((selected ?? today).slice(0, 7));
  const months = archiveMonths(today);
  return <section className="tool-card publication-archive">
    <div className="card-heading">
      <CalendarDays size={18} /><h2>Daily archive</h2>
      <select aria-label="Archive month" value={month} onChange={event => setMonth(event.target.value)}>
        {months.map(value => <option value={value} key={value}>{formatMonth(value)}</option>)}
      </select>
    </div>
    {dailyArchive(month, today).map(puzzle => puzzleRow(puzzle, formatDay(puzzle.ref.kind === 'daily' ? puzzle.ref.date : today),
      Boolean(progress[publicationKey(puzzle.ref)]), navigate))}
  </section>;
}

export default function Publications({ view, detail, progress, navigate, open }: Props) {
  const today = useToday();
  if (view === 'daily') {
    const puzzle = (detail ? dailyPuzzle(detail, today) : undefined) ?? dailyPuzzle(today, today);
    const selected = puzzle?.ref.kind === 'daily' ? puzzle.ref.date : undefined;
    return <main className="workspace publication-page" id="main-content" tabIndex={-1}>
      <div className="workspace-heading">
        <div><h1>Daily Sudoku</h1><p>One classic puzzle each day, released at midnight UTC.</p></div>
        {selected !== today && <button className="button secondary" onClick={() => navigate('daily')}>Today’s puzzle</button>}
      </div>
      {detail && detail !== selected && <p className="status-notice">That date is unavailable. Showing the latest puzzle.</p>}
      {!puzzle && <p className="status-notice">Daily puzzles are available from January 1, 2026.</p>}
      {puzzle && <PuzzlePreview key={`daily-preview:${selected}`} puzzle={puzzle} solved={!!progress[publicationKey(puzzle.ref)]} open={() => open(puzzle)} />}
      <Archive key={`daily-archive:${selected}`} selected={selected} progress={progress} navigate={navigate} today={today} />
    </main>;
  }
  const [id, entry] = detail?.split('/') ?? [];
  const collection = collections.find(item => item.id === id);
  const puzzle = collection?.puzzles.find(item => item.ref.kind === 'collection' && item.ref.puzzle === entry);
  if (collection) return <main className="workspace publication-page" id="main-content" tabIndex={-1}>
    <button className="text-button section-back" onClick={() => navigate('collections')}>All collections</button>
    <div className="workspace-heading"><div><h1>{collection.title}</h1><p>{collection.description}</p></div>
      <span className="publication-count">{collection.puzzles.filter(item => progress[publicationKey(item.ref)]).length} of {collection.puzzles.length} solved</span>
    </div>
    {puzzle && <PuzzlePreview key={entry} puzzle={puzzle} solved={!!progress[publicationKey(puzzle.ref)]} open={() => open(puzzle)} />}
    <section className="tool-card publication-archive" aria-label={`${collection.title} puzzles`}>
      {collection.puzzles.map(item => puzzleRow(item, item.title, Boolean(progress[publicationKey(item.ref)]), navigate))}
    </section>
  </main>;
  return <main className="workspace publication-page" id="main-content" tabIndex={-1}>
    <div className="workspace-heading"><div><h1>Sudoku collections</h1><p>Original puzzle sets to work through at your own pace.</p></div></div>
    <div className="collection-grid">
      {collections.map(item => {
        const count = item.puzzles.filter(puzzle => progress[publicationKey(puzzle.ref)]).length;
        return <button className={`collection-card collection-${item.tone}`} key={item.id} onClick={() => navigate('collections', item.id)}>
          <div className="collection-card-art" aria-hidden><Grid2X2 size={36} /><Layers size={22} /></div>
          <div className="collection-card-copy">
            <h2>{item.title}</h2><p>{item.description}</p>
            <span>{count} of {item.puzzles.length} solved</span>
            <div className="progress-track" aria-hidden><span style={{ width: `${count / item.puzzles.length * 100}%` }} /></div>
          </div>
        </button>;
      })}
    </div>
  </main>;
}
