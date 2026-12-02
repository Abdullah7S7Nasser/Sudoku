import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Award, Cloud, Download, LogOut, Mail, RefreshCw } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { accountService, accountsConfigured, connectWorkspace } from './cloud';
import { clearAccountWorkspace, copyGuestWorkspace, downloadJson, LOCAL_CHANGE, readLearningProgress, readWorkspace, type LearningProgress } from './storage';
import { syncWorkspace } from './sync';
import { errorMessage } from './ui';

type SyncLabel = 'Checking…' | 'Syncing…' | 'Up to date' | 'Offline · changes saved here' | 'Sync delayed · changes saved here';
export type AccountModel = {
  configured: boolean;
  email?: string;
  status?: SyncLabel;
  send: (email: string) => Promise<void>;
  verify: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
  copyGuest: () => Promise<void>;
  export: () => Promise<void>;
  remove: () => Promise<void>;
  retry: () => void;
};

export function useAccount(): { ready: boolean; workspace?: string; account: AccountModel } {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!accountsConfigured);
  const [status, setStatus] = useState<SyncLabel>('Checking…');
  const retryNow = useRef<() => void>(() => {});
  const workspace = session?.user.id;

  useEffect(() => {
    if (!accountsConfigured) return;
    let dispose: (() => void) | undefined;
    let stopped = false;
    void accountService().then(client => {
      if (stopped) return;
      const { data } = client.auth.onAuthStateChange((_event, current) => {
        setSession(current);
        setReady(true);
      });
      dispose = () => data.subscription.unsubscribe();
    }).catch(() => setReady(true));
    return () => { stopped = true; dispose?.(); };
  }, []);

  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    const cloud = accountService().then(client => connectWorkspace(client, workspace));
    let timer: number | undefined;
    let running = false;
    let again = false;
    function schedule() {
      clearTimeout(timer);
      timer = window.setTimeout(run, 550);
    }
    async function run() {
      if (controller.signal.aborted) return;
      if (!navigator.onLine) {
        setStatus('Offline · changes saved here');
        return;
      }
      if (running) { again = true; return; }
      running = true;
      setStatus('Syncing…');
      try {
        await syncWorkspace(await cloud, workspace!, controller.signal);
        if (!controller.signal.aborted) setStatus('Up to date');
      } catch {
        if (!controller.signal.aborted) setStatus(navigator.onLine ? 'Sync delayed · changes saved here' : 'Offline · changes saved here');
      } finally {
        running = false;
        if (again && !controller.signal.aborted) { again = false; schedule(); }
      }
    }
    const changed = (event: Event) => { if ((event as CustomEvent<string>).detail === workspace) schedule(); };
    const pulse = window.setInterval(run, 25_000);
    retryNow.current = () => { void run(); };
    window.addEventListener(LOCAL_CHANGE, changed);
    window.addEventListener('online', schedule);
    window.addEventListener('offline', schedule);
    void run();
    return () => {
      controller.abort();
      retryNow.current = () => {};
      clearTimeout(timer);
      clearInterval(pulse);
      window.removeEventListener(LOCAL_CHANGE, changed);
      window.removeEventListener('online', schedule);
      window.removeEventListener('offline', schedule);
    };
  }, [workspace]);

  const exportWorkspace = useCallback(async () => {
    const [{ sessions }, progress] = await Promise.all([readWorkspace(workspace), readLearningProgress(workspace)]);
    downloadJson('sudoku-studio-workspace.json', { format: 'sudoku-studio-workspace', schema: 1, sessions, progress });
  }, [workspace]);

  return {
    ready, workspace,
    account: {
      configured: accountsConfigured,
      email: session?.user.email,
      status: workspace ? status : undefined,
      async send(email) {
        const { error } = await (await accountService()).auth.signInWithOtp({ email });
        if (error) throw new Error(error.message);
      },
      async verify(email, token) {
        const { error } = await (await accountService()).auth.verifyOtp({ email, token, type: 'email' });
        if (error) throw new Error(error.message);
      },
      async signOut() {
        const { error } = await (await accountService()).auth.signOut({ scope: 'local' });
        if (error) throw new Error(error.message);
      },
      async copyGuest() {
        if (workspace) await copyGuestWorkspace(workspace);
      },
      export: exportWorkspace,
      async remove() {
        if (!workspace) return;
        const client = await accountService();
        const { error } = await client.rpc('delete_sudoku_account');
        if (error) throw new Error(error.message);
        const cleared = clearAccountWorkspace(workspace);
        const { error: signOutError } = await client.auth.signOut({ scope: 'local' });
        setSession(null);
        await cleared;
        if (signOutError) throw new Error(signOutError.message);
      },
      retry: () => retryNow.current(),
    },
  };
}

