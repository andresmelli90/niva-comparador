import fs from 'fs'

const js = fs.readFileSync('scripts/_delivery-modal.js', 'utf8')
const keys = ['salesChannel', '.sc', 'sc=32', 'sc=1', 'channel', 'xe.sc', 'we.sc', 'le.sc']
for (const key of keys) {
  let from = 0
  let n = 0
  while ((from = js.indexOf(key, from)) !== -1 && n < 4) {
    console.log('---', key, n, '---')
    console.log(js.slice(Math.max(0, from - 60), from + 100))
    from += key.length
    n++
  }
}

const i2 = js.indexOf('[createVTEXSession]')
console.log('\ncreateVTEXSession ctx\n', js.slice(i2 - 900, i2 + 200))

// Find useRuntime or culture channel
const i3 = js.indexOf('__RUNTIME__')
console.log('\nRUNTIME', js.slice(i3, i3 + 200))
