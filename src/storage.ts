import { CELLS } from './engine';
import { isComplete } from './game';
import type { BoardState, Difficulty, History, Session, Settings } from './game';
import { publicationKey } from './publications';
import { readStudioPuzzle } from './puzzle-format';

const DATABASE = 'sudoku-studio';
export class SaveConflict extends Error {}
export const LOCAL_CHANGE = 'sudoku-local-change';
export const CLOUD_CHANGE = 'sudoku-cloud-change';
type StoredSession = Session & { workspace?: string; sessionId?: string; change?: string; cloud?: string; pending?: boolean };
export type CloudSession = { revision: string; session: Session };
const removedWorkspaces = new Set<string>();
const sessionKey = (id: string, workspace?: string) => workspace ? `${workspace}|${id}` : id;
const progressKey = (id: string, workspace?: string) => workspace ? `${workspace}|${id}` : id;

function scopedProgress(key: string, workspace?: string) {
  if (workspace) return key.startsWith(workspace + '|') ? key.slice(workspace.length + 1) : undefined;
  return key.includes('|') ? undefined : key;
}

function toSession({ workspace: _workspace, sessionId, change: _change, cloud: _cloud, pending: _pending, ...record }: StoredSession): Session {
  return { ...record, id: sessionId ?? record.id };
}

function signal(event: string, workspace?: string) {
  if (workspace) window.dispatchEvent(new CustomEvent(event, { detail: workspace }));
}

let database: Promise<IDBDatabase> | undefined;

function connect() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 2);
    request.onupgradeneeded = event => {
      if (event.oldVersion < 1) {
        const sessions = request.result.createObjectStore('sessions', { keyPath: 'id' });
        sessions.createIndex('updated', 'updated');
        request.result.createObjectStore('preferences');
      }
      if (event.oldVersion < 2) request.result.createObjectStore('learning');
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      resolve(db);
    };
    request.onerror = () => {
      database = undefined;
      reject(request.error);
    };
  });
  return database;
}

export type LearningProgress = Record<string, number>;