function getStats(progress: LearningProgress) {
  const count = (prefix: string) => Object.keys(progress).filter(key => key.startsWith(prefix + ':')).length;
  const daily = count('daily');
  const collection = count('collection');
  const campaign = count('campaign');
  const practice = count('practice');
  return {
    daily, collection, campaign, practice,
    points: daily * 10 + collection * 5 + campaign * 5 + practice * 2,
    achievements: [
      { title: 'Daily debut', detail: 'Solve a Daily Sudoku.', earned: daily >= 1 },
      { title: 'Regular solver', detail: 'Solve seven dated puzzles.', earned: daily >= 7 },
      { title: 'On the shelf', detail: 'Solve six collection puzzles.', earned: collection >= 6 },
      { title: 'Apprentice', detail: 'Complete five campaign stages.', earned: campaign >= 5 },
      { title: 'Technique toolkit', detail: 'Complete ten practice exercises.', earned: practice >= 10 },
    ],
  };
}

export default function Account({ account, progress }: { account: AccountModel; progress: LearningProgress }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [deleting, setDeleting] = useState(false);
  const stats = getStats(progress);

  async function act(action: () => Promise<void>, success?: string) {
    setBusy(true);
    setMessage('');
    setFailure('');
    try {
      await action();
      if (success) setMessage(success);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sent) void act(() => account.verify(email.trim(), code.trim()));
    else void act(async () => { await account.send(email.trim()); setSent(true); });
  }

  return <main className="workspace publication-page" id="main-content" tabIndex={-1}>
    <div className="workspace-heading"><div><h1>Account & progress</h1><p>Your games, learning progress, and achievements.</p></div></div>
    <div className="account-grid">
      <section className="tool-card account-card">
        <div className="card-heading"><Cloud size={19} /><h2>Workspace sync</h2></div>
        {account.email ? <>
          <p>Signed in as <strong>{account.email}</strong></p>
          <p role="status">{account.status}</p>
          <button className="text-button" onClick={account.retry}><RefreshCw size={16} /> Sync now</button>
          <button className="button secondary" disabled={busy} onClick={() => void act(account.copyGuest, 'Guest games and progress copied to this account.')}>Bring over guest progress</button>
          <button className="text-button" disabled={busy} onClick={() => void act(account.signOut)}><LogOut size={16} /> Sign out</button>
        </> : account.configured ? <>
          <p>Use an email code to save your progress to an account and continue on another device.</p>
          <form className="account-form" onSubmit={submit}>
            <label>Email<input type="email" name="email" autoComplete="email" value={email} readOnly={sent} required onChange={event => setEmail(event.target.value)} /></label>
            {sent && <label>Email code<input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6,8}" required
              value={code} onChange={event => setCode(event.target.value)} /></label>}
            <button className="button primary" disabled={busy} type="submit"><Mail size={17} />{sent ? 'Verify code' : 'Send email code'}</button>
            {sent && <button className="text-button" type="button" onClick={() => { setSent(false); setCode(''); }}>Use a different email</button>}
          </form>
        </> : <p>Cloud sync needs a connected account service. Your games and progress are saved on this device.</p>}
        {failure && <p role="alert" className="account-error">{failure}</p>}
        {message && <p role="status">{message}</p>}
      </section>
      <section className="tool-card account-card">
        <div className="card-heading"><Award size={19} /><h2>Achievements</h2><strong className="publication-count">{stats.points} points</strong></div>
        <ul className="achievement-list">{stats.achievements.map(item => <li key={item.title} className={item.earned ? 'earned' : ''}>
          <div><strong>{item.title}</strong><small>{item.detail}</small></div><span>{item.earned ? 'Earned' : 'Locked'}</span>
        </li>)}</ul>
      </section>
      <section className="tool-card account-card">
        <div className="card-heading"><Download size={19} /><h2>Your data</h2></div>
        <button className="button secondary" disabled={busy} onClick={() => void act(account.export)}>Export workspace</button>
        {account.email && (deleting ? <div className="account-delete">
          <p>This permanently deletes the account and its saved workspace. Export your data first if you want a copy.</p>
          <button className="button secondary" disabled={busy} onClick={() => void act(account.remove)}>Permanently delete account</button>
          <button className="text-button" onClick={() => setDeleting(false)}>Cancel</button>
        </div> : <button className="text-button" onClick={() => setDeleting(true)}>Delete account</button>)}
      </section>
    </div>
  </main>;
}
