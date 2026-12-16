import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { nines, cardTotals, rounds } from './src/routing.js'
import { readFileSync, mkdirSync } from 'node:fs'
const js = await build({
  stdin: {
    contents: `import {holes} from './src/routing.js'
  import {plate} from './src/card.js'
  import {chooseHole,lie} from './src/course.js'
  document.querySelectorAll('canvas').forEach((c)=>{const i=Number(c.dataset.no);chooseHole(i);plate(c,holes[i-1],lie)})`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
})
const b = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await b.newPage({ viewport: { width: 1340, height: 841 }, deviceScaleFactor: 1.6 })
  const pine = readFileSync('src/template.html', 'utf8')
    .split('<symbol id="pine" viewBox="0 0 40 44">')[1]
    .split('</symbol>')[0]
  const folder = process.argv[2] || 'scorecards'
  mkdirSync(folder, { recursive: true })
  const documentHTML = nines
    .map((holes, i) => {
      const { regular: yardage, championship: backYardage, par: parTotal } = cardTotals(holes)
      const front = i === 0
      return `<article><style>
@page{size:1340px 841px;margin:0}
article{overflow:hidden;width:1340px;height:841px;background:#faf6e9;break-after:page}article:last-of-type{break-after:auto}

*{box-sizing:border-box}body{margin:0;background:#faf6e9;font:500 18px -apple-system,BlinkMacSystemFont,Arial;color:#113935;-webkit-font-smoothing:antialiased}
header{background:#0b332e;display:flex;align-items:center;padding:0 42px;height:128px;color:#fff9e5;gap:18px;border-bottom:3px solid #caa95e}
svg{color:#e6c07a;stroke:currentColor;fill:none;width:62px;height:68px}
h1{font:49px Georgia;letter-spacing:-1.8px;margin:0 0 4px}small{font:600 13px -apple-system,Arial;letter-spacing:2.7px;color:#e9ce93}
aside{margin-left:auto;font:36px Georgia;letter-spacing:-1px}
aside span{color:#e9ce93;font:600 13px -apple-system,Arial;text-transform:uppercase;letter-spacing:1.2px;margin:0 22px 0 9px}
aside span:last-child{margin-right:0}main{display:grid;grid-template-columns:repeat(9,1fr);gap:9px;margin:19px 38px 0}
section{text-align:center;min-width:0}
canvas{width:100%;height:302px;display:block;border-radius:45% 45% 7px 7px / 13% 13% 7px 7px}
i{font:italic 26px Georgia;display:block;line-height:36px;color:#8a5c2b}
h2{font:normal 19px Georgia;margin:0 0 13px;letter-spacing:-.63px;white-space:nowrap}
table{border-collapse:collapse;text-align:center;margin:21px 38px 0;width:1264px;table-layout:fixed;font-variant-numeric:tabular-nums}
td,th{border:1px solid #143e3529;height:42px;font-size:18px;font-weight:550}
tr:first-child{background:#153f34;color:#fdf9eb}tr:first-child th{color:#f3d698}tr:first-child td{border-color:#f9f4dc3a}
th,td:last-child{width:148px;letter-spacing:1.1px;font-size:13px;font-weight:700;text-transform:uppercase}
td:last-child{font-size:17px;letter-spacing:.5px;background:#9b813b20}tr:nth-child(2){background:#ebe5d1}tr:nth-child(3){background:#f3e1b7}tr:last-child{background:#fffdf5}
footer{margin:18px 38px 0;font-size:14px;display:flex;align-items:center;gap:26px;color:#335646}
footer b{margin-left:auto;font-weight:600;letter-spacing:.5px}
footer span{display:flex;align-items:center;gap:8px}em{width:19px;height:12px;border-radius:3px;display:inline-block}
</style><header><svg viewBox="0 0 40 44">${pine}</svg><div><h1>Stillwater Golf Club</h1><small>${front ? 'FRONT' : 'BACK'} NINE &nbsp; / &nbsp; THE LAKE COURSE</small></div><aside>${yardage.toLocaleString('en-US')}<span>Regular</span>${backYardage.toLocaleString('en-US')}<span>Championship</span>${parTotal}<span>Par</span></aside></header>
<main>${holes.map((h) => '<section><i>' + String(h.no).padStart(2, '0') + '</i><h2>' + h.name + '</h2><canvas data-no="' + h.no + '" width="264" height="604"></canvas></section>').join('')}</main>
<table>${['Hole', 'Regular', 'Championship', 'Par', 'Score'].map((item, i) => '<tr><th>' + item + '</th>' + holes.map((h) => '<td>' + [h.no, h.yards, h.championship, h.par, ''][i] + '</td>').join('') + '<td>' + [front ? 'OUT' : 'IN', yardage.toLocaleString('en-US'), backYardage.toLocaleString('en-US'), parTotal, ''][i] + '</td></tr>').join('')}</table>
<footer>${[
        ['#19616b', 'Lake'],
        ['#91bc6e', 'Fairway'],
        ['#bfdc85', 'Green'],
        ['#f3ddaa', 'Sand'],
        ['#24573e', 'Trees'],
      ]
        .map(([c, t]) => '<span><em style="background:' + c + '"></em>' + t + '</span>')
        .join(
          '',
        )}<b>${front ? 'White regular tees &nbsp; · &nbsp; Gold championship tees &nbsp; · &nbsp; Red pin' : rounds.full.name + ' &nbsp; · &nbsp; Par ' + rounds.full.par + ' &nbsp; · &nbsp; ' + rounds.full.regular.toLocaleString('en-US') + ' regular &nbsp; · &nbsp; ' + rounds.full.championship.toLocaleString('en-US') + ' championship'}</b></footer></article>`
    })
    .join('')
  await page.setContent(
    '<!doctype html><meta charset="utf-8"><title>Stillwater Golf Club • Lake Course</title>' +
      documentHTML,
  )
  await page.addScriptTag({ content: js.outputFiles[0].text })
  for (let i = 0; i < 2; i++)
    await page
      .locator('article')
      .nth(i)
      .screenshot({
        path: folder + '/Stillwater-' + (i === 0 ? 'Front' : 'Back') + '-Nine.jpg',
        quality: 98,
      })
  await page.pdf({
    path: folder + '/Stillwater-Scorecard.pdf',
    preferCSSPageSize: true,
    printBackground: true,
  })
} finally {
  await b.close()
}
