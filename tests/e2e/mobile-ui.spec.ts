import { associationMode, longPress } from './helpers';
import { expect, test } from '@playwright/test';
import { selectTime, connect, seed, write, snapshot, notes, localDay, headers } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
test.beforeEach(async ({ page }) => {
  await connect(page);
  await seed(page);
  await page.goto('/?ui=android');
  await expect(page.getByRole('navigation', { name: '手机导航' })).toBeVisible();
});
const nav = (page: import('@playwright/test').Page, name: string) =>
  page
    .getByRole('navigation', { name: '手机导航' })
    .getByRole('button', { name, exact: true })
    .click();

test('从当天待办进入详情只需返回一次，保留位置和快捷操作', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 360 });
  const row = page
    .locator('.today-item-row')
    .filter({ has: page.getByRole('checkbox', { name: '完成 验证替代解释', exact: true }) });
  await expect(page.locator('.overdue-prompt')).toHaveCount(0);
  await expect(row.locator('.today-task > span')).toHaveCSS('line-height', '24px');
  await expect(row.getByRole('button', { name: '修改日期 · 验证替代解释' })).toBeVisible();
  await expect(row.getByRole('button', { name: '记一段 · 验证替代解释' })).toBeVisible();
  await row.scrollIntoViewIfNeeded();
  const main = page.locator('.mobile-main');
  const scroll = await main.evaluate((el) => el.scrollTop);
  expect(scroll).toBeGreaterThan(0);
  await row.locator('.today-row').click();
  await expect(page.locator('.mobile-detail-page')).toBeVisible();
  await expect(page.getByLabel('正文', { exact: true })).toHaveCSS(
    'background-color',
    'rgba(0, 0, 0, 0)',
  );
  await page.evaluate(() => window.dispatchEvent(new Event('chaos-back')));
  await expect(row).toBeVisible();
  await expect.poll(() => main.evaluate((el) => el.scrollTop)).toBe(scroll);
});

test('小屏切换日期后标题保持单行，输入区可以完整滚到操作栏上方', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.getByLabel('查看日期', { exact: true }).fill('2024-12-31');
  await nav(page, '编辑');
  const heading = page.locator('.mobile-topbar h1');
  await expect(heading).toHaveText('编辑');
  expect((await heading.boundingBox())!.height).toBeLessThan(48);
  expect(
    await page.locator('.mobile-topbar').evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  const field = page.getByLabel('具体事件', { exact: true });
  await field.fill('整理当天内容');
  await page.locator('.mobile-editor .form-actions').scrollIntoViewIfNeeded();
  const box = (await field.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(
    (await page.locator('.mobile-editor .form-actions').boundingBox())!.y,
  );
});

test('五个入口、项目清单和竖向业务线共享数据，滑动切线有等价键盘操作', async ({ page }) => {
  const data = await snapshot(page);
  const project = data.entries.find((entry) => entry.data.type === 'project')!;
  for (let index = 0; index < 5; index++)
    await write(page, 'workline', { title: `探索业务线 ${index + 1}`, projectId: project.data.id });
  await page.reload();
  await nav(page, '工作空间');
  await expect(page.locator('.mobile-navigation button')).toHaveCount(5);
  await expect(page.locator('.mobile-project')).toHaveCount(1);
  await expect(page.locator('.mobile-line-row')).toHaveCount(6);
  await page.getByRole('button', { name: '打开业务线 论文研究', exact: true }).click();
  await expect(page.getByRole('heading', { name: '论文研究', exact: true })).toBeVisible();
  await expect(page.locator('.mobile-node').last()).toContainText('待办池');
  await page.getByRole('heading', { name: '论文研究', exact: true }).press('ArrowRight');
  await expect(page.getByRole('heading', { name: '探索业务线 1' })).toBeVisible();
  await page.getByRole('heading', { name: '探索业务线 1', exact: true }).press('ArrowLeft');
  await page.getByRole('checkbox', { name: '完成 找人要材料', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: '完成 找人要材料', exact: true })).toBeChecked();
  await longPress(page.locator('.mobile-todo-title').filter({ hasText: '找人要材料' }));
  await expect(
    page.getByRole('dialog').getByRole('button', { name: '重新打开', exact: true }),
  ).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: '重新打开', exact: true }).click();
  await expect(
    page.getByRole('checkbox', { name: '完成 找人要材料', exact: true }),
  ).not.toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/mobile-workspace.png' });
});

