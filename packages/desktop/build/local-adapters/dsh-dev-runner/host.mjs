import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {Readable} from 'node:stream';
import {homedir} from 'node:os';

const dsh = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links', 'node_modules', '@deepseek-ai', 'dsh', 'node_modules', '@deepseek-ai');
const plugin = path.join(process.env.DSH_HOME || path.join(homedir(), '.dsh'), 'profiles', 'desktop', 'node_modules', 'dsh-dev-runner', 'lib', 'index.js');
const {Runner, createHandler} = await import(pathToFileURL(plugin));
const {LocalSubprocessRuntime} = await import(pathToFileURL(path.join(dsh, 'dsh-subprocess-local', 'lib', 'index.js')));
const {Context} = await import(pathToFileURL(path.join(dsh, 'cordis', 'lib', 'index.js')));
const ctx = new Context();
ctx.plugin(LocalSubprocessRuntime);
await new Promise(resolve => setTimeout(resolve, 100));
if (!ctx.subprocess) throw Error('DSH subprocess provider did not start');
const runner = new Runner(ctx, {storeDir:process.argv[2] || path.join(process.env.ANTUMI_HOME || path.join(homedir(), '.antumi-lite'), 'dev-runner'), projects:[]});
const handle = createHandler(ctx, runner);

function validRoute(target, method) {
  let url;
  try { url = new URL(target, 'http://localhost'); } catch { return false; }
  if (url.origin !== 'http://localhost' || !target.startsWith('/dev-runner/api/')) return false;
  const suffix = url.pathname.slice('/dev-runner/api'.length);
  return method === 'GET' && ['/status','/projects','/logs','/logs.txt'].includes(suffix)
    || method === 'PUT' && suffix === '/projects'
    || method === 'POST' && ['/projects','/discover','/discover/cancel','/discover/apply','/start-all','/stop-all'].includes(suffix)
    || method === 'DELETE' && /^\/projects\/[^/]+$/.test(suffix)
    || method === 'POST' && /^\/projects\/[^/]+\/(start|stop|restart)$/.test(suffix);
}

process.on('message', async input => {
  const {id,target,method,body} = input ?? {};
  if (!Number.isInteger(id) || typeof target !== 'string' || !validRoute(target,method)) {
    process.send?.({id,status:400,body:JSON.stringify({ok:false,error:'Invalid request'})});
    return;
  }
  try {
    const req = Readable.from(body === undefined ? [] : [Buffer.from(body)]);
    req.url=target;
    req.method=method;
    req.headers={};
    const res={
      status:200,
      writeHead(status) { this.status=status; },
      end(payload='') { process.send?.({id,status:this.status,body:String(payload)}); },
    };
    await handle(req,res);
  } catch (error) {
    process.send?.({id,status:500,body:JSON.stringify({ok:false,error:String(error?.message ?? error)})});
  }
});
let closing=false;
async function dispose() {
  if(closing)return;
  closing=true;
  await runner.dispose();
  process.exit(0);
}
process.on('disconnect',()=>void dispose());
process.on('SIGTERM',()=>void dispose());
process.send?.({ready:true});
