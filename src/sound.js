// Web Audio synthesis, shared by the live game and the offline film mix.
// Every source starts as either uniform noise or a decaying oscillator.
import { rng, clamp, hypot, max } from './course.js'
import { at } from './physics.js'
export class Sound {
  constructor(ctx, seed = 4745) {
    this.ctx = ctx
    this.r = rng(seed)
    const mix = ctx.createGain(),
      comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -19
    comp.ratio.value = 4
    comp.attack.value = 0.0015
    comp.release.value = 0.15
    this.out = mix
    mix.gain.value = 1.1
    mix.connect(comp)
    comp.connect(ctx.destination)
    const buf = ctx.createBuffer(1, ctx.sampleRate * 7, ctx.sampleRate)
    let data = buf.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = this.r() * 2 - 1
    this.white = buf
    this.voices = []
    this.nextBird = ctx.currentTime + 0.41
    this.nextWave = ctx.currentTime
    this.world = ctx.createGain()
    this.world.connect(mix)
    this.early = ctx.createGain()
    this.early.gain.value = 0.115
    // Sparse, lossy early returns from the wooded banks.
    for (let [time, cut, pan] of [
      [0.048, 3700, -0.69],
      [0.081, 1920, 0.85],
      [0.135, 940, -0.42],
    ]) {
      const delay = ctx.createDelay(0.3),
        filter = ctx.createBiquadFilter(),
        pos = ctx.createStereoPanner()
      delay.delayTime.value = time
      pos.pan.value = pan
      filter.type = 'lowpass'
      filter.frequency.value = cut
      this.early.connect(delay)
      delay.connect(filter)
      filter.connect(pos)
      pos.connect(mix)
    }
    this.effects = ctx.createGain()
    this.effects.connect(mix)
    this.effects.connect(this.early)
    this.bed()
  }
  set mute(value) {
    this.out.gain.setTargetAtTime(value ? 0 : 1.1, this.ctx.currentTime, 0.034)
  }
  cancel() {
    const now = this.ctx.currentTime
    this.effects.gain.setTargetAtTime(0, now, 0.024)
    this.effects = this.ctx.createGain()
    this.effects.connect(this.out)
    this.effects.connect(this.early)
    for (let v of this.voices)
      try {
        v.stop(now + 0.08)
      } catch {}
    this.voices = []
  }
  bed() {
    let c = this.ctx
    this.wind = c.createGain()
    this.wind.gain.value = 0.64
    this.wind.connect(this.world)
    for (let i = 0; i < 5; i++) {
      const noise = c.createBufferSource(),
        g = c.createGain(),
        f = c.createBiquadFilter(),
        pan = c.createStereoPanner()
      noise.buffer = this.white
      noise.loop = true
      noise.playbackRate.value = 0.55 + this.r() * 0.49
      f.type = 'bandpass'
      f.frequency.value = [158, 493, 1431, 3190, 230][i]
      f.Q.value = 0.635
      g.gain.value = [0.179, 0.062, 0.023, 0.009, 0.097][i]
      pan.pan.value = [-0.64, 0.53, 0.94, -0.89, 0.27][i]
      const lfo = c.createOscillator(),
        a = c.createGain()
      lfo.frequency.value = 0.08 + this.r() * 0.17
      a.gain.value = 0.5 * g.gain.value
      lfo.connect(a)
      a.connect(g.gain)
      lfo.start()
      noise.connect(f)
      f.connect(g)
      g.connect(pan)
      pan.connect(this.wind)
      noise.start(0, this.r() * 6)
    }
  }
  environment(speed, until, lake = 0.43) {
    let c = this.ctx,
      r = this.r
    this.wind.gain.setTargetAtTime(0.44 + speed * 0.067, c.currentTime, 0.45)
    while (this.nextBird < until) {
      let t = this.nextBird,
        p = r() * 1.8 - 0.9,
        b = 1940 + 1600 * r(),
        N = 2 + Math.floor(r() * 4)
      for (let i = 0; i < N; i++) {
        let v = b * (0.88 + 0.21 * r()),
          d = 0.082 + 0.19 * r(),
          g = 0.009 + r() * 0.014
        this.note(t, d, v * 0.76, v * (1.07 + r() * 0.37), g, p, 0.38, true)
        this.note(t + d * 0.54, d * 0.86, v * 1.17, v * 0.71, g * 0.53, p, 0.13, true)
        if (i === 0) this.note(t + 0.028, 0.126, v * 1.71, v * 2.03, g * 0.18, p, 0.51, true)
        t += d + 0.07 + r() * 0.15
      }
      this.nextBird += 3.45 + r() * 6.9
    }
    while (this.nextWave < until) {
      this.noise(
        this.nextWave,
        1.36 + r(),
        572 + r() * 843,
        326,
        0.061 * (lake + 0.14),
        -0.68 + 0.36 * r(),
        0.36,
        true,
      )
      this.nextWave += 0.73 + r() * 0.94
    }
  }
  voice(t, d, g, p, attack, bed) {
    let c = this.ctx,
      envelope = c.createGain(),
      pan = c.createStereoPanner()
    pan.pan.setValueAtTime(clamp(p, -1, 1), t)
    const a = envelope.gain
    a.setValueAtTime(0.00001, t)
    a.linearRampToValueAtTime(max(0.0001, g), t + d * attack)
    a.exponentialRampToValueAtTime(0.00001, t + d)
    envelope.connect(pan)
    pan.connect(bed ? this.world : this.effects)
    return envelope
  }
  note(t, d, a, b, g, p = 0, attack = 0.016, bed = false) {
    const n = this.ctx.createOscillator()
    n.frequency.setValueAtTime(a, t)
    n.frequency.exponentialRampToValueAtTime(max(b, 5), t + d * 0.79)
    n.connect(this.voice(t, d, g, p, attack, bed))
    n.start(t)
    n.stop(t + d + 0.02)
    if (!bed) this.voices.push(n)
  }
  noise(t, d, a, b, g, p = 0, attack = 0.06, bed = false) {
    const c = this.ctx,
      n = c.createBufferSource(),
      f = c.createBiquadFilter()
    n.buffer = this.white
    n.loop = true
    f.type = 'bandpass'
    f.Q.value = 0.4 + this.r() * 1.7
    f.frequency.setValueAtTime(a, t)
    f.frequency.exponentialRampToValueAtTime(b, t + 0.86 * d)
    n.connect(f)
    f.connect(this.voice(t, d, g, p, attack, bed))
    n.start(t, this.r() * 6.6)
    n.stop(t + d + 0.04)
    if (!bed) this.voices.push(n)
  }
  steps(surface, t = this.ctx.currentTime) {
    for (let i = 0; i < 2; i++) {
      let p = i ? -0.13 : -0.42,
        a = t + i * 0.359
      this.noise(a, 0.195, 237, 92, 0.157, p)
      this.noise(a + 0.016, 0.285, surface === 'Bunker' ? 3680 : 1760, 768, 0.073, p, 0.26)
      this.noise(a + 0.06, 0.32, 2440, 1010, 0.032, p, 0.28)
    }
  }
  shot(s, t = this.ctx.currentTime + 1.14, scale = 1, abridged = false) {
    let { surface, putt, quality, speed } = s.info
    const r = this.r,
      c = s.o.club,
      q = (0.49 + 0.51 * quality) * clamp(0.35 + speed * 0.018, 0.2, 1)
    let rate = scale > 1 ? 0.824 : 1,
      p = -0.09
    const onset = max(this.ctx.currentTime, t - 0.93 * scale)
    this.noise(onset, 0.64, 2910, 1090, 0.046, -0.39, 0.29)
    this.noise(
      max(this.ctx.currentTime, t - 0.245 * scale),
      0.37 * scale,
      530,
      3750,
      putt ? 0.021 : 0.434 * q,
      -0.18,
      0.58,
    )
    this.noise(
      max(this.ctx.currentTime, t - 0.097 * scale),
      0.239 * scale,
      2550,
      570,
      0.17 * q,
      p,
      0.37,
    )
    let fundamental = putt ? 978 : 1490 + c * 71 + 79 * r()
    for (let [freq, g, d] of [
      [219, 0.35, 0.103],
      [486, 0.25, 0.071],
      [fundamental, 0.16, 0.11],
      [fundamental * 1.67, 0.134, 0.092],
      [4612, 0.095, 0.075],
      [7318, 0.061, 0.068],
    ]) {
      let a = freq * rate * (0.953 + 0.092 * r())
      this.note(t + r() * 0.0019, d * scale, a, a * 0.84, g * q * (putt ? 0.63 : 1), p)
    }
    this.noise(t, 0.118 * scale, 4500, 584, 0.745 * q, p, 0.013)
    this.noise(t + 0.014, 0.19, 711, 173, 0.37 * q, p, 0.033)
    this.noise(t + 0.087, 0.35, 3244, 933, 0.074 * q, 0.49, 0.054)
    if (!putt) {
      this.noise(t + 0.12, 0.63, 2289, 419, 0.159 * q, -0.22, 0.21)
      if (surface === 'Bunker') this.noise(t, 0.54, 4743, 619, 0.75, p)
      let air = s.events[0]?.t || s.duration
      if (air > 1.3 && !abridged) {
        this.noise(t + 0.8 * scale, (air - 0.36) * scale, 1970, 714, 0.057, 0.26, 0.16)
        this.noise(t + 0.9 * scale, (air - 0.6) * scale, 527, 1025, 0.041, -0.48, 0.21)
      }
    }
    if (abridged) return
    for (let e of s.events) {
      let a = t + e.t * scale,
        l = clamp(e.amp / 16, 0.089, 1),
        pan = clamp(e.x * 0.042, -0.68, 0.68)
      switch (e.kind) {
        case 'bounce':
          this.noise(a, 0.165, 495, 89, 0.62 * l, pan)
          this.noise(a, 0.24, e.mat === 'Bunker' ? 2871 : 1584, 510, 0.264 * l, pan)
          this.note(a, 0.099, 171, 71, 0.132 * l, pan)
          break
        case 'water':
          this.noise(a, 0.59, 419, 183, 0.91, pan, 0.131)
          this.noise(a + 0.029, 1.34, 3699, 1639, 0.33, pan, 0.18)
          for (let i = 0; i < 58; i++) {
            let b = 140 + r() * 1607,
              dd = r() * 0.72
            this.note(a + dd, 0.12, b, b * 2.36, 0.041 * (1 - dd), pan - 0.35 + r() * 0.7, 0.05)
          }
          break
        case 'leaves':
          this.noise(a, 0.56, 3900, 711, 0.31, pan)
          break
        case 'wood':
          this.note(a, 0.19, 319, 129, 0.21, pan)
          this.noise(a, 0.23, 1353, 567, 0.53, pan)
          break
        case 'stick':
          for (let b of [1512, 3031, 4728]) this.note(a, 0.47, b, b * 0.991, 0.115, pan)
          this.noise(a, 0.089, 4561, 2610, 0.25, pan)
          break
        case 'cup':
          for (let [off, f, g] of [
            [0, 1024, 0.115],
            [0.073, 596, 0.236],
            [0.123, 1322, 0.118],
            [0.171, 456, 0.102],
            [0.226, 771, 0.053],
          ]) {
            this.note(a + off, 0.148, f, f * 0.891, g, pan, 0.022)
            this.note(a + off, 0.127, f * 1.93, f * 1.91, g * 0.61, pan, 0.011)
            this.noise(a + off, 0.107, 1768, 930, g * 1.68, pan)
          }
          break
      }
    }
    let roll = s.frames.find((f) => f.roll)
    if (roll && s.duration > roll.t + 0.28) {
      this.noise(t + roll.t * scale, (s.duration - roll.t) * scale, 1444, 552, 0.063, 0.045, 0.1)
      for (let elapsed = roll.t; elapsed < s.duration - 0.24; elapsed += 0.113 + r() * 0.076) {
        let f = at(s, elapsed)
        this.noise(
          t + elapsed * scale,
          0.19,
          854,
          363,
          0.036 * clamp(hypot(f.vx, f.vz) / 2),
          clamp(f.x * 0.1, -0.66, 0.66),
          0.22,
        )
      }
    }
  }
}
