const P = (1n << 255n) - 19n
const A24 = 121665n

function mod(value) {
  const result = value % P
  return result >= 0n ? result : result + P
}

function powMod(base, exp) {
  let result = 1n
  let cur = mod(base)
  let e = exp
  while (e > 0n) {
    if (e & 1n) result = mod(result * cur)
    cur = mod(cur * cur)
    e >>= 1n
  }
  return result
}

function inv(value) {
  return powMod(value, P - 2n)
}

function bytesToBigIntLE(bytes) {
  let value = 0n
  for (let i = bytes.length - 1; i >= 0; i -= 1) value = (value << 8n) + BigInt(bytes[i])
  return value
}

function bigIntToBytesLE(value) {
  const bytes = new Uint8Array(32)
  let v = value
  for (let i = 0; i < 32; i += 1) {
    bytes[i] = Number(v & 0xffn)
    v >>= 8n
  }
  return bytes
}

function decodeBase64Url(text) {
  const normalized = String(text || '').replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  const binary = atob(padded)
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

function encodeBase64Url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function cswap(swap, x2, x3) {
  return swap ? [x3, x2] : [x2, x3]
}

function x25519(scalarBytes) {
  const kBytes = Uint8Array.from(scalarBytes)
  kBytes[0] &= 248
  kBytes[31] &= 127
  kBytes[31] |= 64

  const k = bytesToBigIntLE(kBytes)
  const x1 = 9n
  let x2 = 1n
  let z2 = 0n
  let x3 = x1
  let z3 = 1n
  let swap = 0

  for (let t = 254; t >= 0; t -= 1) {
    const kt = Number((k >> BigInt(t)) & 1n)
    swap ^= kt
    ;[x2, x3] = cswap(swap, x2, x3)
    ;[z2, z3] = cswap(swap, z2, z3)
    swap = kt

    const a = mod(x2 + z2)
    const aa = mod(a * a)
    const b = mod(x2 - z2)
    const bb = mod(b * b)
    const e = mod(aa - bb)
    const c = mod(x3 + z3)
    const d = mod(x3 - z3)
    const da = mod(d * a)
    const cb = mod(c * b)
    x3 = mod((da + cb) ** 2n)
    z3 = mod(x1 * mod((da - cb) ** 2n))
    x2 = mod(aa * bb)
    z2 = mod(e * mod(aa + A24 * e))
  }

  ;[x2, x3] = cswap(swap, x2, x3)
  ;[z2, z3] = cswap(swap, z2, z3)
  return bigIntToBytesLE(mod(x2 * inv(z2)))
}

export function deriveRealityPublicKey(privateKey) {
  const bytes = decodeBase64Url(privateKey)
  if (bytes.length !== 32) throw new Error('REALITY Private Key 必须是 32 字节 base64url 字符串')
  return encodeBase64Url(x25519(bytes))
}
