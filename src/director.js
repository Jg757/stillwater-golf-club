// Reproducible broadcast cut. Only camera cues, edit times and player inputs
// are authored here. All ball positions come from the game's fixed step solver.
import { frame, trajectory } from './camera.js'
import { demoRound } from './caddie.js'
import { stock, at } from './physics.js'
import { Sound } from './sound.js'
import { PIN, YARD, abs, smooth, cos, sin, hypot } from './course.js'
import { renderer, resize, V } from './render.js'
export function broadcast() {
  const [iron, putt] = demoRound({ ...stock, power: 0.91, aim: -0.014 })
  if (putt?.end !== 'cup')
    throw Error('Showcase inputs no longer complete the round. Rehearse the new result.')
  const duration = 36
  resize(2, 1)
  let screen = document.createElement('canvas'),
    line = document.createElement('canvas')
  screen.width = line.width = 1920
  screen.height = line.height = 1080
  const c = screen.getContext('2d', { alpha: false }),
    l = line.getContext('2d')
  const W = 1920,
    H = 1080,
    gold = '#f8da9c',
    white = '#fffdf1'
  let clock = 0
  const label = (
    s,
    x,
    y,
    px,
    color = white,
    weight = 520,
    font = '-apple-system,Arial',
    tracking = 0,
  ) => {
    c.fillStyle = color
    c.font = weight + ' ' + px + 'px ' + font
    c.letterSpacing = tracking + 'px'
    c.fillText(s, x, y)
    c.letterSpacing = '0px'
  }
  function box(x, y, w, h, rad, color) {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x, y, w, h, rad)
    c.fill()
  }
  function shade(height = 300) {
    let g = c.createLinearGradient(0, H - height, 0, H)
    g.addColorStop(0, 'rgba(2,19,18,0)')
    g.addColorStop(1, 'rgba(2,19,18,.68)')
    c.fillStyle = g
    c.fillRect(0, H - height, W, height)
  }
  function title(name, cap, sub, alpha) {
    c.save()
    c.globalAlpha = alpha
    shade(487)
    c.translate(113, 892 + 18 * (1 - alpha))
    label(cap, 3, -112, 18, gold, 580, 'Arial', 4.3)
    label(name, 0, 0, 99, white, 400, 'Georgia', -2.6)
    box(4, 51, 48, 2, 1, gold)
    label(sub, 77, 58, 19, white, 550, 'Arial', 2.75)
    c.restore()
  }
  function bug(stroke, club, dist, alpha) {
    c.save()
    c.globalAlpha = alpha
    box(75, 65, 414, 74, 9, 'rgba(7,29,27,.88)')
    box(75, 65, 6, 74, 3, gold)
    label('Stillwater', 103, 113, 34, white, 400, 'Georgia', -0.6)
    box(267, 83, 1, 39, 0, '#ffffff3e')
    label('03', 291, 113, 29, gold, 580)
    label('PAR 3', 350, 109, 17, white, 590, 'Arial', 1.65)
    label(stroke === 3 ? '−1' : 'E', stroke === 3 ? 430 : 438, 111, 23, white, 500)
    if (stroke !== 3) {
      box(88, 139, 374, 46, [0, 0, 7, 7], 'rgba(13,44,37,.89)')
      label(stroke === 1 ? '1ST' : '2ND', 106, 169, 16, gold, 610, 'Arial', 1.5)
      label(club, 191, 169, 16, white, 570, 'Arial', 1.8)
      label(dist, 351, 169, 16, white, 570, 'Arial', 1.52)
    }
    c.restore()
  }
  function edit(t) {
    let o = iron.o,
      sim = null,
      k = 0,
      mode = 'tour',
      custom = null,
      replay = false
    const shot = (eye, target, fov, dof = 0.38, golfer = false, focus = null) => ({
      eye,
      target,
      fov,
      dof,
      golfer,
      focus,
    })
    if (t < 4.8) {
      const u = t / 4.8
      custom = shot(V(-45 + 22 * u, 32 - 11 * u, -80 - 28 * u), V(-2 + u, 2.85, -142 - 3 * u), 39.4)
    } else if (t < 8) {
      let a = -0.89 + (t - 4.8) * 0.12
      custom = shot(
        V(8.7 * sin(a), 3.62 + 0.106 * (t - 4.8), PIN + 8.7 * cos(a)),
        V(-0.32, 3.81, PIN),
        22.8,
        3.18,
      )
    } else if (t < 19.3) {
      k = t - 10.25
      sim = iron
      mode = 'play'
    } else if (t < 24.2) {
      let u = (t - 19.3) / 4.9
      sim = iron
      k = (t - 22.2) / 2.94
      mode = 'play'
      replay = true
      custom = shot(
        V(4.12 + u * 0.43, 17.31 + u * 0.22, 2.04 - u * 1.33),
        V(-0.6, 17.402, -0.01),
        30.5,
        3.25,
        true,
        V(-0.6, 17.14, 0.02),
      )
    } else if (t < 31.2) {
      sim = putt
      k = t - 26.18
      mode = 'play'
      o = putt.o
      if (k > 0.699) {
        const a = o.aim,
          ball = at(putt, k),
          d = hypot(ball.x, ball.z - PIN)
        let eye = V(1.25 * cos(a) + 0.34 * sin(a), 2.83, PIN + 1.25 * sin(a) - 0.34 * cos(a))
        let target = V(ball.x, ball.y + 0.035, ball.z)
        custom = shot(eye, target, 23 + 9 * smooth(0.05, 1.62, d), 1.57, false, target)
      }
    } else {
      let u = (t - 31.2) / 4.8
      custom = shot(V(-6 - 15 * u, 7.4 + 9.8 * u, -120 + 21 * u), V(0, 3.7, -148), 32, 0.7)
    }
    clock = t
    // Integrate the shutter across fresh renders around impact. This samples
    // actual hand, shaft and ball transforms along the shared swing timeline.
    let passes = sim === iron && abs(k) < 0.2 ? 5 : sim && k > 0 && k < sim.duration ? 2 : 1
    for (let i = 0; i < passes; i++) {
      let dt = ((i + 0.5) / passes - 0.5) / 60
      frame({ o, t: k + dt / (replay ? 2.94 : 1), sim, custom, clock: clock + dt, mode, replay })
      c.globalAlpha = 1 / (i + 1)
      c.drawImage(renderer.domElement, 0, 0, W, H)
    }
    c.globalAlpha = 1
    if (t < 4.8) {
      title(
        'The Narrows',
        'STILLWATER GOLF CLUB',
        'HOLE 03     /     PAR 3     /     165 YARDS',
        smooth(0.13, 0.95, t) * smooth(4.68, 4.02, t),
      )
    } else if (t >= 8 && t < 19.3) {
      trajectory(l, iron, k, null, { tracer: true })
      c.drawImage(line, 0, 0)
      bug(1, '8 IRON', '165 YD', smooth(8, 8.39, t) * smooth(19.22, 18.76, t))
      if (k > 1.05 && k < 5.1) {
        c.save()
        c.globalAlpha = smooth(1.05, 1.46, k) * smooth(5.1, 4.7, k)
        shade(212)
        let p = at(iron, k)
        let nums = [
          ['DISTANCE', Math.round(hypot(p.x, p.z) / YARD) + ' yd'],
          ['BALL SPEED', Math.round(iron.info.speed / 0.44704) + ' mph'],
          ['APEX', Math.round(iron.apex / 0.3048) + ' ft'],
        ]
        nums.forEach(([s, v], j) => {
          label(s, 91 + 214 * j, 942, 16, gold, 560, 'Arial', 2.45)
          label(v, 90 + 214 * j, 993, 41)
        })
        c.restore()
      }
    } else if (t >= 19.3 && t < 24.2) {
      c.save()
      c.globalAlpha = smooth(19.32, 19.62, t) * smooth(24.18, 23.86, t)
      box(78, 68, 242, 52, 8, 'rgba(8,31,28,.8)')
      box(98, 83, 4, 22, 1, gold)
      box(106, 83, 4, 22, 1, gold)
      label('SLOW MOTION', 127, 101, 18, white, 590, 'Arial', 2.27)
      c.restore()
    } else if (t >= 24.2 && t < 31.2) {
      bug(
        2,
        'PUTTER',
        Math.round(iron.remain / 0.3048) + ' FT',
        smooth(24.2, 24.68, t) * smooth(31.09, 30.71, t),
      )
    } else if (t >= 31.2)
      title(
        'Birdie',
        'STILLWATER GOLF CLUB',
        'HOLE 03     /     2 STROKES     /     −1',
        smooth(31.2, 31.94, t) * smooth(35.86, 35.34, t),
      )
    let fade = smooth(0, 0.64, t) * smooth(36, 35.36, t)
    if (fade < 1) {
      c.fillStyle = 'rgba(3,15,14,' + (1 - fade) + ')'
      c.fillRect(0, 0, W, H)
    }
    return screen
  }
  async function soundtrack() {
    let rate = 48000,
      ctx = new OfflineAudioContext(2, duration * rate, rate)
    const sound = new Sound(ctx, 1193)
    sound.environment(4, duration, 0.74)
    sound.steps('Tee', 7.87)
    sound.shot(iron, 10.25)
    sound.shot(iron, 22.2, 2.94, true)
    sound.steps('Green', 24.3)
    sound.shot(putt, 26.18)
    sound.out.gain.setValueAtTime(0, 0)
    sound.out.gain.linearRampToValueAtTime(0.85, 0.53)
    sound.out.gain.setValueAtTime(0.85, 34.7)
    sound.out.gain.linearRampToValueAtTime(0, duration)
    const audio = await ctx.startRendering(),
      buffer = new Float32Array(rate * duration * 2)
    for (let i = 0; i < 2; i++) {
      let a = audio.getChannelData(i)
      for (let j = 0; j < a.length; j++) buffer[j * 2 + i] = a[j]
    }
    return new Uint8Array(buffer.buffer)
  }
  return { edit, soundtrack, duration }
}
