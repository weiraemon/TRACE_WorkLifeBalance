import { lazy, Suspense, useState } from 'react';
import type { Snapshot } from '../../../../packages/domain/index';
import type { Editor } from '../types/editor';
import { DatePicker, EmptyState } from '../components/ui';
import { reviewData } from '../features/review/reviewData';
import { ReviewOverview } from '../features/review/ReviewOverview';
import { ReviewActuals } from '../features/review/ReviewActuals';
import { ReviewNotes } from '../features/review/ReviewNotes';
const Timeline = lazy(() =>
  import('../features/review/Timeline').then((module) => ({ default: module.Timeline })),
);
export function Review({
  snapshot,
  date,
  setDate,
  edit,
  reload,
  mobile = false,
}: {
  snapshot: Snapshot;
  mobile?: boolean;
  date: string;
  setDate: (date: string) => void;
  edit: (editor: Editor) => void;
  reload: () => Promise<void>;
}) {
  const [showTimeline, setShowTimeline] = useState(false);
  const data = reviewData(snapshot, date);
  const { week, last } = data;
  const timeline = (
    <Suspense fallback={<EmptyState>正在加载时间线…</EmptyState>}>
      <Timeline date={date} snapshot={snapshot} />
    </Suspense>
  );
  return (
    <div className="review-page">
      <div className="section-heading">
        <div>
          {!mobile && <h1>回顾</h1>}
          <p className="hint">
            {mobile ? `${week.slice(5)} 至 ${last.slice(5)}` : `${week} — ${last}`}
          </p>
        </div>
        <DatePicker
          aria-label="回顾日期"
          value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)}
        />
      </div>
      <ReviewOverview mobile={mobile} data={data} date={date} setDate={setDate} />
      <ReviewActuals
        data={data}
        date={date}
        snapshot={snapshot}
        edit={edit}
        reload={reload}
        setDate={setDate}
      />
      {mobile ? (
        <details
          className="mobile-review-timeline"
          onToggle={(event) => setShowTimeline(event.currentTarget.open)}
        >
          <summary>计划与实际</summary>
          {showTimeline && timeline}
        </details>
      ) : (
        timeline
      )}
      <ReviewNotes data={data} snapshot={snapshot} mobile={mobile} />
    </div>
  );
}
