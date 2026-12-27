import { expect, test } from '@playwright/test';
import { connect, nav, seed } from './helpers';

test('桌面端今日页在今天要做下方新增、勾选、编辑和删除便利贴，且不计入工时', async ({ page }) => {
  await connect(page);
  await seed(page);
  await page.reload();

  const stickySection = page.getByRole('region', { name: '快速便利贴', exact: true });
  await expect(stickySection).toBeVisible();

  // 确认位于当天待办下方
  const agendaBox = (await page.getByRole('region', { name: '当天待办', exact: true }).boundingBox())!;
  const stickyBox = (await stickySection.boundingBox())!;
  expect(stickyBox.y).toBeGreaterThanOrEqual(agendaBox.y + agendaBox.height - 2);

  // 回车新增两条突发小事
  const input = stickySection.getByLabel('新增便利贴', { exact: true });
  await input.fill('取快递');
  await input.press('Enter');
  await expect(stickySection.getByRole('checkbox', { name: '完成 取快递', exact: true })).toBeVisible();

  await input.fill('回复财务发票');
  await stickySection.getByRole('button', { name: '添加便利贴', exact: true }).click();
  await expect(
    stickySection.getByRole('checkbox', { name: '完成 回复财务发票', exact: true }),
  ).toBeVisible();

  // 勾选完成其中一条，并确认留在当天已做且工时仍为 0.0 h
  await stickySection.getByRole('checkbox', { name: '完成 取快递', exact: true }).click();
  await expect(
    stickySection.getByRole('checkbox', { name: '取消完成 取快递', exact: true }),
  ).toBeChecked();
  await expect(page.locator('.today-actuals')).toContainText('0.0 h');

  // 切换到今日「已做」页签，能看到顺手完成的便利贴
  await page.getByRole('tab', { name: '已做', exact: true }).click();
  const doneStickies = page.getByRole('region', { name: '便利贴顺手完成', exact: true });
  await expect(doneStickies).toBeVisible();
  await expect(doneStickies).toContainText('取快递');
  await expect(doneStickies).toContainText('不计入工时');

  // 回到记录视图，行内编辑与删除
  await page.getByRole('tab', { name: '记录', exact: true }).click();
  await stickySection.getByRole('button', { name: '回复财务发票', exact: true }).click();
  const editInput = stickySection.getByLabel('编辑便利贴', { exact: true });
  await editInput.fill('把电子发票发给财务');
  await editInput.press('Enter');
  await expect(
    stickySection.getByRole('checkbox', { name: '完成 把电子发票发给财务', exact: true }),
  ).toBeVisible();

  await stickySection
    .getByRole('button', { name: '删除便利贴 把电子发票发给财务', exact: true })
    .click();
  await expect(stickySection).not.toContainText('把电子发票发给财务');

  // 刷新后持久存在，且回顾工时仍为 0
  await page.reload();
  await expect(
    page.getByRole('region', { name: '快速便利贴', exact: true }),
  ).toContainText('取快递');
  await nav(page, '回顾');
  await expect(page.locator('.review-metrics')).toContainText('0.0');
});

test.describe('手机端便利贴', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('Android 待做页在今天要做下方添加与勾选便利贴，并在已做页可见且不计入工时', async ({
    page,
  }) => {
    await connect(page);
    await seed(page);
    await page.goto('/?ui=android');
    await expect(page.getByRole('navigation', { name: '手机导航' })).toBeVisible();

    const stickySection = page.getByRole('region', { name: '快速便利贴', exact: true });
    await stickySection.scrollIntoViewIfNeeded();
    await expect(stickySection).toBeVisible();

    const agendaBox = (await page
      .getByRole('region', { name: '当天待办', exact: true })
      .boundingBox())!;
    const stickyBox = (await stickySection.boundingBox())!;
    expect(stickyBox.y).toBeGreaterThanOrEqual(agendaBox.y + agendaBox.height - 2);

    const input = stickySection.getByLabel('新增便利贴', { exact: true });
    await input.fill('顺手买数据线');
    await stickySection.getByRole('button', { name: '添加便利贴', exact: true }).click();
    await expect(
      stickySection.getByRole('checkbox', { name: '完成 顺手买数据线', exact: true }),
    ).toBeVisible();

    await stickySection.getByRole('checkbox', { name: '完成 顺手买数据线', exact: true }).click();
    await expect(
      stickySection.getByRole('checkbox', { name: '取消完成 顺手买数据线', exact: true }),
    ).toBeChecked();

    await page
      .getByRole('navigation', { name: '手机导航' })
      .getByRole('button', { name: '今日已做', exact: true })
      .click();
    await expect(page.locator('.mobile-total')).toContainText('0分钟');
    const doneStickies = page.getByRole('region', { name: '便利贴顺手完成', exact: true });
    await expect(doneStickies).toContainText('顺手买数据线');
    await expect(doneStickies).toContainText('不计入工时');
  });
});