export async function readLearningProgress(workspace?: string) {
  const db = await connect();
  return new Promise<LearningProgress>((resolve, reject) => {
    const transaction = db.transaction('learning');
    const store = transaction.objectStore('learning');
    const keys = store.getAllKeys();
    const values = store.getAll();
    transaction.oncomplete = () => resolve(Object.fromEntries(keys.result.flatMap((key, index) => {
      const localKey = scopedProgress(String(key), workspace);
      return localKey ? [[localKey, values.result[index]]] : [];
    })));
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function recordLearning(keys: string[], timestamp: number, workspace?: string) {
  const db = await connect();
  if (workspace && removedWorkspaces.has(workspace)) throw new Error('This workspace has been removed.');
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('learning', 'readwrite');
    const store = transaction.objectStore('learning');
    for (const key of keys) {
      const id = progressKey(key, workspace);
      const request = store.get(id);
      request.onsuccess = () => { if (request.result === undefined) store.put(timestamp, id); };
    }
    transaction.oncomplete = () => { signal(LOCAL_CHANGE, workspace); resolve(); };
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function readWorkspace(workspace?: string) {
  const db = await connect();
  return new Promise<{ sessions: Session[]; settings?: Settings }>((resolve, reject) => {
    const transaction = db.transaction(['sessions', 'preferences']);
    const records = transaction.objectStore('sessions').index('updated').getAll();
    const settings = transaction.objectStore('preferences').get('settings');
    transaction.oncomplete = () => resolve({
      sessions: (records.result as StoredSession[]).reverse().filter(record => record.workspace === workspace).map(toSession),
      settings: settings.result,
    });
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function saveSession(session: Session, expectedVersion: number, workspace?: string) {
  const db = await connect();
  if (workspace && removedWorkspaces.has(workspace)) throw new Error('This workspace has been removed.');
  const ref = session.campaignId ? `campaign:${session.campaignId}` : session.catalogRef && publicationKey(session.catalogRef);
  const completion = ref && isComplete(session.history.board, session.puzzle.variant) ? progressKey(ref, workspace) : undefined;
  return new Promise<number>((resolve, reject) => {
    const transaction = db.transaction(completion ? ['sessions', 'learning'] : 'sessions', 'readwrite');
    const store = transaction.objectStore('sessions');
    const id = sessionKey(session.id, workspace);
    const request = store.get(id);
    const nextVersion = expectedVersion + 1;
    let conflict = false;
    request.onsuccess = () => {
      if ((request.result?.version ?? 0) !== expectedVersion) {
        conflict = true;
        transaction.abort();
        return;
      }
      const record: StoredSession = { ...session, id, version: nextVersion };
      if (workspace) Object.assign(record, { workspace, sessionId: session.id, pending: true, change: crypto.randomUUID(), cloud: request.result?.cloud });
      store.put(record);
      if (completion) {
        const progress = transaction.objectStore('learning');
        const existing = progress.get(completion);
        existing.onsuccess = () => {
          if (existing.result === undefined) progress.put(session.updated, completion);
        };
      }
    };
    transaction.oncomplete = () => { signal(LOCAL_CHANGE, workspace); resolve(nextVersion); };
    transaction.onabort = () => reject(conflict ? new SaveConflict('This game was changed in another tab.') : transaction.error);
  });
}

export async function pendingSessions(workspace: string) {
  const db = await connect();
  return new Promise<{ session: Session; change: string; cloud?: string }[]>((resolve, reject) => {
    const transaction = db.transaction('sessions');
    const request = transaction.objectStore('sessions').getAll();
    transaction.oncomplete = () => resolve((request.result as StoredSession[])
      .filter(record => record.workspace === workspace && record.pending && record.change)
      .map(record => ({ session: toSession(record), change: record.change!, cloud: record.cloud })));
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function readCloudRevisions(workspace: string) {
  const db = await connect();
  return new Promise<Map<string, string>>((resolve, reject) => {
    const transaction = db.transaction('sessions');
    const request = transaction.objectStore('sessions').getAll();
    transaction.oncomplete = () => resolve(new Map((request.result as StoredSession[])
      .filter(record => record.workspace === workspace && record.cloud && record.sessionId)
      .map(record => [record.sessionId!, record.cloud!])));
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function clearAccountWorkspace(workspace: string) {
  removedWorkspaces.add(workspace);
  const db = await connect();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(['sessions', 'learning'], 'readwrite');
    for (const name of ['sessions', 'learning']) {
      const prefix = workspace + '|';
      const store = transaction.objectStore(name);
      store.delete(IDBKeyRange.bound(prefix, prefix + '\uffff'));
    }
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
}

function fromCloud({ session, revision }: CloudSession, workspace: string, version: number): StoredSession {
  return { ...session, id: sessionKey(session.id, workspace), sessionId: session.id, workspace, version, change: revision, cloud: revision };
}

export async function reconcileSession(
  workspace: string, remote: CloudSession, upload?: { change: string; base?: string; fork?: CloudSession }, pullBase?: string,
) {
  const db = await connect();
  if (removedWorkspaces.has(workspace)) return;
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('sessions', 'readwrite');
    const store = transaction.objectStore('sessions');
    const request = store.get(sessionKey(remote.session.id, workspace));
    let changed = false;
    request.onsuccess = () => {
      const local = request.result as StoredSession | undefined;
      if (!upload) {
        if (local?.pending || local?.cloud === remote.revision || local?.cloud !== pullBase) return;
        store.put(fromCloud(remote, workspace, (local?.version ?? 0) + 1));
        changed = true;
        return;
      }
      if (!local?.pending || (local.change !== upload.change && local.cloud !== upload.base)) return;
      if (!upload.fork) {
        store.put({ ...local, cloud: remote.revision, pending: local.change !== upload.change });
        return;
      }
      const fork = upload.fork;
      const forkRequest = store.get(sessionKey(fork.session.id, workspace));
      forkRequest.onsuccess = () => {
        if (!forkRequest.result) {
          const saved = fromCloud(fork, workspace, 1);
          const latest = local.change === upload.change ? saved : {
            ...local, id: saved.id, sessionId: saved.sessionId, cloud: saved.cloud, version: 1,
          };
          store.put(latest);
        }
        store.put(fromCloud(remote, workspace, local.version + 1));
        changed = true;
      };
    };
    transaction.oncomplete = () => { if (changed) signal(CLOUD_CHANGE, workspace); resolve(); };
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function mergeCloudProgress(workspace: string, entries: LearningProgress) {
  const db = await connect();
  if (removedWorkspaces.has(workspace)) return;
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('learning', 'readwrite');
    const store = transaction.objectStore('learning');
    let changed = false;
    for (const [key, value] of Object.entries(entries)) {
      const id = progressKey(key, workspace);
      const request = store.get(id);
      request.onsuccess = () => {
        if (request.result !== undefined && request.result <= value) return;
        store.put(value, id);
        changed = true;
      };
    }
    transaction.oncomplete = () => { if (changed) signal(CLOUD_CHANGE, workspace); resolve(); };
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function copyGuestWorkspace(workspace: string) {
  const [{ sessions }, progress] = await Promise.all([readWorkspace(), readLearningProgress()]);
  for (const session of sessions) {
    try { await saveSession(session, 0, workspace); }
    catch (error) { if (!(error instanceof SaveConflict)) throw error; }
  }
  await mergeCloudProgress(workspace, progress);
  signal(LOCAL_CHANGE, workspace);
  signal(CLOUD_CHANGE, workspace);
}

export async function saveSettings(settings: Settings) {
  const db = await connect();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('preferences', 'readwrite');
    transaction.objectStore('preferences').put(settings, 'settings');
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function exportSession(session: Session) {
  downloadJson('sudoku-studio-save.json', { format: 'sudoku-studio-session', schema: 1, session });
}

export function parseSessionBackup(data: string, preserveDeductions = false) {
  const input = JSON.parse(data);
  if (input?.format !== 'sudoku-studio-session' || input.schema !== 1) throw new Error('Choose a Sudoku Studio progress backup.');
  const { puzzle, history, elapsed } = input.session ?? {};
  const isBoardArray = (value: unknown, maximum: number): value is number[] => Array.isArray(value) && value.length === 81
    && value.every(item => Number.isInteger(item) && item >= 0 && item <= maximum);
  if (!isBoardArray(puzzle?.givens, 9) || !Number.isSafeInteger(elapsed) || elapsed < 0) throw new Error('This backup has invalid puzzle data.');
  const validated = readStudioPuzzle(puzzle);
  const { givens } = validated;
  const knownBands = ['Easy', 'Medium', 'Hard', 'Custom'];
  const difficulty: Difficulty = knownBands.includes(puzzle.difficulty) ? puzzle.difficulty : 'Custom';
  function parseBoard(value: Partial<BoardState> | undefined): BoardState {
    if (!isBoardArray(value?.values, 9) || !isBoardArray(value.center, 511) || !isBoardArray(value.corner, 511)) {
      throw new Error('This backup has an invalid board snapshot.');
    }
    const values = value.values;
    if (CELLS.some(cell => givens[cell] && givens[cell] !== values[cell])) throw new Error('A backup changed an original given.');
    // File imports recalculate solver deductions. Signed-in workspace copies retain the saved state.
    const removed = preserveDeductions && isBoardArray(value.removed, 511) ? value.removed : CELLS.map(() => 0);
    return { values, center: value.center, corner: value.corner, removed };
  }
  if (!Array.isArray(history?.past) || !Array.isArray(history.future) || history.past.length + history.future.length > 200) {
    throw new Error('This backup has invalid undo history.');
  }
  return { ...validated, difficulty, elapsed: elapsed as number, history: { past: (history.past as BoardState[]).map(parseBoard),
    board: parseBoard(history.board), future: (history.future as BoardState[]).map(parseBoard) } };
}
