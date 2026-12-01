import { expect, type Page, type Locator } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  parseRecord,
  type Entry,
  type SaveOptions,
  type Snapshot,
  localDay,
  clock,
  minutes,
} from '../../packages/domain/index';
export { localDay };
export async function selectTime(scope: Page | Locator, start: string, end: string) {
  const grid = scope.getByRole('group', { name: '一天的 48 个半小时' });
  await grid
    .getByRole('button', { name: `${start}–${clock(minutes(start) + 30)}`, exact: true })
    .click();
  if (minutes(end) - minutes(start) > 30)
    await grid
      .getByRole('button', { name: `${clock(minutes(end) - 30)}–${end}`, exact: true })
      .click({ modifiers: ['Shift'] });
}
export async function associationMode(page: Page) {
  const record = page.locator('[data-actual-id]').first();
  await record.dispatchEvent('pointerdown', {
    pointerType: 'touch',
    button: 0,
    clientX: 100,
    clientY: 100,
  });
  await record.dispatchEvent('contextmenu');
  const dialog = page.getByRole('dialog', { name: '工作空间 · 关联模式', exact: true });
  await expect(dialog).toBeVisible();
  await record.dispatchEvent('pointerup', { pointerType: 'touch' });
  return dialog;
}
export async function resumeRecording(page: Page) {
  if (await page.locator('html[data-surface="android"]').count()) {
    await page
      .getByRole('navigation', { name: '手机导航' })
      .getByRole('button', { name: '编辑', exact: true })
      .click();
  } else {
    await page.getByRole('button', { name: '继续记录', exact: true }).click();
  }
}
export async function longPress(target: Locator) {
  await target.dispatchEvent('pointerdown', {
    pointerType: 'touch',
    button: 0,
    clientX: 100,
    clientY: 100,
  });
  await expect(target.page().getByRole('dialog')).toBeVisible();
  await target
    .page()
    .locator('.mobile-main')
    .dispatchEvent('pointerup', { pointerType: 'touch', clientX: 100, clientY: 100 });
}
export async function connect(page: Page) {
  await fs.mkdir('.test-vault', { recursive: true });
  const root = await fs.mkdtemp(path.resolve('.test-vault/lines-'));
  await page.goto('/');
  const settings = page.getByRole('button', { name: '设置', exact: true });
  await expect(settings).toBeVisible();
  await settings.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('工作目录绝对路径').fill(root);
  await dialog.getByRole('button', { name: '连接工作目录', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('region', { name: '做了什么', exact: true })).toBeVisible();
}
export const nav = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: '主导航', exact: true })
    .getByRole('button', { name, exact: true })
    .click();
export async function headers(page: Page) {
  const s = await page.request.get('/api/session').then((r) => r.json());
  return { 'X-Atlas-Token': s.token, 'X-Atlas-Vault': s.vaultId };
}
export async function snapshot(page: Page): Promise<Snapshot> {
  const response = await page.request.get('/api/business/v1/workspace', {
    headers: await headers(page),
  });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()).snapshot;
}
export async function write(
  page: Page,
  type: string,
  fields: object,
  options?: SaveOptions,
): Promise<Entry> {
  const now = new Date().toISOString();
  const response = await page.request.post('/api/business/v1/commands', {
    headers: await headers(page),
    data: {
      type: 'record.save',
      data: parseRecord({
        schemaVersion: 1,
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
        type,
        ...fields,
      }),
      options,
    },
  });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()).result;
}
export async function refresh(page: Page) {
  const button = page.getByRole('button', { name: '重新加载 Vault', exact: true });
  await expect(button).toBeEnabled();
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/business/v1/workspace')),
    button.click(),
  ]);
  await expect(button).toBeEnabled();
}
export async function seed(page: Page) {
  const project = await write(page, 'project', { title: '科研项目' });
  const line = await write(page, 'workline', { title: '论文研究', projectId: project.data.id });
  const node = await write(page, 'milestone', {
    title: '方案会议',
    lineId: line.data.id,
    dueDate: localDay(),
    dueTime: '09:00',
    tags: ['会议'],
  });
  const todo = await write(page, 'todo', { title: '找人要材料', milestoneId: node.data.id });
  const idea = await write(page, 'todo', {
    title: '验证替代解释',
    milestoneId: node.data.id,
    kind: 'idea',
  });
  await refresh(page);
  return { project, line, node, todo, idea };
}
export async function notes(page: Page, lineId: string) {
  const s = await snapshot(page),
    line = s.entries.find((e) => e.data.id === lineId)!.data;
  if (line.type !== 'workline') throw new Error('不是业务线');
  const resource = s.entries.find((e) => e.data.id === line.notesId)!;
  return fs.readFile(path.join(s.root, resource.path), 'utf8');
}