test('手机节点全宽紧凑排列，设置精简说明且桌面保留原说明', async ({ page }) => {
  await nav(page, '工作空间');
  await page.getByRole('button', { name: '打开业务线 论文研究', exact: true }).click();
  const point = page.getByRole('article', { name: '节点 · 方案会议', exact: true });
  for (const width of [320, 390, 640]) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ['sage', 'blue']) {
      await page.evaluate((theme) => {
        document.documentElement.dataset.theme = theme;
      }, theme);
      await expect(point.locator('.mobile-node-axis')).toHaveCount(0);
      expect((await point.boundingBox())!.width).toBeGreaterThan(width - 80);
      const header = await point.locator('.mobile-node-heading').boundingBox();
      expect(header!.height).toBeLessThan(90);
      const nodeCheck = (await point
        .getByRole('checkbox', { name: '完成节点 方案会议' })
        .boundingBox())!;
      const todoCheck = (await point
        .getByRole('checkbox', { name: '完成 找人要材料' })
        .boundingBox())!;
      const title = (await point.locator('.mobile-node-name').boundingBox())!;
      expect(nodeCheck.x + nodeCheck.width / 2).toBeCloseTo(todoCheck.x + todoCheck.width / 2);
      expect(nodeCheck.y).toBeCloseTo(title.y);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  }
  await page.getByRole('button', { name: '设置', exact: true }).click();
  const settings = page.getByRole('dialog', { name: '设置', exact: true });
  await expect(settings.locator('.backup > .hint')).toHaveText('手动备份，最多 3 份。');
  await expect(settings.locator('.wifi-exchange > .hint')).toHaveCount(0);
  await settings.getByText('离线文件交换', { exact: true }).click();
  await expect(settings.locator('.exchange > details > .hint')).toHaveCount(0);
  await page.goto('/');
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(page.locator('.backup > .hint')).toContainText('附件与普通笔记请另行备份');
});

test('实际录入和已做分开，保存关联与本次完成仍联合发布', async ({ page }) => {
  await nav(page, '编辑');
  await page.getByLabel('具体事件', { exact: true }).fill('在手机上完成材料整理');
  await selectTime(page, '09:00', '10:00');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  const mode = await associationMode(page);
  await mode.getByRole('button', { name: '打开业务线 论文研究', exact: true }).click();
  await expect(mode.getByRole('button', { name: '返回上级菜单' })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('chaos-back')));
  await mode.getByRole('button', { name: '打开业务线 论文研究', exact: true }).click();
  await mode.getByRole('checkbox', { name: '关联条目 找人要材料', exact: true }).check();
  await mode.getByLabel('本次完成 找人要材料', { exact: true }).check();
  await mode.getByRole('button', { name: '保存', exact: true }).click();
  await expect(mode).toHaveCount(0);
  await expect(page.locator('.mobile-total')).toContainText('1.0');
  await expect(page.getByText('在手机上完成材料整理', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '编辑记录 · 在手机上完成材料整理' }).click();
  await page.getByRole('dialog').getByLabel('具体事件', { exact: true }).fill('修改后的实际记录');
  await page.getByRole('dialog').getByRole('button', { name: '保存' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('修改后的实际记录', { exact: true })).toBeVisible();
});

