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
  const [loaded, setLoaded] = useState(false);
  return (
    <details
      className="workspace-line-notes"
      onToggle={(event) => {
        if (event.currentTarget.open) setLoaded(true);
      }}
    >
      <summary>节点笔记</summary>
      {loaded && (
        <section className="mobile-notes" aria-label={`笔记 · ${line.title}`}>
          {snapshot.entries.map(({ data }) =>
            data.type === 'milestone' && data.lineId === line.id && !data.pool ? (
              <section className="mobile-note-entry" key={data.id}>
                <NotesContent
                  id={data.id}
                  title={data.title}
                  draftScope={snapshot.root}
                  editable
                  compact
                  reload={reload}
                  onDirtyChange={onDirtyChange}
                />
              </section>
            ) : null,
          )}
        </section>
      )}
    </details>
  );
}
