// Modified for Curia; see MODIFICATIONS.md.
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { MOBILE_BRIDGE_DEFAULT_PORT } from '@antumi/protocol'

// The script that installs the bridge on a Linux server (docs/MOBILE.md): the bundled bridge-server.mjs
// rides inside it. A Node.js 14 or later already there is used as it is; a missing or older one is
// replaced by a private copy beside the bridge, so a stock Ubuntu or Debian server still works.

// The Node a server without a new enough one gets, pinned as managed-node.ts pins the backend's:
// nodejs.org's Linux builds and SHASUMS256.txt.
export const BRIDGE_NODE = {
  version: 'v24.22.3',
  files: {
    x64: { name: 'node-v24.22.3-linux-x64.tar.gz', sha256: '061ec3e3062115705b56b51fa9cc330ab50d34b6969387d4e4b1a50c6809acc2' },
    arm64: { name: 'node-v24.22.3-linux-arm64.tar.gz', sha256: '261af2af250dfd7e9f25cf151d1b2713a0adf8f10a9ad116c4947f68627affe8' }
  }
} as const

// Packaged, the bundle sits beside core's; from source, where the desktop's bundle step puts it.
export function bridgeBundlePath(): string {
  const fromSource = import.meta.url.endsWith('.ts')
  return fileURLToPath(new URL(fromSource ? '../../desktop/out/backend/bridge-server.mjs' : './bridge-server.mjs', import.meta.url))
}

