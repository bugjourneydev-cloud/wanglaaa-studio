import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'

// Only one server writes to this directory. Commit synchronously before returning.
export function jsonFile(path, initial) {
  function commit(value) {
    const payload = JSON.stringify(value, null, 2) + '\n'
    const temp = path + '.' + crypto.randomUUID() + '.tmp'
    try {
      writeFileSync(temp, payload, {
        flag: 'wx',
        flush: true,
      })
      try {
        renameSync(temp, path)
      } catch {
        // Fallback on Windows when atomic rename over existing file hits EPERM
        writeFileSync(path, payload, { flush: true })
      }
    } finally {
      rmSync(temp, { force: true })
    }
  }
  if (!existsSync(path)) commit(initial)
  const read = () => {
    const value = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
    if (!Array.isArray(value)) throw Error('Invalid data in ' + path)
    return value
  }
  read()
  return {
    read,
    update(change) {
      const data = read()
      change(data)
      commit(data)
    },
  }
}
