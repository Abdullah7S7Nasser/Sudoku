import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { BookOpen, Check, ChevronRight, Flag, GraduationCap, Lightbulb, LockKeyhole, Search, Target } from 'lucide-react';
import Board from './Board';
import { applyStep, cellName, CELLS, DIGITS, getCandidates, TECHNIQUES, type Step, type Technique } from './engine';
import {
  basics, campaign, campaignNodes, fixturePosition, isTechnique, lessons, practiceFixtures, techniqueGroups,
  type PracticeFixture,
} from './learning';
import type { LearningProgress } from './storage';
import { errorMessage } from './ui';
import { runEngine } from './worker-client';

export type CoachingView = 'learn' | 'practice' | 'campaign';
type Navigator = (mode: CoachingView, detail?: string) => void;
type SharedProps = {
  navigate: Navigator;
  progress: LearningProgress;
  save: (keys: string[]) => Promise<boolean>;
  openPosition: (mode: 'play' | 'solver', fixture: PracticeFixture) => void;
  openCampaignPuzzle: (id: string, puzzle: string) => void;
};

const clear = CELLS.map(() => 0);
const completeKey = (id: string) => `campaign:${id}`;
const evidenceOnly = (step: Step) => ({ ...step, placements: [], eliminations: [] });
const foundationExamples: Record<string, Technique> = {
  rules: 'full-house', notation: 'naked-single', uniqueness: 'unique-rectangle-1', links: 'skyscraper', ratings: 'full-house',
};

function TechniqueIndex({ mode, navigate }: { mode: 'learn' | 'practice'; navigate: Navigator }) {
  const [query, setQuery] = useState('');
  const search = query.trim().toLowerCase();
  const matching = (name: string) => name.toLowerCase().includes(search);
  const topics = Object.entries(basics).filter(([, lesson]) => matching(lesson.title));
  const groups = techniqueGroups.map(group => ({ ...group, items: group.items.filter(id => matching(TECHNIQUES[id].name) || matching(group.title)) }));
  const empty = (!topics.length || mode === 'practice') && groups.every(group => !group.items.length);

  return (
    <main className="workspace coaching-page" id="main-content" tabIndex={-1}>
      <div className="workspace-heading">
        <div><h1>{mode === 'learn' ? 'Learn Sudoku' : 'Practice techniques'}</h1>
          <p>{mode === 'learn' ? 'Explore solving techniques with interactive examples.' : 'Choose a technique and find a valid move on the board.'}</p></div>
        <label className="technique-search"><Search size={17} /><input type="search" placeholder="Search techniques" aria-label="Search techniques" value={query} onChange={event => setQuery(event.target.value)} /></label>
      </div>
      <div className="technique-index">
        {mode === 'learn' && topics.length > 0 && <section className="tool-card technique-group">
          <h2>Foundations</h2>
          {topics.map(([id, lesson]) => <button className="topic-link" key={id} onClick={() => navigate('learn', id)}>{lesson.title}<ChevronRight size={17} /></button>)}
        </section>}
        {groups.filter(group => group.items.length).map(group => <section className="tool-card technique-group" key={group.title}>
          <h2>{group.title}</h2>
          {group.items.map(id => <button className="topic-link" key={id} onClick={() => navigate(mode, id)}>
            {TECHNIQUES[id].name}
            {mode === 'practice' && <span className="topic-count">{practiceFixtures[id].length}</span>}
            <ChevronRight size={17} />
          </button>)}
        </section>)}
      </div>
      {empty && <p role="status" className="status-notice">No techniques match that search.</p>}
    </main>
  );
}

