// Modified for Curia; see MODIFICATIONS.md.
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { MOBILE_BRIDGE_DEFAULT_PORT } from '@antumi/protocol'
import { BRIDGE_NODE, bridgeInstallScript } from './bridge-install'
import { BRIDGE_DEFAULT_PORT } from './bridge-protocol'

describe('the bridge\'s install script', () => {
  it('has the bridge listen where phones are told it does', () => {
    expect(BRIDGE_DEFAULT_PORT).toBe(MOBILE_BRIDGE_DEFAULT_PORT)
  })

  it('carries the bundle intact, and runs it on the bridge\'s port under systemd', () => {
    const bundle = Buffer.from(`console.log(${JSON.stringify('x'.repeat(5000))})\n`)
    const script = bridgeInstallScript(bundle)
    const packed = /<<'BUNDLE' \| gunzip > [^\n]+\n([\s\S]*?)\nBUNDLE\n/.exec(script)?.[1] ?? ''
    expect(packed.split('\n').every((line) => line.length <= 76)).toBe(true)
    expect(gunzipSync(Buffer.from(packed.replace(/\n/g, ''), 'base64'))).toEqual(bundle)
    expect(script).toContain('--port 7830 --data /var/lib/curia-bridge')
    expect(script).toContain('DynamicUser=yes')
    expect(script).toContain('/opt/curia-bridge/bridge-server.mjs')
    expect(script).toContain('systemctl restart curia-bridge')
    expect(script).toContain('StateDirectory=curia-bridge')
    expect(script).toContain('systemctl cat antumi-bridge.service')
    expect(script).not.toContain('systemctl restart antumi-bridge')
    expect(script).not.toContain('/opt/antumi-bridge')
    expect(script).not.toContain('/var/lib/antumi-bridge')
    expect(script).toMatch(/^bash <<'CURIA_BRIDGE'\n[\s\S]*\nCURIA_BRIDGE\n$/)
  })

  it('installs a pinned Node.js beside the bridge when the server has none 14 or later', () => {
    const script = bridgeInstallScript(Buffer.from('x'))
    // The apt/dnf Node of Ubuntu 20.04/22.04 and Debian 11 is older than the bridge accepts; the
    // script must not stop at telling the user to upgrade it.
    expect(script).not.toContain('Upgrade it, then run this again')
    expect(script).toContain('node_ok()')
    expect(script).toContain('/opt/curia-bridge/node-download')
    expect(script).toContain('/opt/curia-bridge/node/bin/node')
    expect(script).toContain(`node-${BRIDGE_NODE.version}-linux-$node_arch.tar.gz`)
    expect(script).toContain('https://nodejs.org/dist')
    expect(script).toContain('https://npmmirror.com/mirrors/node')
    expect(script).toContain(BRIDGE_NODE.files.x64.sha256)
    expect(script).toContain(BRIDGE_NODE.files.arm64.sha256)
    expect(script).toContain('x86_64|amd64) node_arch=x64')
    expect(script).toContain('aarch64|arm64) node_arch=arm64')
    expect(script).toContain('sha256sum -c -')
    expect(script).toContain('ExecStart=${node_bin} /opt/curia-bridge/bridge-server.mjs')
  })
})
