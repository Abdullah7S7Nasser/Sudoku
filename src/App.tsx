import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  BookOpen, Check, CircleHelp, Clock3, Copy, Eraser, Grid2X2, Lightbulb, ListChecks, Moon,
  Pause, Pencil, Play, Plus, Redo2, Settings2, Share2, Sun, Undo2, Upload, UserRound,
} from 'lucide-react';
import Board from './Board';
import Solver from './Solver';
import Coaching, { type CoachingView } from './Coaching';
import Publications from './Publications';
import Account, { type AccountModel } from './Account';
import Constructor, { VariantGallery } from './Constructor';
import Print from './Print';
import ImageImport from './ImageImport';
import Scratchpad from './Scratchpad';
import { nativeLink, parsePuzzleInput, puzzleFile } from './puzzle-format';
import { exportBoardImage } from './variant-marks';
import { ruleText, variantCandidates, variantConflicts, visibleCells, type StudioPuzzle } from './variants';
import { formatDay, getPublication, publicationKey, publicationRoute, type CatalogRef, type PublishedPuzzle } from './publications';
import { CELLS, conflicts, DIGITS, getCandidates, parsePuzzle, TECHNIQUES, type ExactResult, type Step } from './engine';
import { fixturePosition, type PracticeFixture } from './learning';
import { applyHint, commit, createSession, DEFAULT_SETTINGS, editBoard, fillNotes, isComplete, redo, undo,
  type Difficulty, type History, type InputMode, type Puzzle, type Session, type Settings } from './game';
import { CLOUD_CHANGE, downloadJson, exportSession, parseSessionBackup, readLearningProgress, readWorkspace, recordLearning, SaveConflict, saveSession, saveSettings,
  type LearningProgress } from './storage';
import { BrandMark, errorMessage, formatTime, Modal } from './ui';
import { runEngine } from './worker-client';
import catalog from './catalog.json';

type Band = keyof typeof catalog;
type DialogName = 'new' | 'import' | 'settings' | 'help' | 'share' | 'resume' | 'restart' | 'rules';
const bands: Band[] = ['Easy', 'Medium', 'Hard'];
const modeNames: Record<InputMode, string> = { digit: 'Digit', center: 'Center', corner: 'Corner' };
const nextMode: Record<InputMode, InputMode> = { digit: 'center', center: 'corner', corner: 'digit' };
const modeIcons = { digit: Grid2X2, center: Pencil, corner: BookOpen };
const exactErrors: Partial<Record<ExactResult['status'], string>> = {
  invalid: 'Some digits clash in a row, column, or box.',
  none: 'No solution remains. Check the digits you entered.',
  limit: 'Analysis reached its search limit. Try a less open position.',
};
const empty = CELLS.map(() => 0);
const sample = catalog.Easy.reduce((chosen, grid) => grid.replace(/[^0]/g, '').length > chosen.replace(/[^0]/g, '').length ? grid : chosen);

function getShareLink(puzzle: StudioPuzzle, ref?: CatalogRef) {
  if (puzzle.variant || puzzle.title || puzzle.setter) return nativeLink(puzzle, window.location.href);
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  if (ref) {
    const route = publicationRoute(ref);
    url.hash = `${route.view}/${route.detail}`;
  } else url.searchParams.set('puzzle', puzzle.givens.join(''));
  return url.href;
}

type View = 'play' | 'solver' | CoachingView | 'daily' | 'collections' | 'account' | 'variants' | 'construct' | 'print' | 'edit';
const navItems: [View, string][] = [['play', 'Play'], ['daily', 'Daily'], ['collections', 'Collections'], ['solver', 'Solver'], ['learn', 'Learn'],
  ['practice', 'Practice'], ['campaign', 'Campaign'], ['variants', 'Variants'], ['construct', 'Construct'], ['print', 'Print']];

function currentRoute(): { view: View; detail?: string } {
  const [segment, ...detail] = window.location.hash.slice(1).split('/');
  const view = segment === 'account' || segment === 'edit' ? segment : navItems.find(([id]) => id === segment)?.[0] ?? 'play';
  return { view, detail: detail.join('/') || undefined };
}

