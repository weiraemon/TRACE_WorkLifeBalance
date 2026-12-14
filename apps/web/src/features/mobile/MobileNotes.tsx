import { useState } from 'react';
import { type BusinessLine, type Snapshot } from '../../../../../packages/domain/index';
import { NotesContent } from '../workspace/NotesContent';

export function MobileNotes({
  snapshot,
  line,
  reload,
  onDirtyChange,
}: {
  snapshot: Snapshot;
  line: BusinessLine;
  reload: () => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState('');
  const nodes = snapshot.entries.flatMap(({ data }) =>
    data.type === 'milestone' && data.lineId === line.id && !data.pool ? [data] : [],
  );
  const revision = snapshot.entries.find(({ data }) => data.id === line.notesId)?.revision;
  return (
    <details
      className="workspace-line-notes"
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        if (!event.currentTarget.open) setSelected('');
      }}
    >
      <summary>节点笔记</summary>
      {open && (
        <section className="mobile-notes" aria-label={`笔记 · ${line.title}`}>
          {nodes.length === 0 && <p className="hint">这条业务线还没有普通节点。</p>}
          {nodes.map((data) => {
            const show = nodes.length === 1 || selected === data.id;
            return (
              <section className="mobile-note-entry" key={data.id}>
                {nodes.length > 1 && (
                  <button
                    className="notes-section-title"
                    aria-expanded={show}
                    onClick={() => setSelected(show ? '' : data.id)}
                  >
                    {data.title}
                  </button>
                )}
                {show && (
                  <NotesContent
                    id={data.id}
                    revision={revision}
                    title={nodes.length === 1 ? data.title : '节点笔记'}
                    draftScope={snapshot.root}
                    editable
                    compact
                    reload={reload}
                    onDirtyChange={onDirtyChange}
                  />
                )}
              </section>
            );
          })}
        </section>
      )}
    </details>
  );
}
