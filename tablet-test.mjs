// Offline touch play on the second shot at Split Pine, including an iPad
// landscape viewport with room taken up by Safari's tab and address bars.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium, webkit } from 'playwright-core'
import { backswing, downswing, fullMark, limitFor, returnPosition } from './src/meter.js'

const wk = process.argv.includes('--webkit')
const browser = wk
  ? await webkit.launch()
  : await chromium.launch({
      channel: 'chrome',
      args: ['--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
    })
const page = await browser.newPage({
  viewport: { width: 1180, height: 656 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
})
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
const settle = () =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
      ),
  )
const state = () =>
  page.evaluate(() => ({
    stroke: lab.state.strokes,
    from: lab.state.o.from,
    aim: lab.state.o.aim,
    phase: lab.state.phase,
    hole: lab.state.hole,
  }))
async function check(stroke, card = false) {
  await settle()
  assert.deepEqual(await state(), stroke)
  const problems = await page.evaluate((card) => {
    const issues = []
    const box = (q) => document.querySelector(q).getBoundingClientRect()
    const v = visualViewport
    const world = box('#world')
    const bounds = [
      world.left - v.offsetLeft,
      world.top - v.offsetTop,
      world.width - v.width,
      world.height - v.height,
    ]
    if (bounds.some((n) => Math.abs(n) * v.scale > 2)) issues.push(['cropped', bounds])
    for (const selector of card
      ? ['#book']
      : ['#bug', '#tools', '#swing', '#swingBar', '#marker > div']) {
      const r = box(selector)
      if (
        !r.width ||
        !r.height ||
        r.left < world.left - 1 ||
        r.top < world.top - 1 ||
        r.right > world.right + 1 ||
        r.bottom > world.bottom + 1
      )
        issues.push(['outside', selector, r.toJSON()])
    }
    if (!card) {
      const marker = box('#marker > div')
      for (const q of ['#bug', '#tools', '#routes']) {
        const r = box(q)
        if (
          r.width &&
          r.height &&
          marker.left < r.right &&
          marker.right > r.left &&
          marker.top < r.bottom &&
          marker.bottom > r.top
        )
          issues.push(['marker overlap', q])
      }
      const swing = box('#swing')
      if (
        !document
          .elementFromPoint(swing.x + swing.width / 2, swing.y + swing.height / 2)
          ?.closest('#swing')
      )
        issues.push(['blocked swing'])
    }
    return issues
  }, card)
  assert.deepEqual(problems, [])
}
async function testSweep(phase, span) {
  await page.tap('#swing')
  const sample = await page.evaluate(async (phase) => {
    const tick = document.querySelector(phase === 'timing' ? '#returnTick' : '#tick')
    const duration = tick
      .getAnimations()
      .find((motion) => motion.effect.getKeyframes().some((key) => key.transform))
      ?.effect.getTiming().duration
    const positions = [],
      intervals = []
    const at = performance.now()
    let prev
    const times = []
    while (performance.now() - at < 425) {
      const t = await new Promise((r) => requestAnimationFrame(r))
      const { active } = lab.state
      const x =
        new DOMMatrix(getComputedStyle(tick).transform).m41 / tick.getBoundingClientRect().width
      const pos = phase === 'power' ? x : 1 - x
      times.push(active)
      if (prev !== undefined) intervals.push(t - prev)
      prev = t
      positions.push(pos)
    }
    return { duration, phase: lab.state.phase, positions, intervals, times }
  }, phase)
  assert.equal(sample.phase, phase)
  assert.ok(Math.abs(sample.duration - 1000 * span) < 1, JSON.stringify(sample))
  const { positions, intervals, times } = sample
  const maxError = Math.max(
    ...positions.map((pos, i) =>
      Math.abs(pos - (phase === 'power' ? times[i] : returnPosition(times[i]))),
    ),
  )
  assert.ok(positions.length >= 3 && positions.at(-1) - positions[0] > 0.08, JSON.stringify(sample))
  assert.ok(
    positions.every((v, i) => !i || v >= positions[i - 1] - 0.001),
    JSON.stringify(sample),
  )
  assert.ok(maxError < 0.07, JSON.stringify(sample))
  console.log(
    phase,
    positions.length,
    'samples, largest frame gap',
    Math.round(Math.max(...intervals)),
    'ms, max difference from shot clock',
    (maxError * 100).toFixed(2) + '%',
  )
}
try {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8')
  // Simulate Safari permitting a pinch even with the production page's zoom limit.
  await page.route('**/*', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'text/html',
      body: wk
        ? html
        : html.replace('maximum-scale=1,user-scalable=no', 'maximum-scale=5,user-scalable=yes'),
    }),
  )
  await page.goto('http://localhost/play?test&hole=16')
  await page.waitForFunction(() => window.ready)
  await page.evaluate(() => {
    lab.playPower(0.99, lab.state.o.aim)
    lab.advance(40)
    lab.paint()
  })
  const stroke = await state()
  assert.equal(stroke.hole, 16)
  assert.equal(stroke.stroke, 1)
  assert.equal(stroke.phase, 'idle')
  for (const [width, height] of [
    [1180, 656],
    [820, 1030],
    [920, 528],
    [744, 417],
    [1180, 656],
  ]) {
    console.log(width, height)
    await page.setViewportSize({ width, height })
    await check(stroke)
  }
  if (!wk) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.6 })
    await check(stroke)
    await cdp.send('Input.synthesizeScrollGesture', {
      x: 305,
      y: 168,
      xDistance: -170,
      yDistance: -80,
      speed: 1000,
      gestureSourceType: 'mouse',
    })
    await check(stroke)
    assert.ok(
      await page.evaluate(
        () =>
          visualViewport.scale > 1.5 &&
          visualViewport.pageLeft > 100 &&
          visualViewport.pageTop > 45,
      ),
    )
    await page.evaluate(() => document.querySelector('#roundCard').click())
    await check(stroke, true)
    await page.evaluate(() => document.querySelector('#closeCard').click())
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 })
    await check(stroke)
  }
  await page.tap('#roundCard')
  await check(stroke, true)
  await page.tap('#closeCard')
  await settle()
  const mark = fullMark(limitFor(1, await page.evaluate(() => lab.state.o.club)))
  await testSweep('power', (backswing(1, 'touch') * (2 - mark)) / mark)
  await testSweep('timing', downswing(1, 'touch'))
  await page.tap('#swing')
  assert.equal((await state()).stroke, 2)
  assert.equal(await page.locator('#tick').evaluate((el) => el.getAnimations().length), 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS.',
    wk ? 'WebKit' : 'Chrome',
    'touch meter, second shot, carry label, scorecard and rotation.',
  )
} finally {
  await browser.close()
}
