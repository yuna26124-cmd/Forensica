import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { roleCan, type Capability } from './access';
import { DemoBackend, type Backend } from './backend';
import type { Data, Member, TableName, Tables, Team } from './types';
import { newId } from './util';

type New<T extends TableName> = Omit<Tables[T], 'id' | 'team_id'>;

export interface Store {
  me: Member; team: Team; data: Data; mode: 'demo' | 'live'; backend: Backend;
  can(cap: Capability): boolean;
  /** Each change returns true if it was saved. If not, the person sees why. */
  insert<T extends TableName>(table: T, row: New<T>, done?: string): Promise<boolean>;
  insertMany<T extends TableName>(table: T, rows: New<T>[], done?: string): Promise<boolean>;
  update<T extends TableName>(table: T, row: Tables[T], patch: Partial<Tables[T]>, done?: string): Promise<boolean>;
  remove<T extends TableName>(table: T, row: Tables[T], done?: string): Promise<boolean>;
  updateTeam(patch: Partial<Team>, done?: string): Promise<boolean>;
  run(job: () => Promise<void>, done?: string): Promise<boolean>;
  switchTo(memberId: string): void; resetDemo(): void;
  toast(text: string, bad?: boolean): void;
  nameOf(id: string | null | undefined): string;
  eventName(id: string | null | undefined): string;
  busy: boolean;
}

const Context = createContext<Store | null>(null);
export function useStore(): Store {
  const s = useContext(Context);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

interface Toast { id: number; text: string; bad: boolean }

export function StoreProvider({ backend, children, onError }: { backend: Backend; children: ReactNode; onError(e: Error): void }) {
  const [view, setView] = useState<{ me: Member; team: Team; data: Data } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [busy, setBusy] = useState(false);
  const count = useRef(0);

  const refresh = useCallback(async () => {
    const { me, snapshot } = await backend.load();
    setView({ me, team: snapshot.team, data: snapshot.data });
  }, [backend]);

  useEffect(() => { refresh().catch(onError); }, [refresh, onError]);

  const toast = useCallback((text: string, bad = false) => {
    const id = ++count.current;
    setToasts(t => [...t.slice(-2), { id, text, bad }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), bad ? 7000 : 3500);
  }, []);

  const run = useCallback(async (job: () => Promise<void>, done?: string) => {
    setBusy(true);
    try {
      await job();
      if (done) toast(done);
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That didn’t save. Try again.', true);
      return false;
    } finally {
      // Read back even after a failure, since the first part of a longer change may have saved.
      await refresh().catch(() => toast('Couldn’t refresh. Reload the page.', true));
      setBusy(false);
    }
  }, [refresh, toast]);

  const store = useMemo<Store | null>(() => {
    if (!view) return null;
    const { me, team, data } = view;
    const complete = <T extends TableName>(row: New<T>) => ({ id: newId(), team_id: team.id, ...row }) as unknown as Tables[T];
    return {
      me, team, data, backend, mode: backend.mode, busy, run, toast,
      can: cap => roleCan(me.role, cap),
      insert: (table, row, done) => run(() => backend.insert(table, [complete(row)]), done),
      insertMany: (table, rows, done) => run(() => backend.insert(table, rows.map(complete)), done),
      update: (table, row, patch, done) => run(() => backend.update(table, row, patch), done),
      remove: (table, row, done) => run(() => backend.remove(table, row), done),
      updateTeam: (patch, done) => run(() => backend.updateTeam(patch), done),
      switchTo: id => { if (backend instanceof DemoBackend) { backend.switchTo(id); void refresh(); } },
      resetDemo: () => { if (backend instanceof DemoBackend) { backend.reset(); void refresh(); toast('Demo data reset'); } },
      nameOf: id => data.members.find(m => m.id === id)?.name ?? 'Unassigned',
      eventName: id => data.events.find(e => e.id === id)?.name ?? 'Any event',
    };
  }, [view, backend, busy, run, refresh, toast]);

  if (!store) return <p className="loading" role="status">Loading your team…</p>;
  return (
    <Context.Provider value={store}>
      {children}
      {createPortal(
        <div className="toasts" role="status" aria-live="polite">
          {toasts.map(t => <div key={t.id} className={t.bad ? 'toast bad' : 'toast'}>{t.text}</div>)}
        </div>, document.body)}
    </Context.Provider>
  );
}
