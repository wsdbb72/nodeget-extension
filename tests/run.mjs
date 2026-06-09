import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'
import { buildSubscriptionFromUris, buildUriRows } from '../src/lib/exporters.js'
import { parseOutboundShareLink } from '../src/lib/outboundLinkParser.js'
import { buildShareUri, defaultForm } from '../src/lib/protocols.js'
import { parseXrayConfig } from '../src/lib/xrayParser.js'
import { buildManagedEntry, buildManagedOutbound, buildXrayConfig, createMeta, validateForm } from '../src/lib/xray.js'

if (!globalThis.btoa) {
  globalThis.btoa = (value) => Buffer.from(value, 'binary').toString('base64')
}
if (!globalThis.atob) {
  globalThis.atob = (value) => Buffer.from(value, 'base64').toString('binary')
}

function test(name, fn) {
  try {
    fn()
    console.log(`ok - ${name}`)
  } catch (error) {
    console.error(`not ok - ${name}`)
    throw error
  }
}

test('buildXrayConfig preserves foreign config and removes old managed routes', () => {
  const source = {
    log: { loglevel: 'warning' },
    inbounds: [
      { tag: 'foreign-in', protocol: 'dokodemo-door', port: 10001, settings: { address: '127.0.0.1' } },
      { tag: 'old-managed', protocol: 'shadowsocks', port: 10002, settings: { method: 'aes-128-gcm', password: 'old' } },
    ],
    outbounds: [
      { tag: 'foreign-out', protocol: 'freedom' },
      { tag: 'old-out', protocol: 'socks', settings: { servers: [{ address: '127.0.0.1', port: 1080 }] } },
    ],
    routing: {
      domainStrategy: 'AsIs',
      rules: [
        { type: 'field', inboundTag: ['old-managed'], outboundTag: 'old-out' },
        { type: 'field', inboundTag: ['foreign-in'], outboundTag: 'foreign-out' },
      ],
    },
  }
  const previousMeta = { managedInboundTags: ['old-managed'], managedOutboundTags: ['old-out'], managedRouteInboundTags: ['old-managed'] }
  const inbound = buildManagedEntry({ ...defaultForm('shadowsocks'), tag: 'new-managed', port: 12000, password: 'secret', outboundTag: 'direct' })
  const config = buildXrayConfig(source, [inbound], previousMeta, [], { removedInboundTags: ['old-managed'], removedOutboundTags: ['old-out'] })

  assert.deepEqual(config.inbounds.map((item) => item.tag), ['foreign-in', 'new-managed'])
  assert.ok(config.outbounds.some((item) => item.tag === 'foreign-out'))
  assert.ok(!config.outbounds.some((item) => item.tag === 'old-out'))
  assert.deepEqual(config.routing.rules.map((item) => item.inboundTag?.[0]), ['new-managed', 'foreign-in'])
})

test('parseXrayConfig keeps freedom domainStrategy', () => {
  const parsed = parseXrayConfig({
    outbounds: [{ tag: 'direct', protocol: 'freedom', settings: { domainStrategy: 'UseIPv4' } }],
  })
  assert.equal(parsed.importedOutbounds[0].form.domainStrategy, 'UseIPv4')
})

test('parseOutboundShareLink supports full base64 SS links', () => {
  const payload = Buffer.from('aes-128-gcm:pass@example.com:8388').toString('base64url')
  const form = parseOutboundShareLink(`ss://${payload}#edge`)
  assert.equal(form.protocolId, 'shadowsocks')
  assert.equal(form.address, 'example.com')
  assert.equal(form.port, 8388)
  assert.equal(form.method, 'aes-128-gcm')
  assert.equal(form.password, 'pass')
  assert.equal(form.remark, 'edge')
})

test('share URI and subscription export handle IPv6 hosts', () => {
  const inbound = buildManagedEntry({ ...defaultForm('vless-reality'), tag: 'reality-1', port: 443, uuid: '11111111-1111-4111-8111-111111111111', privateKey: 'x'.repeat(43), publicKey: 'public-key', sni: 'www.cloudflare.com', dest: 'www.cloudflare.com:443' })
  const uri = buildShareUri(inbound, '2001:db8::1')
  assert.ok(uri.includes('@[2001:db8::1]:443'))
  const rows = buildUriRows([inbound], [{ kind: 'ipv6', value: '2001:db8::1', label: 'IPv6' }])
  assert.equal(rows.length, 1)
  assert.equal(Buffer.from(buildSubscriptionFromUris(rows.map((row) => row.uri)), 'base64').toString('utf8'), rows[0].uri)
})

test('metadata excludes internal fields and validation rejects unsafe tags', () => {
  const inbound = buildManagedEntry({ ...defaultForm('shadowsocks'), tag: 'ss-ok', port: 8388, password: 'secret', _pendingSave: true })
  const outbound = buildManagedOutbound({ protocolId: 'socks', tag: 'proxy-ok', address: '127.0.0.1', port: 1080 })
  const meta = createMeta([inbound], [outbound])
  assert.equal(meta.inbounds[0].form._pendingSave, undefined)
  assert.ok(validateForm({ ...defaultForm('shadowsocks'), tag: 'bad tag', password: 'secret' }).some((item) => item.includes('tag')))
})

test('renamed inbound keeps meta, config and routing tags in sync', () => {
  const previousMeta = {
    managedInboundTags: ['old-tag'],
    managedOutboundTags: ['proxy-a'],
    managedRouteInboundTags: ['old-tag'],
    inbounds: [{ id: 'stable-id', tag: 'old-tag', protocolId: 'shadowsocks', form: { tag: 'old-tag' } }],
    outbounds: [],
  }
  const source = {
    inbounds: [{ tag: 'old-tag', port: 8388, protocol: 'shadowsocks', settings: { method: 'aes-128-gcm', password: 'old' } }],
    outbounds: [{ tag: 'proxy-a', protocol: 'socks', settings: { servers: [{ address: '127.0.0.1', port: 1080 }] } }],
    routing: { rules: [{ type: 'field', inboundTag: ['old-tag'], outboundTag: 'proxy-a' }] },
  }
  const renamed = buildManagedEntry({ ...defaultForm('shadowsocks'), id: 'stable-id', tag: 'new-tag', port: 8389, password: 'secret', outboundTag: 'direct' })
  const meta = createMeta([renamed], [])
  const config = buildXrayConfig(source, [renamed], previousMeta, [], { removedInboundTags: ['old-tag'] })

  assert.deepEqual(meta.managedInboundTags, ['new-tag'])
  assert.deepEqual(config.inbounds.map((item) => item.tag), ['new-tag'])
  assert.equal(config.routing.rules[0].inboundTag[0], 'new-tag')
  assert.equal(config.routing.rules[0].outboundTag, 'direct')
  assert.ok(!JSON.stringify(config.routing.rules).includes('old-tag'))
})

test('packaged app icon paths are NodeGet dashboard resource paths', () => {
  const app = JSON.parse(fsRead('../extension/app.json'))
  assert.equal(app.icon, 'assets/icon.svg')
  assert.ok(fsRead('../public/assets/icon.svg').includes('NodeGet Xray Panel'))
  assert.ok(fsRead('../public/assets/route-icon.svg').includes('<svg'))
})

function fsRead(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8')
}
