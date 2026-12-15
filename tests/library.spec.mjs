import { test, expect } from '@playwright/test'

const offline = new URL('../dist/food-map.html', import.meta.url).href

test('地图打卡支持自由选点和直接记录选中餐馆', async ({ page, isMobile }) => {
  await page.goto(offline)
  const nav = page.getByRole('navigation', { name: '页面导航' })
  await expect(nav.getByRole('button')).toHaveText(['探索', '收藏', '足迹'])
  const checkin = page.getByRole('button', { name: /^打卡 · / })
  const press = target => isMobile ? target.tap() : target.click()
  await expect(page.locator('.map-loading')).toBeHidden()
  await press(checkin)
  await expect(checkin).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(checkin).toBeFocused()
  await press(checkin)
  await press(page.getByRole('button', { name: '使用地图中心' }))
  const name = page.getByLabel('店名', { exact: true })
  await expect(name).toHaveValue('')
  await press(page.getByRole('button', { name: '关闭窗口' }))

  await page.getByRole('searchbox').fill('一鸣真鲜奶吧（浙大紫金港西区店）')
  await press(page.locator('.dock-place'))
  await expect(checkin).toHaveAccessibleName('打卡 · 一鸣真鲜奶吧（浙大紫金港西区店）')
  if (isMobile) {
    const sheet = page.getByRole('region', { name: '已选餐馆' })
    await expect.poll(async () => (await checkin.boundingBox()).y + (await checkin.boundingBox()).height)
      .toBeLessThanOrEqual((await sheet.boundingBox()).y)
  }
  await press(checkin)
  await expect(name).toHaveValue('一鸣真鲜奶吧（浙大紫金港西区店）')
  await expect(page.getByText('重选点位')).toHaveCount(0)
})

test('从餐馆详情返回足迹时，保留口味、滚动位置和原记录焦点', async ({ page, isMobile }) => {
  await page.goto(offline)
  await page.getByRole('button', { name: '我的足迹' }).click()
  await expect(page.getByText('记下第一餐')).toBeVisible()

  // Populate only this test's isolated browser context, with enough visits to scroll.
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shiji-virtual-demo')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const tx = db.transaction('entries', 'readwrite')
    for (let i = 1; i <= 20; i++) {
      tx.objectStore('entries').put({
        id: String(i), name: '楼外楼', restaurantId: 'node/3387263609',
        position: { lng: 120.13607, lat: 30.25265 },
        category: i === 1 ? '其他' : '家常菜', note: '第' + i + '餐',
        rating: i === 1 ? 4 : i === 2 ? 0 : null, price: null,
        createdAt: new Date(Date.UTC(2026, 11, i, 4)).toISOString(),
      })
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error)
    })
    db.close()
  })
  await page.reload()
  const taste = page.getByRole('button', { name: /^家常菜/ })
  await taste.click()
  const rows = page.locator('.journal-timeline .timeline-row')
  await expect(rows).toHaveCount(19)
  const entry = rows.filter({ hasText: '第5餐' })
  await entry.evaluate(row => row.scrollIntoView({ block: 'center' }))
  const scroll = () => page.evaluate(() => window.scrollY)
  const offset = await scroll()
  expect(offset).toBeGreaterThan(0)
  if (isMobile) await entry.tap()
  else await entry.press('Enter')
  await page.getByRole('link', { name: '查看餐馆详情' }).click()
  await expect(page.getByRole('heading', { name: '楼外楼' })).toBeVisible()
  await expect(page.getByText('平均 2.0 分')).toBeVisible()
  if (isMobile) await page.getByRole('button', { name: '返回足迹' }).tap()
  else await page.goBack()
  await expect(taste).toHaveAttribute('aria-pressed', 'true')
  await expect(rows).toHaveCount(19)
  await expect.poll(scroll).toBe(offset)
  await expect(entry).toBeFocused()
})

test('收藏转为已打卡，刷新保留照片，取消收藏保留足迹', async ({ page }) => {
  const button = name => page.getByRole('button', { name })
  await page.goto(offline)
  await page.getByRole('searchbox').fill('老杨七碗面')
  await page.getByRole('region', { name: '餐馆列表' }).getByRole('button', { name: /^老杨七碗面/ }).click()
  await page.getByRole('link', { name: '查看详情 · 老杨七碗面' }).click()
  await expect(page.locator('.place-map .pin-face')).toBeVisible()
  await button('收藏餐馆').click()
  await button('返回地图').click()
  await expect(page.locator('.selection-sheet .heart')).toHaveAttribute('aria-pressed', 'true')

  await button('我的收藏').click()
  await button(/^想去/).click()
  const saved = page.getByRole('link', { name: /老杨七碗面/ })
  await saved.click()
  await button('去打卡').click()
  await expect(page.getByLabel('店名', { exact: true })).toHaveValue('老杨七碗面')
  await page.getByLabel('吃了什么').fill('片儿川加笋')
  await button('5 星').click()
  const photo = await page.locator('.stars').screenshot()
  await page.locator('input[type=file]').setInputFiles({ name: 'visit.png', mimeType: 'image/png', buffer: photo })
  await expect(page.locator('.photo-field .food-upload')).toBeVisible()
  await button('保存打卡').click()
  await expect(page.locator('.restaurant-intro .food-upload')).toBeVisible()
  await button('返回收藏').click()
  await expect(button(/^想去/)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('收藏的店都打过卡了')).toBeVisible()

  await page.reload()
  await button(/^已打卡/).click()
  await expect(saved.locator('img')).toBeVisible()
  await expect.poll(() => saved.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
  await button('取消收藏老杨七碗面').click()
  await expect(page.getByText('下一家想去哪儿？')).toBeVisible()
  await button('我的足迹').click()
  await expect(page.locator('.timeline-row')).toContainText('片儿川加笋')
  await button('分享海报').click()
  await expect(button('下载 PNG')).toBeEnabled()
})