test('多节点业务线按需读取所选批注，收起后重新展开只显示目录', async ({ page }) => {
  const line = (await snapshot(page)).entries.find(({ data }) => data.type === 'workline')!;
  const second = await write(page, 'milestone', { lineId: line.data.id, title: '第二次讨论' });
  const reads: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/business/v1/commands')) {
      const cmd = request.postDataJSON();
      if (cmd.type === 'notes.read') reads.push(cmd.id);
    }
  });
  await page.reload();
  await nav(page, '工作空间');
  await page.getByRole('button', { name: '打开业务线 论文研究' }).click();
  const list = page.locator('.workspace-line-notes');
  await list.locator('summary').click();
  const title = list.getByRole('button', { name: '第二次讨论' });
  await expect(title).toBeVisible();
  expect(reads).toEqual([]);
  await title.click();
  await expect.poll(() => reads).toEqual([second.data.id]);
  await list.locator('summary').click();
  await expect(list.locator('.notes-content')).toHaveCount(0);
  await list.locator('summary').click();
  await expect(title).toHaveAttribute('aria-expanded', 'false');
  expect(reads).toEqual([second.data.id]);
});

test('节点笔记编辑合并正文与批注，跨页保留草稿', async ({ page }) => {
  const data = await snapshot(page);
  const node = data.entries.find((entry) => entry.data.type === 'milestone' && !entry.data.pool)!;
  const line = data.entries.find((entry) => entry.data.type === 'workline')!;
  await page.request.post('/api/business/v1/commands', {
    headers: await headers(page),
    data: { type: 'work.comment', id: node.data.id, revision: node.revision, text: '原有批注' },
  });
  await page.reload();
  await nav(page, '工作空间');
  await page.getByRole('button', { name: '打开业务线 论文研究', exact: true }).click();
  await page.locator('.workspace-line-notes > summary').click();
  await page.getByRole('button', { name: '编辑内容', exact: true }).click();
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue('原有批注');
  await page.getByLabel('正文', { exact: true }).fill('原有批注与手机编辑');
  await nav(page, '今日已做');
  await nav(page, '工作空间');
  await page.getByRole('button', { name: '打开业务线 论文研究', exact: true }).click();
  await page.locator('.workspace-line-notes > summary').click();
  await expect(page.getByLabel('正文', { exact: true })).toHaveValue('原有批注与手机编辑');
  await page.getByRole('button', { name: '保存内容', exact: true }).click();
  expect((await notes(page, line.data.id)).split('原有批注与手机编辑')).toHaveLength(2);
});

test('新增节点和待办沿用同一表单；手机样式不影响桌面三页', async ({ page }) => {
  await nav(page, '编辑');
  await page.getByRole('button', { name: '待办／节点', exact: true }).click();
  await page.getByRole('button', { name: '类型', exact: true }).click();
  await page.getByRole('option', { name: '节点', exact: true }).click();
  await page.getByRole('button', { name: '业务线', exact: true }).click();
  await page.getByRole('option', { name: '论文研究', exact: true }).click();
  await page.getByLabel('要做什么', { exact: true }).fill('手机新增节点');
  await page.getByLabel('截止日期', { exact: true }).fill(localDay());
  await page.getByRole('button', { name: '添加', exact: true }).click();
  await expect(page.getByLabel('要做什么', { exact: true })).toHaveValue('');
  expect(
    (await snapshot(page)).entries.some(
      (entry) => entry.data.type === 'milestone' && entry.data.title === '手机新增节点',
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(
    page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button'),
  ).toHaveCount(3);
  await expect(page.locator('html')).not.toHaveAttribute('data-surface', 'android');
});

test('打开设置后返回，实际录入草稿继续保留', async ({ page }) => {
  await nav(page, '编辑');
  await page.getByLabel('具体事件', { exact: true }).fill('设置前的草稿');
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: '关闭对话框', exact: true }).click();
  await expect(page.getByLabel('具体事件', { exact: true })).toHaveValue('设置前的草稿');
});

