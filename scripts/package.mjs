import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, posix, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
const outDir = resolve(root, 'dist')
const zipName = `nodeget-xray-panel-v${pkg.version}.zip`
const zipPath = resolve(outDir, zipName)
const extensionDir = resolve(root, 'extension')
const roots = ['app.json', 'readme.md', 'assets', 'resources']

await mkdir(outDir, { recursive: true })
await rm(zipPath, { force: true })

const crcTable = new Uint32Array(256)
for (let i = 0; i < 256; i += 1) {
  let c = i
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  crcTable[i] = c >>> 0
}

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function dosDateTime(date = new Date()) {
  const year = Math.max(date.getFullYear(), 1980)
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2)
  const day = (year - 1980) << 9 | ((date.getMonth() + 1) << 5) | date.getDate()
  return { time, day }
}

async function collectFiles(entry) {
  const absolute = resolve(extensionDir, entry)
  const info = await stat(absolute)
  if (info.isFile()) return [absolute]

  const children = await readdir(absolute)
  const nested = await Promise.all(children.map((child) => collectFiles(join(entry, child))))
  return nested.flat()
}

const files = (await Promise.all(roots.map(collectFiles))).flat()
const localParts = []
const centralParts = []
let offset = 0
const { time, day } = dosDateTime()

for (const file of files) {
  const data = await readFile(file)
  const name = relative(extensionDir, file).split(sep).join(posix.sep)
  const nameBuffer = Buffer.from(name)
  const crc = crc32(data)

  const localHeader = Buffer.alloc(30)
  localHeader.writeUInt32LE(0x04034b50, 0)
  localHeader.writeUInt16LE(20, 4)
  localHeader.writeUInt16LE(0, 6)
  localHeader.writeUInt16LE(0, 8)
  localHeader.writeUInt16LE(time, 10)
  localHeader.writeUInt16LE(day, 12)
  localHeader.writeUInt32LE(crc, 14)
  localHeader.writeUInt32LE(data.length, 18)
  localHeader.writeUInt32LE(data.length, 22)
  localHeader.writeUInt16LE(nameBuffer.length, 26)
  localHeader.writeUInt16LE(0, 28)

  localParts.push(localHeader, nameBuffer, data)

  const centralHeader = Buffer.alloc(46)
  centralHeader.writeUInt32LE(0x02014b50, 0)
  centralHeader.writeUInt16LE(20, 4)
  centralHeader.writeUInt16LE(20, 6)
  centralHeader.writeUInt16LE(0, 8)
  centralHeader.writeUInt16LE(0, 10)
  centralHeader.writeUInt16LE(time, 12)
  centralHeader.writeUInt16LE(day, 14)
  centralHeader.writeUInt32LE(crc, 16)
  centralHeader.writeUInt32LE(data.length, 20)
  centralHeader.writeUInt32LE(data.length, 24)
  centralHeader.writeUInt16LE(nameBuffer.length, 28)
  centralHeader.writeUInt16LE(0, 30)
  centralHeader.writeUInt16LE(0, 32)
  centralHeader.writeUInt16LE(0, 34)
  centralHeader.writeUInt16LE(0, 36)
  centralHeader.writeUInt32LE(0, 38)
  centralHeader.writeUInt32LE(offset, 42)
  centralParts.push(centralHeader, nameBuffer)

  offset += localHeader.length + nameBuffer.length + data.length
}

const centralDirectory = Buffer.concat(centralParts)
const end = Buffer.alloc(22)
end.writeUInt32LE(0x06054b50, 0)
end.writeUInt16LE(0, 4)
end.writeUInt16LE(0, 6)
end.writeUInt16LE(files.length, 8)
end.writeUInt16LE(files.length, 10)
end.writeUInt32LE(centralDirectory.length, 12)
end.writeUInt32LE(offset, 16)
end.writeUInt16LE(0, 20)

await writeFile(zipPath, Buffer.concat([...localParts, centralDirectory, end]))
console.log(`Created ${zipPath}`)
