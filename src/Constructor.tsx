import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, CircleHelp, Copy, Download, FlaskConical, Grid2X2, Play, Plus, Trash2, WandSparkles } from 'lucide-react';
import Board from './Board';
import { box, CELLS, cellName, column, COLUMNS, DIGITS, ROWS, row, TECHNIQUES, type ExactResult, type Technique } from './engine';
import type { GenerateOptions, Generated } from './generator';
import { nativeLink, parsePuzzleInput, puzzleFile, readStudioPuzzle } from './puzzle-format';
import { downloadJson } from './storage';
import { errorMessage } from './ui';
import { classicVariant, readRule, ruleLabels, ruleText, variantConflicts, type Rule, type RuleKind, type StudioPuzzle, type Variant } from './variants';
import published from './variant-catalog.json';
import { exportBoardImage } from './variant-marks';
import { runEngine } from './worker-client';

const blank = CELLS.map(() => 0);
const emptyDraft: StudioPuzzle = { givens: blank };
const presets = Object.entries(published).map(([id, source]) => ({ id, puzzle: readStudioPuzzle(source) }));
const statusText = {
  unique: 'Unique solution', multiple: 'Multiple solutions', invalid: 'Conflicting clues', none: 'No solution',
  limit: 'Search limit reached',
} as const;
const cluesWithValues = new Set<RuleKind>(['cage', 'difference', 'ratio', 'sum', 'sandwich', 'diagonal']);

function readDraft(id: string) {
  try {
    const saved = localStorage.getItem(id);
    if (saved) {
      const draft = JSON.parse(saved) as StudioPuzzle;
      if (Array.isArray(draft.givens) && draft.givens.length === 81 && draft.givens.every(value => Number.isInteger(value) && value >= 0 && value <= 9)) return draft;
    }
  } catch { /* A fresh draft is usable when the device has restricted storage. */ }
  return emptyDraft;
}

function Selected({ selection }: { selection: number[] }) {
  return <p className="constructor-selection">{selection.length ? selection.map(cellName).join(', ') : 'Select cells on the board.'}</p>;
}

export function VariantGallery({ open }: { open: (puzzle: StudioPuzzle) => void }) {
  const labels = { diagonal: 'X-Sudoku', windoku: 'Windoku', jigsaw: 'Jigsaw', killer: 'Killer', consecutive: 'Consecudoku', futoshiki: 'Futoshiki', entropy: 'Entropy' };
  return <main className="workspace coaching-page" id="main-content" tabIndex={-1}>
    <div className="workspace-heading"><div><h1>Sudoku variants</h1><p>Try a classic grid with extra rules, or solve with irregular regions.</p></div></div>
    <div className="collection-grid">
      {presets.map(({ id, puzzle }) => <section className="tool-card coaching-card variant-card" key={id}>
        <div className="card-heading"><Grid2X2 size={19} /><h2>{labels[id as keyof typeof labels]}</h2></div>
        <p>{puzzle.title}</p>
        <p>{puzzle.variant?.base === 'jigsaw' ? 'Each irregular region uses the digits 1 to 9 once.' : ruleText(puzzle.variant!.rules[0])}</p>
        <button className="button primary" onClick={() => open(puzzle)}><Play size={15} /> Play {labels[id as keyof typeof labels]}</button>
      </section>)}
    </div>
  </main>;
}

