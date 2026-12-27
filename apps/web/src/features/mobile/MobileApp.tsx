import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  GearIcon,
  ArrowLeftIcon,
  ReloadIcon,
  PlusIcon,
  MagnifyingGlassIcon,
  BarChartIcon,
  CheckCircledIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  LayersIcon,
  ListBulletIcon,
  MixerHorizontalIcon,
  Pencil2Icon,
  PersonIcon,
} from '@radix-ui/react-icons';
import {
  isSpaceItem,
  localDay,
  timeTotals,
  type Entry,
  type BusinessLine,
  type Snapshot,
} from '../../../../../packages/domain/index';
import { contactsForDay, isComplete } from '../../../../../packages/domain/workspace';
import { api, complete, load, removeSpace, save, session } from '../../api';
import { androidRequest, isAndroid } from '../../platform/android';
import {
  ActionButton,
  Button,
  DatePicker,
  EmptyState,
  ErrorMessage,
  Modal,
} from '../../components/ui';
import { Appearance, Backup, Connect } from '../settings/VaultSettings';
import { TodayAgenda } from '../today/TodayAgenda';
import { StickyDoneList } from '../today/StickyNotes';
import { ActualRecordList } from '../actual/ActualRecordList';
import { ActualRecordForm } from '../actual/ActualRecordForm';
import { QuickCapture } from '../capture/QuickCapture';
import { WorkItemForm } from '../workspace/WorkItemForm';
import { DeleteSpaceDialog } from '../workspace/DeleteSpaceDialog';
import { SpaceDetails } from '../workspace/SpaceDetails';
import { workspaceGroups } from '../workspace/workspaceGroups';
import type { Editor } from '../../types/editor';
import type { RecordSource } from '../actual/types';
import { draftsAreDurable } from '../drafts/useDraftState';
import { ProjectList } from './ProjectList';
import { VerticalLine } from './VerticalLine';
import { MobileActions } from './MobileActions';
import { MobileSchedule } from './MobileSchedule';
import { MobileNotes } from './MobileNotes';
import { previousAgenda, rememberAgenda } from './launchPreview';
import './mobile.css';
import './mobile-forms.css';
import './mobile-controls.css';
import { SaveFeedback } from '../../components/SaveFeedback';
import { OperationProgress } from '../../components/OperationProgress';
import { operationSnapshot, runOperation } from '../../platform/operations';
import { useContextActions } from '../../components/useContextActions';

const Review = lazy(() =>
  import('../../pages/Review').then((module) => ({ default: module.Review })),
);
const Exchange = lazy(() =>
  import('../settings/Exchange').then((module) => ({ default: module.Exchange })),
);
const destinations = [
  { id: 'edit', label: '编辑', title: '编辑', icon: Pencil2Icon },
  { id: 'done', label: '已做', title: '今日已做', icon: CheckCircledIcon },
  { id: 'today', label: '待做', title: '今日待做／待联系', icon: ListBulletIcon },
  { id: 'workspace', label: '空间', title: '工作空间', icon: LayersIcon },
  { id: 'review', label: '回顾', title: '回顾', icon: BarChartIcon },
] as const;
const dateLabel = new Intl.DateTimeFormat('zh-CN', {
  month: 'long',
  day: 'numeric',
  weekday: 'short',
});
function displayDate(date: string, today: string) {
  if (date.slice(0, 4) !== today.slice(0, 4)) return date;
  return dateLabel.format(new Date(date + 'T12:00:00')).replace('周', ' 周');
}
type Page = (typeof destinations)[number]['id'];
type Route = { page: Page; lineId: string };

