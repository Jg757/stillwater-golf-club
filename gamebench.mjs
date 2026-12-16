import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
    '--disable-background-timer-throttling',
  ],
})
const full = process.argv.includes('--full')
const p = await browser.newPage({
  viewport: full ? { width: 1920, height: 1080 } : { width: 1440, height: 810 },
  deviceScaleFactor: full ? 2 : 1,
  offline: true,
})
const errors = []
p.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text())
})
p.on('pageerror', (e) => errors.push(e.message))
try {
  for (const hole of [1, 9]) {
    const start = Date.now()
    await p.goto(pathToFileURL(resolve('index.html')).href + '?test&hole=' + hole)
    await p.waitForFunction(() => window.ready, null, { timeout: 40000 })
    console.log(hole, 'ready in', Date.now() - start)
    if (process.argv.includes('--performance')) {
      await p.click('#menu')
      await p.selectOption('#quality', '0')
      await p.click('#resume')
    }
    if (full) {
      if (!process.argv.includes('--performance'))
        await p.evaluate(() => {
          lab.resize(2)
          lab.paint()
        })
      await p.waitForTimeout(720)
      const trace = await p.evaluate(measureStroke)
      console.log(hole, JSON.stringify(trace))
      continue
    }
    await p.waitForTimeout(1200)
    const measurements = await p.evaluate(async () => {
      const raf = () => new Promise((r) => requestAnimationFrame(r))
      let stats = []
      for (let phase of ['ready', 'swing', 'flight']) {
        if (phase === 'swing') lab.playPower(lab.state.tip.power, lab.state.tip.aim)
        const dt = []
        let start = performance.now(),
          old = start
        while (
          performance.now() - start <
          (phase === 'ready' ? 2300 : phase === 'swing' ? 1790 : 6000)
        ) {
          await raf()
          const now = performance.now()
          dt.push(now - old)
          old = now
        }
        dt.sort((a, b) => a - b)
        const F = (x) => +x.toFixed(1)
        stats.push([
          phase,
          dt.length,
          F((dt.length * 1000) / (old - start)),
          F(dt[dt.length >> 1]),
          F(dt[Math.floor(0.95 * dt.length)]),
          F(dt.at(-1)),
          dt.filter((x) => x > 34).length,
        ])
      }
      return { canvas: [lab.renderer.domElement.width, lab.renderer.domElement.height], stats }
    })
    console.log(hole, JSON.stringify(measurements))
  }
  if (errors.length) throw Error(errors.join('\n'))
} finally {
  await browser.close()
}

// Measure the frame intervals across first contact and the return to the
// next lie. Keep the normal animation clock and include the first idle frame.
async function measureStroke() {
  let raf = () => new Promise((r) => requestAnimationFrame(r))
  let stats = [],
    s = lab.state,
    base = performance.now(),
    then = base,
    phase = 'idle',
    times = [],
    tri = []
  const f = (x) => +x.toFixed(1)
  function record() {
    times.sort((a, b) => a - b)
    const n = times.length
    if (n)
      stats.push([
        phase,
        n,
        f((n * 1000) / times.reduce((a, b) => a + b, 0)),
        f(times[n >> 1]),
        f(times[Math.floor(0.95 * n)]),
        f(times.at(-1)),
        times.filter((x) => x > 34).length,
        Math.round(tri.reduce((a, b) => a + b, 0) / n),
      ])
    times = []
    tri = []
  }
  let start = false
  while (performance.now() - base < 35000) {
    await raf()
    let now = performance.now(),
      t = lab.state.t
    const state = !start
      ? 'idle'
      : lab.state.phase === 'idle'
        ? 'next'
        : t < 0.64
          ? 'swing'
          : t < lab.state.sim.duration - 1
            ? 'flight'
            : 'roll'
    if (phase !== state) {
      record()
      phase = state
    }
    times.push(now - then)
    tri.push(lab.state.triangles)
    then = now
    if (!start && now - base > 1500) {
      start = true
      lab.playPower(s.tip.power, s.tip.aim)
    }
    if (state === 'next' && times.length >= 10) break
  }
  if (phase !== 'next' || times.length < 10) throw Error('Did not reach the next lie')
  record()
  return { canvas: [lab.renderer.domElement.width, lab.renderer.domElement.height], stats }
}
