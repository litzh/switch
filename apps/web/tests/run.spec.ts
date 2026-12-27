import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { parseReplay } from 'switch/run/replay'

async function download(page: Page, name: string) {
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name, exact: true }).click()
  return readFileSync(await (await file).path())
}

test('独立关卡支持手动操作、制图和自主回放', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: '落日山谷' })).toBeVisible()
  await expect(page.getByRole('button', { name: '手动挑战' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: '地图编辑器' }).click()
  await page.getByRole('button', { name: '空白地图' }).click()
  await page.getByRole('button', { name: '终点' }).click()
  const canvas = page.locator('.editor canvas')
  const size = await canvas.boundingBox()
  await canvas.click({ position: { x: (4.5 * size!.width) / 34, y: (11.5 * size!.height) / 14 } })
  await page.getByRole('button', { name: '应用并试玩' }).click()
  await page.keyboard.down('ArrowRight')
  await expect(page.locator('.result')).toContainText('通关成功')
  await page.keyboard.up('ArrowRight')
  await page.getByRole('button', { name: '查看我的回放' }).click()
  await page.getByRole('button', { name: '关卡文件' }).click()
  const bundle = await download(page, '下载完整回放')
  expect(parseReplay(JSON.parse(bundle.toString())).mode).toBe('solo')
  await page.reload()
  await page.getByRole('button', { name: '关卡文件' }).click()
  await page
    .getByLabel('导入地图', { exact: true })
    .setInputFiles({ name: 'run.json', mimeType: 'application/json', buffer: bundle })
  await page.getByRole('button', { name: '播放解法' }).click()
  await expect(page.locator('.result')).toContainText('通关成功')
})

test('移动端运行三个内置求解器并同屏比较', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 820 })
  await page.goto('./')
  await page.getByRole('button', { name: '全部运行' }).click()
  await expect(page.locator('.solver-row .ok')).toHaveCount(3)
  await page.getByRole('button', { name: '对比播放' }).click()
  await expect(page.locator('.route-labels')).toContainText('金色')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('双人 AI 对战由 Worker 执行，回放可离线还原', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('link', { name: 'AI 对战' }).click()
  await page.getByLabel('赛场').selectOption('harbor')
  await page.getByRole('button', { name: '开始对战' }).click()
  await expect(page.getByLabel('回放进度')).toBeVisible({ timeout: 15_000 })
  const bundle = await download(page, '下载回放')
  const data = parseReplay(JSON.parse(bundle.toString()))
  expect(data.mode === 'duel' && data.arena.id).toBe('harbor')
  await page.reload()
  await page
    .getByLabel('导入对战回放')
    .setInputFiles({ name: 'duel.json', mimeType: 'application/json', buffer: bundle })
  await expect(page.getByRole('heading', { name: '汇流港' })).toBeVisible()
  await expect(page.getByLabel('回放进度')).toBeVisible()
})