export default function MobileApp() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null),
    [loading, setLoading] = useState(true),
    [syncing, setSyncing] = useState(false),
    [error, setError] = useState('');
  const [route, setRoute] = useState<Route>({ page: 'today', lineId: '' });
  const [date, setDate] = useState(localDay()),
    [reviewDate, setReviewDate] = useState(localDay());
  const [settings, setSettings] = useState(false),
    [query, setQuery] = useState(''),
    [archived, setArchived] = useState(false);
  const [showOlder, setShowOlder] = useState(
    () => localStorage.getItem('chaos:show-older-completed') === 'true',
  );
  const [today, setToday] = useState(localDay());
  const [preview, setPreview] = useState<string[]>([]);
  const [restoring, setRestoring] = useState<Pick<Snapshot, 'root' | 'vaultId'>>();
  const editorDirectory = snapshot ?? restoring;
  // Measure the first painted frame with an available draft editor separately
  // from the frame that enables saving. Never include directory or work data.
  useLayoutEffect(() => {
    if (!editorDirectory || !isAndroid()) return;
    const mark = (name: string) => {
      if (!performance.getEntriesByName(name).length) performance.mark(name);
    };
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        mark('chaos-draft-ready');
        if (snapshot) mark('chaos-index-ready');
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [Boolean(editorDirectory), Boolean(snapshot)]);
  useEffect(() => {
    if (snapshot && isAndroid()) rememberAgenda(snapshot, today);
  }, [snapshot, today]);
  const [showFilter, setShowFilter] = useState(false);
  const [expandedPerson, setExpandedPerson] = useState('');
  const editOrigin = useRef<Route>({ page: 'today', lineId: '' });
  const scrollPositions = useRef(new Map<string, number>());
  const [editor, setEditor] = useState<Editor | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [deleting, setDeleting] = useState<Entry | null>(null);
  const [editMode, setEditMode] = useState<'actual' | 'todo'>('actual'),
    [formVersion, setFormVersion] = useState(0),
    [source, setSource] = useState<RecordSource>();
  const [recentId, setRecentId] = useState('');
  const contextActions = useContextActions((id) => {
    const entry = snapshot?.entries.find((entry) => entry.data.id === id);
    if (entry && isSpaceItem(entry.data)) openEditor({ type: entry.data.type, entry });
  });
  const dirty = useRef(new Set<string>()),
    request = useRef(0),
    main = useRef<HTMLElement>(null);
  const [isDirty, setIsDirty] = useState(false);
  const previousLine = useRef<{ vaultId: string; line: BusinessLine } | null>(null);
  const previousDetail = useRef<{ vaultId: string; entry: Entry } | null>(null);
  const detailScroll = useRef(0);
  const detailWasOpen = useRef(false);
  const markDirty = useCallback((key: string, value: boolean) => {
    if (value) dirty.current.add(key);
    else dirty.current.delete(key);
    setIsDirty(Boolean(dirty.current.size));
  }, []);
  const notesDirty = useCallback((value: boolean) => markDirty('notes', value), [markDirty]);
  const actualDirty = useCallback((value: boolean) => markDirty('actual', value), [markDirty]);
  const workDirty = useCallback((value: boolean) => markDirty('work', value), [markDirty]);
  const detailDirty = useCallback((value: boolean) => markDirty('detail', value), [markDirty]);
  const accept = useCallback((next: Snapshot) => {
    request.current++;
    setSnapshot(next);
    setSyncing(false);
    setError('');
  }, []);
  const reload = useCallback(async () => {
    const sequence = ++request.current;
    setSyncing(true);
    try {
      const next = await load();
      if (sequence === request.current) setSnapshot(next);
    } catch (error) {
      if (sequence === request.current) throw error;
    } finally {
      if (sequence === request.current) setSyncing(false);
    }
  }, []);
  const run = useCallback((task: () => Promise<unknown>) => {
    setError('');
    void task().catch((error) => setError(error instanceof Error ? error.message : String(error)));
  }, []);
  const canLeave = () => {
    if (
      dirty.current.size > 0 &&
      !draftsAreDurable() &&
      !window.confirm('本机草稿无法保存，确定放弃当前输入并离开？')
    )
      return false;
    dirty.current.delete('notes');
    dirty.current.delete('detail');
    setIsDirty(Boolean(dirty.current.size));
    return true;
  };
  const navigate = (page: Page, lineId = '', returning = false) => {
    if (!canLeave()) return;
    if (page === route.page && lineId === route.lineId) {
      main.current?.scrollTo({ top: 0 });
      return;
    }
    scrollPositions.current.set(route.lineId || route.page, main.current?.scrollTop ?? 0);
    if (page === 'edit') editOrigin.current = route;
    const next = { page, lineId };
    if (!isAndroid()) {
      if (returning) history.replaceState({ chaosMobile: next }, '');
      else history.pushState({ chaosMobile: next }, '');
    }
    setRoute(next);
    setSelected(null);
    return true;
  };
  useLayoutEffect(() => {
    main.current?.scrollTo({ top: scrollPositions.current.get(route.lineId || route.page) ?? 0 });
  }, [route]);
  const openEditor = (next: Editor) => {
    if (canLeave()) {
      if (!next.entry || next.entry.data.id !== selected) setSelected(null);
      setEditor(next);
    }
  };
  const openDetails = (id: string) => {
    if (!canLeave()) return;
    detailScroll.current = main.current?.scrollTop ?? 0;
    if (!isAndroid()) history.pushState({ chaosMobile: route, detail: id }, '');
    setSelected(id);
  };
  const toggle = (id: string) =>
    run(async () => {
      const entry = snapshot?.entries.find((entry) => entry.data.id === id);
      if (!entry || !isSpaceItem(entry.data)) return;
      await complete(entry, !isComplete(entry.data, snapshot!.entries));
      await reload();
    });
  const remove = (entry: Entry) => {
    if (entry.data.type === 'project' || entry.data.type === 'workline') setDeleting(entry);
    else
      run(async () => {
        await removeSpace(entry);
        setSelected(null);
        await reload();
      });
  };
  const readDirectory = useCallback(() => {
    setLoading(true);
    setPreview([]);
    setError('');
    void runOperation(
      '正在读取工作目录',
      async () => {
        const value = await session((directory) => {
          setRestoring(directory);
          setPreview(previousAgenda(directory.root));
        });
        if (value.connectionError) setError(value.connectionError);
        if (value.snapshot) accept(value.snapshot);
        else if (value.connected) await reload();
      },
      true,
    )
      .catch((error) => setError(String(error)))
      .finally(() => {
        setLoading(false);
        setRestoring(undefined);
        setPreview([]);
      });
  }, [accept, reload]);
  useLayoutEffect(() => {
    document.documentElement.dataset.surface = 'android';
    history.replaceState({ chaosMobile: { page: 'today', lineId: '' } }, '');
    readDirectory();
    return () => {
      delete document.documentElement.dataset.surface;
      request.current++;
    };
  }, [readDirectory]);
  useEffect(() => {
    if (!snapshot) return;
    let previousDay = localDay(),
      pending = false;
    const refresh = (read = true) => {
      const today = localDay();
      if (today !== previousDay) {
        const previous = previousDay;
        setDate((date) => (date === previous ? today : date));
        previousDay = today;
        setToday(today);
      }
      if (!read || document.hidden || pending || operationSnapshot()) return;
      pending = true;
      void reload()
        .catch((error) => setError(String(error)))
        .finally(() => {
          pending = false;
        });
    };
    const activate = () => refresh();
    const timer = setInterval(() => refresh(false), 5000);
    if (!isAndroid()) window.addEventListener('focus', activate);
    document.addEventListener('visibilitychange', activate);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', activate);
      document.removeEventListener('visibilitychange', activate);
    };
  }, [Boolean(snapshot), reload]);
  const back = () => {
    const menu = document.querySelector<HTMLButtonElement>(
      '.mobile-select.is-open .mobile-select-trigger',
    );
    if (menu) {
      menu.click();
      return;
    }
    const popover = CSS.supports('selector(:popover-open)')
      ? document.querySelector<HTMLElement>('.today-node-preview:popover-open')
      : null;
    if (popover) {
      popover.hidePopover();
      return;
    }
    if (deleting) {
      setDeleting(null);
      return;
    }
    if (editor) {
      if (canLeave()) setEditor((current) => (current === editor ? null : current));
      return;
    }
    if (selected) {
      if (!isAndroid() && history.state?.detail) history.back();
      else if (canLeave()) setSelected(null);
      return;
    }
    if (settings) {
      setSettings(false);
      return;
    }
    if (route.lineId) navigate(route.page, '', true);
    else if (route.page === 'edit')
      navigate(editOrigin.current.page, editOrigin.current.lineId, true);
    else if (route.page !== 'today') navigate('today', '', true);
    else if (isAndroid()) void androidRequest('background');
  };
  useEffect(() => {
    const pop = (event: PopStateEvent) => {
      if (!canLeave()) {
        history.pushState({ chaosMobile: route, detail: selected }, '');
        return;
      }
      const next = event.state?.chaosMobile ?? { page: 'today', lineId: '' };
      if (next.page !== route.page || next.lineId !== route.lineId) setRoute(next);
      if (event.state?.detail) detailScroll.current = main.current?.scrollTop ?? 0;
      setSelected(event.state?.detail ?? null);
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (dirty.current.size) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    // Both listeners target window. Let the topmost dialog handle this press alone.
    const systemBack = () => {
      if (!document.querySelector('.dialog[role="dialog"]')) back();
    };
    window.addEventListener('chaos-back', systemBack);
    window.addEventListener('popstate', pop);
    window.addEventListener('beforeunload', unload);
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && selected && !editor && !settings && !deleting) {
        event.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('chaos-back', systemBack);
      window.removeEventListener('popstate', pop);
      window.removeEventListener('beforeunload', unload);
      window.removeEventListener('keydown', escape);
    };
  });
  const lines = useMemo(
    () =>
      snapshot && route.lineId
        ? workspaceGroups(snapshot.entries, archived, '').flatMap((group) => group.lines)
        : [],
    [snapshot, archived, route.lineId],
  );
  const contacts = useMemo(
    () => (snapshot && route.page === 'today' ? contactsForDay(snapshot.entries, date) : []),
    [snapshot, date, route.page],
  );
  const worked =
    snapshot && route.page === 'done' ? timeTotals(snapshot.entries, date, date).total : 0;
  let line = lines.find((line) => line.id === route.lineId);
  if (line && snapshot) previousLine.current = { vaultId: snapshot.vaultId, line };
  if (
    !line &&
    dirty.current.has('notes') &&
    previousLine.current?.vaultId === snapshot?.vaultId &&
    previousLine.current?.line.id === route.lineId
  )
    line = previousLine.current.line;
  let selectedEntry = snapshot?.entries.find((entry) => entry.data.id === selected);
  if (selectedEntry && snapshot)
    previousDetail.current = { vaultId: snapshot.vaultId, entry: selectedEntry };
  if (
    !selectedEntry &&
    dirty.current.has('detail') &&
    previousDetail.current?.vaultId === snapshot?.vaultId &&
    previousDetail.current?.entry.data.id === selected
  )
    selectedEntry = previousDetail.current.entry;
  useLayoutEffect(() => {
    if (selectedEntry) main.current?.scrollTo({ top: 0 });
    else if (detailWasOpen.current) main.current?.scrollTo({ top: detailScroll.current });
    detailWasOpen.current = Boolean(selectedEntry);
  }, [selectedEntry?.data.id]);
  const updateDate = (next: string) => {
    if (next && canLeave()) {
      setDate(next);
      setFormVersion((version) => version + 1);
    }
  };
  const newActual = (nextSource?: RecordSource) => {
    if (!navigate('edit')) return;
    setEditMode('actual');
    setSource(nextSource);
    setFormVersion((version) => version + 1);
  };
  const dated = !selectedEntry && ['today', 'done', 'edit'].includes(route.page);
  const heading = {
    today: date === today ? '今日' : '待做',
    done: '已做',
    edit: '编辑',
    workspace: '工作空间',
    review: '回顾',
  }[route.page];
  const connection = isAndroid() ? (
    <section className="mobile-connect">
      <h2>工作目录</h2>
      <Button
        className="primary"
        onClick={() =>
          run(() =>
            runOperation(
              '正在连接工作目录',
              async () => {
                accept(await api<Snapshot>('connect', {}));
                setSettings(false);
              },
              true,
            ),
          )
        }
      >
        选择文件夹
      </Button>
    </section>
  ) : (
    <Connect
      defaultPath={snapshot?.root}
      onConnected={(next) => {
        accept(next);
        setSettings(false);
      }}
    />
  );
  return (
    <div className="mobile-app">
      <header className="mobile-topbar" data-dirty={isDirty}>
        {selectedEntry || line || route.page !== 'today' ? (
          <Button aria-label="返回" onClick={back}>
            <ArrowLeftIcon />
            {selectedEntry ? <span>{line?.title ?? heading}</span> : line ? '空间' : null}
          </Button>
        ) : null}
        {!selectedEntry && !line && <h1>{heading}</h1>}
        {dated && (
          <>
            <label className="mobile-date">
              {displayDate(date, today)}
              <ChevronDownIcon aria-hidden="true" />
              <DatePicker
                aria-label="查看日期"
                value={date}
                onChange={(event) => updateDate(event.target.value)}
              />
            </label>
            {date !== today && (
              <button className="mobile-today" onClick={() => updateDate(today)}>
                今日
              </button>
            )}
          </>
        )}
        <Button
          aria-label="设置"
          disabled={loading}
          onClick={() => {
            if (canLeave()) setSettings(true);
          }}
        >
          <GearIcon />
        </Button>
      </header>
      <main
        className={`mobile-main${selectedEntry ? ' mobile-main-detail' : ''}`}
        ref={main}
        {...contextActions}
      >
        {!settings && !loading && <OperationProgress />}
        <ErrorMessage message={error} />
        {error && <Button onClick={() => setError('')}>收起提示</Button>}
        {error && !snapshot && !loading && <Button onClick={readDirectory}>重新读取原目录</Button>}
        {route.page === 'edit' && editorDirectory && (
          <section className="mobile-editor">
            <div className="mobile-edit-modes" role="group" aria-label="录入类型">
              {(
                [
                  { id: 'actual', label: '实际工作' },
                  { id: 'todo', label: '待办／节点' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  disabled={!snapshot && mode.id === 'todo'}
                  aria-pressed={editMode === mode.id}
                  onClick={() => {
                    if (canLeave()) {
                      setEditMode(mode.id);
                      setSource(undefined);
                    }
                  }}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            {editMode === 'actual' ? (
              <ActualRecordForm
                mobile
                key={`actual:${editorDirectory.vaultId}:${formVersion}`}
                embedded
                snapshot={editorDirectory}
                editor={{ type: 'actual', defaults: { date } }}
                source={source}
                reload={reload}
                onDirtyChange={actualDirty}
                onSaved={(id, savedDate) => {
                  setDate(savedDate);
                  setRecentId(id);
                  navigate('done');
                }}
                close={() => {
                  if (canLeave()) {
                    setFormVersion((version) => version + 1);
                    setSource(undefined);
                  }
                }}
              />
            ) : (
              snapshot && (
                <div
                  onChangeCapture={() => workDirty(true)}
                  onPasteCapture={() => workDirty(true)}
                  onClickCapture={(event) => {
                    if ((event.target as Element).closest('.importance-picker')) workDirty(true);
                  }}
                >
                  <QuickCapture
                    mobile
                    key={`capture:${snapshot.vaultId}:${formVersion}`}
                    snapshot={snapshot}
                    today={date}
                    onCreate={async (item, comment) => {
                      await save(item, undefined, {
                        comments: comment.trim()
                          ? [{ id: crypto.randomUUID(), targetId: item.id, text: comment }]
                          : [],
                      });
                      await reload();
                      workDirty(false);
                    }}
                  />
                </div>
              )
            )}
          </section>
        )}
        {snapshot && selectedEntry ? (
          <section className="mobile-detail-page" aria-label="工作详情页面">
            <SpaceDetails
              key={`${selectedEntry.data.id}:${formVersion}`}
              compact
              entry={selectedEntry}
              snapshot={snapshot}
              edit={openEditor}
              close={back}
              run={run}
              reload={reload}
              onDirtyChange={detailDirty}
            />
          </section>
        ) : loading ? (
          <div className="mobile-loading">
            {preview.length > 0 && route.page === 'today' && date === today && (
              <section aria-label="上次的待做预览">
                <small>上次的待做 · 正在核对，稍后可编辑</small>
                {preview.map((label, index) => (
                  <p key={index}>{label}</p>
                ))}
              </section>
            )}
            {restoring && route.page === 'today' && (
              <p className="hint">现在可点「编辑」先写草稿。</p>
            )}
            <OperationProgress compact />
          </div>
        ) : !snapshot ? (
          connection
        ) : (
          <>
            {snapshot.issues.length > 0 && (
              <details className="diagnostics">
                <summary>工作目录有 {snapshot.issues.length} 项诊断</summary>
                {snapshot.issues.map((issue, index) => (
                  <p key={index}>
                    {issue.path}：{issue.message}
                  </p>
                ))}
              </details>
            )}
            {route.page === 'today' && (
              <>
                <TodayAgenda
                  schedule={(item) =>
                    openEditor({
                      type: item.type,
                      entry: snapshot.entries.find(({ data }) => data.id === item.id),
                      defaults: { schedule: true },
                    })
                  }
                  snapshot={snapshot}
                  date={date}
                  lineId=""
                  setLineId={() => {}}
                  reload={reload}
                  goWorkspace={openDetails}
                  toggle={(item) => toggle(item.id)}
                  record={(item) =>
                    newActual({ id: item.id, type: item.type, request: Date.now() })
                  }
                />
                {contacts.length > 0 && (
                  <section className="mobile-contacts" aria-label="今天联系谁">
                    <h2>{date === today ? '今天' : '当天'}联系谁</h2>
                    {contacts.map(({ person, todos }) => {
                      const waiting = todos.filter(({ todo }) => todo.direction === 'from').length;
                      const expanded = expandedPerson === person;
                      return (
                        <div key={person}>
                          <button
                            className="contact-summary"
                            aria-expanded={expanded}
                            onClick={() => setExpandedPerson(expanded ? '' : person)}
                          >
                            <PersonIcon />
                            <span>{person}</span>
                            <small>
                              {[
                                todos.length > waiting && `交给对方 ${todos.length - waiting} 项`,
                                waiting > 0 && `等待 ${waiting} 项`,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </small>
                            <ChevronRightIcon />
                          </button>
                          {expanded &&
                            todos.map(({ todo, line }) => (
                              <button
                                key={todo.id}
                                className="mobile-contact"
                                onClick={() => openDetails(todo.id)}
                              >
                                {todo.title}
                                <small>
                                  {line.title} · {todo.direction === 'from' ? '等' : '找'}
                                  {person}
                                </small>
                              </button>
                            ))}
                        </div>
                      );
                    })}
                  </section>
                )}
              </>
            )}
            {route.page === 'done' && (
              <section className="mobile-done">
                <div className="mobile-total">
                  <small>{date === today ? '今天' : '当天'}已工作</small>
                  {worked < 60 ? worked : (worked / 60).toFixed(1)}
                  <span>{worked < 60 ? '分钟' : '小时'}</span>
                </div>
                <h2>工作记录</h2>
                <ActualRecordList
                  recentId={recentId}
                  entries={snapshot.entries
                    .filter((entry) => entry.data.type === 'actual' && entry.data.date === date)
                    .sort((a, b) =>
                      a.data.type === 'actual' && b.data.type === 'actual'
                        ? a.data.startTime.localeCompare(b.data.startTime)
                        : 0,
                    )}
                  snapshot={snapshot}
                  edit={openEditor}
                  reload={reload}
                />
                {!snapshot.entries.some(
                  (entry) => entry.data.type === 'actual' && entry.data.date === date,
                ) && <EmptyState>还没有记录。记下一段真实做过的工作。</EmptyState>}
                <StickyDoneList snapshot={snapshot} date={date} reload={reload} />
                <Button className="mobile-primary-add" onClick={() => newActual()}>
                  <PlusIcon />
                  记一段
                </Button>
              </section>
            )}
            {route.page === 'workspace' && (
              <>
                {line ? (
                  <>
                    <VerticalLine
                      showOlder={showOlder}
                      snapshot={snapshot}
                      line={line}
                      lines={lines}
                      changeLine={(id) => navigate('workspace', id)}
                      select={openDetails}
                      edit={openEditor}
                      toggle={toggle}
                    />
                    <MobileNotes
                      key={`${snapshot.vaultId}:${line.id}:${formVersion}`}
                      snapshot={snapshot}
                      line={line}
                      reload={reload}
                      onDirtyChange={notesDirty}
                    />
                  </>
                ) : (
                  <>
                    <div className="mobile-project-filter">
                      <div className="mobile-search">
                        <MagnifyingGlassIcon aria-hidden="true" />
                        <input
                          type="search"
                          aria-label="搜索项目和业务线"
                          placeholder="搜索项目和业务线"
                          value={query}
                          onChange={(event) => setQuery(event.target.value)}
                        />
                        <Button
                          aria-label="筛选项目"
                          aria-expanded={showFilter}
                          aria-pressed={archived}
                          onClick={() => setShowFilter(!showFilter)}
                        >
                          <MixerHorizontalIcon />
                        </Button>
                      </div>
                      {showFilter && (
                        <label>
                          <input
                            type="checkbox"
                            checked={archived}
                            onChange={(event) => setArchived(event.target.checked)}
                          />
                          包含已结束
                        </label>
                      )}
                    </div>
                    <ProjectList
                      snapshot={snapshot}
                      query={query}
                      archived={archived}
                      select={(line) => navigate(route.page, line.id)}
                      edit={openEditor}
                    />
                  </>
                )}
              </>
            )}
            {route.page === 'review' && (
              <Suspense fallback={<div className="mobile-loading">正在整理回顾…</div>}>
                <Review
                  mobile
                  snapshot={snapshot}
                  date={reviewDate}
                  setDate={setReviewDate}
                  edit={openEditor}
                  reload={reload}
                />
              </Suspense>
            )}
          </>
        )}
      </main>
      {!selectedEntry && (
        <nav className="mobile-navigation" aria-label="手机导航">
          {destinations.map(({ id, label, title, icon: Icon }) => (
            <button
              key={id}
              aria-label={title}
              disabled={loading && id !== 'today' && !(id === 'edit' && restoring)}
              aria-current={route.page === id ? 'page' : undefined}
              onClick={() => navigate(id)}
            >
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}
      {settings && (
        <Modal title="设置" onClose={() => setSettings(false)}>
          <OperationProgress />
          <Appearance />
          <label className="mobile-display-preference">
            <input
              type="checkbox"
              checked={showOlder}
              onChange={(event) => {
                setShowOlder(event.target.checked);
                localStorage.setItem('chaos:show-older-completed', String(event.target.checked));
              }}
            />
            显示较早完成的内容
          </label>
          {connection}
          {snapshot && (
            <>
              <div className="mobile-settings-actions">
                <Button disabled={syncing} aria-label="重新加载 Vault" onClick={() => run(reload)}>
                  <ReloadIcon />
                  重新加载
                </Button>
                {isAndroid() && (
                  <Button
                    onClick={() =>
                      run(async () => {
                        await api('export', {});
                      })
                    }
                  >
                    导出完整目录
                  </Button>
                )}
              </div>
              <Backup snapshot={snapshot} reload={reload} mobile />
              <Suspense fallback={null}>
                <Exchange key={snapshot.vaultId} snapshot={snapshot} reload={reload} mobile />
              </Suspense>
            </>
          )}
        </Modal>
      )}
      {snapshot &&
        editor &&
        (editor.defaults?.schedule && editor.entry ? (
          <MobileSchedule entry={editor.entry} reload={reload} close={() => setEditor(null)} />
        ) : editor.type === 'actual' ? (
          <ActualRecordForm
            mobile
            key={editor.entry?.data.id ?? 'new'}
            editor={editor}
            snapshot={snapshot}
            reload={reload}
            onDirtyChange={actualDirty}
            close={() => {
              if (canLeave()) setEditor((current) => (current === editor ? null : current));
            }}
          />
        ) : (
          <WorkItemForm
            key={editor.entry?.data.id ?? JSON.stringify(editor)}
            editor={editor}
            snapshot={snapshot}
            reload={reload}
            onDirtyChange={workDirty}
            compact
            actions={
              editor.entry
                ? (setBusy, close, associate) => (
                    <MobileActions
                      entry={editor.entry!}
                      onBusyChange={setBusy}
                      snapshot={snapshot}
                      close={close}
                      reload={reload}
                      showDelete={false}
                      onAssociate={associate}
                      remove={(entry) => {
                        if (canLeave()) {
                          setEditor(null);
                          remove(entry);
                        }
                      }}
                    />
                  )
                : undefined
            }
            footerActions={
              editor.entry && !(editor.entry.data.type === 'milestone' && editor.entry.data.pool)
                ? () => (
                    <ActionButton
                      action="delete"
                      type="button"
                      onClick={() => {
                        if (canLeave()) {
                          setEditor(null);
                          remove(editor.entry!);
                        }
                      }}
                    />
                  )
                : undefined
            }
            close={() => {
              if (canLeave()) setEditor((current) => (current === editor ? null : current));
            }}
          />
        ))}
      <SaveFeedback />
      {snapshot && deleting && (
        <DeleteSpaceDialog
          entry={deleting}
          draftAffected={false}
          close={() => setDeleting(null)}
          deleted={async () => {
            setDeleting(null);
            setSelected(null);
            await reload();
          }}
        />
      )}
    </div>
  );
}
