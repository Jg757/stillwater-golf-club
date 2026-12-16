import { holes, nines, rounds, tees } from './routing.js'
import { plate } from './card.js'
import { sampleHole, teeSet } from './course.js'

const $ = (s) => document.getElementById(s)
const text = (id, s) => ($(id).textContent = s)
export const number = (n) => String(n).padStart(2, '0')
export const signed = (n) => (n === 0 ? 'E' : (n > 0 ? '+' : '−') + Math.abs(n))
export function totals(scores) {
  let count = 0,
    strokes = 0,
    par = 0
  for (const [i, score] of scores.entries()) {
    if (!score) continue
    count++
    strokes += score
    par += holes[i].par
  }
  return { count, strokes, delta: strokes - par, over: signed(strokes - par) }
}
export function result(strokes, par) {
  return strokes === 1
    ? 'Hole in one'
    : {
        '-3': 'Albatross',
        '-2': 'Eagle',
        '-1': 'Birdie',
        0: 'Par',
        1: 'Bogey',
        2: 'Double bogey',
        3: 'Triple bogey',
      }[strokes - par] || 'Holed out'
}
let selected = 1,
  active,
  practice,
  actions
function select(no) {
  selected = no
  const h = holes[no - 1]
  const item = $('plates').children[(no - 1) % 9]
  for (const b of $('plates').children) b.setAttribute('aria-pressed', String(b === item))
  text('choiceName', number(no) + ' · ' + h.name)
  text('choiceNote', h.note)
  const play = $('practice')
  play.hidden = practice && active === no
  text('practice', 'Practice No. ' + no)
  if (
    item.getBoundingClientRect().right > $('scrollMap').getBoundingClientRect().right ||
    item.getBoundingClientRect().left < $('scrollMap').getBoundingClientRect().left
  )
    item.scrollIntoView({ block: 'nearest', inline: 'center' })
}
const pages = []
function maps(index) {
  if (pages[index]) return pages[index]
  pages[index] = nines[index].map((h) => {
    const b = document.createElement('button')
    b.title = h.note
    b.innerHTML =
      '<em>' +
      number(h.no) +
      '</em><span>' +
      h.name +
      '</span><canvas width="264" height="604"></canvas>'
    b.onclick = () => select(h.no)
    sampleHole(h.no, (point) => plate(b.lastChild, h, point))
    return b
  })
  return pages[index]
}
function makeBook() {
  $('closeCard').onclick = () => $('book').close()
  $('backToRound').onclick = () => {
    $('book').close()
    if (practice) actions.resume()
  }
  $('practice').onclick = () => {
    $('book').close()
    actions.play(selected)
  }
  $('book').onclick = (e) => {
    if (e.target !== $('book')) return
    const rect = $('book').getBoundingClientRect()
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      $('book').close()
  }
}
export function showBook(no, scores, onRange, callbacks, round) {
  active = no
  practice = onRange
  actions = callbacks
  if (!$('plates').children.length) makeBook()
  const { count, strokes, over } = totals(scores)
  const complete = count === round.count
  text(
    'runningScore',
    count
      ? strokes + ' strokes  ·  ' + over + ' through ' + count
      : round[teeSet].toLocaleString('en-US') + ' yards  ·  Par ' + round.par,
  )
  $('cardNew').hidden = practice || !complete
  $('backToRound').hidden = !practice && complete
  text(
    'bookHeading',
    complete ? round.name + ' complete' : round === rounds.full ? 'Lake Course' : round.name,
  )
  text('backToRound', practice ? 'Return to round' : 'Back to course')
  text('bookTee', tees[teeSet].name + ' tees')
  function spread(index) {
    const nine = nines[index],
      side = index === 0 ? rounds.front : rounds.back
    const sub = nine.reduce((n, h) => n + (scores[h.no - 1] || 0), 0)
    const row = (title, value, sum, full) =>
      '<tr><th scope="row">' +
      title +
      '</th>' +
      nine
        .map(
          (h) =>
            '<td' + (no === h.no ? ' class="current"' : '') + '>' + (value(h) || '—') + '</td>',
        )
        .join('') +
      '<td>' +
      sum +
      '</td>' +
      (round === rounds.full ? '<td>' + full + '</td>' : '') +
      '</tr>'
    $('frontCard').setAttribute('aria-pressed', String(!index))
    $('backCard').setAttribute('aria-pressed', String(!!index))
    text(
      'nineStats',
      !count && side === round
        ? 'Holes ' + side.first + '–' + side.last
        : side[teeSet].toLocaleString('en-US') + ' yd  ·  Par ' + side.par,
    )
    $('plates').replaceChildren(...maps(index))
    $('totals').setAttribute('aria-label', side.name + ' scores')
    $('totals').innerHTML =
      row('Hole', (h) => h.no, index ? 'In' : 'Out', 'Total') +
      row(
        'Regular',
        (h) => h.yards,
        side.regular.toLocaleString('en-US'),
        round.regular.toLocaleString('en-US'),
      ) +
      row(
        'Championship',
        (h) => h.championship,
        side.championship.toLocaleString('en-US'),
        round.championship.toLocaleString('en-US'),
      ) +
      row('Par', (h) => h.par, side.par, round.par) +
      row('Score', (h) => scores[h.no - 1], sub || '—', strokes || '—')
    $('totals').rows[teeSet === 'regular' ? 1 : 2].classList.add('chosenTee')
    $('scrollMap').scrollLeft = 0
    select(no >= side.first && no <= side.last ? no : side.first)
  }
  $('frontCard').onclick = () => spread(0)
  $('backCard').onclick = () => spread(1)
  $('book').showModal()
  spread(no > 9 ? 1 : 0)
}
