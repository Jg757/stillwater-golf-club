import { build } from 'esbuild'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const read = (file) => readFileSync(file, 'utf8')
const result = await build({
  entryPoints: ['src/main.js'],
  loader: { '.webp': 'dataurl', '.bin': 'binary', '.jpg': 'dataurl' },
  bundle: true,
  write: false,
  format: 'iife',
  banner: {
    js:
      '/*!\n' +
      read('THREE-LICENSE.txt') +
      '\nFace adapted from Human Head by Grab3D (CC0) https://grab3d.com/models/anatomy/human-head/' +
      '\n*/',
  },
  minify: true,
  legalComments: 'inline',
  target: 'es2021',
})
writeFileSync(
  'index.html',
  read('src/template.html')
    .replace('/* STYLE */', () => read('src/app.css'))
    .replace('/* JS */', () => result.outputFiles[0].text.replaceAll('</script', '<\\/script')),
)
mkdirSync('dist', { recursive: true })
copyFileSync('index.html', 'dist/index.html')