export default function App({ workspace, account }: { workspace?: string; account: AccountModel }) {
  const [session, setSession] = useState<Session>();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [{ view, detail }, setRoute] = useState(currentRoute);
  const [progress, setProgress] = useState<LearningProgress>({});
  const [learningIssue, setLearningIssue] = useState('');
  const [learningLoaded, setLearningLoaded] = useState(false);
  const [dialog, setDialog] = useState<DialogName>();
  const [selection, setSelection] = useState<number[]>([]);
  const [multi, setMulti] = useState(false);
  const [mode, setMode] = useState<InputMode>('digit');
  const [paused, setPaused] = useState(false);
  const [tabVisible, setTabVisible] = useState(!document.hidden);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [saveIssue, setSaveIssue] = useState<{ message: string; conflict: boolean }>();
  const [hint, setHint] = useState<{ step: Step; stage: number; board: History['board'] }>();
  const [hintNotice, setHintNotice] = useState('');
  const [gettingHint, setGettingHint] = useState(false);
  const [checked, setChecked] = useState(false);
  const [text, setText] = useState('');
  const [importMode, setImportMode] = useState<'text' | 'manual' | 'image'>('text');
  const [imageReview, setImageReview] = useState('');
  const [draft, setDraft] = useState(empty);
  const [draftSelection, setDraftSelection] = useState([0]);
  const [recent, setRecent] = useState<Session[]>([]);
  const [readingRecent, setReadingRecent] = useState(false);
  const [selectedBand, setSelectedBand] = useState<Band>('Easy');
  const [copied, setCopied] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const active = useRef<Session | undefined>(undefined);
  const hintRequest = useRef<AbortController | undefined>(undefined);
  const writeQueue = useRef(Promise.resolve());
  const versions = useRef(new Map<string, number>());
  const lastScheduled = useRef<Session | undefined>(undefined);
  const conflicted = useRef(new Set<string>());
  const initialized = useRef(false);
  const defaultSession = useRef<string | undefined>(undefined);

  active.current = session;
  const board = session?.history.board;
  const variant = session?.puzzle.variant;
  const visible = useMemo(() => board && visibleCells(variant, board.values, session?.puzzle.solution, session?.puzzle.givens),
    [board, variant, session?.puzzle.solution, session?.puzzle.givens]);
  const complete = !!board && isComplete(board, variant);
  const showPuzzle = !paused || complete;
  const candidates = useMemo(() => {
    if (!settings.auto || !board || visible) return undefined;
    return variant ? variantCandidates(board.values, variant, board.removed) : getCandidates(board.values, board.removed);
  }, [board, settings.auto, variant, visible]);

  const queueSave = useCallback((snapshot: Session, force = false) => {
    if (snapshot.id === defaultSession.current && !snapshot.history.past.length && !snapshot.history.future.length) return;
    if ((!force && lastScheduled.current === snapshot) || conflicted.current.has(snapshot.id)) return;
    lastScheduled.current = snapshot;
    writeQueue.current = writeQueue.current.then(async () => {
      if (conflicted.current.has(snapshot.id)) return;
      try {
        const version = await saveSession(snapshot, versions.current.get(snapshot.id) ?? snapshot.version, workspace);
        versions.current.set(snapshot.id, version);
        if (active.current?.id === snapshot.id) setSaveIssue(undefined);
      } catch (error) {
        const conflict = error instanceof SaveConflict;
        if (conflict) conflicted.current.add(snapshot.id);
        if (active.current?.id === snapshot.id) {
          setSaveIssue({
            message: conflict ? error.message : 'Progress could not be saved on this device.',
            conflict,
          });
        }
      }
    });
  }, [workspace]);

  const cancelHint = useCallback(() => {
    hintRequest.current?.abort();
    hintRequest.current = undefined;
    setGettingHint(false);
    setHint(undefined);
    setHintNotice('');
  }, []);

  const activate = useCallback((game: Session) => {
    if (active.current) queueSave(active.current);
    versions.current.set(game.id, game.version);
    conflicted.current.delete(game.id);
    if (game.version > 0) lastScheduled.current = game;
    setSession(game);
    const revealed = visibleCells(game.puzzle.variant, game.history.board.values, game.puzzle.solution, game.puzzle.givens);
    const firstEmpty = game.history.board.values.findIndex((value, cell) => !value && (!revealed || revealed.has(cell)));
    setSelection([firstEmpty >= 0 ? firstEmpty : [...(revealed ?? [0])][0]]);
    setMulti(false);
    setMode('digit');
    setPaused(false);
    setChecked(false);
    setSaveIssue(undefined);
    cancelHint();
  }, [cancelHint, queueSave]);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    async function initialize() {
      let recentGames: Session[] = [];
      try {
        const saved = await readWorkspace(workspace);
        recentGames = saved.sessions;
        if (saved.settings) setSettings({ ...DEFAULT_SETTINGS, ...saved.settings });
      } catch {
        setNotice('Device storage is unavailable. You can export your progress from the game.');
      }
      const query = new URLSearchParams(window.location.search);
      if (query.has('puzzle') || query.has('studio')) {
        try {
          const imported = parsePuzzleInput(window.location.href);
          const { givens, variant } = imported;
          const existing = recentGames.find(game => game.puzzle.givens.join('') === givens.join('')
            && JSON.stringify(game.puzzle.variant) === JSON.stringify(variant) && game.puzzle.title === imported.title && game.puzzle.setter === imported.setter);
          if (existing) {
            activate(existing);
            return;
          }
          const result = await runEngine('validate', givens, undefined, undefined, { variant });
          if (result.status !== 'unique' && result.status !== 'multiple') throw new Error(exactErrors[result.status]);
          if (variant?.fog && result.status !== 'unique') throw new Error('A fog puzzle must have one verified solution.');
          const puzzle: Puzzle = { ...imported, difficulty: 'Custom', solution: result.status === 'unique' ? result.solution : undefined };
          activate(createSession(puzzle));
          if (result.status === 'multiple') setNotice('This puzzle has multiple solutions. Any valid completion is accepted.');
          return;
        } catch (error) {
          setNotice(errorMessage(error));
          window.history.replaceState(null, '', window.location.pathname + window.location.hash);
        }
      }
      if (recentGames.length) {
        activate(recentGames[0]);
        return;
      }
      const givens = parsePuzzle(sample);
      try {
        const result = await runEngine('validate', givens);
        const starter = createSession({ givens, difficulty: 'Easy', solution: result.status === 'unique' ? result.solution : undefined });
        if (workspace) defaultSession.current = starter.id;
        activate(starter);
      } catch {
        activate(createSession({ givens, difficulty: 'Easy' }));
        setNotice('The initial puzzle is ready. Solver analysis could not start.');
      }
    }
    void initialize();
  }, [activate, workspace]);

  useEffect(() => {
    if (session && (session.elapsed % 5 === 0 || complete)) queueSave(session);
  }, [complete, queueSave, session]);

  const history = session?.history;
  useEffect(() => {
    if (active.current) queueSave(active.current);
  }, [history, queueSave]);

  useEffect(() => {
    const onVisibility = () => {
      setTabVisible(!document.hidden);
      if (document.hidden && active.current) queueSave(active.current);
    };
    const onPageHide = () => { if (active.current) queueSave(active.current); };
    const onHash = () => {
      if (window.location.hash === '#main-content') return;
      setRoute(currentRoute());
      cancelHint();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('hashchange', onHash);
    window.addEventListener('popstate', onHash);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('popstate', onHash);
    };
  }, [cancelHint, queueSave]);

  const playing = !!session && view === 'play' && !complete && !paused && tabVisible && !dialog;
  useEffect(() => {
    if (!playing) {
      if (active.current) queueSave(active.current);
      return;
    }
    const timer = window.setInterval(() => {
      if (!document.hidden) setSession(current => current && ({ ...current, elapsed: current.elapsed + 1 }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing, queueSave, session?.id]);

  useEffect(() => { document.documentElement.dataset.theme = settings.theme; }, [settings.theme]);

  useEffect(() => {
    void readLearningProgress(workspace).then(setProgress)
      .catch(() => setLearningIssue('Learning progress could not be loaded on this device.'))
      .finally(() => setLearningLoaded(true));
  }, [workspace]);

  const saveLearning = useCallback(async (keys: string[]) => {
    const timestamp = Date.now();
    try {
      await recordLearning(keys, timestamp, workspace);
      setProgress(current => ({ ...Object.fromEntries(keys.map(key => [key, timestamp])), ...current }));
      setLearningIssue('');
      return true;
    } catch {
      setLearningIssue('Learning progress could not be saved on this device.');
      return false;
    }
  }, [workspace]);

  const campaignId = session?.campaignId;
  const catalogRef = session?.catalogRef;
  const catalogNavigation = catalogRef && publicationRoute(catalogRef);
  const publication = catalogRef && getPublication(catalogRef);
  const completionId = campaignId ? `campaign:${campaignId}` : catalogRef && publicationKey(catalogRef);
  const recorded = completionId && progress[completionId];
  useEffect(() => {
    if (learningLoaded && completionId && complete && !recorded) void saveLearning([completionId]);
  }, [completionId, complete, learningLoaded, recorded, saveLearning]);

  useEffect(() => {
    if (!workspace) return;
    let timer: number | undefined;
    const update = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== workspace) return;
      clearTimeout(timer);
      timer = window.setTimeout(async () => {
        try {
          const [savedProgress, saved] = await Promise.all([readLearningProgress(workspace), readWorkspace(workspace)]);
          setProgress(savedProgress);
          const current = active.current;
          if (!current || !saved.sessions.length) return;
          if (current.id === defaultSession.current && !current.history.past.length && !current.history.future.length) {
            activate(saved.sessions[0]);
            return;
          }
          const version = versions.current.get(current.id) ?? current.version;
          const refreshed = saved.sessions.find(game => game.id === current.id);
          if (refreshed && refreshed.version > version) {
            conflicted.current.add(current.id);
            setSaveIssue({ message: 'A newer copy of this game is available. Open Saved games to choose a version.', conflict: true });
          }
        } catch {
          setLearningIssue('Synced progress could not be read on this device.');
        }
      }, 130);
    };
    window.addEventListener(CLOUD_CHANGE, update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(CLOUD_CHANGE, update);
    };
  }, [activate, workspace]);

  function navigate(target: View, destination?: string) {
    cancelHint();
    const fragment = target === 'play' ? '' : `#${target}${destination ? '/' + destination : ''}`;
    if (fragment !== window.location.hash) window.history.pushState(null, '', window.location.pathname + window.location.search + fragment);
    setRoute({ view: target, detail: destination });
  }

  function open(name: DialogName) {
    setDialogError('');
    setCopied(false);
    if (name === 'import') {
      setText('');
      setDraft(empty);
      setDraftSelection([0]);
      setImportMode('text');
      setImageReview('');
    }
    if (name === 'resume') {
      setRecent([]);
      setReadingRecent(true);
      if (active.current) queueSave(active.current);
      void writeQueue.current.then(() => readWorkspace(workspace)).then(saved => setRecent(saved.sessions))
        .catch(error => setDialogError(errorMessage(error))).finally(() => setReadingRecent(false));
    }
    setDialog(name);
  }

  function load(game: Session, target: 'play' | 'solver' = 'play') {
    setDialog(undefined);
    setNotice('');
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    navigate(target);
    activate(game);
  }

  async function start(input: StudioPuzzle, difficulty: Difficulty) {
    setBusy(true);
    setDialogError('');
    try {
      const result = await runEngine('validate', input.givens, undefined, undefined, { variant: input.variant });
      if (result.status !== 'unique' && result.status !== 'multiple') throw new Error(exactErrors[result.status]);
      if (input.variant?.fog && result.status !== 'unique') throw new Error('A fog puzzle must have one verified solution.');
      const puzzle: Puzzle = { ...input, difficulty, solution: result.status === 'unique' ? result.solution : undefined };
      load(createSession(puzzle), view === 'solver' ? 'solver' : 'play');
      if (result.status === 'multiple') setNotice('This puzzle has multiple solutions. Any valid completion is accepted.');
    } catch (error) {
      if (dialog) setDialogError(errorMessage(error));
      else setLearningIssue(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function startCatalog() {
    const current = session?.puzzle.givens.join('');
    const choices = catalog[selectedBand].filter(grid => grid !== current);
    const chosen = choices[Math.floor(Math.random() * choices.length)];
    void start({ givens: parsePuzzle(chosen) }, selectedBand);
  }

  function importPuzzle() {
    try {
      const puzzle = parsePuzzleInput(importMode === 'manual' ? draft.join('') : text);
      if (!puzzle.givens.some(Boolean) && !puzzle.variant?.rules.length) throw new Error('Enter at least one given to start a custom game.');
      void start(puzzle, 'Custom');
    } catch (error) {
      setDialogError(errorMessage(error));
    }
  }

  async function restoreBackup(file: File) {
    setBusy(true);
    setDialogError('');
    try {
      if (file.size > 4_000_000) throw new Error('Choose a Sudoku Studio backup under 4 MB.');
      const { givens, difficulty, elapsed, history, title, setter, variant } = parseSessionBackup(await file.text());
      const result = await runEngine('validate', givens, undefined, undefined, { variant });
      if (result.status !== 'unique' && result.status !== 'multiple') throw new Error(exactErrors[result.status]);
      if (variant?.fog && result.status !== 'unique') throw new Error('A fog puzzle must have one verified solution.');
      const game = createSession({ givens, difficulty, title, setter, variant, solution: result.status === 'unique' ? result.solution : undefined });
      load({ ...game, elapsed, history }, view === 'solver' ? 'solver' : 'play');
    } catch (error) {
      setDialogError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function openPosition(target: 'play' | 'solver', fixture: PracticeFixture) {
    try {
      const givens = parsePuzzle(fixture.puzzle);
      const result = await runEngine('validate', givens);
      if (result.status !== 'unique') throw new Error('This example could not be opened.');
      const game = createSession({ givens, difficulty: 'Custom', solution: result.solution });
      const board = { ...game.history.board, ...fixturePosition(fixture) };
      load({ ...game, history: { ...game.history, board } }, target);
    } catch (error) {
      setLearningIssue(errorMessage(error));
    }
  }

  const openingPublishedPuzzle = useRef(false);
  async function openNamedPuzzle(
    puzzle: string, difficulty: Difficulty, reference: { campaignId: string } | { catalogRef: CatalogRef },
  ) {
    if (openingPublishedPuzzle.current) return;
    openingPublishedPuzzle.current = true;
    try {
      if (active.current) queueSave(active.current);
      await writeQueue.current;
      let sessions: Session[] = [];
      try { sessions = (await readWorkspace(workspace)).sessions; }
      catch { if (workspace) throw new Error('Saved games could not be opened.'); }
      const id = 'campaignId' in reference ? `campaign:${reference.campaignId}` : publicationKey(reference.catalogRef);
      const saved = sessions.find(item => (item.campaignId ? `campaign:${item.campaignId}` : item.catalogRef && publicationKey(item.catalogRef)) === id);
      if (saved) {
        load(saved.id === active.current?.id && !conflicted.current.has(saved.id) ? active.current : saved);
        return;
      }
      const givens = parsePuzzle(puzzle);
      const result = await runEngine('validate', givens);
      if (result.status !== 'unique') throw new Error('This puzzle could not be opened.');
      load({ ...createSession({ givens, difficulty, solution: result.solution }), ...reference, id });
    } catch (error) {
      setLearningIssue(errorMessage(error));
    } finally {
      openingPublishedPuzzle.current = false;
    }
  }

  function changeSettings(next: Settings) {
    setSettings(next);
    void saveSettings(next).catch(() => setNotice('Preferences could not be saved on this device.'));
  }

  function changeHistory(next: (history: History, puzzle: Puzzle) => History) {
    if (!session || paused || view !== 'play') return;
    const updated = next(session.history, session.puzzle);
    if (updated === session.history) return;
    cancelHint();
    setChecked(false);
    setSession(current => current && ({ ...current, history: updated, updated: Date.now() }));
  }

  function enter(digit: number, cells = selection) {
    if (complete || !cells.length) return;
    changeHistory((history, puzzle) => commit(history, editBoard(history.board, puzzle.givens, visible ? cells.filter(cell => visible.has(cell)) : cells, mode, digit)));
  }

  function select(cell: number, extend: boolean) {
    if (visible && !visible.has(cell)) return;
    setSelection(current => {
      if (!extend && !multi) return [cell];
      return current.includes(cell) ? current.filter(item => item !== cell) : [...current, cell];
    });
  }

  function handleBoardKey(event: KeyboardEvent<HTMLButtonElement>, cell: number) {
    if (event.altKey) return;
    if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() === 'z' || event.key.toLowerCase() === 'y') {
        event.preventDefault();
        changeHistory(event.shiftKey || event.key.toLowerCase() === 'y' ? redo : undo);
      }
      return;
    }
    const cells = selection.includes(cell) ? selection : [cell];
    if (/^[1-9]$/.test(event.key)) {
      event.preventDefault();
      if (cells !== selection) setSelection(cells);
      enter(Number(event.key), cells);
    } else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
      event.preventDefault();
      if (cells !== selection) setSelection(cells);
      enter(0, cells);
    } else if (event.key === ' ') {
      event.preventDefault();
      setMode(current => nextMode[current]);
    }
  }

  async function requestHint() {
    if (!board || complete || paused) return;
    if (visible) { setHintNotice('Use the visible clues to reveal the next cells.'); return; }
    if (hint?.board === board) {
      setHint({ ...hint, stage: Math.min(hint.stage + 1, 2) });
      return;
    }
    const controller = new AbortController();
    hintRequest.current?.abort();
    hintRequest.current = controller;
    setGettingHint(true);
    setHintNotice('');
    try {
      const { exact, step } = await runEngine('hint', board.values, board.removed, controller.signal, { unique: Boolean(session?.puzzle.solution), variant });
      if (controller.signal.aborted || active.current?.history.board !== board) return;
      if (step) setHint({ step, stage: 0, board });
      else setHintNotice(exactErrors[exact.status] ?? 'The current solver has no supported move for this position.');
    } catch (error) {
      if (!controller.signal.aborted) setHintNotice(errorMessage(error));
    } finally {
      if (hintRequest.current === controller) setGettingHint(false);
    }
  }

  function checkBoard() {
    if (!board || !session) return;
    if (visible && !complete) { setNotice('Correct entries reveal nearby clues.'); return; }
    setChecked(true);
    const errors = variant ? variantConflicts(board.values, variant) : conflicts(board.values);
    const solution = session.puzzle.solution;
    if (errors.size || solution && board.values.some((value, cell) => value && value !== solution[cell])) {
      setNotice('Check the marked cells before continuing.');
    } else if (!board.values.some(Boolean)) {
      setNotice('Enter a digit to check your progress.');
    } else {
      setNotice(solution ? 'Everything you’ve entered is correct so far.' : 'No row, column, or box contains a repeated digit.');
    }
  }

  function togglePause() {
    if (complete) return;
    if (!paused) cancelHint();
    setPaused(!paused);
  }

  async function copyShare() {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(getShareLink(session.puzzle, session.catalogRef));
      setCopied(true);
    } catch {
      setDialogError('Select and copy the link from the field.');
    }
  }

  if (!session || !board) return <main className="loading"><BrandMark /><p>Opening Sudoku Studio…</p></main>;

  const errorCells = visible ? new Set<number>() : variant ? variantConflicts(board.values, variant) : conflicts(board.values);
  const errors = checked || settings.errors === 'immediate' || settings.errors === 'finish' && board.values.every(Boolean)
    ? errorCells : settings.errors === 'collision' ? errorCells : undefined;
  if (!visible && (checked || settings.errors === 'immediate') && session.puzzle.solution) {
    board.values.forEach((value, cell) => {
      if (value && value !== session.puzzle.solution![cell]) errorCells.add(cell);
    });
  }
  const completedCount = board.values.filter((value, cell) => value && (!visible || visible.has(cell))).length;
  const visibleHint = hint?.board === board ? hint : undefined;
  const hintButtonText = !visibleHint ? 'Get a hint' : visibleHint.stage === 0 ? 'Show evidence' : 'Explain the move';
  const dialogTitles: Record<DialogName, string> = {
    new: 'New puzzle', import: 'Import a puzzle', settings: 'Settings', help: 'How to play',
    share: 'Share this puzzle', resume: 'Saved games', restart: 'Restart this puzzle?', rules: 'Puzzle rules',
  };

  return (
    <>
      <a className="skip-link" href="#main-content" onClick={event => {
        event.preventDefault();
        document.getElementById('main-content')?.focus();
      }}>Skip to game</a>
      <header className="app-header">
        <div className="header-inner">
          <button className="brand" onClick={() => navigate('play')}><BrandMark /><span>Sudoku <strong>Studio</strong></span></button>
          <nav className="navigation" aria-label="Game modes">
            {navItems.map(([id, label]) => <button key={id} className={view === id ? 'nav-current' : ''} aria-current={view === id ? 'page' : undefined} onClick={() => navigate(id)}>{label}</button>)}
          </nav>
          <div className="header-actions">
            <button className="icon-button" aria-label="Account" title="Account" aria-current={view === 'account' ? 'page' : undefined}
              onClick={() => navigate('account')}><UserRound size={20} /></button>
            <button className="icon-button" aria-label="How to play" title="How to play" onClick={() => open('help')}><CircleHelp size={20} /></button>
            <button className="icon-button" aria-label="Settings" title="Settings" onClick={() => open('settings')}><Settings2 size={20} /></button>
          </div>
        </div>
      </header>

      {learningIssue && <div className="global-notice status-notice" role="alert"><span>{learningIssue}</span>
        <button className="text-button" onClick={() => setLearningIssue('')}>Dismiss</button></div>}
      {view === 'solver' ? <Solver key={session.id} session={session} onPlay={() => navigate('play')} onImport={() => open('import')}
        onLearn={technique => navigate('learn', technique)} /> :
        view === 'account' ? <Account account={account} progress={progress} /> :
        view === 'construct' ? <Constructor scope={workspace} open={puzzle => void start(puzzle, 'Custom')} edit={() => navigate('edit')} /> :
        view === 'edit' ? <Scratchpad scope={workspace} back={() => navigate('construct')} /> :
        view === 'variants' ? <VariantGallery open={puzzle => void start(puzzle, 'Custom')} /> :
        view === 'print' ? <Print /> :
        view === 'daily' || view === 'collections' ? <Publications key={view} view={view} detail={detail} progress={progress} navigate={navigate}
          open={(item: PublishedPuzzle) => void openNamedPuzzle(item.grid, item.difficulty, { catalogRef: item.ref })} /> :
        view !== 'play' ? <Coaching key={view} view={view} detail={detail} progress={progress} save={saveLearning} navigate={navigate}
          openPosition={(target, fixture) => void openPosition(target, fixture)}
          openCampaignPuzzle={(id, puzzle) => void openNamedPuzzle(puzzle, bands.find(band => catalog[band].includes(puzzle)) ?? 'Custom', { campaignId: id })} /> :
        <main className="workspace" id="main-content" tabIndex={-1}>
          <div className="workspace-heading">
            <div><h1>{publication?.title ?? session.puzzle.title ?? (variant ? 'Variant Sudoku' : 'Classic Sudoku')}</h1>
              <p>{catalogRef?.kind === 'daily' ? formatDay(catalogRef.date) : session.puzzle.setter ? `By ${session.puzzle.setter}` :
                variant ? 'Use the grid markings and the puzzle rules.' : 'Fill each row, column, and box with the digits 1–9.'}</p>
              {variant && <button className="text-button" onClick={() => open('rules')}>Puzzle rules</button>}
              {catalogNavigation && <button className="text-button" onClick={() => navigate(catalogNavigation.view, catalogNavigation.detail)}>
                {catalogNavigation.view === 'daily' ? 'Back to daily archive' : 'Back to collection'}</button>}
              {campaignId && <button className="text-button" onClick={() => navigate('campaign', campaignId)}>Back to campaign</button>}</div>
            <div className="heading-actions">
              <button className="button secondary import-button" onClick={() => open('import')}><Upload size={17} /> Import</button>
              <button className="button primary" onClick={() => open('new')}><Plus size={18} /> New puzzle</button>
            </div>
          </div>

          <div className="workspace-body">
            <section className="board-section" aria-label="Puzzle">
              <div className="board-toolbar">
                <span className={`difficulty difficulty-${session.puzzle.difficulty.toLowerCase()}`}><span aria-hidden />{session.puzzle.difficulty}</span>
                <div className="timer"><Clock3 size={17} aria-hidden /><span aria-label={`Elapsed time ${formatTime(session.elapsed)}`}>{formatTime(session.elapsed)}</span>
                  <button className="icon-button timer-button" onClick={togglePause} disabled={complete} aria-label={paused ? 'Resume timer' : 'Pause timer'} title={paused ? 'Resume timer' : 'Pause timer'}>
                    {paused ? <Play size={16} /> : <Pause size={16} />}
                  </button>
                </div>
              </div>
              {showPuzzle ? <Board board={board} givens={session.puzzle.givens} selection={selection} onSelect={select} onKey={handleBoardKey}
                candidates={candidates} errors={errors} notation={settings.notation} variant={variant} visible={visible}
                step={visibleHint && visibleHint.stage >= 1 ? visibleHint.step : undefined} /> :
                <div className="paused-board"><Pause size={28} /><h2>Game paused</h2><button className="button primary" onClick={togglePause}><Play size={15} /> Continue</button></div>}
              <div className="board-footer">
                <span><span className="progress-value">{completedCount}</span> of 81 cells filled</span>
                <button className="text-button" onClick={() => open('share')}><Share2 size={16} /> Share puzzle</button>
              </div>
              <div className="progress-track" role="progressbar" aria-label="Cells filled" aria-valuenow={completedCount} aria-valuemin={0} aria-valuemax={81}><span style={{ width: `${completedCount / 81 * 100}%` }} /></div>
            </section>

            <aside className="controls" aria-label="Game controls">
              <section className="tool-card input-card" aria-label="Enter a digit">
                <div className="card-heading"><h2>Enter a digit</h2><button className={`selection-button ${multi ? 'active' : ''}`} title="Toggle multi-select" aria-pressed={multi} onClick={() => setMulti(!multi)}>Multi-select</button></div>
                <div className="mode-control" role="group" aria-label="Input mode">
                  {(Object.keys(modeNames) as InputMode[]).map(item => {
                    const Icon = modeIcons[item];
                    return <button key={item} className={mode === item ? 'current' : ''} aria-pressed={mode === item} onClick={() => setMode(item)}><Icon size={15} />{modeNames[item]}</button>;
                  })}
                </div>
                <div className="number-pad">
                  {DIGITS.map(digit => <button key={digit} onClick={() => enter(digit)} disabled={paused || complete} aria-label={`Enter ${digit}`}>{digit}</button>)}
                </div>
                <div className="edit-actions">
                  <button onClick={() => changeHistory(undo)} disabled={paused || !session.history.past.length}><Undo2 size={18} /> Undo</button>
                  <button onClick={() => changeHistory(redo)} disabled={paused || !session.history.future.length}><Redo2 size={18} /> Redo</button>
                  <button onClick={() => enter(0)} disabled={paused || complete}><Eraser size={18} /> Erase</button>
                </div>
              </section>

              <section className="tool-card coach-card" aria-label="Hint">
                <div className="card-heading"><div className="coach-icon"><Lightbulb size={19} /></div><h2>Hint</h2></div>
                <div className="hint-details" aria-live="polite">
                  {complete ? <p><strong>Puzzle complete.</strong> {campaignId ? 'Return to the campaign for your next stage.' :
                    catalogRef ? 'Your solve is recorded in the catalog.' : 'Start a new one whenever you’re ready.'}</p> :
                    visibleHint ? <><strong>{TECHNIQUES[visibleHint.step.technique].name}</strong>
                      <p>{visibleHint.stage === 2 ? visibleHint.step.explanation : TECHNIQUES[visibleHint.step.technique].cue}</p></> :
                      <p>{hintNotice || 'Stuck? See the technique behind your next move.'}</p>}
                </div>
                {!complete && (visibleHint?.stage === 2 ?
                  <button className="button coach-button" onClick={() => changeHistory(history => commit(history, applyHint(history.board, visibleHint.step)))}>Apply move</button> :
                  <button className="button coach-button" onClick={() => void requestHint()} disabled={paused || gettingHint}>{gettingHint ? 'Finding a move…' : hintButtonText}</button>)}
              </section>

              <div className="utility-actions">
                <button className="text-button" onClick={checkBoard} disabled={paused}><Check size={17} /> Check board</button>
                <button className="text-button" onClick={() => navigate('solver')}><ListChecks size={17} /> Open solver</button>
              </div>
              <div className="utility-actions secondary-utilities">
                <button className="text-button" onClick={() => open('resume')}>Saved games</button>
                <button className="text-button" onClick={() => open('restart')}>Restart</button>
                <button className="text-button" onClick={() => exportBoardImage(board.values, variant, session.puzzle.title, session.puzzle.setter, visible)}>Save PNG</button>
              </div>
            </aside>
          </div>
          {notice && <div className="status-notice" role="status"><span>{notice}</span><button className="text-button" onClick={() => setNotice('')}>Dismiss</button></div>}
          {saveIssue && <div className="status-notice" role="alert">
            <span>{saveIssue.message}</span>
            <div className="utility-actions">
              {saveIssue.conflict ? <><button className="text-button" onClick={() => open('resume')}>Open saved games</button><button className="text-button" onClick={() => load({ ...session, id: crypto.randomUUID(), version: 0, updated: Date.now() })}>Save as copy</button></>
                : <button className="text-button" onClick={() => queueSave(session, true)}>Retry save</button>}
              <button className="text-button" onClick={() => exportSession(session)}>Export progress</button>
            </div>
          </div>}
        </main>}

      {dialog && <Modal title={dialogTitles[dialog]} onClose={() => { if (!busy) setDialog(undefined); }}>
        {dialog === 'new' && <>
          <p>Choose a difficulty for your next classic puzzle.</p>
          <div className="difficulty-options" role="group" aria-label="Puzzle difficulty">
            {bands.map(band => <button className={selectedBand === band ? 'current' : ''} key={band} onClick={() => setSelectedBand(band)} aria-pressed={selectedBand === band}>{band}</button>)}
          </div>
          <button className="button primary full-width" onClick={startCatalog} disabled={busy}>{busy ? 'Preparing puzzle…' : 'Start puzzle'}</button>
        </>}
        {dialog === 'import' && <>
          <div className="mode-control import-modes" role="group" aria-label="Import method">
            <button className={importMode === 'text' ? 'current' : ''} aria-pressed={importMode === 'text'} onClick={() => { setImportMode('text'); setDialogError(''); }}>Paste text or link</button>
            <button className={importMode === 'manual' ? 'current' : ''} aria-pressed={importMode === 'manual'} onClick={() => { setImportMode('manual'); setDialogError(''); }}>Enter by hand</button>
            <button className={importMode === 'image' ? 'current' : ''} aria-pressed={importMode === 'image'} onClick={() => { setImportMode('image'); setDialogError(''); }}>Image</button>
          </div>
          {importMode === 'text' ? <>
            <label className="field-label" htmlFor="puzzle-text">Puzzle string or link</label>
            <textarea id="puzzle-text" rows={5} value={text} onChange={event => setText(event.target.value)} placeholder="Paste 81 digits, a puzzle link, or Studio JSON" maxLength={65000} />
            <label className="backup-field"><span>Open a puzzle file</span><input type="file" accept=".json,.txt,application/json,text/plain" onChange={async event => {
              const file = event.target.files?.[0];
              if (file && file.size <= 65000) setText(await file.text());
              else if (file) setDialogError('Choose a puzzle file under 65 KB.');
            }} /></label>
          </> : importMode === 'image' ? <ImageImport onRead={(values, uncertain) => {
            setDraft(values);
            setImageReview(`Review detected givens. ${values.filter(Boolean).length} digits were read${uncertain ? `, with ${uncertain} uncertain matches` : ''}.`);
            setImportMode('manual');
          }} /> : <>
            <p>{imageReview || 'Select a cell and enter a given. Use Erase to remove it.'}</p>
            <div className="draft-board"><Board board={{ values: draft, center: empty, corner: empty, removed: empty }} givens={empty} selection={draftSelection}
              onSelect={cell => setDraftSelection([cell])} label="Import givens" onKey={(event, index) => {
                if (/^[0-9]$/.test(event.key) || ['Delete', 'Backspace'].includes(event.key)) {
                  event.preventDefault();
                  setDraftSelection([index]);
                  setDraft(current => current.map((value, cell) => cell === index ? Number(event.key) || 0 : value));
                }
              }} /></div>
            <div className="draft-pad">
              {[...DIGITS, 0].map(digit => <button className="icon-button" key={digit} aria-label={digit ? `Set given ${digit}` : 'Erase given'} onClick={() => setDraft(current => current.map((value, cell) => cell === draftSelection[0] ? digit : value))}>{digit || <Eraser size={16} />}</button>)}
            </div>
          </>}
          {importMode !== 'image' && <button className="button primary full-width" onClick={importPuzzle} disabled={busy}>{busy ? 'Checking puzzle…' : 'Load puzzle'}</button>}
          {importMode === 'text' && <label className="backup-field"><span>Restore a progress backup</span>
            <input type="file" accept="application/json,.json" disabled={busy} onChange={event => {
              const file = event.target.files?.[0];
              if (file) void restoreBackup(file);
              event.target.value = '';
            }} /></label>}
        </>}
        {dialog === 'settings' && <>
          <label className="setting-row"><span><strong>Automatic candidates</strong><small>Show available digits in empty cells.</small></span>
            <input type="checkbox" checked={settings.auto} onChange={event => changeSettings({ ...settings, auto: event.target.checked })} /></label>
          <label className="setting-row"><span><strong>Error feedback</strong><small>Choose when the board marks a mistake.</small></span>
            <select value={settings.errors} onChange={event => changeSettings({ ...settings, errors: event.target.value as Settings['errors'] })}>
              <option value="collision">On collision</option><option value="immediate">Immediately</option><option value="finish">At completion</option>
            </select>
          </label>
          <label className="setting-row"><strong>Candidate layout</strong>
            <select value={settings.notation} onChange={event => changeSettings({ ...settings, notation: event.target.value as Settings['notation'] })}>
              <option value="inline">Center and corner</option><option value="grid">Fixed positions</option>
            </select>
          </label>
          <div className="setting-row"><strong>Appearance</strong><div className="theme-options" role="group" aria-label="Appearance">
            <button className="icon-button" aria-pressed={settings.theme === 'light'} aria-label="Light mode" onClick={() => changeSettings({ ...settings, theme: 'light' })}><Sun size={19} /></button>
            <button className="icon-button" aria-pressed={settings.theme === 'dark'} aria-label="Dark mode" onClick={() => changeSettings({ ...settings, theme: 'dark' })}><Moon size={19} /></button>
          </div></div>
          <button className="button secondary full-width" onClick={() => exportSession(session)}>Export progress</button>
        </>}
        {dialog === 'help' && <>
          <p>Place each digit 1–9 once in every row, column, and 3×3 box. Shaded givens are fixed.</p>
          <dl className="shortcuts"><dt>Arrow keys</dt><dd>Move to a neighboring cell</dd><dt>1–9</dt><dd>Enter a value or pencil mark</dd><dt>Space</dt><dd>Switch input mode</dd><dt>Shift + arrow</dt><dd>Extend the selection</dd><dt>Delete</dt><dd>Erase in the current mode</dd><dt>Ctrl/⌘ + Z</dt><dd>Undo. Add Shift to redo.</dd></dl>
          <button className="button secondary full-width" onClick={() => { changeHistory(history => commit(history, fillNotes(history.board, variant, visible))); setDialog(undefined); }} disabled={paused || complete || view !== 'play' || !!visible}>Fill missing center notes</button>
        </>}
        {dialog === 'share' && <>
          <p>Anyone with this link can open the original puzzle.</p>
          <label className="field-label" htmlFor="share-link">Puzzle link</label>
          <input id="share-link" className="full-width text-field" value={getShareLink(session.puzzle, session.catalogRef)} readOnly onFocus={event => event.currentTarget.select()} />
          <button className="button primary full-width" onClick={() => void copyShare()}>{copied ? <Check size={17} /> : <Copy size={17} />}{copied ? 'Copied' : 'Copy link'}</button>
          <button className="button secondary full-width" onClick={() => downloadJson('studio-puzzle.json', puzzleFile(session.puzzle))}>Download puzzle file</button>
        </>}
        {dialog === 'rules' && variant && <>
          <p>{variant.base === 'latin' ? 'Each row and column contains the digits 1 through 9.' :
            variant.base === 'jigsaw' ? 'Each row, column, and irregular region contains the digits 1 through 9.' :
            'Each row, column, and 3×3 box contains the digits 1 through 9.'}</p>
          {variant.fog && <p>Correct entries reveal nearby cells and clues.</p>}
          {!variant.fog && variant.rules.length > 0 &&
            <ul className="rule-description">{[...new Set(variant.rules.map(ruleText))].map(text => <li key={text}>{text}</li>)}</ul>}
        </>}
        {dialog === 'resume' && <>
          {readingRecent && <p role="status">Loading saved games…</p>}
          {!readingRecent && recent.length === 0 && <p>No saved games to show.</p>}
          <div className="saved-list">{recent.map(game => <button key={game.id} className="saved-game" onClick={() => {
            if (game.id === session.id && !conflicted.current.has(game.id)) setDialog(undefined);
            else load(game);
          }}>
            <span><strong>{(game.catalogRef && getPublication(game.catalogRef)?.title) ?? `${game.puzzle.difficulty} puzzle`}{game.id.includes('~') ? ' · sync copy' : ''}</strong>
              <small>{isComplete(game.history.board) ? 'Completed' : `${game.history.board.values.filter(Boolean).length} of 81 filled`}</small></span>
            <span>{formatTime(game.elapsed)}</span></button>)}</div>
        </>}
        {dialog === 'restart' && <>
          <p>Start a fresh attempt. Your current board stays in Saved games.</p>
          <button className="button primary full-width" onClick={() => load({ ...createSession(session.puzzle), campaignId: session.campaignId, catalogRef: session.catalogRef })}>Start fresh attempt</button>
        </>}
        {dialogError && <p className="dialog-error" role="alert">{dialogError}</p>}
      </Modal>}
    </>
  );
}
