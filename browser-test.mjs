// Offline, end-to-end checks against the same self-contained file the player receives.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { performance } from 'node:perf_hooks'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-gpu',
    '--disable-background-timer-throttling',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
  ],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, offline: true })
const errors = [],
  requests = []
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) requests.push(r.url())
})
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text())
})
const source = new URL('./index.html', import.meta.url).href
const state = () => page.evaluate(() => lab.state)
const press = (k) => page.keyboard.press(k)
const wait = (p) => page.waitForFunction(p, null, { timeout: 42000 })
const fastForward = () => page.evaluate(() => lab.advance(2 * lab.state.sim.duration + 5))
const select = async (id, v) => page.selectOption('#' + id, '' + v)
const click = (id) => page.click('#' + id, { timeout: 42000 })
try {
  const before = performance.now()
  await page.goto(source)
  await wait(() => window.ready)
  console.log('First render submitted in', Math.round(performance.now() - before), 'ms')
  assert.equal(await page.getAttribute('body', 'data-phase'), 'intro')
  await press('Space')
  assert.equal(await page.getAttribute('body', 'data-phase'), 'idle')
  await page.goto(source + '?test&hole=3')
  await wait(() => window.ready)
  console.log(
    await page.evaluate(() => {
      const gl = lab.renderer.getContext()
      return [
        navigator.userAgent,
        gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      ]
    }),
  )
  assert.equal((await state()).o.club, 3)
  assert.equal(await page.isVisible('#replay'), false)
  const guide = async (text, stepCount) => {
    const initial = await state()
    await click('how')
    assert.ok(await page.isVisible('#lesson'))
    assert.equal(await page.textContent('#lessonMode'), text + ' mode')
    assert.equal(await page.locator('#lesson li:visible').count(), stepCount)
    assert.ok(
      (await page.textContent('#lessonPower')).includes(Math.round(100 * initial.tip.power) + '%'),
    )
    await press('ArrowLeft')
    assert.equal((await state()).phase, 'idle')
    assert.equal((await state()).strokes, initial.strokes)
    if (text === 'Club') await press('Escape')
    else await click('doneLesson')
    await page.waitForSelector('#lesson', { state: 'hidden' })
    assert.deepEqual((await state()).o, initial.o)
  }
  await guide('Club', 3)
  // A dialog can return focus to the link. The very next Space must
  // start power, even before the browser dispatches the close event.
  await press('Space')
  assert.equal((await state()).phase, 'power')
  assert.equal(await page.isVisible('#lesson'), false)
  await press('Escape')
  await click('swing')
  assert.equal(await page.textContent('#swingText'), 'Set power')
  assert.ok(!(await page.isVisible('#how')))
  await click('swing')
  assert.equal(await page.textContent('#swingText'), 'Strike')
  await press('Escape')
  await click('swingBar')
  assert.equal((await state()).phase, 'power')
  await press('Escape')
  await press('ArrowUp')
  assert.equal((await state()).o.club, 2)
  await press('ArrowDown')
  await press('ArrowLeft')
  assert((await state()).o.aim < 0)
  await press('q')
  assert.equal((await state()).o.shape, -1)
  await press('e')
  await press('c')
  assert.equal((await state()).cam, 1)
  await click('expand')
  assert.equal(await page.getAttribute('#expand', 'aria-expanded'), 'true')
  await click('doneMap')
  await press('c')
  assert.equal((await state()).cam, 2)
  await press('c')
  assert.equal((await state()).cam, 0)
  await press('Space')
  assert.equal((await state()).phase, 'power')
  await press('Space')
  assert.equal((await state()).phase, 'timing')
  await press('Escape')
  assert.equal((await state()).strokes, 0)
  await click('menu')
  await select('level', 2)
  await select('stimp', 12)
  await page.fill('#speed', '12')
  await page.fill('#direction', '135')
  await select('quality', 0)
  await click('resume')
  await guide('Pro', 3)
  let s = await state()
  assert.deepEqual([s.o.wind, s.o.dir, s.o.stimp, s.o.level], [12, 135, 12, 2])
  await click('menu')
  await click('walk')
  assert.equal((await state()).phase, 'tour')
  await press('Space')
  await press('m')
  assert.equal(await page.isChecked('#audio'), false)
  await click('volume')
  assert.equal(await page.isChecked('#audio'), true)
  await page.evaluate(() => {
    lab.playPower(0.5, 0)
    lab.advance(lab.state.sim.duration + 3)
  })
  s = await state()
  assert.equal(s.strokes, 2)
  assert.equal(s.o.from.z, 0)
  await press('r')
  assert.equal((await state()).phase, 'replay')
  await press('Space')
  assert.equal((await state()).strokes, 2)
  await click('menu')
  await click('restart')
  await click('restart')
  assert.equal((await state()).strokes, 0)
  await click('menu')
  await select('level', 0)
  await select('stimp', 10)
  await page.fill('#speed', '4')
  await page.fill('#direction', '68')
  await select('quality', 1)
  await click('resume')
  await guide('Relaxed', 2)
  console.log('PASS. Meter activation, three swing button states, and per-mode guides')
  // Use the actual meter and buttons. Compress only the time between strikes.
  for (let i = 0; i < 6; i++) {
    let s = await state()
    if (s.phase === 'finish') break
    const power =
      i === 0
        ? 0.91
        : await page.evaluate(() => lab.advice(lab.state.o, true, lab.state.o.goal).power)
    await click('swing')
    await page.evaluate((power) => {
      // Sample at a deterministic power without waiting on the frame rate.
      const cap = lab.state.o.club === 9 || lab.state.o.club === 8 ? 1 : 0.84
      const elapsed = lab.state.active * lab.state.sweepSpan
      lab.advance(Math.max(0, lab.state.sweepSpan * cap * power - elapsed))
      document.querySelector('#swing').click()
    }, power)
    await wait(() => lab.state.phase === 'shot')
    await fastForward()
  }
  assert.equal((await state()).phase, 'finish')
  console.log('Completed with meter controls in', (await state()).strokes, 'strokes')
  await click('watch')
  await fastForward()
  assert.equal((await state()).phase, 'finish')
  const score = (await state()).strokes
  await click('again')
  assert.equal((await state()).strokes, score - 1)
  assert.equal((await state()).scores[2], null)
  await click('menu')
  await click('restart')
  if (score > 1) await click('restart')
  assert.equal((await state()).strokes, 0)
  assert.equal((await state()).o.from.x, 0)
  if (process.argv.includes('--benchmark')) {
    for (const [w, h, q] of [
      [1440, 810, 2],
      [1920, 1080, 2],
      [1920, 1080, 1],
      [1920, 1080, 0],
    ]) {
      await page.setViewportSize({ width: w, height: h })
      await click('menu')
      await select('quality', q)
      await click('resume')
      await page.waitForTimeout(650)
      const bench = await page.evaluate(async () => {
        const raf = () => new Promise((done) => requestAnimationFrame(done))
        let rows = []
        for (let i = 0; i < 2; i++) {
          if (i === 1) lab.playPower(0.91, -0.014)
          const times = [],
            start = performance.now()
          let before = start
          do {
            await raf()
            const now = performance.now()
            times.push(now - before)
            before = now
          } while (performance.now() - start < (i ? 9630 : 2680))
          const span = performance.now() - start
          times.sort((a, b) => a - b)
          rows.push({
            phase: i ? 'swing+flight' : 'address',
            ms: Math.round(span),
            frames: times.length,
            fps: +((1000 * times.length) / span).toFixed(1),
            median: +times[Math.floor(times.length * 0.5)].toFixed(1),
            p95: +times[Math.floor(times.length * 0.95)].toFixed(1),
          })
          if (i) {
            if (lab.state.phase === 'shot') lab.advance(40)
            lab.reset()
          }
        }
        return { canvas: [lab.renderer.domElement.width, lab.renderer.domElement.height], rows }
      })
      console.log(w, h, q, JSON.stringify(bench))
    }
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
  console.log('PASS. No JavaScript errors or HTTP requests.')
} finally {
  await browser.close()
}
