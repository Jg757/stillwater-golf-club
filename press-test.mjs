// Drive Chrome's input stack with separate downs and ups. A full click
// would mask a regression where power or accuracy is sampled on release.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import {
  backswing,
  downswing,
  errorAt,
  powerAt,
  fullMark,
  limitFor,
  returnPosition,
} from './src/meter.js'

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
})
const errors = []
const page = await browser.newPage({
  viewport: { width: 1180, height: 820 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  offline: true,
})
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const state = () => page.evaluate(() => lab.state)
const assertPhase = async (phase) => assert.equal((await state()).phase, phase)
const snap = async (name) => {
  if (process.argv.includes('--shots'))
    await page.screenshot({ path: name + '.jpg', quality: 93, scale: 'css' })
}
const press = async (kind, id = 'swing', pos = 0.5) => {
  if (kind === 'Space') return page.keyboard.down('Space')
  const rect = await page.locator('#' + id).boundingBox()
  const x = rect.x + rect.width * pos,
    y = rect.y + rect.height / 2
  if (kind === 'touch') {
    return session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    })
  }
  return session.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    pointerType: kind,
    button: 'left',
    buttons: 1,
    clickCount: 1,
  })
}
const up = async (kind) => {
  if (kind === 'touch')
    return session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  if (kind === 'Space') return page.keyboard.up('Space')
  // The address controls disappear at strike. Finish on the same spot.
  const { x, y } = await page.evaluate(() => window.lastDown)
  return session.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    pointerType: kind,
    button: 'left',
    buttons: 0,
    clickCount: 1,
  })
}
const session = await page.context().newCDPSession(page)
const tap = async (id) => page.locator('#' + id).tap({ timeout: 10000 })
const near = (actual, expected, tol = 0.00001) =>
  assert.ok(Math.abs(actual - expected) < tol, actual + ' vs ' + expected)
try {
  await page.goto(new URL('./index.html?test', import.meta.url).href)
  await page.waitForFunction(() => window.ready, null, { timeout: 45000 })
  await page.evaluate(() => {
    window.downTimes = []
    window.lastDown = null
    window.addEventListener(
      'pointerdown',
      (e) => {
        window.lastDown = { x: e.clientX, y: e.clientY }
        if (e.target.closest('#swing, #swingBar')) window.downTimes.push(e.timeStamp)
      },
      true,
    )
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'Space' && !e.repeat) window.downTimes.push(e.timeStamp)
      },
      true,
    )
  })
  for (const kind of ['touch', 'mouse', 'pen', 'Space']) {
    await page.evaluate(() => {
      lab.reset()
      window.downTimes = []
    })
    await press(kind)
    await assertPhase('power')
    if (kind === 'Space') await page.keyboard.down('Space')
    await page.waitForTimeout(110)
    await up(kind)
    await assertPhase('power')
    await page.waitForTimeout(kind === 'touch' ? 2300 : 205)
    await assertPhase('power')
    if (kind === 'touch') {
      assert.ok((await state()).active > 0.8 && (await state()).active < 1.16)
      await snap('wait-full')
    }
    await press(kind)
    await assertPhase('timing')
    const selected = await state()
    assert.equal(selected.strokes, 0)
    const [start, power] = await page.evaluate(() => window.downTimes)
    const max = limitFor(1, selected.o.club)
    near(
      selected.o.power,
      powerAt(((power - start) * fullMark(max)) / (backswing(1, kind) * 1000), max),
    )
    await page.waitForTimeout(91)
    await up(kind)
    await assertPhase('timing')
    await page.waitForTimeout(270)
    await press(kind)
    await assertPhase('shot')
    const s = await state()
    const times = await page.evaluate(() => window.downTimes)
    assert.equal(times.length, 3)
    near(
      s.o.timing,
      errorAt(
        returnPosition((times[2] - power) / (downswing(1, kind) * 1000)),
        1,
        selected.o.power,
      ),
    )
    await up(kind)
    await assertPhase('shot')
    assert.equal((await state()).strokes, 1)
    console.log(
      'PASS',
      kind,
      'all 3 presses, no release advances, power and strike match event times',
    )
  }
  await tap('menu')
  const paused = await state()
  assert.equal(paused.phase, 'shot')
  await snap('paused')
  await tap('newGame')
  await page.keyboard.press('Escape')
  assert.equal(await page.isVisible('#settings'), true)
  assert.equal(await page.isVisible('#confirmGame'), false)
  near((await state()).t, paused.t)
  await tap('resume')
  await page.waitForFunction((t) => lab.state.t > t, paused.t)
  await tap('menu')
  await tap('newGame')
  await tap('startGame')
  await page.waitForFunction(() => lab.state.phase === 'idle' && lab.state.hole === 1)
  assert.equal((await state()).strokes, 0)
  assert.equal((await state()).sim, null)
  console.log('PASS in-flight pause, cancel, resume and restart')
  await tap('menu')
  await page.selectOption('#level', '2')
  await tap('resume')
  for (const kind of ['touch', 'pen', 'mouse']) {
    await press(kind, 'swingBar', 0.36)
    await assertPhase('power')
    await up(kind)
    await assertPhase('power')
    await page.keyboard.press('Escape')
    await assertPhase('idle')
  }
  await press('touch')
  await page.waitForTimeout(backswing(2, 'touch') * 1000 + 200)
  await assertPhase('power')
  await up('touch')
  await assertPhase('power')
  await tap('swing')
  await assertPhase('timing')
  assert.ok((await state()).o.power > 1 && (await state()).o.power <= 1.1)
  await page.keyboard.press('Escape')
  await tap('menu')
  await page.selectOption('#level', '0')
  await tap('resume')
  await press('touch', 'swingBar', 0.42)
  await assertPhase('power')
  await up('touch')
  await page.waitForTimeout(225)
  await tap('swing')
  await assertPhase('shot')
  assert.ok((await state()).o.power < 0.42)
  assert.equal((await state()).strokes, 1)
  assert.deepEqual(errors, [])
  console.log('PASS Pro and Relaxed press timing, extra power on Pro, zero browser errors')
} finally {
  await browser.close()
}