function LessonView({ id, navigate, openPosition, onComplete, onBack, completionLabel }: {
  id: string; navigate: Navigator; openPosition: SharedProps['openPosition']; onComplete?: () => void; onBack: () => void; completionLabel?: string;
}) {
  const technique = isTechnique(id) ? id : undefined;
  const lesson = technique ? lessons[technique] : basics[id];
  const fixture = practiceFixtures[technique ?? foundationExamples[id]][0];
  const [stage, setStage] = useState(0);
  const [selection, setSelection] = useState([0]);
  const position = fixturePosition(fixture);
  const displayed = stage === 3 ? applyStep(position.values, position.removed, fixture.step) : position;
  return (
    <main className="workspace coaching-page" id="main-content" tabIndex={-1}>
      <button className="text-button section-back" onClick={onBack}>{onComplete ? 'Campaign map' : 'All lessons'}</button>
      <div className="workspace-heading"><div><h1>{lesson.title}</h1></div></div>
      <div className="workspace-body">
        <section className="board-section" aria-label="Lesson example">
          <Board board={{ ...displayed, center: clear, corner: clear }} givens={[...fixture.puzzle].map(Number)}
            selection={selection} onSelect={cell => setSelection([cell])} candidates={getCandidates(displayed.values, displayed.removed)}
            notation="grid" step={stage === 2 ? fixture.step : stage === 1 ? evidenceOnly(fixture.step) : undefined} label="Lesson board" />
          <div className="board-footer"><span>Worked example</span>
            <button className="text-button" onClick={() => openPosition('solver', fixture)}>Open in Solver</button>
          </div>
        </section>
        <aside className="controls">
          <section className="tool-card coaching-card">
            <div className="card-heading"><BookOpen size={19} /><h2>How it works</h2></div>
            <p>{lesson.rule}</p>
            <p><strong>Watch for</strong> {lesson.watch}</p>
            {lesson.prerequisite && <button className="text-button" onClick={() => navigate('learn', lesson.prerequisite)}>
              Review {TECHNIQUES[lesson.prerequisite].name}</button>}
          </section>
          <section className="tool-card coach-card coaching-card" aria-label="Worked example walkthrough">
            <div className="card-heading"><Lightbulb size={19} /><h2>Try the example</h2></div>
            <p aria-live="polite">{stage >= 2 ? fixture.step.explanation : stage === 1 ? 'The highlighted cells show the evidence and the target.' : 'Look at the board and identify the move.'}</p>
            {stage < 3 ? <button className="button coach-button" onClick={() => setStage(stage + 1)}>
              {['Show evidence', 'Explain the move', 'Show result'][stage]}
            </button> : <button className="button coach-button" onClick={() => setStage(0)}>Reset example</button>}
          </section>
          {onComplete ? <button className="button primary" onClick={onComplete}>{completionLabel ?? 'Finish lesson'}</button> :
            <div className="utility-actions">
              {technique && <button className="button primary" onClick={() => navigate('practice', technique)}>Practice this technique</button>}
              <button className="text-button" onClick={() => openPosition('play', fixture)}>Play this position</button>
            </div>}
        </aside>
      </div>
    </main>
  );
}

