import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { chooseHole, loc, PIN } from './src/course.js'

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
})
try {
  for (const touch of [false, true]) {
    const width = touch ? 1180 : 1440
    const height = touch ? 820 : 900
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, offline: true })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    const x = width * 0.52
    const y = height * 0.41
    await page.goto(new URL('./dist/index.html?test&hole=9', import.meta.url).href)
    await page.waitForFunction(() => window.ready)
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).id, [x, y]), 'world')
    const aim = () => page.evaluate(() => ({ aim: lab.state.o.aim, post: lab.state.post, strokes: lab.state.strokes }))
    const view = () => page.evaluate(() => {
      const { from } = lab.state.o
      return [from, { ...from, y: from.y + 1.4 }, { ...from, x: from.x + 1 }].map((p) => lab.project(p))
    })
    const size = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y)
    const initial = await aim()
    const before = await view()
    const cdp = await page.context().newCDPSession(page)
    const fingers = (type, ...points) => cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], idx) => ({ x, y, id: idx + 1 })),
    })
    if (touch) {
      await fingers('touchStart', [x - 87, y], [x + 87, y])
      await fingers('touchMove', [x - 50, y], [x + 50, y])
      await fingers('touchEnd')
    } else {
      await page.mouse.move(x, y)
      for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 160)
    }
    await page.waitForTimeout(410)
    const farther = await view()
    assert.ok(size(farther) < size(before) * 0.84, 'Zooming out should shrink the golfer in frame')
    assert.deepEqual(await aim(), initial)
    if (touch) {
      await fingers('touchStart', [x, y])
      await fingers('touchMove', [x + 150, y + 42])
      await fingers('touchEnd')
    } else {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 150, y + 42, { steps: 7 })
      await page.mouse.up()
    }
    await page.waitForTimeout(410)
    const turn = await view()
    assert.ok(Math.abs((turn[2].x - turn[0].x) - (farther[2].x - farther[0].x)) > 15, 'Dragging should change bearing')
    assert.deepEqual(await aim(), initial)
    if (!touch) {
      await page.mouse.wheel(0, -170)
      await page.waitForTimeout(410)
      assert.ok(size(await view()) > size(turn) * 1.1)
      // Carry the view through shot setup and return to it after the ball camera.
      await page.keyboard.press('Space')
      assert.equal(await page.evaluate(() => lab.state.phase), 'power')
      await page.keyboard.press('Escape')
      assert.equal(await page.evaluate(() => lab.state.phase), 'idle')
      await page.evaluate(() => {
        const { o } = lab.state
        lab.playPower(0.85, o.aim)
      })
      await page.getByRole('button', { name: 'Skip flight' }).click()
      assert.equal(await page.evaluate(() => lab.state.phase), 'idle')
      assert.equal(await page.getByRole('button', { name: 'Reset camera' }).count(), 1)
      assert.notEqual((await aim()).strokes, 0)
    }
    await page.getByRole('button', { name: 'Reset camera' }).click()
    await page.waitForTimeout(720)
    const normal = await view()
    assert.ok(Math.abs(size(normal) - size(before)) < 2, 'Camera button should restore standard framing')
    const normalAim = await aim()
    await page.getByRole('button', { name: 'Move stick one yard farther' }).click()
    assert.notDeepEqual((await aim()).post, normalAim.post)
    assert.ok(Math.abs((await aim()).aim - normalAim.aim) < 1e-10)
    chooseHole(9)
    await page.evaluate((from) => lab.address(from), loc(0, PIN + 4))
    assert.equal(await page.locator('#clubName').textContent(), 'Putter')
    await page.waitForTimeout(250)
    if (touch) {
      // A second finger takes over for zoom without nudging the putt.
      const initialPutt = await aim()
      await fingers('touchStart', [x - 87, y], [x + 87, y])
      await fingers('touchMove', [x - 50, y], [x + 50, y])
      await fingers('touchEnd')
      assert.deepEqual(await aim(), initialPutt)
    } else {
      await page.mouse.move(x, y)
      await page.mouse.wheel(0, 190)
    }
    await page.waitForTimeout(720)
    const putt = await aim()
    const puttingView = await view()
    if (touch) {
      await fingers('touchStart', [x, y])
      await fingers('touchMove', [x + 102, y])
      await fingers('touchEnd')
    } else {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 102, y, { steps: 5 })
      await page.mouse.up()
    }
    await page.waitForTimeout(300)
    assert.ok((await aim()).aim - putt.aim > 0.08, 'Dragging should steer the putt')
    assert.deepEqual(await view(), puttingView, 'Aiming a putt should keep the camera fixed')
    if (!touch) {
      const aimed = await aim()
      await page.keyboard.down('Shift')
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 85, y, { steps: 5 })
      await page.mouse.up()
      await page.keyboard.up('Shift')
      await page.waitForTimeout(410)
      assert.notDeepEqual(await view(), puttingView, 'Shift-drag should still orbit on the green')
      assert.deepEqual(await aim(), aimed)
    }
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('combobox', { name: 'Time of day' }).selectOption('golden')
    await page.getByRole('button', { name: 'Resume round' }).click()
    assert.equal(await page.locator('#daylight').inputValue(), 'golden')
    assert.deepEqual(errors, [])
    await page.close()
    console.log(touch ? 'Touch pinch and putting drag passed.' : 'Mouse wheel, putting drag, Shift-drag orbit, reset, and shot camera passed.')
  }
} finally {
  await browser.close()
}
