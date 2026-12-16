import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { backswing, downswing, meterX, limitFor, returnPosition } from './src/meter.js'
mkdirSync('qa', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
})
const errors = []
try {
  for (const touch of [false, true]) {
    const p = await browser.newPage({
      viewport: touch ? { width: 1180, height: 656 } : { width: 1440, height: 880 },
      isMobile: touch,
      hasTouch: touch,
      deviceScaleFactor: touch ? 2 : 1,
      offline: true,
    })
    p.setDefaultTimeout(8000)
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e)
    })
    p.on('console', (e) => {
      if (e.type() === 'error') {
        errors.push(e.text())
        console.error(e.text())
      }
    })
    await p.goto(new URL('./index.html?test&hole=9', import.meta.url).href)
    await p.waitForFunction(() => window.ready, null, { timeout: 30000 })
    const state = () => p.evaluate(() => lab.state)
    const delay = (ms) => p.waitForTimeout(ms)
    const click = (id) => (touch ? p.tap('#' + id) : p.click('#' + id))
    const snap = async (id) => {
      await delay(190)
      await p.screenshot({
        path: 'qa/' + id + (touch ? '-tab' : '') + '.jpg',
        scale: 'css',
        quality: 89,
      })
    }
    const rect = (id) => p.locator('#' + id).boundingBox()
    const text = (id) => p.textContent('#' + id)
    const assertPhase = async (phase) => assert.equal((await state()).phase, phase)
    const cd = await p.context().newCDPSession(p)
    const fingers = (type, ...points) =>
      cd.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1 })),
      })
    async function drag(a, b) {
      if (touch) {
        await fingers('touchStart', a)
        await fingers('touchMove', b)
        await fingers('touchEnd')
      } else {
        await p.mouse.move(...a)
        await p.mouse.down()
        await p.mouse.move(...b, { steps: 5 })
        await p.mouse.up()
      }
    }
    const swing = () => (touch ? p.tap('#swing') : p.keyboard.press('Space'))
    assert.equal((await state()).hole, 9)
    const rating = async (yards) => {
      const expected = '100% · ' + yards + ' yd'
      assert.equal(await text('target'), expected)
      assert.equal(await text('advice'), expected)
      assert.equal(await p.locator('#sweet').evaluate((el) => el.style.left), '84%')
    }
    await rating(267)
    await click('how')
    assert.match(await text('lessonPower'), /100% · 267 yd/)
    await click('doneLesson')
    await click('expand')
    await click('compare')
    const first = await state()
    const a = await rect('plan')
    const middle = [a.x + a.width / 2, a.y + a.height / 2]
    const b = [middle[0] + 22, middle[1] - 30]
    await drag(middle, b)
    const second = await state()
    await rating(267)
    const chosen = await text('toMark')
    await click('next')
    await rating(237)
    assert.equal(await text('toMark'), chosen)
    await click('prev')
    await rating(267)
    assert.equal(await text('toMark'), chosen)
    assert.ok(second.o.custom)
    assert.ok(Math.abs(first.o.aim - second.o.aim) > 0.01)
    assert.notEqual(await text('toMark'), '267 yd')
    await snap('compare')
    await click('comparison')
    assert.ok(
      Math.hypot((await state()).post.x - first.post.x, (await state()).post.z - first.post.z) <
        0.01,
    )
    if (touch) {
      const [x, y] = middle
      await fingers('touchStart', [x - 30, y], [x + 30, y])
      await fingers('touchMove', [x - 68, y - 10], [x + 68, y + 10])
      await fingers('touchEnd')
    } else {
      await p.mouse.move(...middle)
      await p.mouse.wheel(0, -250)
      await delay(120)
    }
    assert.equal(await text('fitMap'), 'Fit')
    assert.equal(await text('toMark'), '267 yd')
    await snap('zoom')
    await click('fitMap')
    await click('farther')
    assert.equal(await text('toMark'), '268 yd')
    await click('resetAim')
    await click('doneMap')
    const centerOf = async (id) => {
      const box = await rect(id)
      return [box.x + box.width / 2, box.y + box.height / 2]
    }
    const down = async (pos) => {
      if (touch) return fingers('touchStart', pos)
      await p.mouse.move(...pos)
      await p.mouse.down()
    }
    const move = (pos) => (touch ? fingers('touchMove', pos) : p.mouse.move(...pos))
    const up = () => (touch ? fingers('touchEnd') : p.mouse.up())
    const readRange = async () => {
      const s = await state()
      const range = Math.round(Math.hypot(s.o.from.x - s.post.x, s.o.from.z - s.post.z) / 0.9144)
      const toPin = Math.round(Math.hypot(s.post.x, s.post.z + 516 * 0.9144) / 0.9144)
      assert.equal(await text('distance'), range + ' yd')
      assert.equal(await text('toMark'), range + ' yd')
      assert.equal(await text('stickRemaining'), toPin + ' yd to pin')
      assert.equal(await text('fromMark'), toPin + ' yd')
      await rating(267)
      assert.ok(Math.abs(s.o.aim - first.o.aim) < 1e-8)
      assert.equal(s.strokes, 0)
      return range
    }
    await click('stickFar')
    assert.equal(await readRange(), 268)
    await click('stickNear')
    assert.equal(await readRange(), 267)
    await down(await centerOf('stickNear'))
    await delay(670)
    await up()
    const held = await readRange()
    assert.ok(held < 266)
    await delay(185)
    assert.equal(await readRange(), held)
    await click('expand')
    await click('resetAim')
    await click('doneMap')
    for (const area of ['stickReadout', 'fairway']) {
      const [x, y] =
        area === 'stickReadout'
          ? await centerOf(area)
          : [p.viewportSize().width * 0.62, p.viewportSize().height * 0.51]
      await down([x, y])
      const path = []
      for (const dy of [-22, -65, 27, 84, 0]) {
        await move([x, y + dy])
        await delay(55)
        path.push(await readRange())
        if (dy === -65) await snap('extended-' + area)
      }
      assert.ok(path[1] > path[0] && path[0] > 267 && path[3] < path[2] && path[2] < 267)
      assert.equal(path[4], 267)
      await up()
      assert.equal(await readRange(), 267)
      console.log(touch ? 'touch' : 'mouse', area, path)
    }
    const [sx, sy] = await centerOf('stickReadout')
    await drag([sx, sy], [sx + 14, sy - 25])
    assert.ok((await state()).o.custom)
    assert.equal((await state()).tip.power, 1)
    const pre = await state()
    await swing()
    const sample = await p.evaluate(async () => {
      const tick = document.getElementById('tick')
      let error = 0,
        count = 0,
        gaps = [],
        start = performance.now(),
        last
      for (; performance.now() < start + 770; ) {
        const stamp = await new Promise(requestAnimationFrame)
        const x = new DOMMatrix(getComputedStyle(tick).transform).m41 / tick.offsetWidth
        const value = lab.state.active
        error = Math.max(error, Math.abs(x - value))
        count++
        if (last) gaps.push(stamp - last)
        last = stamp
      }
      return { error, count, span: lab.state.sweepSpan, largestGap: Math.max(...gaps) }
    })
    console.log('Sweep', touch ? 'touch' : 'keyboard', sample)
    assert.ok(sample.error < 0.06)
    assert.ok(Math.abs(sample.span - backswing(1, touch ? 'touch' : '') / 0.84) < 0.0001)
    await p.waitForFunction(() => lab.state.active > 0.89)
    await swing()
    await assertPhase('timing')
    assert.ok((await state()).o.power > 1)
    const track = await p.evaluate(async () => {
      const tick = document.getElementById('returnTick')
      const rows = []
      while (lab.state.phase === 'timing' && lab.state.active < 0.41) {
        await new Promise(requestAnimationFrame)
        const a = new DOMMatrix(getComputedStyle(tick).transform).m41 / tick.offsetWidth
        rows.push([lab.state.active, 1 - a])
      }
      return rows
    })
    assert.ok(track.length > 2)
    const drift = Math.max(...track.map(([t, x]) => Math.abs(x - returnPosition(t))))
    console.log('Return', { frames: track.length, drift })
    assert.ok(drift < 0.06)
    await p.waitForFunction(() => lab.state.active > 0.43)
    await swing()
    await assertPhase('shot')
    const result = await state()
    console.log('Interactive shot', result.last)
    await click('fast')
    await assertPhase('idle')
    await snap('approach')
    await click('replay')
    await assertPhase('replay')
    await click('skip')
    await click('retry')
    assert.equal((await state()).strokes, 0)
    assert.equal((await state()).o.aim, pre.o.aim)
    assert.equal((await state()).tip.power, pre.tip.power)
    await click('swing')
    await p.waitForFunction(() => lab.state.phase === 'idle')
    assert.equal((await state()).strokes, 0)
    await delay(315)
    await click('swing')
    await assertPhase('power')
    await p.keyboard.press('Escape')
    await assertPhase('idle')
    await p.selectOption('#teeQuick', 'championship')
    assert.equal((await state()).teeSet, 'championship')
    await p.selectOption('#teeQuick', 'regular')
    // Drive, approach and putt via identical, timestamped presses.
    const play = async () => {
      const s = await state()
      const advice = await p.evaluate(() => lab.advice(lab.state.o, true, lab.state.o.goal))
      const level = s.o.level,
        club = s.o.club
      const kind = touch ? 'touch' : 'mouse'
      const cap = limitFor(level, club)
      const power = (backswing(level, kind) * meterX(advice.power, cap)) / (cap === 1 ? 1 : 0.84)
      await p.evaluate(
        ({ power, aim, kind, time }) => {
          lab.set({ aim, manual: true })
          const now = performance.now()
          lab.hit(now, kind)
          lab.hit(now + power * 1000, kind)
          if (lab.state.phase === 'timing') lab.hit(now + power * 1000 + time * 500, kind)
        },
        { power, aim: advice.aim, kind, time: downswing(level, kind) },
      )
      await assertPhase('shot')
      const post = await state()
      console.log('Play', post.strokes, club, post.last, post.sim)
      assert.equal(post.last.timing, 0)
      await click('fast')
    }
    await play()
    await snap('afterdrive')
    await click('routeA')
    await snap('lay')
    await click('routeB')
    await rating(237)
    await snap('green')
    await play()
    assert.equal((await state()).o.club, 9)
    const puttingView = async () => {
      assert.equal(await p.isVisible('#map'), false)
      assert.equal(await p.getAttribute('#expand', 'aria-expanded'), 'false')
      assert.equal(await p.isVisible('#left'), true)
      assert.match(await text('distance'), / ft$/)
      assert.match(await text('target'), /^Target \d+%$/)
    }
    await puttingView()
    await click('prev')
    assert.equal(await p.isVisible('#plan'), true)
    await click('expand')
    assert.equal(await p.getAttribute('#expand', 'aria-expanded'), 'true')
    await p.keyboard.press('ArrowDown')
    await p.keyboard.press('b')
    await puttingView()
    await click('how')
    assert.match(await text('shortcut'), /Drag sideways on the green/)
    await click('doneLesson')
    const beforePutt = await state()
    const [px, py] = [p.viewportSize().width * 0.9, p.viewportSize().height * 0.65]
    await drag([px, py], [px - 50, py])
    assert.ok((await state()).o.aim < beforePutt.o.aim)
    assert.equal((await state()).tip.power, beforePutt.tip.power)
    await snap('club-putt')
    await click('menu')
    await p.selectOption('#level', '2')
    await click('resume')
    await puttingView()
    await snap('short')
    await click('shape')
    assert.equal(await text('shape'), 'Grid off')
    await click('shape')
    await play()
    await assertPhase('finish')
    await snap('final')
    await click('again')
    assert.equal((await state()).scores[8], null)
    await assertPhase('idle')
    assert.equal((await state()).strokes, 2)
    await puttingView()
    await play()
    assert.equal((await state()).scores[8], 3)
    assert.equal((await state()).o.level, 2)
    if (touch) await click('proceed')
    else await p.keyboard.press('Enter')
    await p.waitForFunction(() => lab.state.phase === 'idle' && lab.state.hole === 10)
    assert.equal((await state()).o.level, 2)
    assert.equal((await state()).scores[8], 3)
    await snap('cove')
    assert.equal((await state()).strokes, 0)
    assert.equal(await p.isVisible('#plan'), true)
    assert.equal(await text('toMark'), '267 yd')
    await click('menu')
    await p.selectOption('#level', '0')
    await click('resume')
    await click('swing')
    await delay(550)
    await click('swing')
    await assertPhase('shot')
    await p.keyboard.press('Enter')
    assert.equal((await state()).hole, 10)
    await click('fast')
    await click('menu')
    await click('newGame')
    await click('startGame')
    await p.waitForFunction(() => lab.state.phase === 'idle' && lab.state.hole === 1)
    assert.equal((await state()).strokes, 0)
    await p.close()
  }
  assert.deepEqual(errors, [])
  console.log('All browser tests passed.')
} finally {
  await browser.close()
}
