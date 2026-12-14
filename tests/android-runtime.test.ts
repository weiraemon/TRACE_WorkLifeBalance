import { expect, it, vi } from 'vitest';
import { createAndroidTransport } from '../apps/android/runtime/index';
import { AndroidWorkspace, type NativeCall } from '../apps/android/runtime/workspace';
import { WorkspaceService } from '../packages/workspace/workspace-service';
import { createRecord, localDay, type Entry, type Snapshot } from '../packages/domain/index';
import { isComplete } from '../packages/domain/workspace';
import type { FileChange } from '../packages/workspace/file-change';
import type { ExchangeBundle, ExchangePreview, ExchangeReceipt } from '../packages/domain/exchange';
import { frontmatter } from '../packages/workspace/markdown';
import { previousAgenda, rememberAgenda } from '../apps/web/src/features/mobile/launchPreview';

async function fixture() {
  const files = new Map<string, string>();
  const hash = async (text: string) =>
    Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))),
      (v) => v.toString(16).padStart(2, '0'),
    ).join('');
  const native: NativeCall = async <T>(method: string, input?: unknown): Promise<T> => {
    const args = input as Record<string, any>;
    let value: unknown;
    if (method === 'session' || method === 'chooseDirectory')
      value = { root: 'content://test/tree/local', vaultId: 'session' };
    else if (method === 'remember') value = null;
    else if (method === 'scan')
      value = await Promise.all(
        [...files].map(async ([path, source]) => ({
          path,
          directory: false,
          source,
          revision: await hash(source),
        })),
      );
    else if (method === 'read') {
      if (!files.has(args.path)) throw new Error('missing');
      value = files.get(args.path);
    } else if (method === 'fingerprint')
      value = files.has(args.path) ? await hash(files.get(args.path)!) : null;
    else if (method === 'commit') {
      const changes = args.changes as FileChange[];
      for (const change of changes)
        if (
          (files.has(change.path) ? await hash(files.get(change.path)!) : null) !== change.expected
        )
          throw new Error('revision conflict');
      for (const change of changes) {
        if (change.content === null) files.delete(change.path);
        else files.set(change.path, change.content);
      }
    } else throw new Error('unexpected native method ' + method);
    return value as T;
  };
  const workspace = new AndroidWorkspace(
    { root: 'content://test/tree/local', vaultId: 'session' },
    native,
  );
  const service = new WorkspaceService(workspace);
  const project = await service.saveRecord(createRecord('project', { title: '手机项目' }));
  const line = await service.saveRecord(
    createRecord('workline', { title: '手机业务线', projectId: project.data.id }),
  );
  return { files, native, workspace, service, project, line };
}