test('窄屏时间格、描边输入和日期支持两种主题与无衬线正文', async ({ page }) => {
  await nav(page, '编辑');
  await expect(page.getByRole('region', { name: '待选池', exact: true })).toHaveCount(0);
  for (const theme of ['sage', 'blue']) {
    await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), theme);
    for (const width of [320, 390, 640]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(page.locator('.half-hour-grid > button')).toHaveCount(48);
      const columns = await page
        .locator('.half-hour-grid')
        .evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length);
      expect(columns).toBe(8);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await expect(page.getByLabel('具体事件', { exact: true })).toHaveCSS('border-top-width', '1px');
    await expect(page.getByLabel('查看日期', { exact: true })).toHaveCSS(
      'background-color',
      'rgba(0, 0, 0, 0)',
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await nav(page, '工作空间');
  await expect(page.locator('.mobile-orbit')).toHaveCount(0);
  await page.getByRole('button', { name: '新建项目', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('details.optional-settings')).toHaveCount(0);
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await nav(page, '回顾');
  const date = page.getByLabel('回顾日期', { exact: true });
  await expect(date).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const week = await page.locator('.review-page > .section-heading .hint').boundingBox();
  const calendar = await date.boundingBox();
  expect(Math.abs(week!.y + week!.height / 2 - calendar!.y - calendar!.height / 2)).toBeLessThan(2);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.review-page')).toHaveCSS('font-family', /system-ui/);
  await page.screenshot({ path: 'test-results/mobile-review-redesign.png' });
  await expect(page.locator('.daily-timeline')).toHaveCount(0);
  await page.locator('.mobile-review-timeline > summary').click();
  await expect(page.locator('.daily-timeline')).toBeVisible();
});

test('手机直接改时间、方框完成，紧凑属性直接删除并保留点击批注', async ({ page }) => {
  const data = await snapshot(page);
  const line = data.entries.find((entry) => entry.data.type === 'workline')!;
  const node = await write(page, 'milestone', { title: '轻量编辑节点', lineId: line.data.id });
  await page.reload();
  await nav(page, '工作空间');
  await page.getByRole('button', { name: '打开业务线 论文研究', exact: true }).click();
  const article = page.getByRole('article', { name: '节点 · 轻量编辑节点', exact: true });
  const date = article.getByRole('button', { name: '修改时间 · 轻量编辑节点', exact: true });
  await expect(date).toHaveText('未定');
  await date.click();
  const schedule = page.getByRole('dialog', { name: '调整时间', exact: true });
  await schedule.getByLabel('日期', { exact: true }).fill(localDay());
  await schedule.getByLabel('时刻', { exact: true }).fill('14:30');
  await schedule.getByRole('button', { name: '保存', exact: true }).click();
  await expect(schedule).toHaveCount(0);
  await expect(date).toContainText('14:30');
  await article.getByRole('checkbox', { name: '完成节点 轻量编辑节点', exact: true }).click();
  await expect(article.getByRole('checkbox')).toBeChecked();
  await article.getByRole('checkbox').click();
  await expect(article.getByRole('checkbox')).not.toBeChecked();
  await article.locator('.mobile-node-name').click();
  await expect(page.getByLabel('正文', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回', exact: true }).click();
  await longPress(article.locator('.mobile-node-name'));
  const editor = page.getByRole('dialog', { name: '编辑节点', exact: true });
  await editor.getByRole('button', { name: '完成', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await longPress(article.locator('.mobile-node-name'));
  await editor.getByLabel('标题', { exact: true }).fill('编辑后继续推进');
  await editor.getByRole('button', { name: '保存', exact: true }).click();
  await expect(editor).toHaveCount(0);
  const renamed = page.getByRole('article', { name: '节点 · 编辑后继续推进', exact: true });
  await expect(renamed).toBeVisible();
  await longPress(renamed.locator('.mobile-node-name'));
  await expect(editor.getByRole('button', { name: '更多操作', exact: true })).toHaveCount(0);
  await expect(editor.getByLabel('粘贴微信消息', { exact: true })).toHaveCount(0);
  await expect(editor.getByLabel('批注 / 纪要', { exact: true })).toHaveCount(0);
  await expect(editor.getByRole('button', { name: '删除', exact: true })).toBeVisible();
  for (const width of [320, 390, 640]) {
    await page.setViewportSize({ width, height: 844 });
    const bounds = await editor.boundingBox();
    expect(bounds!.height).toBeLessThanOrEqual(828);
    expect(await editor.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/mobile-compact-editor.png' });
  await editor.getByRole('button', { name: '删除', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(renamed).toHaveCount(0);
  expect((await snapshot(page)).entries.some((entry) => entry.data.id === node.data.id)).toBe(
    false,
  );
});
