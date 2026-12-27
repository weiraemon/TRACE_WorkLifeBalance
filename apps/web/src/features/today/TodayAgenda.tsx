import { useMemo } from 'react';
import { CalendarIcon, Pencil2Icon } from '@radix-ui/react-icons';
import type { Snapshot, SpaceItem, Todo, Milestone } from '../../../../../packages/domain/index';
import { agendaForDay, activeLines } from '../../../../../packages/domain/workspace';
import { EmptyState } from '../../components/ui';
import { ImportanceDot } from '../../components/Importance';
import { OverdueEvents } from './OverdueEvents';
import { OverdueTodos } from './OverdueTodos';
import { TodayNodeRow } from './TodayNodeRow';
import { StickyNotes } from './StickyNotes';
export function TodayAgenda({
  snapshot,
  date,
  lineId,
  setLineId,
  reload,
  goWorkspace,
  toggle,
  record,
  schedule,
}: {
  snapshot: Snapshot;
  date: string;
  lineId: string;
  setLineId: (id: string) => void;
  reload: () => Promise<void>;
  goWorkspace: (id: string) => void;
  toggle: (item: SpaceItem) => void;
  record: (item: Todo | Milestone) => void;
  schedule?: (item: Todo | Milestone) => void;
}) {
  const agenda = useMemo(
    () =>
      agendaForDay(snapshot.entries, date).filter(
        (row) => !lineId || row.context.line.id === lineId,
      ),
    [snapshot.entries, date, lineId],
  );
  const nodes = schedule ? agenda.filter(({ item }) => item.type === 'milestone') : [];
  const tasks = schedule ? agenda.filter(({ item }) => item.type === 'todo') : agenda;
  const renderRows = (rows: typeof agenda) => (
    <ul className="today-todos">
      {rows.map(({ context, item, done }) =>
        item.type === 'milestone' ? (
          <TodayNodeRow
            key={item.id}
            context={{ ...context, milestone: item }}
            done={done}
            snapshot={snapshot}
            toggle={toggle}
            record={() => record(item)}
            schedule={schedule ? () => schedule(item) : undefined}
          />
        ) : (
          <li
            key={item.id}
            data-space-id={item.id}
            className={`today-item-row${done ? ' today-row-done' : ''}`}
          >
            <button
              className={`todo-check priority-${item.importance}`}
              role="checkbox"
              aria-label={`完成 ${item.title}`}
              aria-checked={done}
              onClick={() => toggle(item)}
            >
              {done ? '✓' : ''}
            </button>
            <button className="today-row" onClick={() => goWorkspace(item.id)}>
              <span className="today-task" title={item.title}>
                <small>
                  {context.line.title}
                  {schedule &&
                    item.direction !== 'self' &&
                    ` · ${item.direction === 'from' ? '等' : '找'}${item.person}`}
                </small>
                <span>
                  {!schedule && <ImportanceDot value={item.importance} />}
                  {item.kind === 'idea' ? 'IDEA · ' : ''}
                  {item.title}
                </span>
              </span>
            </button>
            {schedule && (
              <button
                className="mobile-node-date"
                aria-label={`修改日期 · ${item.title}`}
                onClick={() => schedule(item)}
              >
                <CalendarIcon aria-hidden="true" />
              </button>
            )}
            <button
              className="record-source"
              aria-label={`记一段 · ${item.title}`}
              onClick={() => record(item)}
            >
              {schedule ? <Pencil2Icon aria-hidden="true" /> : '记一段'}
            </button>
          </li>
        ),
      )}
    </ul>
  );
  return (
    <nav className="today-agenda" aria-label="今日导航">
      {!schedule && (
        <>
          <div className="section-heading">
            <h2>今天要做</h2>
            <span className="hint">{agenda.length} 项安排</span>
          </div>
          <select
            className="line-dropdown"
            aria-label="筛选业务线"
            value={lineId}
            onChange={(e) => setLineId(e.target.value)}
          >
            <option value="">全部业务线</option>
            {activeLines(snapshot.entries).map((line) => (
              <option key={line.id} value={line.id}>
                {line.title}
              </option>
            ))}
          </select>
        </>
      )}
      <OverdueEvents
        snapshot={snapshot}
        date={date}
        reload={reload}
        hideEmpty={Boolean(schedule)}
      />
      <OverdueTodos snapshot={snapshot} date={date} reload={reload} />
      <section className="today-work" aria-label="当天待办">
        {!agenda.length && <EmptyState>当天没有已安排的待办。</EmptyState>}
        {nodes.length > 0 && <div className="mobile-events">{renderRows(nodes)}</div>}
        {schedule && tasks.length > 0 && (
          <div className="mobile-agenda-heading">
            <h2>待办</h2>
            <small>
              已完成 {tasks.filter((row) => row.done).length} / {tasks.length}
            </small>
          </div>
        )}
        {tasks.length > 0 && renderRows(tasks)}
      </section>
      <StickyNotes snapshot={snapshot} date={date} reload={reload} mobile={Boolean(schedule)} />
    </nav>
  );
}
