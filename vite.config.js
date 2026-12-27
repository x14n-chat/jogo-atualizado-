import { defineConfig, loadEnv } from 'vite';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const MAX_IMAGE = 10 * 1024 * 1024;
const MAX_RESPONSE = 128 * 1024 * 1024;
async function readLimited(stream, max) {
  const chunks = []; let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > max) throw new Error('Arquivo ou resposta muito grande.');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
function json(res, status, body) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
}
function clayPlugin(env) {
  let busy = false;
  const base = env.CLAY_BACKEND_URL?.trim();
  const provider = env.CLAY_PROVIDER || 'trellis2';
  // Exact HTTPS origins only; never trust forwarding headers or wildcards.
  const allowedOrigins = new Set((env.CLAY_ALLOWED_ORIGINS || '').split(',').map(s=>s.trim()).filter(s=>{
    try { const url=new URL(s);return url.protocol==='https:' && url.origin===s && !s.includes('*'); } catch { return false; }
  }));
  function install(server) {
    server.middlewares.use(async (req,res,next)=>{
      const path = req.url?.split('?')[0];
      if (!['/api/clay/status','/api/clay/generate'].includes(path)) return next();
      const id = randomUUID().slice(0,8);
      const start = Date.now();
      let stage = 'access-check';
      const log = (event, details={}) => console.info('[CLAY DEBUG]', JSON.stringify({id,event,stage,ms:Date.now()-start,...details}));
      const reply = (status,body) => {log('response',{status,code:body.code});return json(res,status,{...body,debug:{id,stage,ms:Date.now()-start}});};
      res.setHeader('X-Clay-Request-Id',id);
      log('request',{path,method:req.method});
      const host = req.headers.host;
      const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host || '');
      const sameOrigin = !req.headers.origin || req.headers.origin === 'http://' + host;
      const explicitlyAllowed = allowedOrigins.has(req.headers.origin);
      const incomingOrigin = req.headers.origin === 'null' ? 'null' : (()=>{try{return new URL(req.headers.origin).origin;}catch{return '(ausente ou inválida)';}})();
      log('access-check',{localHost,sameOrigin,explicitlyAllowed,incomingOrigin,allowedOriginCount:allowedOrigins.size});
      if (!localHost || (!sameOrigin && !explicitlyAllowed)) {
        return reply(403,{code:!localHost?'NON_LOCAL_HOST':'ORIGIN_MISMATCH',incomingOrigin,allowedOriginCount:allowedOrigins.size,error:!localHost?'API disponível somente no servidor local.':incomingOrigin==='null'?'A prévia está usando uma origem isolada. Abra o endereço do Codespaces diretamente em outra aba.':'Origem da prévia não autorizada. Verifique a origem recebida no terminal e CLAY_ALLOWED_ORIGINS.'});
      }
      const headers = env.CLAY_API_KEY ? {Authorization:'Bearer '+env.CLAY_API_KEY} : {};
      stage='configuration';
      log('configuration',{backendConfigured:Boolean(base),apiKeyConfigured:Boolean(env.CLAY_API_KEY),provider});
      if (!base) return reply(503,{code:'BACKEND_NOT_CONFIGURED',error:'Configure CLAY_BACKEND_URL no arquivo .env e reinicie o painel.'});
      try {
        if(path.endsWith('/status') && req.method==='GET') {
          stage='health-check';log('health-start');
          const r=await fetch(base.replace(/\/$/,'')+'/health',{headers,signal:AbortSignal.timeout(10000)});
          return reply(r.ok?200:503,{ready:r.ok,provider,code:r.ok?'HEALTH_OK':'BACKEND_HTTP_ERROR',backendStatus:r.status});
        }
        if(path.endsWith('/generate') && req.method==='POST') {
          if(busy) return reply(429,{code:'BUSY',error:'Já existe uma geração em andamento.'});
          busy=true;
          try {
            stage='image-validation';
            const image=await readLimited(req,MAX_IMAGE);
            const png=image.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
            const jpg=image[0]===255 && image[1]===216 && image[2]===255;
            log('image-validation',{bytes:image.length,valid:png||jpg});
            if(!png && !jpg) return reply(400,{code:'INVALID_IMAGE',error:'Envie uma imagem PNG ou JPEG válida.'});
            stage='gpu-generation';log('generation-start',{provider});
            const r=await fetch(base.replace(/\/$/,'')+'/generate/image-to-3d',{
              method:'POST',headers:{...headers,'Content-Type':'application/json'},
              body:JSON.stringify({image_b64:image.toString('base64'),provider,format:'glb',target_tris:60000}),
              signal:AbortSignal.timeout(15*60*1000)
            });
            log('generation-response',{backendStatus:r.status});
            if(!r.ok) return reply(502,{code:'BACKEND_HTTP_ERROR',backendStatus:r.status,error:'Clay retornou HTTP '+r.status+'. Confira o servidor GPU e seus logs.'});
            stage='glb-validation';
            const data=JSON.parse((await readLimited(r.body,MAX_RESPONSE)).toString('utf8'));
            const mesh=Buffer.from(data.mesh_b64 || '', 'base64');
            if(mesh.length<12 || mesh.toString('ascii',0,4)!=='glTF' || mesh.readUInt32LE(4)!==2 || mesh.readUInt32LE(8)!==mesh.length)
              return reply(502,{code:'INVALID_GLB',error:'O servidor não retornou um GLB válido.'});
            log('success',{bytes:mesh.length});
            res.writeHead(200,{'Content-Type':'model/gltf-binary','Content-Length':mesh.length,'Cache-Control':'no-store'});
            res.end(mesh);
          } finally {busy=false;}
        } else return reply(405,{code:'METHOD_NOT_ALLOWED',error:'Método não permitido.'});
      } catch(error) {
        log('exception',{errorType:error?.name||'Error'});
        return reply(502,{code:error?.name==='TimeoutError'?'TIMEOUT':'CONNECTION_OR_RESPONSE_ERROR',error:error?.name==='TimeoutError'?'Tempo de processamento excedido.':'Falha de comunicação com o Clay ou arquivo inválido.'});
      }
    });
  }
  return {name:'clay-local-api',configureServer:install,configurePreviewServer:install};
}
export default defineConfig(({mode})=>({
  build:{rollupOptions:{input:{studio:fileURLToPath(new URL('./index.html',import.meta.url)),arena:fileURLToPath(new URL('./arena.html',import.meta.url)),ecos:fileURLToPath(new URL('./ecos.html',import.meta.url))}}},
  server:{host:'0.0.0.0',port:3000,allowedHosts:true},
  preview:{host:'0.0.0.0',port:3000,allowedHosts:true},
  plugins:[clayPlugin({...loadEnv(mode,process.cwd(),'CLAY_'),...process.env})]
}));
