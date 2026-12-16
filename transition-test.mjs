// Verify that interleaving work with live frames gives the same next shot
// as skipping straight to rest. Exercise both the normal and replay caches.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text())
})
try {
  await page.addInitScript(() => {
    // Repeated pixel reads can move a GPU canvas to the CPU mid-test.
    // Read from the same backing type throughout to avoid rounding differences.
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        document.getElementById('plan').getContext('2d', { willReadFrequently: true })
      },
      { once: true },
    )
    const frame = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (callback) =>
      frame((t) => {
        if (!window.ready) callback(t)
      })
  })
  for (const [hole, tees, level] of [
    [1, 'regular', 1],
    [9, 'championship', 0],
    [3, 'regular', 2],
  ]) {
    await page.goto(
      new URL('./index.html?test&hole=' + hole + '&tees=' + tees, import.meta.url).href,
    )
    await page.waitForFunction(() => window.ready, null, { polling: 100, timeout: 45000 })
    const [instant, partial, prepared] = await page.evaluate((level) => {
      function read() {
        const { o, tip, route, phase, strokes, scores, post } = lab.state
        const map = document.getElementById('plan')
        const pixels = map.getContext('2d').getImageData(0, 0, map.width, map.height).data
        let hash = 1
        for (let i = 0; i < pixels.length; i++) hash = Math.imul(hash ^ pixels[i], 16777619)
        return { o: structuredClone(o), tip, route, phase, strokes, scores, post, hash }
      }
      function run(mode) {
        lab.reset()
        lab.set({ level })
        lab.paint()
        const results = []
        for (let i = 0; i < 4 && lab.state.phase === 'idle'; i++) {
          const { o } = lab.state,
            tip = lab.advice(o, false, o.goal),
            programs = lab.renderer.info.programs.length
          lab.playPower(tip.power, tip.aim)
          const { sim } = lab.state
          if (mode !== 'instant') {
            lab.advance(1.18)
            lab.paint()
            if (lab.renderer.info.programs.length !== programs)
              throw Error('New shader compiled at impact')
            if (mode === 'prepared') {
              const steps = Math.max(100, Math.ceil(sim.duration * 40))
              for (let j = 0; j < steps; j++) {
                lab.advance(sim.duration / steps)
                if (j % 30 === 0) lab.paint()
              }
            } else lab.advance(sim.duration * 0.5)
          }
          lab.advance(sim.duration + 5)
          lab.paint()
          const next = read()
          results.push(next)
          if (mode === 'prepared') {
            for (let replay = 0; replay < 2; replay++) {
              document.getElementById(next.phase === 'finish' ? 'watch' : 'replay').click()
              if (lab.state.phase !== 'replay') throw Error('Replay unavailable')
              lab.paint()
              if (!replay) lab.skip()
              else {
                lab.advance(2 * sim.duration + 2.6)
                lab.paint()
                lab.advance(10)
              }
              lab.paint()
              if (JSON.stringify(next) !== JSON.stringify(read()))
                throw Error('Replay changed the upcoming shot')
            }
          }
        }
        return results
      }
      return [run('instant'), run('partial'), run('prepared')]
    }, level)
    assert.deepEqual(prepared, instant)
    assert.deepEqual(partial, instant)
    assert.equal(prepared.at(-1).phase, 'finish')
    console.log(
      'PASS',
      hole,
      tees,
      prepared.length,
      'shots with instant, partial and full preparation plus replay',
    )
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