function PracticeView({ technique, fixtures, navigate, save, progress, onComplete, onBack }: {
  technique: Technique; fixtures: PracticeFixture[]; navigate: Navigator; save: SharedProps['save']; progress: LearningProgress;
  onComplete?: () => Promise<boolean>; onBack: () => void;
}) {
  const [difficulty, setDifficulty] = useState(0);
  const [selection, setSelection] = useState<number[]>([]);
  const [answer, setAnswer] = useState<number>();
  const [hint, setHint] = useState(0);
  const [message, setMessage] = useState('');
  const [passed, setPassed] = useState(false);
  const [confirmed, setConfirmed] = useState<Step>();
  const [checking, setChecking] = useState(false);
  const controller = useRef<AbortController | undefined>(undefined);
  const fixture = fixtures[difficulty];
  const position = fixturePosition(fixture);
  const { step } = fixture;
  const moveType = step.placements.length ? 'placements' : 'eliminations';
  const action = moveType === 'placements' ? 'place' : 'remove';
  const candidateMasks = getCandidates(position.values, position.removed);
  const responseGiven = hint === 2 || passed;
  useEffect(() => () => controller.current?.abort(), []);

  function switchFixture(next: number) {
    controller.current?.abort();
    setDifficulty(next);
    setSelection([]);
    setAnswer(undefined);
    setHint(0);
    setMessage('');
    setPassed(false);
    setConfirmed(undefined);
    setChecking(false);
  }

  async function verify() {
    const cell = selection[0];
    if (cell === undefined || !answer || responseGiven) return;
    const requested = new AbortController();
    controller.current?.abort();
    controller.current = requested;
    setChecking(true);
    setMessage('');
    const matches = (move: { cell: number; digit: number }) => move.cell === cell && move.digit === answer;
    try {
      let valid = step[moveType].some(matches) ? step : undefined;
      if (!valid) {
        const { moves } = await runEngine('moves', position.values, position.removed, requested.signal, { unique: true, techniques: [technique] });
        valid = moves.find(item => item[moveType].some(matches));
      }
      if (requested.signal.aborted) return;
      if (valid) {
        const saved = onComplete ? await onComplete() : await save([`practice:${fixture.id}`]);
        if (requested.signal.aborted) return;
        if (!saved) {
          setMessage('Correct move. Progress could not be saved. Try checking it again.');
          return;
        }
        setConfirmed(valid);
        setPassed(true);
        setMessage(`Correct. You can ${action} ${answer} at ${cellName(cell)}.`);
      } else {
        setMessage(`That move did not match a ${TECHNIQUES[technique].name} deduction here. Try another candidate or ask for a hint.`);
      }
    } catch (error) {
      if (!requested.signal.aborted) setMessage(errorMessage(error));
    } finally {
      if (!requested.signal.aborted) setChecking(false);
    }
  }

  function onKey(event: KeyboardEvent<HTMLButtonElement>, cell: number) {
    if (/^[1-9]$/.test(event.key)) {
      event.preventDefault();
      setSelection([cell]);
      setAnswer(Number(event.key));
    }
  }

  return (
    <main className="workspace coaching-page" id="main-content" tabIndex={-1}>
      <button className="text-button section-back" onClick={onBack}>{onComplete ? 'Campaign map' : 'All practice techniques'}</button>
      <div className="workspace-heading">
        <div><h1>{TECHNIQUES[technique].name} practice</h1><p>Select a cell and a candidate to {action}.</p></div>
        {!onComplete && <label className="source-picker">Difficulty <select value={difficulty} onChange={event => switchFixture(Number(event.target.value))}>
          {fixtures.map((item, index) => <option value={index} key={item.id}>{['Introductory', 'Standard', 'Challenge'][index]}</option>)}
        </select></label>}
      </div>
      <div className="workspace-body">
        <section className="board-section" aria-label="Practice exercise">
          <Board board={{ ...position, center: clear, corner: clear }} givens={[...fixture.puzzle].map(Number)} selection={selection} onSelect={cell => setSelection([cell])}
            onKey={onKey} candidates={candidateMasks} notation="grid" step={responseGiven ? confirmed ?? step : hint ? evidenceOnly(step) : undefined} label="Practice board" />
          <div className="board-footer"><span>Exercise {difficulty + 1} of {fixtures.length}</span>
            {!onComplete && <button className="text-button" onClick={() => navigate('learn', technique)}>Read the lesson</button>}
          </div>
        </section>
        <aside className="controls">
          <section className="tool-card coaching-card">
            <div className="card-heading"><Target size={19} /><h2>{action === 'place' ? 'Place a digit' : 'Eliminate a candidate'}</h2></div>
            <p>{selection.length ? cellName(selection[0]) : 'No cell selected'}{answer ? ` · digit ${answer}` : ''}</p>
            <div className="number-pad practice-pad" aria-label="Choose a candidate">
              {DIGITS.map(digit => <button key={digit} aria-label={`Choose ${digit}`} aria-pressed={answer === digit} onClick={() => setAnswer(digit)}>{digit}</button>)}
            </div>
            <button className="button primary full-width" disabled={!selection.length || !answer || checking || responseGiven} onClick={() => void verify()}>
              {checking ? 'Checking…' : 'Check move'}
            </button>
            {message && <p role="status">{message}</p>}
            {!onComplete && progress[`practice:${fixture.id}`] && <p className="lesson-complete"><Check size={17} /> Exercise completed</p>}
          </section>
          <section className="tool-card coach-card coaching-card">
            <div className="card-heading"><Lightbulb size={19} /><h2>Hint</h2></div>
            <p aria-live="polite">{responseGiven ? (confirmed ?? step).explanation : hint ? 'Inspect the highlighted pattern.' : TECHNIQUES[technique].cue}</p>
            {responseGiven ? <div className="utility-actions">
              {passed && onComplete ? <button className="button primary" onClick={onBack}>Continue campaign</button> :
                <button className="button secondary" onClick={() => switchFixture(difficulty)}>Retry</button>}
              {!onComplete && fixtures.length > 1 && <button className="button secondary" onClick={() => switchFixture((difficulty + 1) % fixtures.length)}>Next exercise</button>}
            </div> :
              <button className="button coach-button" onClick={() => setHint(hint + 1)}>{hint ? 'Reveal solution' : 'Highlight pattern'}</button>}
          </section>
        </aside>
      </div>
    </main>
  );
}

