import type { Session } from './game';
import { mergeCloudProgress, pendingSessions, readCloudRevisions, readLearningProgress, reconcileSession, type CloudSession, type LearningProgress } from './storage';

export interface WorkspaceCloud {
  allSessions(known: Map<string, string>): Promise<CloudSession[]>;
  getSession(id: string): Promise<CloudSession | undefined>;
  insertSession(row: CloudSession): Promise<boolean>;
  replaceSession(row: CloudSession, expected: string): Promise<boolean>;
  getProgress(): Promise<LearningProgress>;
  insertProgress(entries: LearningProgress): Promise<void>;
}

export type PendingGame = { session: Session; change: string; cloud?: string };

export async function uploadGame(cloud: WorkspaceCloud, local: PendingGame) {
  const { session, change, cloud: base } = local;
  const outgoing = { session, revision: change };
  for (let retries = 0; retries < 5; retries++) {
    const remote = await cloud.getSession(session.id);
    if (remote?.revision === change) return { remote, change, base };
    if (!remote) {
      if (await cloud.insertSession(outgoing)) return { remote: outgoing, change, base };
      continue;
    }
    if (remote.revision === base) {
      if (await cloud.replaceSession(outgoing, base)) return { remote: outgoing, change, base };
      continue;
    }
    // A fixed ID makes retrying a completed insert idempotent after a crash.
    const root = session.id.split('~')[0];
    const forkId = `${root}~${change}`;
    const fork = { session: { ...session, id: forkId }, revision: change };
    const accepted = await cloud.insertSession(fork) ? fork : await cloud.getSession(forkId);
    if (!accepted) continue;
    return { remote, change, base, fork: accepted };
  }
  throw new Error('This game is being updated on another device. Sync will retry.');
}

export async function syncWorkspace(cloud: WorkspaceCloud, workspace: string, signal: AbortSignal) {
  const check = () => signal.throwIfAborted();
  check();
  const pending = await pendingSessions(workspace);
  for (const local of pending) {
    check();
    const upload = await uploadGame(cloud, local);
    check();
    await reconcileSession(workspace, upload.remote, upload);
  }
  const known = await readCloudRevisions(workspace);
  const [sessions, remote, local] = await Promise.all([
    cloud.allSessions(known),
    cloud.getProgress(),
    readLearningProgress(workspace),
  ]);
  check();
  for (const row of sessions) {
    check();
    await reconcileSession(workspace, row, undefined, known.get(row.session.id));
  }
  const additions = Object.fromEntries(Object.entries(local).filter(([key]) => remote[key] === undefined));
  await cloud.insertProgress(additions);
  check();
  await mergeCloudProgress(workspace, remote);
  return Object.keys(additions).length;
}