it('冷启动预览仅用于同目录当天，损坏、跨天或目录有诊断时不显示', async () => {
  const { service, line } = await fixture();
  await service.saveRecord(
    createRecord('milestone', { title: '会议', lineId: line.data.id, dueDate: localDay() }),
  );
  const snapshot = await service.snapshot();
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  try {
    rememberAgenda(snapshot, localDay());
    expect(previousAgenda(snapshot.root)).toEqual(['会议']);
    expect(previousAgenda('other')).toEqual([]);
    const [key, value] = [...storage][0];
    storage.set(key, JSON.stringify({ ...JSON.parse(value), day: '2000-01-01' }));
    expect(previousAgenda(snapshot.root)).toEqual([]);
    storage.set(key, '{');
    expect(previousAgenda(snapshot.root)).toEqual([]);
    storage.set(key, value);
    rememberAgenda({ ...snapshot, issues: [{ path: '', message: '读取失败' }] }, localDay());
    expect(previousAgenda(snapshot.root)).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('冷启动只用文件头，回到前台只传改动，查看笔记及交换时仍读完整原文', async () => {
  const { native, files, line, project } = await fixture();
  const events: string[] = [];
  const transport = createAndroidTransport(async <T>(method: string, input?: unknown) => {
    const value = await native<T>(method, input);
    if (method === 'scan') {
      const known = (input as { known?: Record<string, string> }).known;
      if (!known) events.push('full');
      else {
        let changed = 0;
        for (const file of value as { path: string; source?: string; revision: string }[]) {
          if (file.revision === known[file.path]) delete file.source;
          else {
            file.source = frontmatter.exec(file.source!)?.[0] ?? '';
            changed++;
          }
        }
        events.push('index:' + changed);
      }
    } else events.push(method);
    return value;
  });
  const cold = (await transport('session', {
    onRestoring: ({ root }: { root: string }) => events.push(root),
  })) as { snapshot: Snapshot };
  expect(cold.snapshot.issues).toEqual([]);
  expect(events).toEqual(['session', cold.snapshot.root, 'index:' + files.size]);
  events.length = 0;
  await transport('business/v1/workspace');
  files.set(project.path, files.get(project.path)!.replace('手机项目', '电脑项目'));
  const { snapshot } = (await transport('business/v1/workspace')) as { snapshot: Snapshot };
  expect(snapshot.entries.find((e) => e.data.id === project.data.id)?.data).toMatchObject({
    title: '电脑项目',
  });
  expect(events).toEqual(['index:0', 'index:1']);
  await expect(
    transport('business/v1/commands', { type: 'notes.read', id: line.data.id }),
  ).resolves.toMatchObject({
    result: { body: expect.stringContaining('手机业务线') },
  });
  await expect(
    transport('business/v1/commands', { type: 'exchange.export' }),
  ).resolves.toMatchObject({
    result: {
      changes: expect.arrayContaining([
        expect.objectContaining({ body: expect.stringContaining('手机业务线') }),
      ]),
    },
  });
  expect(events.slice(2)).toEqual(['read', 'full']);
});

it('跨进程解析缓存仅复用本目录匹配 SHA 的记录，损坏时重新解析，不保存批注', async () => {
  const { native, files, project, line } = await fixture();
  files.set(project.path, files.get(project.path)! + '\n仅在原文出现的测试批注\n');
  let saved: Response | undefined;
  const cache = {
    match: () => saved?.clone(),
    put: (_key: string, response: Response) => {
      saved = response;
    },
  };
  vi.stubGlobal('caches', { open: async () => cache });
  const hits: string[] = [];
  const restore = (root: string) =>
    new AndroidWorkspace(
      { root, vaultId: crypto.randomUUID() },
      async <T>(method: string, input?: unknown) => {
        const result = await native<T>(method, input);
        const known = (input as { known?: Record<string, string> }).known;
        if (known)
          for (const row of result as { path: string; revision: string; source?: string }[]) {
            if (known[row.path] === row.revision) {
              hits.push(row.path);
              delete row.source;
            }
          }
        return result;
      },
    ).initialize();
  try {
    await restore('test');
    await vi.waitFor(() => expect(saved).toBeDefined());
    expect(await saved!.clone().text()).not.toContain('仅在原文出现的测试批注');
    files.set(project.path, files.get(project.path)!.replace('手机项目', '续写项目'));
    const second = await restore('test');
    expect(second.entries.find((row) => row.path === project.path)?.data).toMatchObject({
      title: '续写项目',
    });
    expect(hits).toContain(line.path);
    expect(hits).not.toContain(project.path);
    hits.length = 0;
    await restore('other');
    expect(hits).toEqual([]);
    saved = new Response('corrupt');
    expect((await restore('test')).issues).toEqual([]);
    expect(hits).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('Android 冷会话首次建立索引，显式刷新按内容指纹识别外部修改', async () => {
  const { native, files, project } = await fixture();
  let scans = 0;
  const measured: NativeCall = (method, input) => {
    if (method === 'scan') scans++;
    return native(method, input);
  };
  const workspace = new AndroidWorkspace(
    { root: 'content://test/tree/local', vaultId: 'session' },
    measured,
  );
  const service = new WorkspaceService(workspace);
  await service.saveRecord({ ...project.data, title: '一次扫描完成保存' }, project.revision);
  expect(scans).toBe(1);
  expect(
    workspace.takePublishedSnapshot()?.entries.find((entry) => entry.data.id === project.data.id)
      ?.data,
  ).toMatchObject({ title: '一次扫描完成保存' });
  expect(workspace.takePublishedSnapshot()).toBeUndefined();
  const first = await service.snapshot();
  expect(await service.snapshot()).toBe(first);
  files.set(project.path, files.get(project.path)!.replace('一次扫描完成保存', '外部编辑'));
  expect(
    (await service.snapshot()).entries.find((entry) => entry.data.id === project.data.id)?.data,
  ).toMatchObject({ title: '外部编辑' });
});

it('已加载索引后的改期、完成与批注只读目标文件，不扫描目录且拒绝陈旧版本', async () => {
  const { native, line } = await fixture();
  const calls: string[] = [];
  const workspace = new AndroidWorkspace(
    { root: 'content://test/tree/local', vaultId: 'session' },
    (method, input) => {
      calls.push(method);
      return native(method, input);
    },
  );
  const service = new WorkspaceService(workspace);
  let node = await service.saveRecord(
    createRecord('milestone', { title: '操作性能', lineId: line.data.id }),
  );
  const commands = [
    { type: 'work.reschedule' as const, dueDate: '2099-01-01' },
    { type: 'work.complete' as const, completed: true },
    { type: 'work.comment' as const, text: '一次扫描中的纪要' },
  ];
  for (const command of commands) {
    calls.length = 0;
    const original = node;
    node = (await service.execute({
      ...command,
      id: node.data.id,
      revision: node.revision,
    })) as Entry;
    expect(calls).toEqual(
      command.type === 'work.complete'
        ? ['read', 'commit', 'read']
        : ['read', 'read', 'commit', 'read'],
    );
    expect(workspace.takePublishedSnapshot()).toBeDefined();
    calls.length = 0;
    await expect(
      service.execute({ ...command, id: original.data.id, revision: original.revision }),
    ).rejects.toThrow();
    expect(calls).toEqual([]);
  }
});

it('只重新解析内容指纹变化的 Markdown，外部改坏和删除仍更新诊断与关联', async () => {
  const { files, workspace, service, project, line } = await fixture();
  const before = await service.snapshot();
  const unchangedLine = before.entries.find((entry) => entry.data.id === line.data.id);
  await service.saveRecord({ ...project.data, title: '只改一个文件' }, project.revision);
  const after = workspace.takePublishedSnapshot()!;
  expect(after.entries.find((entry) => entry.data.id === line.data.id)).toBe(unchangedLine);
  expect(after.entries.find((entry) => entry.data.id === project.data.id)?.data).toMatchObject({
    title: '只改一个文件',
  });
  files.set(project.path, files.get(project.path)!.replace('type: project', 'type: invalid'));
  const broken = await service.snapshot();
  expect(broken.entries.some((entry) => entry.data.id === project.data.id)).toBe(false);
  expect(broken.issues.some((issue) => issue.path === project.path)).toBe(true);
  expect(broken.issues.some((issue) => issue.path === line.path)).toBe(true);
  files.delete(line.path);
  expect((await service.snapshot()).entries.some((entry) => entry.data.id === line.data.id)).toBe(
    false,
  );
});

it('Android 同次扫描复用原文，Notes 和交换不逐文件再跨桥读取，下一次请求仍识别外部修改', async () => {
  const { native, files, line } = await fixture();
  const calls: string[] = [];
  const measured: NativeCall = (method, input) => {
    calls.push(method);
    return native(method, input);
  };
  const workspace = new AndroidWorkspace(
    { root: 'content://test/tree/local', vaultId: 'session' },
    measured,
  );
  const service = new WorkspaceService(workspace);
  const note = (await service.execute({ type: 'notes.read', id: line.data.id })) as {
    body: string;
    path: string;
  };
  expect(note.body).toContain('手机业务线');
  expect(calls).toEqual(['scan']);
  files.set(note.path, files.get(note.path)! + '\n外部新增正文\n');
  calls.length = 0;
  expect(await service.execute({ type: 'notes.read', id: line.data.id })).toMatchObject({
    body: expect.stringContaining('外部新增正文'),
  });
  expect(calls).toEqual(['read']);
  calls.length = 0;
  await service.execute({ type: 'exchange.export' });
  expect(calls).toEqual(['scan']);
});

it('复用扫描原文仍由原生发布拒绝扫描后发生的外部修改', async () => {
  const { native, files, project } = await fixture();
  const changedAfterScan: NativeCall = async <T>(method: string, input?: unknown): Promise<T> => {
    const result = await native<T>(method, input);
    if (method === 'scan') files.set(project.path, files.get(project.path)! + '\n外部原文\n');
    return result;
  };
  const service = new WorkspaceService(
    new AndroidWorkspace(
      { root: 'content://test/tree/local', vaultId: 'session' },
      changedAfterScan,
    ),
  );
  await expect(
    service.saveRecord({ ...project.data, title: '不应覆盖' }, project.revision),
  ).rejects.toThrow('revision conflict');
  expect(files.get(project.path)).toContain('外部原文');
  expect(files.get(project.path)).not.toContain('不应覆盖');
});

it('删除实际记录保留完成事实和 Notes，并拒绝陈旧版本及其他对象类型', async () => {
  const { service, files, line, project } = await fixture();
  const node = await service.saveRecord(
    createRecord('milestone', { title: '已有节点', lineId: line.data.id }),
  );
  const todo = await service.saveRecord(
    createRecord('todo', { title: '已有行动', milestoneId: node.data.id }),
  );
  const actual = await service.saveRecord(
    createRecord('actual', {
      date: localDay(),
      startTime: '08:00',
      endTime: '09:00',
      description: '真实记录',
      itemIds: [todo.data.id],
    }),
    undefined,
    {
      completeIds: [todo.data.id],
      comments: [{ id: crypto.randomUUID(), targetId: todo.data.id, text: '保留纪要正文' }],
    },
  );
  await expect(
    service.execute({ type: 'actual.delete', id: actual.data.id, revision: project.revision }),
  ).rejects.toThrow();
  await expect(
    service.execute({ type: 'actual.delete', id: project.data.id, revision: project.revision }),
  ).rejects.toThrow();
  const preserved = new Map(files);
  await service.execute({ type: 'actual.delete', id: actual.data.id, revision: actual.revision });
  preserved.delete(actual.path);
  expect(files).toEqual(preserved);
  const snapshot = await service.snapshot();
  expect(snapshot.entries.some((entry) => entry.data.id === actual.data.id)).toBe(false);
  expect(
    isComplete(
      snapshot.entries.find((entry) => entry.data.id === todo.data.id)!.data as any,
      snapshot.entries,
    ),
  ).toBe(true);
});

it('写入后读回发现外部更改时丢弃待交付快照', async () => {
  const { native, files, project } = await fixture();
  const changedAfterCommit: NativeCall = async <T>(method: string, input?: unknown): Promise<T> => {
    const result = await native<T>(method, input);
    if (method === 'commit')
      files.set(project.path, files.get(project.path)!.replace('本次修改', '发布后外部修改'));
    return result;
  };
  const workspace = new AndroidWorkspace(
    { root: 'content://test/tree/local', vaultId: 'session' },
    changedAfterCommit,
  );
  const service = new WorkspaceService(workspace);
  const result = await service.saveRecord({ ...project.data, title: '本次修改' }, project.revision);
  expect(result.data).toMatchObject({ title: '发布后外部修改' });
  expect(workspace.takePublishedSnapshot()).toBeUndefined();
});

it('Android adapter uses the shared complete, actual, Notes, reschedule and promote operations', async () => {
  const { service, line } = await fixture();
  const node = await service.saveRecord(
    createRecord('milestone', { title: '手机节点', lineId: line.data.id, dueDate: localDay() }),
  );
  const todo = await service.saveRecord(
    createRecord('todo', { title: '手机待办', milestoneId: node.data.id }),
  );
  await service.saveRecord(
    createRecord('actual', {
      date: localDay(),
      startTime: '09:00',
      endTime: '10:00',
      description: '离线工作',
      itemIds: [todo.data.id],
    }),
    undefined,
    {
      completeIds: [todo.data.id],
      comments: [{ id: crypto.randomUUID(), targetId: todo.data.id, text: '同一份正文' }],
    },
  );
  let snapshot = await service.snapshot();
  expect(
    isComplete(
      snapshot.entries.find((entry) => entry.data.id === node.data.id)!.data as any,
      snapshot.entries,
    ),
  ).toBe(true);
  const body = (await service.execute({ type: 'notes.read', id: line.data.id })) as {
    body: string;
  };
  expect(body.body.match(/同一份正文/g)).toHaveLength(1);
  const current = snapshot.entries.find((entry) => entry.data.id === todo.data.id)!;
  await service.complete(current.data.id, current.revision, false);
  snapshot = await service.snapshot();
  const active = snapshot.entries.find((entry) => entry.data.id === todo.data.id)!;
  await service.reschedule(active.data.id, active.revision, '2099-01-01');
  snapshot = await service.snapshot();
  const moved = snapshot.entries.find((entry) => entry.data.id === todo.data.id)!;
  if (moved.data.type !== 'todo') throw new Error('expected todo');
  const poolId = moved.data.milestoneId;
  expect(
    snapshot.entries.some(
      (entry) => entry.data.type === 'milestone' && entry.data.pool && entry.data.id === poolId,
    ),
  ).toBe(true);
  await service.execute({ type: 'work.promote', id: moved.data.id, revision: moved.revision });
  const promoted = (await service.snapshot()).entries.find(
    (entry) => entry.data.id === todo.data.id,
  )!;
  expect(promoted.data.type).toBe('workline');
});

it('Android preserves free Markdown, YAML, BOM, newline and rejects stale updates', async () => {
  const { files, service, project } = await fixture();
  const source =
    '\ufeff' +
    files
      .get(project.path)!
      .replace('---\n', '---\nexternal: keep # user\n')
      .replaceAll('\n', '\r\n') +
    '\r\n自由正文，不能覆盖\r\n';
  files.set(project.path, source);
  await expect(
    service.saveRecord({ ...project.data, title: 'stale' }, project.revision),
  ).rejects.toThrow();
  const current = (await service.snapshot()).entries.find(
    (entry) => entry.data.id === project.data.id,
  )!;
  await service.saveRecord({ ...current.data, title: '新名称' }, current.revision);
  expect(files.get(project.path)).toContain('external: keep # user\r\n');
  expect(files.get(project.path)).toContain('自由正文，不能覆盖\r\n');
  expect(files.get(project.path)!.charCodeAt(0)).toBe(0xfeff);
});

it('Android reports duplicate IDs and cannot write either duplicate', async () => {
  const { files, service, project } = await fixture();
  files.set('duplicate.md', files.get(project.path)!);
  expect((await service.snapshot()).issues.some((issue) => issue.message.includes('重复 ID'))).toBe(
    true,
  );
  await expect(
    service.saveRecord({ ...project.data, title: '不应发布' }, project.revision),
  ).rejects.toThrow();
});

it('Android transport runs offline commands and rejects excluded integrations', async () => {
  const { native } = await fixture();
  const transport = createAndroidTransport(native);
  expect(await transport('session')).toMatchObject({ connected: true });
  const response = (await transport('business/v1/workspace')) as {
    version: string;
    snapshot: Snapshot;
  };
  expect(response.version).toBe('1');
  expect(response.snapshot.entries.some((entry) => entry.data.type === 'workline')).toBe(true);
  await expect(transport('messages')).rejects.toThrow('不支持');
  await transport('connect');
});

it('Android 使用同一交换命令，导入 Notes 与结构并可返回增量回执', async () => {
  const sender = await fixture(),
    receiver = await fixture();
  const bundle = (await sender.service.execute({ type: 'exchange.export' })) as ExchangeBundle;
  const preview = (await receiver.service.execute({
    type: 'exchange.preview',
    bundle,
  })) as ExchangePreview;
  expect(preview.errors).toEqual([]);
  const result = (await receiver.service.execute({
    type: 'exchange.apply',
    bundle,
    revision: preview.revision,
  })) as { receipt: ExchangeReceipt };
  const delta = (await sender.service.execute({
    type: 'exchange.export',
    baseline: result.receipt,
  })) as ExchangeBundle;
  expect(delta.changes).toHaveLength(0);
  expect((await receiver.service.snapshot()).issues).toEqual([]);
});
