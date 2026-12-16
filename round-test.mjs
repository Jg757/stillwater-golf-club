import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { holes } from './src/routing.js'
import { totals } from './src/score.js'
const champ = process.argv.includes('--championship')
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-gpu',
    '--disable-background-timer-throttling',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
  ],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.stack)
  console.error(e.stack)
})
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text())
    console.error(m.text().slice(0, 400))
  }
})
page.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push(r.url())
})
const click = async (id) => page.locator('#' + id).click({ timeout: 40000 })
const state = () => page.evaluate(() => lab.state)
const waitHole = async (n) =>
  page.waitForFunction(
    (no) => window.ready && lab.state.hole === no && lab.state.phase === 'idle',
    n,
    { timeout: 45000 },
  )
const snap = async (name) => {
  if (!process.argv.includes('--shots')) return
  await page.evaluate(() => lab.paint())
  await page.screenshot({ path: (champ ? 'gold-' : '') + name + '.jpg', quality: 94 })
}
async function playShot(rel = 0.996) {
  return page.evaluate((f) => {
    const s = lab.state
    const { power, aim } = lab.advice(s.o, false, s.o.goal)
    lab.playPower(power * f, aim)
    const a = lab.state.sim
    lab.advance(a.duration + 4)
    lab.paint()
    return s.o.club + ' ' + a.end + ' ' + Math.round(a.remain / 0.9144)
  }, rel)
}
const start = Date.now()
try {
  await page.goto(new URL('./index.html?test', import.meta.url).href)
  await waitHole(1)
  if (champ) await page.selectOption('#teeQuick', 'championship')
  await page.evaluate(() => lab.set({ level: 0 }))
  const card = []
  for (const h of holes) {
    const n = h.no
    await waitHole(n)
    const s = await state()
    assert.equal(s.teeSet, champ ? 'championship' : 'regular')
    assert.equal(
      s.o.club,
      champ && n === 3 ? 2 : champ && n === 7 ? 12 : champ ? (h.backClub ?? h.club) : h.club,
    )
    assert.ok(Math.abs(s.o.from.z / 0.9144 - (champ ? h.championship - h.yards : 0)) < 1e-6)
    assert.ok(Math.abs(s.wind - ((68 - h.heading + 360) % 360)) < 1e-8)
    assert.equal(await page.locator('#marker').isVisible(), true)
    assert.equal(s.strokes, 0)
    await page.keyboard.press('Enter')
    assert.equal((await state()).phase, 'idle')
    assert.equal((await state()).hole, n)
    assert.equal(await page.isVisible('#plan'), true)
    assert.equal(await page.textContent('#holeName'), h.name)
    assert.equal(
      await page.textContent('#toMark'),
      Math.round(Math.hypot(s.post.x - s.o.from.x, s.post.z - s.o.from.z) / 0.9144) + ' yd',
    )
    assert.deepEqual(s.scores.filter(Boolean), card)
    console.log(
      n,
      h.name,
      Math.round((Date.now() - start) / 100) / 10 + 's',
      await page.evaluate(() => lab.renderer.info.memory.geometries),
    )
    await snap('tee' + n)
    if (n === 14) {
      assert.equal(s.route, 'Left lane')
      await click('routeB')
      assert.equal((await state()).route, 'Right lane')
      if (!champ) await click('routeA')
    }
    if (n === 15) {
      assert.equal(s.route, 'High shelf')
      await click('routeB')
      assert.equal((await state()).o.club, 10)
      await click('routeA')
      assert.equal((await state()).o.club, 12)
    }
    if (n === 5) {
      await click('routeB')
      assert.equal((await state()).o.club, 10)
      await click('routeA')
      assert.equal((await state()).o.club, 11)
    }
    let log = []
    for (let i = 0; i < 8; i++) {
      const a = await state()
      if (a.phase === 'finish') break
      if (i === 1) {
        if (n === 9) {
          assert.equal(a.route, 'Go for green')
          await click('routeA')
          assert.equal((await state()).route, 'Lay up')
          await snap('safe9')
          await click('routeB')
          await snap('go9')
          assert.equal((await state()).route, 'Go for green')
        }
        if (n === 1 || n === 4 || n === 5) await snap('approach' + n)
      }
      log.push(await playShot())
    }
    const done = await state()
    console.log(log.join(' / '), done.strokes)
    assert.equal(done.phase, 'finish')
    assert.ok(log.length <= h.par + 1)
    if (n === 9) assert.match(log[1], /^11 (rest [0-9]$|cup)/)
    card.push(done.strokes)
    assert.deepEqual(done.scores.filter(Boolean), card)
    if (n === 1) {
      await snap('complete1')
      await click('watch')
      await page.keyboard.press('Enter')
      assert.equal((await state()).phase, 'replay')
      await page.evaluate(() => lab.advance(60))
      assert.equal((await state()).phase, 'finish')
      assert.equal((await state()).scores[0], card[0])
    }
    if (n < holes.length) {
      assert.equal(await page.getAttribute('#proceed', 'aria-keyshortcuts'), 'Enter')
      if (n === 9 || n % 2 === 1) {
        await page.keyboard.down('Enter')
        await page.keyboard.down('Enter')
        await page.keyboard.up('Enter')
      } else if (n === 10) await page.keyboard.press('NumpadEnter')
      else await click('proceed')
    }
  }
  await page.waitForSelector('#book[open]')
  await snap('all18')
  assert.equal(await page.textContent('#bookHeading'), '18 holes complete')
  assert.equal(
    await page.textContent('#totals tr:last-child td:nth-last-child(2)'),
    String(card.slice(9).reduce((n, s) => n + s, 0)),
  )
  await click('frontCard')
  assert.equal(
    await page.textContent('#totals tr:last-child td:nth-last-child(2)'),
    String(card.slice(0, 9).reduce((n, s) => n + s, 0)),
  )
  await click('backCard')
  assert.equal(
    await page.locator('#totals tr:last-child td:last-child').textContent(),
    String(totals(card).strokes),
  )
  assert.ok(await page.isVisible('#cardNew'))
  if (champ) {
    await click('closeCard')
    assert.equal(await page.textContent('#proceed'), 'New game')
    await page.keyboard.press('Enter')
    assert.deepEqual((await state()).scores, card)
    await click('proceed')
  } else await click('cardNew')
  await waitHole(1)
  async function assertFresh() {
    const s = await state()
    assert.ok(s.scores.every((c) => c === null))
    assert.equal(s.strokes, 0)
    assert.equal(s.practice, false)
    assert.equal(s.sim, null)
    assert.equal(s.o.level, 0)
    assert.equal(s.teeSet, champ ? 'championship' : 'regular')
    assert.equal(await page.isVisible('#replay'), false)
    assert.equal(await page.isVisible('#leaveRange'), false)
    assert.equal(await page.isEnabled('#teeSelect'), true)
    assert.equal(await page.isVisible('#settings'), false)
    assert.equal(await page.isVisible('#book'), false)
  }
  await assertFresh()
  await playShot()
  await click('stickNear')
  const before = await state()
  await click('roundCard')
  assert.equal(await page.isVisible('#cardNew'), false)
  await click('plates button:nth-child(9)')
  await click('practice')
  await waitHole(9)
  assert.ok((await state()).practice)
  await page.selectOption('#teeQuick', champ ? 'regular' : 'championship')
  assert.equal((await state()).teeSet, champ ? 'regular' : 'championship')
  await playShot()
  assert.equal((await state()).route, 'Go for green')
  await click('routeA')
  assert.equal((await state()).route, 'Lay up')
  await playShot()
  const third = await state()
  assert.equal(third.strokes, 2)
  assert.ok(third.o.from.x > 34 && third.o.from.z < -360)
  await snap('wedge9')
  await click('leaveRange')
  await waitHole(1)
  const after = await state()
  assert.deepEqual(before.o, after.o)
  assert.equal(before.teeSet, after.teeSet)
  assert.equal(before.strokes, after.strokes)
  assert.deepEqual(before.scores, after.scores)
  for (let i = 0; i < 8 && (await state()).phase !== 'finish'; i++) await playShot()
  assert.equal((await state()).phase, 'finish')
  await click('proceed')
  await waitHole(2)
  await playShot()
  const partial = await state()
  assert.ok(partial.strokes && partial.scores[0])
  await click('menu')
  await click('newGame')
  await snap('new-game')
  await click('cancelGame')
  await click('resume')
  const kept = await state()
  assert.deepEqual(kept.scores, partial.scores)
  assert.equal(kept.strokes, partial.strokes)
  assert.deepEqual(kept.o, partial.o)
  if (champ) {
    await click('roundCard')
    await click('plates button:nth-child(3)')
    await click('practice')
    await waitHole(3)
    assert.ok((await state()).practice)
  }
  await click('menu')
  await click('newGame')
  await click('startGame')
  await waitHole(1)
  await assertFresh()
  assert.deepEqual(errors, [])
  console.log(
    'PASS. Eighteen holes, both ninth-hole routes, new round, replay, practice and restored shot in ' +
      ((Date.now() - start) / 1000).toFixed(1) +
      ' s',
  )
} finally {
  await browser.close()
}
