// Run the same input handlers as a player. The browser clock is paused
// between visual samples so GPU load cannot affect our intended timing.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { backswing, downswing, center, meterX, strikeWidth, returnPosition } from './src/meter.js'
import { chooseHole, loc, PIN } from './src/course.js'
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
})
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
const errors = []
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message)
})
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const snap = async (name) => {
  if (process.argv.includes('--shots')) await p.screenshot({ path: name + '.jpg', quality: 94 })
}
const status = () => p.evaluate(() => lab.state)
const act = async (id) =>
  p.evaluate((id) => {
    document.getElementById(id).click()
    lab.paint()
  }, id)
const advance = (dt) =>
  p.evaluate((dt) => {
    lab.advance(dt)
    lab.paint()
  }, dt)
const near = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) < t, [a, b])
const pos = () =>
  p.evaluate(() => {
    const selector = lab.state.phase === 'timing' ? '#returnTick' : '#tick'
    const tick = document.querySelector(selector)
    return new DOMMatrix(getComputedStyle(tick).transform).m41 / tick.getBoundingClientRect().width
  })
const point = () => p.evaluate(() => document.getElementById('marker').getBoundingClientRect().x)
try {
  await p.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (call) =>
      frame((t) => {
        if (!window.ready) call(t)
      })
  })
  await p.goto(new URL('./index.html?test&hole=9', import.meta.url).href)
  await p.waitForFunction(() => window.ready, null, { polling: 100, timeout: 45000 })
  const opening = await status()
  assert.equal(opening.hole, 9)
  // Keep high wedges in frame and center the ball across the cut
  // from the player's follow-through to the tracking camera.
  for (const [width, height] of [
    [844, 390],
    [820, 1180],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height })
    const tracks = await p.evaluate(() => {
      lab.resize(0)
      const o = lab.state.o
      return [10, 3, 5, 6, 7].map((club) => {
        const sim = lab.simulate({ ...o, club, power: 1, timing: 0 })
        return [0.1, 0.18, 0.26, 0.32, 0.41, 0.62, 0.84, 1.059, 1.061].map((t) => {
          const point = lab.project(lab.frame({ o: sim.o, sim, t }))
          return [point.x / innerWidth, point.y / innerHeight]
        })
      })
    })
    for (const points of tracks) {
      assert.ok(points.flat().every((v) => v > 0.12 && v < 0.88))
      for (const value of points.slice(-2).flat()) near(value, 0.5, 0.001)
    }
  }
  await p.evaluate(() => {
    lab.resize(2)
    lab.paint()
  })
  console.log('PASS. Launch tracking and ball position at camera change in three layouts')
  await act('menu')
  await snap('set')
  await act('walk')
  assert.equal((await status()).phase, 'tour')
  await snap('fly1')
  const duration = (6.6 + (516 * 0.9144) / 50) * 1.8
  await advance(duration * 0.48)
  await snap('fly2')
  await advance(duration * 0.24)
  await snap('fly3')
  await advance(duration * 0.28)
  await snap('fly4')
  await advance(1.3)
  assert.equal((await status()).phase, 'idle')
  const start = await point()
  await snap('aim-center')
  await p.evaluate(() => {
    const marker = document.querySelector('#marker.post')
    if (!marker || document.querySelector('#drift')) throw Error('Unexpected landing indicator')
    const opacity = Number(getComputedStyle(marker.querySelector('i')).opacity)
    if (!(opacity > 0.4 && opacity < 1)) throw Error('Stick opacity')
    if (getComputedStyle(marker, '::after').content !== 'none') throw Error('Unexpected ring')
    if (getComputedStyle(marker.querySelector('i'), '::after').content !== 'none')
      throw Error('Unexpected second flag')
  })
  for (let k = 0; k < 16; k++) await p.keyboard.press('ArrowLeft')
  await advance(0)
  const left = await point()
  for (let k = 0; k < 32; k++) await p.keyboard.press('ArrowRight')
  await advance(0)
  const right = await point()
  assert.ok(left + 24 < start && start + 24 < right)
  const aimed = await status()
  const direction = Math.atan2(aimed.post.x - aimed.o.from.x, aimed.o.from.z - aimed.post.z)
  near(direction, aimed.o.aim)
  assert.deepEqual(aimed.o.goal, opening.o.goal)
  await snap('aim-right')
  await act('how')
  await snap('lesson')
  await act('doneLesson')
  await p.keyboard.press('Space')
  await advance(0.32 * backswing(1))
  near(await pos(), meterX(0.32, 1.07), 0.0001)
  await p.keyboard.press('Space')
  near((await status()).o.power, 0.32)
  await advance(0) // Freeze the independent compositor at the exact start of the return.
  near(await pos(), 1)
  await advance(downswing(1) / 4)
  near(await pos(), 1 - returnPosition(0.25), 0.0001)
  await snap('short32')
  await advance(downswing(1) / 4)
  near(await pos(), 0.5)
  await advance(0.11)
  assert.ok((await pos()) < center)
  await p.keyboard.press('Escape')
  assert.equal((await status()).phase, 'idle')
  await act('swing')
  await advance(backswing(1))
  await act('swing')
  await advance(downswing(1) / 2)
  near(await pos(), center)
  await snap('strike')
  await act('swing')
  const shot = await status()
  near(shot.o.timing, 0)
  near(shot.o.aim, aimed.o.aim)
  const flight = await p.evaluate(() => {
    const s = lab.simulate(lab.state.o)
    return { bounce: s.events.find((e) => e.kind === 'bounce'), angle: s.info.angle }
  })
  near(flight.angle, direction)
  assert.ok(flight.bounce)
  assert.ok(flight.bounce.x < aimed.post.x)
  for (const dt of [1.05, 0.17, 0.48, 1.5, 5.5]) await advance(dt)
  await advance(shot.sim.duration)
  assert.equal((await status()).strokes, 1)
  assert.ok(await p.locator('#teeSelect').isDisabled())
  await act('menu')
  await act('restart')
  await act('restart')
  await p.evaluate(() => {
    lab.set({ wind: 0, level: 1 })
    lab.paint()
  })
  const neutral = await status()
  const landingX = await p.evaluate(
    () => lab.simulate(lab.state.o).events.find((e) => e.kind === 'bounce').x,
  )
  // The post measures stock carry even on sloping ground.
  near(
    Math.hypot(neutral.post.x - neutral.o.from.x, neutral.post.z - neutral.o.from.z),
    267 * 0.9144,
  )
  assert.ok(Number.isFinite(landingX))
  await p.evaluate(() => {
    lab.playPower(0.79, lab.state.o.aim)
    lab.advance(50)
    lab.paint()
  })
  assert.equal((await status()).route, 'Lay up')
  chooseHole(9)
  // Compare edge and deep rough from the same stretch of Eagle Bay.
  for (const [x, name, yards] of [
    [56.41, 'Light rough', 162],
    [59.94, 'Rough', 149],
    [64.84, 'Heavy rough', 130],
  ]) {
    const from = loc(x, -307)
    await p.evaluate((from) => {
      lab.address(from)
      lab.set({ club: 3 })
      lab.paint()
    }, from)
    assert.equal(await p.locator('#lie span').textContent(), name)
    if (name === 'Heavy rough') {
      await p.evaluate(() => lab.set({ level: 2 }))
      assert.equal(await p.locator('#carry').textContent(), '166 yd  (−36)')
      await p.evaluate(() => lab.set({ level: 1 }))
    }
    assert.equal(await p.locator('#carry').textContent(), '166 yd  (−' + (166 - yards) + ')')
    await snap(name.toLowerCase().replace(' ', '-'))
  }
  const green = loc(0, PIN + 0.91)
  for (const level of [0, 2, 1]) {
    await p.evaluate(
      ({ level, green }) => {
        lab.set({ level })
        lab.address(green)
        lab.paint()
      },
      { level, green },
    )
    const ready = await status()
    assert.equal(ready.o.club, 9)
    assert.ok(ready.tip.power > 0.5 && ready.tip.power < 0.9)
    assert.equal(await p.locator('#carry').textContent(), '6.2 ft max')
    // The initial line is pale. Look for the separate gold break line
    // on the game canvas, not the club badge or physical flag.
    const guide = await p.evaluate(() => {
      const c = document.getElementById('lines')
      const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      for (let i = 0; i < data.length; i += 4)
        if (data[i + 3] > 60 && data[i] - data[i + 2] > 80 && data[i + 1] > 180) return true
      return false
    })
    assert.equal(guide, level !== 2)
    assert.equal(await p.isVisible('#map'), false)
    if (level === 2) assert.equal(await p.textContent('#shape'), 'Grid on')
    assert.ok(await p.isVisible('#sweet'))
    assert.equal(
      await p.textContent('#target'),
      'Target ' + Math.round(ready.tip.power * 100) + '%',
    )
    if (level === 2) await snap('tour-guide')
    if (level === 0) {
      await snap('relaxed-putt')
      await act('swing')
      await advance(ready.tip.power * backswing(0))
      await act('swing')
      assert.equal((await status()).phase, 'shot')
      near((await status()).o.timing, 0)
      continue
    }
    if (level === 1) await snap('club-putt')
    await act('swing')
    const chosen = level === 2 ? 0.12 : ready.tip.power
    await advance(chosen * backswing(level))
    await act('swing')
    near((await status()).o.power, chosen)
    await advance(0) // Freeze the independent compositor at the exact start of the return.
    near(await pos(), 1)
    const zone = await p
      .locator('#strikeZone')
      .evaluate((el) => [parseFloat(el.style.left), parseFloat(el.style.width)])
    near(zone[0], 50)
    near(zone[1], 100 * strikeWidth(level), 0.0001)
    const halfTime = downswing(level) * center
    await advance(halfTime / 2)
    near(await pos(), 1 - returnPosition(0.25), 0.0001)
    await advance(halfTime / 2)
    near(await pos(), 0.5)
    await snap(level === 1 ? 'short-putt' : 'tour-putt')
    if (level === 2) await p.keyboard.press('Escape')
    else {
      await act('swing')
      near((await status()).o.timing, 0)
      near((await status()).o.power, chosen)
    }
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS. Tee to flag, post movement at the 9th, centered partial and full strokes, rough yardages, putting guides at all three levels, short putts across all levels, launch and first bounce, follow camera, safe route after short drive.',
    { left, start, right },
  )
} finally {
  await b.close()
}
