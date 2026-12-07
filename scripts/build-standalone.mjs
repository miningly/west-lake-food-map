import { readFile, writeFile } from 'node:fs/promises'

const dist = new URL('../dist/', import.meta.url)
const read = path => readFile(new URL(path.replace(/^\//, ''), dist), 'utf8')
const index = await read('index.html')
const script = index.match(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/)
const style = index.match(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/)
if (!script || !style) throw new Error('Expected the Vite entry script and styles in dist/index.html')

const [javascript, css] = await Promise.all([read(script[1]), read(style[1])])
const html = index.replace(script[0], () => `<script type="module">${javascript.replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace(style[0], () => `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`)
await writeFile(new URL('food-map.html', dist), html)