export function bridgeInstallScript(bundle: Uint8Array, port = MOBILE_BRIDGE_DEFAULT_PORT): string {
  const packed = gzipSync(bundle, { level: 9 }).toString('base64').replace(/.{1,76}/g, '$&\n').trimEnd()
  return [
    `bash <<'CURIA_BRIDGE'`,
    '# Curia bridge: passes phones\' encrypted connections on to their computers. Safe to run again.',
    'set -e',
    // Keep an existing Antumi installation intact. Both products use the same bridge protocol,
    // so the same server port must not be claimed by two different units.
    `if systemctl cat antumi-bridge.service 2>/dev/null | grep -Eq -- '--port[[:space:]]+${port}([[:space:]]|$)'; then`,
    '  echo "Antumi already uses this bridge port. Install Curia on a separate server or choose a different port." >&2; exit 1',
    'fi',
    // A Node already new enough is used as it is, never replaced: something else on the server may
    // need it. A missing or older one gets a private copy beside the bridge instead; the distro
    // packages on Ubuntu 20.04/22.04 and Debian 11 predate 14.
    'node_ok() { [ -x "$1" ] && [ "$("$1" -p \'process.versions.node.split(".")[0]\' 2>/dev/null || echo 0)" -ge 14 ]; }',
    'node_bin=',
    'if command -v node >/dev/null 2>&1; then',
    '  if node_ok "$(command -v node)"; then node_bin=$(command -v node); fi',
    'else',
    '  if command -v apt-get >/dev/null 2>&1; then apt-get update && apt-get install -y nodejs || true',
    '  elif command -v dnf >/dev/null 2>&1; then dnf module install -y nodejs:20 || dnf module install -y nodejs:18 || dnf install -y nodejs || true',
    '  elif command -v yum >/dev/null 2>&1; then yum install -y nodejs || true',
    '  fi',
    '  if command -v node >/dev/null 2>&1 && node_ok "$(command -v node)"; then node_bin=$(command -v node); fi',
    'fi',
    'if [ -z "$node_bin" ]; then',
    `  echo "No Node.js 14 or later here; installing Node.js ${BRIDGE_NODE.version} in /opt/curia-bridge/node for the Curia bridge."`,
    '  case "$(uname -m)" in',
    `    x86_64|amd64) node_arch=x64; node_sha=${BRIDGE_NODE.files.x64.sha256} ;;`,
    `    aarch64|arm64) node_arch=arm64; node_sha=${BRIDGE_NODE.files.arm64.sha256} ;;`,
    '    *) echo "The Curia bridge needs Node.js 14 or later, and there is no pinned Node.js build for $(uname -m). Install Node.js 20 or later, then run this again." >&2; exit 1 ;;',
    '  esac',
    '  if ! command -v curl >/dev/null 2>&1 && ! command -v wget >/dev/null 2>&1; then',
    '    if command -v apt-get >/dev/null 2>&1; then apt-get update && apt-get install -y curl ca-certificates || true',
    '    elif command -v dnf >/dev/null 2>&1; then dnf install -y curl ca-certificates || true',
    '    elif command -v yum >/dev/null 2>&1; then yum install -y curl ca-certificates || true',
    '    fi',
    '  fi',
    '  tmp=/opt/curia-bridge/node-download',
    '  rm -rf "$tmp" && mkdir -p "$tmp"',
    `  name=node-${BRIDGE_NODE.version}-linux-$node_arch.tar.gz`,
    '  got=',
    '  for base in https://nodejs.org/dist https://npmmirror.com/mirrors/node; do',
    '    if command -v curl >/dev/null 2>&1; then',
    `      curl -fsSL --connect-timeout 15 --max-time 600 -o "$tmp/$name" "$base/${BRIDGE_NODE.version}/$name" || continue`,
    '    elif command -v wget >/dev/null 2>&1; then',
    `      wget -q -T 30 -O "$tmp/$name" "$base/${BRIDGE_NODE.version}/$name" || continue`,
    '    else',
    '      continue',
    '    fi',
    '    if echo "$node_sha  $tmp/$name" | sha256sum -c - >/dev/null 2>&1; then got=1; break; fi',
    '  done',
    '  if [ -z "$got" ]; then',
    '    rm -rf "$tmp"',
    `    echo "Could not download Node.js ${BRIDGE_NODE.version} (tried nodejs.org and npmmirror.com). Install Node.js 20 or later, then run this again." >&2; exit 1`,
    '  fi',
    '  mkdir -p "$tmp/unpacked"',
    '  tar -xzf "$tmp/$name" -C "$tmp/unpacked" --no-same-owner --strip-components=1',
    '  rm -rf /opt/curia-bridge/node',
    '  mv "$tmp/unpacked" /opt/curia-bridge/node',
    '  rm -rf "$tmp"',
    '  chmod -R a+rX /opt/curia-bridge/node',
    '  node_bin=/opt/curia-bridge/node/bin/node',
    'fi',
    'if [ -z "$node_bin" ] || ! "$node_bin" -v >/dev/null 2>&1; then echo "Could not install a usable Node.js for the Curia bridge. Install Node.js 20 or later, then run this again." >&2; exit 1; fi',
    'echo "Using Node.js $("$node_bin" -v) at $node_bin"',
    'mkdir -p /opt/curia-bridge',
    `base64 -d <<'BUNDLE' | gunzip > /opt/curia-bridge/bridge-server.mjs.partial`,
    packed,
    'BUNDLE',
    'mv /opt/curia-bridge/bridge-server.mjs.partial /opt/curia-bridge/bridge-server.mjs',
    // DynamicUser runs the bridge as an unprivileged account: make the bundle and the private Node
    // readable even when root's umask is restrictive.
    'chmod -R a+rX /opt/curia-bridge',
    `cat > /etc/systemd/system/curia-bridge.service <<EOF`,
    '[Unit]',
    'Description=Curia bridge',
    'After=network-online.target',
    'Wants=network-online.target',
    '',
    '[Service]',
    `ExecStart=\${node_bin} /opt/curia-bridge/bridge-server.mjs --port ${port} --data /var/lib/curia-bridge`,
    'Restart=always',
    'RestartSec=3',
    'DynamicUser=yes',
    'StateDirectory=curia-bridge',
    'NoNewPrivileges=yes',
    '',
    '[Install]',
    'WantedBy=multi-user.target',
    'EOF',
    'systemctl daemon-reload',
    'systemctl enable curia-bridge',
    'systemctl restart curia-bridge',
    'if systemctl is-active -q firewalld 2>/dev/null; then',
    `  firewall-cmd --permanent --add-port=${port}/tcp`,
    '  firewall-cmd --reload',
    'fi',
    'if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then',
    `  ufw allow ${port}/tcp`,
    'fi',
    'sleep 1',
    'systemctl is-active curia-bridge',
    `echo "Done. Allow TCP ${port} in your cloud provider's firewall or security group too."`,
    'echo "Note: the Curia bridge is not TLS-encrypted; use it over a private network such as Tailscale or WireGuard."',
    'CURIA_BRIDGE',
    ''
  ].join('\n')
}

export async function readBridgeBundle(): Promise<Uint8Array> {
  return readFile(bridgeBundlePath())
}
