import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
    '--disable-background-timer-throttling',
  ],
})
const page = await browser.newPage({
  viewport: { width: 1180, height: 820 },
  hasTouch: true,
  isMobile: true,
  offline: true,
})
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(-600))
})
const tap = (id) => page.tap('#' + id, { timeout: 8000 })
const shot = (name) =>
  process.argv.includes('--shots') && page.screenshot({ path: name + '.jpg', quality: 92 })
const url = (s) => new URL('./index.html?' + s, import.meta.url).href
const state = () => page.evaluate(() => lab.state)
const wait = (n) =>
  page.waitForFunction((n) => window.ready && lab.state.hole === n && lab.state.phase === 'idle', n)
try {
  await page.goto(url('round=back'))
  await page.waitForFunction(() => window.ready)
  await shot('open10')
  await tap('skip')
  await shot('teei')
  await page.setViewportSize({ width: 820, height: 1180 })
  await tap('roundCard')
  await shot('bki')
  await tap('frontCard')
  await tap('plates button:nth-child(3)')
  await tap('practice')
  await page.waitForFunction(() => document.body.dataset.phase === 'intro')
  await tap('skip')
  await tap('leaveRange')
  await page.waitForFunction(
    () =>
      document.body.dataset.phase === 'idle' &&
      document.querySelector('#holeName').innerText === 'Cove Bend',
  )
  await tap('menu')
  await shot('settingsi')
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.selectOption('#roundSelect', 'full')
  await page.waitForFunction(() => document.body.dataset.phase === 'intro')
  await tap('skip')
  assert.equal(await page.textContent('#holeName'), 'Pine Landing')
  await tap('menu')
  await page.selectOption('#roundSelect', 'back')
  await page.waitForFunction(() => document.body.dataset.phase === 'intro')
  await tap('skip')
  assert.equal(await page.textContent('#holeName'), 'Cove Bend')
  console.log(
    'PASS. Touch menu and scorecard, start on 10, practise 3, return to 10, switch to full and back.',
  )
  for (const round of ['back', 'front']) {
    const first = round === 'front' ? 1 : 10
    const last = first + 8
    await page.goto(url('test&round=' + round))
    await wait(first)
    await page.evaluate(() => lab.set({ level: 0 }))
    if (first === 10) {
      const start = (await state()).o.from
      await page.evaluate(() => {
        lab.playPower(0.28, lab.state.o.aim)
        lab.advance(40)
        lab.paint()
      })
      assert.equal((await state()).strokes, 2)
      assert.deepEqual((await state()).o.from, start)
      assert.ok(await page.isDisabled('#roundSelect'))
      await page.evaluate(() => lab.reset())
      console.log('PASS. Short tee shot on 10 found water and returned to tee lying two.')
    }
    for (let i = first; i <= last; i++) {
      await wait(i)
      if (i === 13) await shot('tee13i')
      for (let j = 0; j < 8; j++) {
        const s = await state()
        if (s.phase === 'finish') break
        await page.evaluate(() => {
          const { o } = lab.state
          const tip = lab.advice(o, false, o.goal)
          lab.playPower(tip.power * 0.996, tip.aim)
          lab.advance(40)
          lab.paint()
        })
      }
      assert.equal((await state()).phase, 'finish')
      if (i < last) await tap('proceed')
    }
    assert.equal((await state()).scores.filter(Boolean).length, 9)
    assert.equal(
      await page.textContent('#bookHeading'),
      (first === 10 ? 'Back' : 'Front') + ' nine complete',
    )
    if (first === 10) await shot('backdone')
    await tap('cardNew')
    await wait(first)
    assert.equal((await state()).scores.filter(Boolean).length, 0)
    console.log('PASS. Nine-hole mode', round, 'scoring and restart')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
