import { localDay, type Snapshot } from '../../../../../packages/domain/index';
import { agendaForDay } from '../../../../../packages/domain/workspace';

// One disposable, read-only list of labels. It cannot supply a Snapshot or a revision.
const key = 'chaos:android:agenda-preview';
export function rememberAgenda(snapshot: Snapshot, day: string) {
  try {
    const labels = snapshot.issues.length
      ? []
      : agendaForDay(snapshot.entries, day)
          .filter((row) => !row.done)
          .slice(0, 12)
          .map(({ item, time }) => (time ? time + ' · ' : '') + item.title);
    if (labels.length)
      localStorage.setItem(key, JSON.stringify({ root: snapshot.root, day, labels }));
    else localStorage.removeItem(key);
  } catch {
    // Storage pressure must never block loading or saving the real directory.
  }
}

export function previousAgenda(root: string): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved?.root === root && saved.day === localDay() && Array.isArray(saved.labels))
      return saved.labels.filter((label: unknown) => typeof label === 'string').slice(0, 12);
  } catch {
    // Missing or damaged preview is the same as a first launch.
  }
  return [];
}
