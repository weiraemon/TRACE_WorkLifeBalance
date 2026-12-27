import { useMemo, useRef, useState } from 'react';
import { CheckIcon, Cross2Icon, PlusIcon } from '@radix-ui/react-icons';
import { localDay, type Snapshot } from '../../../../../packages/domain/index';
import {
  completedStickiesForDay,
  stickiesForDay,
  type StickyEntry,
} from '../../../../../packages/domain/workspace';
import { complete, createRecord, deleteSticky, save } from '../../api';
import { ErrorMessage } from '../../components/ui';

function doneClock(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function StickyNotes({
  snapshot,
  date,
  reload,
  mobile = false,
}: {
  snapshot: Snapshot;
  date: string;
  reload: () => Promise<void>;
  mobile?: boolean;
}) {
  const today = localDay();
  const isToday = date === today;
  const stickies = useMemo(
    () => stickiesForDay(snapshot.entries, date, today),
    [snapshot.entries, date, today],
  );
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [editingId, setEditingId] = useState('');
  const [editingTitle, setEditingTitle] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  if (!isToday && !stickies.length) return null;

  const openCount = stickies.filter((entry) => !entry.data.completedAt).length;
  const doneCount = stickies.length - openCount;

  const add = async () => {
    const title = draft.trim();
    if (!title || adding) return;
    setAdding(true);
    setError('');
    try {
      await save(createRecord('sticky', { title }));
      setDraft('');
      await reload();
      if (!mobile) inputRef.current?.focus({ preventScroll: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAdding(false);
    }
  };

  const toggle = async (entry: StickyEntry) => {
    if (busyId) return;
    setBusyId(entry.data.id);
    setError('');
    try {
      await complete(entry, !entry.data.completedAt);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId('');
    }
  };

  const startEdit = (entry: StickyEntry) => {
    if (busyId) return;
    setEditingId(entry.data.id);
    setEditingTitle(entry.data.title);
    setError('');
  };

  const cancelEdit = () => {
    setEditingId('');
    setEditingTitle('');
  };

  const commitEdit = async (entry: StickyEntry) => {
    if (editingId !== entry.data.id) return;
    const nextTitle = editingTitle.trim();
    if (!nextTitle || nextTitle === entry.data.title) {
      cancelEdit();
      return;
    }
    setBusyId(entry.data.id);
    setError('');
    try {
      await save({ ...entry.data, title: nextTitle }, entry);
      cancelEdit();
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId('');
    }
  };

  const remove = async (entry: StickyEntry) => {
    if (busyId) return;
    setBusyId(entry.data.id);
    setError('');
    try {
      await deleteSticky(entry);
      if (editingId === entry.data.id) cancelEdit();
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId('');
    }
  };

  const summary =
    openCount > 0 && doneCount > 0
      ? `${openCount} 待勾 · ${doneCount} 已勾 · 不计入工时`
      : openCount > 0
        ? `${openCount} 待勾 · 不计入工时`
        : doneCount > 0
          ? `${doneCount} 已勾 · 不计入工时`
          : '不计入工时';

  return (
    <section className="sticky-notes" aria-label="快速便利贴">
      <div
        className={
          mobile ? 'mobile-agenda-heading sticky-heading' : 'section-heading sticky-heading'
        }
      >
        <h2>便利贴</h2>
        <small>{summary}</small>
      </div>
      {isToday && (
        <form
          className="sticky-composer"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <input
            ref={inputRef}
            aria-label="新增便利贴"
            placeholder="突发小事，回车记下…"
            maxLength={300}
            value={draft}
            disabled={adding}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
            }}
          />
          <button
            type="submit"
            className="sticky-add"
            aria-label="添加便利贴"
            disabled={adding || !draft.trim()}
          >
            <PlusIcon aria-hidden="true" />
            <span>添加</span>
          </button>
        </form>
      )}
      <ErrorMessage message={error} />
      {stickies.length > 0 ? (
        <ul className="sticky-list">
          {stickies.map((entry) => {
            const done = Boolean(entry.data.completedAt);
            const busy = busyId === entry.data.id;
            const editing = editingId === entry.data.id;
            return (
              <li
                key={entry.data.id}
                className={`sticky-item${done ? ' sticky-done' : ''}`}
                data-sticky-id={entry.data.id}
              >
                <button
                  type="button"
                  className="sticky-check"
                  role="checkbox"
                  aria-checked={done}
                  aria-label={`${done ? '取消完成' : '完成'} ${entry.data.title}`}
                  disabled={busy}
                  onClick={() => void toggle(entry)}
                >
                  {done && <CheckIcon aria-hidden="true" />}
                </button>
                {editing ? (
                  <input
                    className="sticky-edit-input"
                    aria-label="编辑便利贴"
                    autoFocus
                    maxLength={300}
                    value={editingTitle}
                    disabled={busy}
                    onChange={(event) => setEditingTitle(event.target.value)}
                    onBlur={() => void commitEdit(entry)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        void commitEdit(entry);
                      } else if (event.key === 'Escape') {
                        event.preventDefault();
                        cancelEdit();
                      }
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="sticky-text"
                    title={entry.data.title}
                    disabled={busy}
                    onClick={() => startEdit(entry)}
                  >
                    {entry.data.title}
                  </button>
                )}
                {done && entry.data.completedAt && !editing && (
                  <time className="sticky-time">{doneClock(entry.data.completedAt)}</time>
                )}
                <button
                  type="button"
                  className="sticky-delete"
                  aria-label={`删除便利贴 ${entry.data.title}`}
                  disabled={busy}
                  onClick={() => void remove(entry)}
                >
                  <Cross2Icon aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="hint sticky-empty">临时突发的小事随手贴在这里，做完顺手勾掉。</p>
      )}
    </section>
  );
}

export function StickyDoneList({
  snapshot,
  date,
  reload,
}: {
  snapshot: Snapshot;
  date: string;
  reload: () => Promise<void>;
}) {
  const entries = useMemo(
    () => completedStickiesForDay(snapshot.entries, date),
    [snapshot.entries, date],
  );
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  if (!entries.length) return null;

  const toggle = async (entry: StickyEntry) => {
    if (busyId) return;
    setBusyId(entry.data.id);
    setError('');
    try {
      await complete(entry, false);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId('');
    }
  };

  return (
    <section className="sticky-done-section" aria-label="便利贴顺手完成">
      <div className="section-heading sticky-done-heading">
        <h3>便利贴顺手完成 · {entries.length} 项</h3>
        <small>不计入工时</small>
      </div>
      <ErrorMessage message={error} />
      <ul className="sticky-list">
        {entries.map((entry) => (
          <li
            key={entry.data.id}
            className="sticky-item sticky-done"
            data-sticky-id={entry.data.id}
          >
            <button
              type="button"
              className="sticky-check"
              role="checkbox"
              aria-checked="true"
              aria-label={`取消完成 ${entry.data.title}`}
              disabled={busyId === entry.data.id}
              onClick={() => void toggle(entry)}
            >
              <CheckIcon aria-hidden="true" />
            </button>
            <span className="sticky-done-title">{entry.data.title}</span>
            {entry.data.completedAt && (
              <time className="sticky-time">{doneClock(entry.data.completedAt)}</time>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