export default function Constructor({ open, scope, edit }: { open: (puzzle: StudioPuzzle) => void; scope?: string; edit: () => void }) {
  const storageKey = `sudoku-studio-draft:${scope ?? 'guest'}`;
  const [draft, setDraft] = useState<StudioPuzzle>(() => readDraft(storageKey));
  const [selection, setSelection] = useState<number[]>([0]);
  const [multi, setMulti] = useState(false);
  const [tool, setTool] = useState<'givens' | 'rules' | 'regions'>('givens');
  const [kind, setKind] = useState<RuleKind>('consecutive');
  const [ruleValue, setRuleValue] = useState('1');
  const [region, setRegion] = useState(1);
  const [checked, setChecked] = useState<{ puzzle: StudioPuzzle; result: ExactResult }>();
  const [auto, setAuto] = useState(true);
  const [checkCount, setCheckCount] = useState(0);
  const [checking, setChecking] = useState(false);
  const [solution, setSolution] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const [forced, setForced] = useState<number[]>([]);
  const [blocked, setBlocked] = useState<number[]>([]);
  const [count, setCount] = useState(1);
  const [clues, setClues] = useState(34);
  const [seed, setSeed] = useState(124);
  const [difficulty, setDifficulty] = useState<GenerateOptions['difficulty']>();
  const [required, setRequired] = useState<Technique>();
  const [minimum, setMinimum] = useState(1);
  const [maximum, setMaximum] = useState(810);
  const [pending, setPending] = useState(false);
  const [batch, setBatch] = useState<Generated>();
  const generation = useRef<AbortController | undefined>(undefined);
  const variant = draft.variant ?? classicVariant;
  const effectiveVariant = variant.base !== 'classic' || variant.rules.length || variant.fog ? variant : undefined;
  const valid = useMemo(() => {
    try { return { puzzle: readStudioPuzzle({ ...draft, variant: effectiveVariant }) }; }
    catch (error) { return { error: errorMessage(error) }; }
  }, [draft, effectiveVariant]);
  const result = checked?.puzzle === valid.puzzle ? checked?.result : undefined;

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(draft)); }
    catch { /* The editor can still export the draft. */ }
  }, [draft, storageKey]);

  const requested = useRef(0);
  useEffect(() => {
    const puzzle = valid.puzzle;
    const manual = checkCount > requested.current;
    requested.current = checkCount;
    setChecking(false);
    if (!puzzle || (!auto && !manual) || (!puzzle.givens.some(Boolean) && !puzzle.variant?.rules.length)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setChecking(true);
      runEngine('validate', puzzle.givens, undefined, controller.signal, { variant: puzzle.variant }).then(result => {
        if (!controller.signal.aborted) setChecked({ puzzle, result });
      }).catch(error => { if (!controller.signal.aborted) setError(errorMessage(error)); })
        .finally(() => { if (!controller.signal.aborted) setChecking(false); });
    }, manual ? 0 : 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [auto, checkCount, valid.puzzle]);
  useEffect(() => () => generation.current?.abort(), []);

  function update(next: StudioPuzzle) {
    generation.current?.abort();
    setPending(false);
    setDraft(next);
    setSolution(false);
    setMessage('');
    setError('');
    setLink('');
    setBatch(undefined);
  }

  function setVariant(next: Variant) {
    update({ ...draft, variant: next });
  }

  function choose(cell: number, extend: boolean) {
    if (extend || multi) setSelection(previous => previous.includes(cell) ? previous.filter(item => item !== cell) : [...previous, cell]);
    else setSelection([cell]);
  }

  function put(value: number, cells = selection) {
    if (tool === 'regions') {
      if (!value) return;
      const regions = variant.regions ?? CELLS.map(box);
      setVariant({ ...variant, base: 'jigsaw', regions: regions.map((current, cell) => cells.includes(cell) ? value - 1 : current) });
    } else if (tool === 'givens') {
      update({ ...draft, givens: draft.givens.map((current, cell) => cells.includes(cell) ? value : current) });
    }
  }

  function input(event: KeyboardEvent<HTMLButtonElement>, cell: number) {
    if (/^[0-9]$/.test(event.key) || event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      put(Number(event.key) || 0, selection.includes(cell) ? selection : [cell]);
    }
  }

  function addRule() {
    try {
      const at = selection.at(-1);
      let cells = selection;
      if (kind === 'sandwich' && at !== undefined) cells = ruleValue.startsWith('c') ? COLUMNS[column(at)] : ROWS[row(at)];
      const value = Number(ruleValue.replace(/^[rc]/, ''));
      const rule: Rule = readRule({ kind, cells, value });
      setVariant({ ...variant, rules: [...variant.rules, rule] });
    } catch (error) {
      setError(errorMessage(error));
    }
  }

  async function makeBatch() {
    if (!valid.puzzle) return;
    if (!Number.isInteger(count) || count < 1 || count > 12 || !Number.isInteger(clues) || clues < 17 || clues > 81 || !Number.isSafeInteger(seed)) {
      setError('Choose 1–12 puzzles, a clue count from 17–81, and a whole-number seed.');
      return;
    }
    if (!effectiveVariant && required && (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < 0 || maximum > 810 || minimum > maximum)) {
      setError('Enter an ordered technique range from 0 to 810.');
      return;
    }
    const request = new AbortController();
    generation.current?.abort();
    generation.current = request;
    setPending(true);
    setBatch(undefined);
    setError('');
    try {
      const config = { count, clues, seed, forced, empty: blocked, difficulty: effectiveVariant ? undefined : difficulty,
        required: effectiveVariant ? undefined : required, minimum, maximum };
      const result = await runEngine('generate', draft.givens, undefined, request.signal, { generation: { template: valid.puzzle, config } });
      setBatch(result);
    } catch (error) {
      if (!request.signal.aborted) setError(errorMessage(error));
    } finally {
      if (!request.signal.aborted) setPending(false);
    }
  }

  async function share() {
    if (!valid.puzzle || result?.status !== 'unique') return;
    try {
      const url = nativeLink(valid.puzzle, location.href);
      setLink(url);
      try { await navigator.clipboard.writeText(url); setMessage('Puzzle link copied.'); }
      catch { setMessage('Copy the link from the field.'); }
    } catch (error) { setError(errorMessage(error)); }
  }

  const boardValues = solution && result?.status === 'unique' ? result.solution : draft.givens;
  const errors = effectiveVariant ? variantConflicts(draft.givens, effectiveVariant) : undefined;
  return <main className="workspace constructor-page" id="main-content" tabIndex={-1}>
    <div className="workspace-heading"><div><h1>Construct a puzzle</h1><p>Set clues and rules, check uniqueness, then share your puzzle.</p></div>
      <div className="heading-actions"><button className="button secondary" onClick={edit}>Edit diagram</button>
        <button className="button secondary" onClick={() => {
          if (!draft.givens.some(Boolean) && !draft.variant?.rules.length || window.confirm('Replace this draft with a blank puzzle?')) {
            update(emptyDraft); setSelection([0]); setForced([]); setBlocked([]); setTool('givens');
          }
        }}>Start blank</button></div></div>
    <div className="workspace-body">
      <section className="board-section constructor-board" aria-label="Constructor workspace">
        <Board board={{ values: boardValues, center: blank, corner: blank, removed: blank }} givens={draft.givens} selection={selection}
          onSelect={choose} onKey={input} errors={errors} variant={effectiveVariant} label="Constructor board" />
        <div className="board-footer">
          <span>{draft.givens.filter(Boolean).length} givens</span>
          <button className="text-button" onClick={() => setSolution(!solution)} disabled={result?.status !== 'unique'}>{solution ? 'Show givens' : 'Preview solution'}</button>
        </div>
        <Selected selection={selection} />
        <div className="constructor-name">
          <label>Puzzle title<input value={draft.title ?? ''} maxLength={80} onChange={event => update({ ...draft, title: event.target.value })} /></label>
          <label>Setter name<input value={draft.setter ?? ''} maxLength={80} onChange={event => update({ ...draft, setter: event.target.value })} /></label>
        </div>
      </section>
      <aside className="controls">
        <section className="tool-card coaching-card">
          <div className="card-heading"><Grid2X2 size={18} /><h2>Board tools</h2><button className="selection-button" aria-pressed={multi} onClick={() => setMulti(!multi)}>Multi-select</button></div>
          <div className="mode-control" aria-label="Editing tool" role="group">
            {(['givens', 'rules', 'regions'] as const).map(mode => <button key={mode} aria-pressed={tool === mode} className={tool === mode ? 'current' : ''}
              onClick={() => setTool(mode)}>{{ givens: 'Givens', rules: 'Rules', regions: 'Regions' }[mode]}</button>)}
          </div>
          {tool === 'regions' && <label className="constructor-field">Board type<select value={variant.base} onChange={event => {
            const base = event.target.value as Variant['base'];
            setVariant({ ...variant, base, regions: base === 'jigsaw' ? variant.regions ?? CELLS.map(box) : undefined });
          }}><option value="classic">Classic boxes</option><option value="latin">Latin square</option><option value="jigsaw">Jigsaw regions</option></select></label>}
          {tool !== 'rules' && (tool === 'givens' || variant.base === 'jigsaw') && <>
            <div className="number-pad">{DIGITS.map(digit => <button key={digit} aria-label={tool === 'regions' ? `Assign region ${digit}` : `Set given ${digit}`}
              onClick={() => { setRegion(digit); put(digit); }} aria-pressed={tool === 'regions' ? region === digit : undefined}>{digit}</button>)}</div>
            {tool === 'givens' && <button className="text-button" onClick={() => put(0)}>Erase givens</button>}
          </>}
          {tool === 'regions' && variant.base === 'jigsaw' && <p>Select cells, then assign a region. Every region needs nine connected cells.</p>}
          {tool === 'rules' && <>
            <label className="constructor-field">Rule type<select value={kind} onChange={event => {
              const next = event.target.value as RuleKind;
              setKind(next);
              setRuleValue({ cage: '10', sum: '5', ratio: '2', sandwich: 'r0', diagonal: '3' }[next as string] ?? '1');
            }}>{Object.entries(ruleLabels).map(([id, title]) => <option value={id} key={id}>{title}</option>)}</select></label>
            {kind === 'diagonal' ? <label className="constructor-field">Diagonals<select value={ruleValue} onChange={event => setRuleValue(event.target.value)}>
              <option value="1">Top left to bottom right</option><option value="2">Top right to bottom left</option><option value="3">Both diagonals</option>
            </select></label> : kind === 'sandwich' ? <>
              <label className="constructor-field">Use selected cell’s<select value={ruleValue[0]} onChange={event => setRuleValue(event.target.value + ruleValue.slice(1))}>
                <option value="r">Row</option><option value="c">Column</option></select></label>
              <label className="constructor-field">Sandwich total<input type="number" min={0} max={35} value={ruleValue.slice(1)} onChange={event => setRuleValue(ruleValue[0] + event.target.value)} /></label>
            </> : cluesWithValues.has(kind) && <label className="constructor-field">Clue value<input type="number" value={ruleValue} onChange={event => setRuleValue(event.target.value)} /></label>}
            <p>{['entropy', 'windoku', 'diagonal'].includes(kind) ? 'Applies to the whole board.' :
              kind === 'less' ? 'Select the smaller cell first and the larger cell second.' :
              kind === 'thermo' ? 'Select the bulb first, then trace the path.' :
              kind === 'sandwich' ? 'Select any cell in the line to mark.' : 'Use multi-select or Shift to select the clue cells.'}</p>
            <button className="button secondary" onClick={addRule}><Plus size={16} /> Add rule</button>
            <div className="utility-actions"><button className="text-button" disabled={!selection.length}
              onClick={() => setVariant({ ...variant, fog: selection.slice() })}>Set fog reveal cells</button>
              {variant.fog && <button className="text-button" onClick={() => setVariant({ ...variant, fog: undefined })}>Clear fog</button>}</div>
            {variant.rules.length > 0 && <ul className="constructor-rules">{variant.rules.map((rule, index) => <li key={index}>
              <span>{ruleLabels[rule.kind]}{rule.cells.length ? ` · ${rule.cells.map(cellName).join(', ')}` : ''}</span>
              <button className="icon-button" aria-label={`Remove ${ruleLabels[rule.kind]} ${index + 1}`} onClick={() => setVariant({ ...variant, rules: variant.rules.filter((_, i) => i !== index) })}><Trash2 size={16} /></button>
            </li>)}</ul>}
          </>}
        </section>
        <section className="tool-card coaching-card">
          <div className="card-heading"><FlaskConical size={19} /><h2>Validation</h2></div>
          <p role="status">{valid.error ?? (checking ? 'Checking puzzle…' : result ? statusText[result.status] : 'Check the current draft.')}</p>
          {effectiveVariant && <p>Variant validation counts solutions. Classic technique ratings are available for classic grids.</p>}
          <label className="checkbox-label"><input type="checkbox" checked={auto} onChange={event => setAuto(event.target.checked)} /> Check changes automatically</label>
          <div className="utility-actions">
            <button className="button secondary" onClick={() => setCheckCount(value => value + 1)} disabled={Boolean(valid.error)}><Check size={16} /> Check puzzle</button>
            <button className="button primary" disabled={result?.status !== 'unique'} onClick={() => valid.puzzle && open(valid.puzzle)}><Play size={15} /> Play test</button>
          </div>
        </section>
        <details className="tool-card">
          <summary>Templates and import</summary>
          <label className="constructor-field">Variant template<select defaultValue="" onChange={event => {
            const choice = presets.find(item => item.id === event.target.value);
            if (choice && (!draft.givens.some(Boolean) || window.confirm('Replace the current draft with this template?'))) update(choice.puzzle);
            event.target.value = '';
          }}><option value="">Choose a template</option>{presets.map(({ id, puzzle }) => <option value={id} key={id}>{puzzle.title}</option>)}</select></label>
          <label className="constructor-field">Import puzzle file<input type="file" accept=".json,.txt,application/json,text/plain" onChange={async event => {
            const file = event.target.files?.[0];
            if (!file) return;
            try {
              if (file.size > 65_000) throw new Error('Choose a puzzle file under 65 KB.');
              update(parsePuzzleInput(await file.text()));
            } catch (error) { setError(errorMessage(error)); }
          }} /></label>
        </details>
        <details className="tool-card">
          <summary>Generate a batch</summary>
          <div className="constructor-generator">
            <label>Count<input type="number" min={1} max={12} value={count} onChange={event => setCount(Number(event.target.value))} /></label>
            <label>Givens<input type="number" min={17} max={81} value={clues} onChange={event => setClues(Number(event.target.value))} /></label>
            <label>Seed<input type="number" value={seed} onChange={event => setSeed(Number(event.target.value))} /></label>
          </div>
          {!effectiveVariant && <>
            <label className="constructor-field">Difficulty<select value={difficulty ?? ''} onChange={event => setDifficulty((event.target.value || undefined) as GenerateOptions['difficulty'])}>
              <option value="">Any</option><option>Easy</option><option>Medium</option><option>Hard</option></select></label>
            <label className="constructor-field">Required technique<select value={required ?? ''} onChange={event => setRequired((event.target.value || undefined) as Technique | undefined)}>
              <option value="">Any</option>{Object.entries(TECHNIQUES).map(([id, technique]) => <option value={id} key={id}>{technique.name}</option>)}</select></label>
            {required && <div className="constructor-name">
              <label>Minimum uses<input type="number" min={0} max={810} value={minimum} onChange={event => setMinimum(Number(event.target.value))} /></label>
              <label>Maximum uses<input type="number" min={0} max={810} value={maximum} onChange={event => setMaximum(Number(event.target.value))} /></label>
            </div>}
          </>}
          <div className="utility-actions">
            <button className="text-button" onClick={() => { setForced([...new Set([...forced, ...selection])]); setBlocked(blocked.filter(cell => !selection.includes(cell))); }}>Keep selected as givens</button>
            <button className="text-button" onClick={() => { setBlocked([...new Set([...blocked, ...selection])]); setForced(forced.filter(cell => !selection.includes(cell))); }}>Keep selected blank</button>
          </div>
          <p className="constructor-selection">{forced.length} forced · {blocked.length} blocked <button className="text-button" onClick={() => { setForced([]); setBlocked([]); }}>Clear masks</button></p>
          <div className="utility-actions"><button className="button secondary" disabled={!valid.puzzle || pending} onClick={() => void makeBatch()}><WandSparkles size={16} /> {pending ? 'Generating…' : 'Generate'}</button>
            {pending && <button className="text-button" onClick={() => { generation.current?.abort(); setPending(false); }}>Cancel</button>}</div>
          {batch && <>
            <p role="status">{batch.puzzles.length} of {count} puzzles found in {batch.tried} attempts.</p>
            <ul className="constructor-rules">{batch.puzzles.map((puzzle, index) => <li key={index}><span>{puzzle.title}</span>
              <button className="text-button" onClick={() => update(puzzle)}>Use puzzle {index + 1}</button></li>)}</ul>
            {batch.puzzles.length > 0 && <button className="text-button" onClick={() => downloadJson('studio-puzzle-batch.json', batch.puzzles.map(puzzleFile))}>Export batch</button>}
          </>}
        </details>
        <section className="tool-card coaching-card">
          <div className="card-heading"><CircleHelp size={19} /><h2>Share and export</h2></div>
          <div className="utility-actions">
            <button className="button secondary" disabled={result?.status !== 'unique'} onClick={() => void share()}><Copy size={16} /> Copy link</button>
            <button className="text-button" disabled={!valid.puzzle} onClick={() => valid.puzzle && downloadJson('studio-puzzle.json', puzzleFile(valid.puzzle))}><Download size={16} /> Puzzle file</button>
            <button className="text-button" onClick={() => exportBoardImage(draft.givens, effectiveVariant, draft.title, draft.setter)}>Save PNG</button>
          </div>
          {link && <input className="text-field full-width" aria-label="Share link" readOnly value={link} onFocus={event => event.currentTarget.select()} />}
          {message && <p role="status">{message}</p>}
        </section>
        {error && <p className="account-error status-notice" role="alert">{error}</p>}
      </aside>
    </div>
  </main>;
}
