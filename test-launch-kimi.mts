import { launchFile } from './packages/protocol/src/node/command-launch.ts'
try {
  const l = launchFile('C:\\Users\\Administrator\\AppData\\Local\\hermes\\node\\kimi.cmd', ['--version'], process.env)
  console.log('launch', JSON.stringify({ file: l.file, args: l.args }))
} catch (e: any) {
  console.log('error', e?.message)
}