function CampaignMap({ navigate, progress }: Pick<SharedProps, 'navigate' | 'progress'>) {
  const completed = campaignNodes.filter(node => progress[completeKey(node.id)]).length;
  const next = campaignNodes.find(node => !progress[completeKey(node.id)] && (!node.needs || progress[completeKey(node.needs)]));
  return (
    <main className="workspace coaching-page" id="main-content" tabIndex={-1}>
      <div className="workspace-heading">
        <div><h1>Sudoku campaign</h1><p>{completed} of {campaignNodes.length} stages completed</p></div>
        {next && <button className="button primary" onClick={() => navigate('campaign', next.id)}><Flag size={17} />{completed ? 'Resume campaign' : 'Start campaign'}</button>}
      </div>
      <div className="campaign-grid">
        {campaign.map(chapter => <section key={chapter.title} className="tool-card campaign-chapter">
          <div className="card-heading"><GraduationCap size={20} /><h2>{chapter.title}</h2>
            <span className="topic-count">{chapter.nodes.filter(node => progress[completeKey(node.id)]).length}/{chapter.nodes.length}</span>
          </div>
          {chapter.nodes.map(node => {
            const done = !!progress[completeKey(node.id)];
            const locked = Boolean(node.needs && !progress[completeKey(node.needs)]);
            return <button className="topic-link campaign-node" key={node.id} disabled={locked} onClick={() => navigate('campaign', node.id)}>
              <span className="node-mark">{done ? <Check size={17} /> : locked ? <LockKeyhole size={16} /> : <ChevronRight size={18} />}</span>
              <span>{node.title}<small>{done ? 'Completed' : locked ? 'Locked' : { lesson: 'Lesson', drill: 'Exercise', puzzle: 'Full puzzle' }[node.kind]}</small></span>
            </button>;
          })}
        </section>)}
      </div>
    </main>
  );
}

export default function Coaching({ view, detail, ...props }: SharedProps & { view: CoachingView; detail?: string }) {
  const { navigate, progress, save, openPosition, openCampaignPuzzle } = props;
  if (view === 'learn') {
    if (detail && (isTechnique(detail) || Object.hasOwn(basics, detail))) {
      return <LessonView key={detail} id={detail} navigate={navigate} openPosition={openPosition} onBack={() => navigate('learn')} />;
    }
    return <TechniqueIndex mode="learn" navigate={navigate} />;
  }
  if (view === 'practice') {
    if (isTechnique(detail) && practiceFixtures[detail].length) return <PracticeView key={detail} technique={detail} fixtures={practiceFixtures[detail]}
      navigate={navigate} progress={progress} save={save} onBack={() => navigate('practice')} />;
    return <TechniqueIndex mode="practice" navigate={navigate} />;
  }
  const node = campaignNodes.find(item => item.id === detail);
  if (!node || (node.needs && !progress[completeKey(node.needs)])) return <CampaignMap navigate={navigate} progress={progress} />;
  const back = () => navigate('campaign');
  if (node.kind === 'lesson') {
    return <LessonView key={node.id} id={node.lesson} navigate={navigate} openPosition={openPosition} onBack={back}
      completionLabel={progress[completeKey(node.id)] ? 'Back to campaign' : 'Finish lesson'} onComplete={() => {
        void save([completeKey(node.id)]).then(saved => { if (saved) back(); });
      }} />;
  }
  if (node.kind === 'drill') {
    return <PracticeView key={node.id} technique={node.technique} fixtures={practiceFixtures[node.technique].slice(0, 1)} navigate={navigate}
      progress={progress} save={save} onBack={back} onComplete={() => save([completeKey(node.id)])} />;
  }
  return (
    <main className="workspace coaching-page" id="main-content" tabIndex={-1}>
      <button className="text-button section-back" onClick={back}>Campaign map</button>
      <div className="workspace-heading"><div><h1>{node.title}</h1><p>{progress[completeKey(node.id)] ? 'Completed' : 'Finish the full board to complete this stage.'}</p></div>
        <button className="button primary" onClick={() => openCampaignPuzzle(node.id, node.puzzle)}>Open puzzle</button></div>
    </main>
  );
}
