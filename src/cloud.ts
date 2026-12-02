import type { SupabaseClient } from '@supabase/supabase-js';
import { conflicts } from './engine';
import type { Session } from './game';
import { getPublication, type CatalogRef } from './publications';
import { parseSessionBackup, type CloudSession, type LearningProgress } from './storage';
import type { WorkspaceCloud } from './sync';
import { variantConflicts } from './variants';

const env = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env;
const url = env?.VITE_SUPABASE_URL?.trim();
const key = env?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

// The dependency is loaded only on builds that have a configured account service.
export const accountsConfigured = !!(url && key);
let clientPromise: Promise<SupabaseClient> | undefined;
export function accountService() {
  if (!url || !key) throw new Error('Account syncing is unavailable.');
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(url, key, {
    auth: { detectSessionInUrl: false },
  }));
  return clientPromise;
}

type GameRow = { id: string; revision: string; payload: unknown };
type ProgressRow = { entry_key: string; completed_at: number };

function parseRow(row: GameRow): CloudSession {
  const data = row.payload as Session;
  const backup = parseSessionBackup(JSON.stringify({ format: 'sudoku-studio-session', schema: 1, session: data }), true);
  const { givens, difficulty, elapsed, history, variant, title, setter } = backup;
  const proposed = data.puzzle.solution;
  const solution = Array.isArray(proposed) && proposed.length === 81 && proposed.every((digit, cell) =>
    Number.isInteger(digit) && digit >= 1 && digit <= 9 && (!givens[cell] || givens[cell] === digit))
      && !(variant ? variantConflicts(proposed, variant) : conflicts(proposed)).size ? proposed : undefined;
  const ref = data.catalogRef;
  let catalogRef: CatalogRef | undefined;
  if ((ref?.kind === 'daily' && typeof ref.date === 'string') ||
      (ref?.kind === 'collection' && typeof ref.id === 'string' && typeof ref.puzzle === 'string')) {
    if (getPublication(ref)?.grid === givens.join('')) catalogRef = ref;
  }
  const campaignId = typeof data.campaignId === 'string' && /^[a-z0-9-]{1,64}$/.test(data.campaignId) ? data.campaignId : undefined;
  const updated = Number.isSafeInteger(data.updated) && data.updated > 0 ? data.updated : Date.now();
  return { revision: row.revision, session: { id: row.id, version: 0, puzzle: { givens, difficulty, solution, variant, title, setter },
    elapsed, history, updated, catalogRef, campaignId } };
}

export function connectWorkspace(client: SupabaseClient, user: string): WorkspaceCloud {
  const game = () => client.from('sudoku_sessions');
  const progress = () => client.from('sudoku_progress');
  function payload(row: CloudSession) {
    const { version: _localVersion, ...body } = row.session;
    return { user_id: user, id: row.session.id, revision: row.revision, payload: body };
  }
  return {
    async allSessions(known) {
      const result: CloudSession[] = [];
      for (let page = 0; ; page++) {
        const { data, error } = await game().select('id,revision').eq('user_id', user).order('id').range(page * 50, page * 50 + 49);
        if (error) throw new Error(error.message);
        const rows = data as Pick<GameRow, 'id' | 'revision'>[];
        const changed = rows.filter(row => known.get(row.id) !== row.revision);
        for (let offset = 0; offset < changed.length; offset += 8) {
          const { data: full, error: fetchError } = await game().select('id,revision,payload').eq('user_id', user)
            .in('id', changed.slice(offset, offset + 8).map(row => row.id));
          if (fetchError) throw new Error(fetchError.message);
          for (const row of full as GameRow[]) result.push(parseRow(row));
        }
        if (rows.length < 50) return result;
      }
    },
    async getSession(id) {
      const { data, error } = await game().select('id,revision,payload').eq('user_id', user).eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      return data ? parseRow(data as GameRow) : undefined;
    },
    async insertSession(row) {
      const { error } = await game().insert(payload(row));
      if (error?.code === '23505') return false;
      if (error) throw new Error(error.message);
      return true;
    },
    async replaceSession(row, expected) {
      const { revision, payload: body } = payload(row);
      const { data, error } = await game().update({ revision, payload: body }).eq('user_id', user).eq('id', row.session.id)
        .eq('revision', expected).select('id');
      if (error) throw new Error(error.message);
      return Boolean(data?.length);
    },
    async getProgress() {
      const result: LearningProgress = Object.create(null);
      for (let page = 0; ; page++) {
        const { data, error } = await progress().select('entry_key,completed_at').eq('user_id', user).order('entry_key').range(page * 250, page * 250 + 249);
        if (error) throw new Error(error.message);
        const rows = data as ProgressRow[];
        for (const row of rows) {
          if (/^(daily|collection|campaign|practice):[a-z0-9:-]+$/.test(row.entry_key)) result[row.entry_key] = row.completed_at;
        }
        if (rows.length < 250) return result;
      }
    },
    async insertProgress(entries) {
      const rows = Object.entries(entries);
      for (let start = 0; start < rows.length; start += 150) {
        const { error } = await progress().upsert(rows.slice(start, start + 150).map(([entry_key, completed_at]) => ({
          user_id: user, entry_key, completed_at,
        })), { onConflict: 'user_id,entry_key', ignoreDuplicates: true });
        if (error) throw new Error(error.message);
      }
    },
  };
}
