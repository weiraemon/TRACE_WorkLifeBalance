import { afterEach, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Vault } from '../apps/local-service/src/native/vault';
import { workspaceServiceFor } from '../packages/workspace/workspace-service';
import { createRecord, localDay, timeTotals, type Entry } from '../packages/domain/index';
import {
  agendaForDay,
  completedStickiesForDay,
  overdueTodos,
  stickiesForDay,
} from '../packages/domain/workspace';
import type { ExchangeBundle, ExchangePreview } from '../packages/domain/exchange';

const opened: { root: string; vault: Vault }[] = [];
afterEach(async () => {
  for (const { root, vault } of opened.splice(0)) {
    await vault.close();
    await fs.rm(root, { recursive: true, force: true });
  }
});

async function openService() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'chaos-sticky-'));
  const vault = await Vault.open(root);
  opened.push({ root, vault });
  return { root, vault, service: workspaceServiceFor(vault) };
}

it('未完成便利贴延续到今日，已完成按完成当日归属且不计入工时或业务待办', () => {
  const yesterday = '2026-11-01';
  const today = '2026-11-02';
  const entries: Entry[] = [
    {
      data: createRecord('sticky', { title: '昨天未勾的快递电话' }, '2026-11-01T02:00:00.000Z'),
      path: '',
      revision: 'a'.repeat(64),
    },
    {
      data: createRecord(
        'sticky',
        {
          title: '昨天已勾的顺手杂事',
          completedAt: new Date(`${yesterday}T12:00:00`).toISOString(),
        },
        '2026-11-01T01:00:00.000Z',
      ),
      path: '',
      revision: 'b'.repeat(64),
    },
    {
      data: createRecord(
        'sticky',
        {
          title: '今天已勾的临时事',
          completedAt: new Date(`${today}T10:30:00`).toISOString(),
        },
        '2026-11-02T01:00:00.000Z',
      ),
      path: '',
      revision: 'c'.repeat(64),
    },
    {
      data: createRecord('sticky', { title: '今天新贴的事项' }, '2026-11-02T03:00:00.000Z'),
      path: '',
      revision: 'd'.repeat(64),
    },
  ];

  expect(stickiesForDay(entries, today, today).map((e) => e.data.title)).toEqual([
    '昨天未勾的快递电话',
    '今天新贴的事项',
    '今天已勾的临时事',
  ]);
  expect(stickiesForDay(entries, yesterday, today).map((e) => e.data.title)).toEqual([
    '昨天已勾的顺手杂事',
  ]);
  expect(completedStickiesForDay(entries, today).map((e) => e.data.title)).toEqual([
    '今天已勾的临时事',
  ]);
  expect(timeTotals(entries, yesterday, today)).toEqual({ total: 0, projects: {} });
  expect(agendaForDay(entries, today)).toEqual([]);
  expect(overdueTodos(entries, today)).toEqual([]);
});

it('便利贴支持标准命令创建、编辑、勾选完成、删除与跨端增量交换', async () => {
  const { service } = await openService();
  const created = await service.execute({
    type: 'record.save',
    data: createRecord('sticky', { title: '给物业打个电话' }),
  });
  expect(created).toMatchObject({ data: { type: 'sticky', title: '给物业打个电话', completedAt: null } });

  const entry = created as Entry;
  const completed = (await service.execute({
    type: 'work.complete',
    id: entry.data.id,
    revision: entry.revision,
    completed: true,
  })) as Entry;
  expect(completed.data.type).toBe('sticky');
  if (completed.data.type !== 'sticky') throw new Error();
  expect(completed.data.completedAt).toBeTruthy();
  expect(localDay(new Date(completed.data.completedAt!))).toBe(localDay());

  const renamed = (await service.execute({
    type: 'record.save',
    data: { ...completed.data, title: '已联系物业报修' },
    revision: completed.revision,
  })) as Entry;
  expect(renamed.data).toMatchObject({ title: '已联系物业报修' });

  // 交换到另一台设备
  const peer = await openService();
  const bundle = (await service.execute({ type: 'exchange.export' })) as ExchangeBundle;
  const preview = (await peer.service.execute({
    type: 'exchange.preview',
    bundle,
  })) as ExchangePreview;
  expect(preview.errors).toEqual([]);
  await peer.service.execute({ type: 'exchange.apply', bundle, revision: preview.revision });
  const peerSnapshot = await peer.service.snapshot();
  expect(
    peerSnapshot.entries.some(
      (item) => item.data.id === renamed.data.id && item.data.type === 'sticky',
    ),
  ).toBe(true);

  // 删除需核对版本且拒绝误删其他类型
  const project = await service.saveRecord(createRecord('project', { title: '正式项目' }));
  await expect(
    service.execute({ type: 'sticky.delete', id: project.data.id, revision: project.revision }),
  ).rejects.toThrow(/便利贴/);
  await expect(
    service.execute({ type: 'sticky.delete', id: renamed.data.id, revision: entry.revision }),
  ).rejects.toThrow(/便利贴/);
  await service.execute({ type: 'sticky.delete', id: renamed.data.id, revision: renamed.revision });
  expect((await service.snapshot()).entries.some((item) => item.data.id === renamed.data.id)).toBe(
    false,
  );
});
