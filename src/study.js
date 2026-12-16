// Matched views of the same swing followed by two short-game examples.
// Capture is deterministic and uses the playable model, camera and physics.
import { V, renderer, resize } from './render.js'
import { stock, simulate } from './physics.js'
import { frame } from './camera.js'
import { loc, bearing, cos, sin, height, smooth, abs } from './course.js'
import { demoRound, advice } from './caddie.js'
import { Sound } from './sound.js'

export function study() {
  resize(2, 1)
  const [iron, putt] = demoRound({ ...stock, power: 0.91, aim: -0.014 })
  const from = loc(3, -134)
  const o = { ...stock, club: 8, from, aim: bearing(from) }
  const chip = simulate({ ...o, ...advice(o, true) })
  const scenes = [
    [0, 1.72, 1, iron, '8 IRON', 'Player view', [0.67, 1.31, 4.17, -0.21, 1.124, 0, 35.8]],
    [3, 6.56, 3, iron, '8 IRON', 'Face-on', [4.58, 1.08, 0.06, -0.64, 1.102, 0, 30.1]],
    [9, 11.48, 2, iron, '8 IRON', 'Down the line', [-0.48, 1.24, 4.84, -0.6, 1.14, 0, 31.6]],
    [13, 14.48, 1, chip, 'CHIP', 'Fairway', [2.78, 1.25, 3.36, -0.43, 0.943, -0.06, 28.5]],
    [15.5, 16.9, 1, putt, 'PUTTER', 'Green', [3.05, 1.12, 2.31, -0.35, 0.84, -0.26, 28.5]],
  ]
  const screen = document.createElement('canvas')
  screen.width = 1920
  screen.height = 1080
  const c = screen.getContext('2d', { alpha: false })
  const duration = 18
  function edit(time) {
    const [, hit, scale, s, club, angle, cue] = scenes.findLast((row) => time >= row[0])
    const a = s.o.aim,
      p = s.o.from
    const local = (x, y, z) =>
      V(p.x + x * cos(a) - z * sin(a), height(p.x, p.z) + y, p.z + z * cos(a) + x * sin(a))
    const [x, y, z, tx, ty, tz, fov] = cue
    const cam = { eye: local(x, y, z), target: local(tx, ty, tz), fov, dof: 1.56, golfer: true }
    const t = (time - hit) / scale
    const n = abs(t) < 0.099 && s === iron ? 7 : abs(t) < 0.24 ? 3 : 1
    for (let j = 0; j < n; j++) {
      const dt = ((j + 0.5) / n - 0.5) / 145
      frame({ o: s.o, sim: s, t: t + dt / scale, custom: cam, clock: time + dt })
      c.globalAlpha = 1 / (j + 1)
      c.drawImage(renderer.domElement, 0, 0, 1920, 1080)
    }
    c.globalAlpha = 1
    c.save()
    c.translate(64, 60)
    c.fillStyle = 'rgba(10,34,31,.89)'
    c.beginPath()
    c.roundRect(0, 0, 306, 100, 10)
    c.fill()
    c.fillStyle = '#f7d699'
    c.fillRect(0, 17, 4, 66)
    c.font = 'bold 16px Arial'
    c.letterSpacing = '2.6px'
    c.fillText(
      club + '   /   ' + (scale === 1 ? 'REAL TIME' : scale === 2 ? '½ SPEED' : '⅓ SPEED'),
      24,
      34,
    )
    c.font = '31px Georgia'
    c.letterSpacing = '0px'
    c.fillStyle = '#fffff6'
    c.fillText(angle, 24, 76)
    c.restore()
    const fade = smooth(0, 0.32, time) * smooth(duration, duration - 0.35, time)
    if (fade < 1) {
      c.fillStyle = 'rgba(4,23,21,' + (1 - fade) + ')'
      c.fillRect(0, 0, 1920, 1080)
    }
    return screen
  }
  async function soundtrack() {
    const ctx = new OfflineAudioContext(2, 48000 * duration, 48000)
    const sound = new Sound(ctx, 324)
    sound.environment(4, duration, 0.67)
    for (let [, hit, scale, sim] of scenes) sound.shot(sim, hit, scale, true)
    sound.out.gain.setValueAtTime(0, 0)
    sound.out.gain.linearRampToValueAtTime(0.83, 0.32)
    sound.out.gain.setValueAtTime(0.83, duration - 0.48)
    sound.out.gain.linearRampToValueAtTime(0, duration)
    const wave = await ctx.startRendering()
    const samples = new Float32Array(wave.length * 2)
    for (let j = 0; j < 2; j++) {
      const track = wave.getChannelData(j)
      for (let i = 0; i < track.length; i++) samples[i * 2 + j] = track[i]
    }
    return new Uint8Array(samples.buffer)
  }
  return { edit, soundtrack, duration }
}
