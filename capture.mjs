// Capture the running standalone build with GPU rendering and browser WebCodecs.
// Usage after npm ci and npm run build
// node capture.mjs [output.mp4] [--study]   (Chrome, FFmpeg and ffprobe on PATH)
import { chromium } from 'playwright-core'
import { appendFileSync, rmSync, mkdtempSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
const review = process.argv.includes('--study')
const output = resolve(
  process.argv.slice(2).find((arg) => arg !== '--study') ||
    (review ? 'Swing-study.mp4' : 'Stillwater.mp4'),
)
const stage = mkdtempSync(join(tmpdir(), 'stillwater-'))
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-gpu',
    '--disable-background-timer-throttling',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
  ],
})
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
page.on('console', (e) => console.log(e.text()))
page.on('pageerror', (e) => console.log(e))
await page.exposeFunction('saveData', (filename, data) => {
  if (!['footage.h264', 'sound.f32'].includes(filename)) throw Error('Unexpected capture file')
  appendFileSync(join(stage, filename), Buffer.from(data, 'base64'))
})
try {
  const source = new URL('./index.html?film', import.meta.url).href
  await page.goto(source)
  await page.waitForFunction(() => window.ready)
  await page.evaluate(async (review) => {
    const b = review ? lab.study() : lab.broadcast(),
      fps = review ? 60 : 30
    async function write(filename, bytes) {
      for (let base = 0; base < bytes.length; base += 384000) {
        let data = bytes.subarray(base, base + 384000),
          s = ''
        for (let i = 0; i < data.length; i += 12000)
          s += String.fromCharCode(...data.subarray(i, i + 12000))
        await window.saveData(filename, btoa(s))
      }
    }
    await write('sound.f32', await b.soundtrack())
    let fail = null,
      bytes = [],
      size = 0,
      count = 0
    const encoder = new VideoEncoder({
      output(chunk) {
        count++
        let a = new Uint8Array(chunk.byteLength)
        chunk.copyTo(a)
        bytes.push(a)
        size += a.length
      },
      error(e) {
        fail = e
      },
    })
    encoder.configure({
      codec: 'avc1.64002a',
      width: 1920,
      height: 1080,
      framerate: fps,
      bitrate: review ? 32000000 : 26000000,
      latencyMode: 'realtime',
      avc: { format: 'annexb' },
    })
    for (let i = 0; i < b.duration * fps; i++) {
      let screen = b.edit(i / fps),
        picture = new VideoFrame(screen, {
          timestamp: Math.round((i / fps) * 1e6),
          duration: Math.round(1e6 / fps),
        })
      encoder.encode(picture, { keyFrame: i % 60 === 0 })
      picture.close()
      if (fail) throw fail
      if (i % 60 === 59) {
        await encoder.flush()
        let joined = new Uint8Array(size),
          idx = 0
        for (let a of bytes) {
          joined.set(a, idx)
          idx += a.length
        }
        await write('footage.h264', joined)
        bytes = []
        size = 0
        console.log('Captured ' + (i + 1) / fps + ' s')
      } else if (encoder.encodeQueueSize > 6) await new Promise((f) => setTimeout(f, 8))
    }
    encoder.close()
    if (count !== b.duration * fps) throw Error('Unexpected video frame count ' + count)
  }, review)
  await browser.close()
  execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'warning',
      '-y',
      '-r',
      review ? '60' : '30',
      '-i',
      join(stage, 'footage.h264'),
      '-f',
      'f32le',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-i',
      join(stage, 'sound.f32'),
      '-c:v',
      'copy',
      '-af',
      'loudnorm=I=-21:TP=-1.5:LRA=9',
      '-c:a',
      'aac',
      '-ar',
      '48000',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      output,
    ],
    { stdio: 'inherit' },
  )
  execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,duration,nb_frames', output],
    { stdio: 'inherit' },
  )
} finally {
  await browser.close()
  rmSync(stage, { recursive: true, force: true })
}
