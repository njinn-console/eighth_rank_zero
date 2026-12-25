import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,randomUUID,scrypt as scryptCallback,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdirSync,readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import app from './dist/server/index.js';

const scrypt=promisify(scryptCallback),port=Number(process.env.PORT||3000),host=process.env.HOST||'0.0.0.0';
const configured=process.env.PUBLIC_URL?new URL(process.env.PUBLIC_URL):null;
if(configured&&(configured.protocol!=='https:'||configured.pathname!=='/'||configured.search||configured.hash))throw Error('PUBLIC_URL must be an HTTPS origin, e.g. https://chess.example.com');
if(!configured&&!['0.0.0.0'].includes(host))throw Error('Set PUBLIC_URL to your HTTPS domain when binding publicly.');
const dbPath=resolve(process.env.DB_PATH||'data/eighth-rank.sqlite');mkdirSync(dirname(dbPath),{recursive:true});
const sqlite=new DatabaseSync(dbPath);sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
const migration=readFileSync(new URL('./drizzle/0000_network.sql',import.meta.url),'utf8');
sqlite.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)');
if(!sqlite.prepare('SELECT name FROM schema_migrations WHERE name=?').get('0000_network')){
  sqlite.exec('BEGIN IMMEDIATE');try{sqlite.exec(migration);sqlite.prepare('INSERT INTO schema_migrations VALUES (?)').run('0000_network');sqlite.exec('COMMIT')}catch(e){sqlite.exec('ROLLBACK');throw e}
}
sqlite.exec(`
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY REFERENCES players(id), salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES accounts(id), expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
`);
const DB={prepare(sql){return {bind(...params){return {first(){return sqlite.prepare(sql).get(...params)||null},all(){return {results:sqlite.prepare(sql).all(...params)}},run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...params).changes)}}}}}}},batch(statements){sqlite.exec('BEGIN IMMEDIATE');try{const results=statements.map(s=>s.run());sqlite.exec('COMMIT');return results}catch(e){sqlite.exec('ROLLBACK');throw e}}};
const LIMIT=8192,EXPIRY=30*24*60*60*1000,hashToken=t=>createHash('sha256').update(t).digest('hex'),cookieKey='eighth_rank_session';
const validHandle=h=>typeof h==='string'&&/^[A-Za-z0-9_]{3,20}$/.test(h.trim());
const validPassword=p=>typeof p==='string'&&p.length>=12&&p.length<=128;
const sessionId=req=>{const m=(req.headers.cookie||'').match(/(?:^|;\s*)eighth_rank_session=([a-f0-9]{64})(?:;|$)/);return m?m[1]:null};
function identity(req){const t=sessionId(req);if(!t)return null;return sqlite.prepare('SELECT player_id FROM sessions WHERE token_hash=? AND expires_at>?').get(hashToken(t),Date.now())?.player_id||null}
function cookie(token,deleteIt=false){return cookieKey+'='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+(deleteIt?0:EXPIRY/1000)+(configured?'; Secure':'')}
function newSession(id,req){const token=randomBytes(32).toString('hex');const previous=sessionId(req);if(previous)sqlite.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(previous));sqlite.prepare('DELETE FROM sessions WHERE expires_at<=?').run(Date.now());sqlite.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hashToken(token),id,Date.now()+EXPIRY);return cookie(token)}
function send(res,data,code=200,setCookie){res.statusCode=code;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');if(setCookie)res.setHeader('Set-Cookie',setCookie);res.end(JSON.stringify(data))}
function getOrigin(req){if(configured)return configured.origin;const h=req.headers.host||('localhost:'+port);if(!/^(localhost|0\.0\.0\.0|\[::1\])(?::\d+)?$/i.test(h))return null;return 'http://'+h}
const attempts=new Map();let hashesRunning=0;
app.listen(port, "0.0.0.0", () => {
  console.log(`Listening on port ${port}`);
});
function rate(key,max,span){let t=Date.now(),v=attempts.get(key);if(!v||v.end<t)v={n:0,end:t+span};v.n++;attempts.set(key,v);if(attempts.size>3000){for(let [k,r] of attempts)if(r.end<t)attempts.delete(k);if(attempts.size>5000)attempts.delete(attempts.keys().next().value)}return v.n<=max}
async function derive(password,salt){if(hashesRunning>=6)throw Object.assign(new Error('Authentication is busy. Try again shortly.'),{status:429});hashesRunning++;try{return await scrypt(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024})}finally{hashesRunning--}}
async function authenticate(req,res,path,body){
  if(req.method!=='POST')return send(res,{error:'Method not allowed.'},405);
  if(!req.headers['content-type']?.startsWith('application/json'))return send(res,{error:'JSON required.'},415);
  let data;try{data=JSON.parse(body.toString())}catch{return send(res,{error:'Invalid request.'},400)}
  if(!data||typeof data!=='object'||Array.isArray(data))return send(res,{error:'Invalid request.'},400);
  if(path==='/api/local/logout'){const t=sessionId(req);if(t)sqlite.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(t));return send(res,{ok:true},200,cookie('',true))}
  if(!validHandle(data.handle)||!validPassword(data.password))return send(res,{error:'Use a 3–20 character handle and a 12–128 character password.'},400);
  const h=data.handle.trim(),directIp=req.socket.remoteAddress||'unknown',ip=(process.env.TRUST_PROXY==='1'?String(req.headers['x-forwarded-for']||directIp).split(',')[0].trim():directIp).slice(0,100);
  if(!rate('ip:'+ip,60,60000)||!rate('handle:'+h.toLowerCase(),10,60000))return send(res,{error:'Too many attempts. Try again in a minute.'},429);
  if(path==='/api/local/register'){
    if(!rate('register:'+ip,12,3600000))return send(res,{error:'Too many registrations. Try again later.'},429);
    if(sqlite.prepare('SELECT id FROM players WHERE handle=? COLLATE NOCASE').get(h))return send(res,{error:'That handle is taken.'},409);
    let id=randomUUID(),salt=randomBytes(32),digest=await derive(data.password,salt);
    sqlite.exec('BEGIN IMMEDIATE');
    try{sqlite.prepare('INSERT INTO players(id,handle,created_at) VALUES(?,?,?)').run(id,h,Date.now());sqlite.prepare('INSERT INTO accounts(id,salt,password_hash,created_at) VALUES(?,?,?,?)').run(id,salt.toString('hex'),digest.toString('hex'),Date.now());sqlite.exec('COMMIT')}
    catch(e){sqlite.exec('ROLLBACK');if(sqlite.prepare('SELECT id FROM players WHERE handle=? COLLATE NOCASE').get(h))return send(res,{error:'That handle is taken.'},409);throw e}
    return send(res,{ok:true},201,newSession(id,req));
  }
  if(path==='/api/local/login'){
    const user=sqlite.prepare('SELECT p.id,a.salt,a.password_hash FROM players p JOIN accounts a ON p.id=a.id WHERE p.handle=? COLLATE NOCASE').get(h);
    const salt=Buffer.from(user?.salt||'00'.repeat(32),'hex'),expected=Buffer.from(user?.password_hash||'00'.repeat(64),'hex'),digest=await derive(data.password,salt);
    if(!user||expected.length!==digest.length||!timingSafeEqual(expected,digest))return send(res,{error:'Incorrect handle or password.'},401);
    return send(res,{ok:true},200,newSession(user.id,req));
  }
  return send(res,{error:'Not found.'},404);
}
const server=createServer(async(req,res)=>{
  try{
    const origin=getOrigin(req);if(!origin)return send(res,{error:'Invalid host.'},400);
    const url=new URL(req.url,origin);
    if(url.origin!==origin)return send(res,{error:'Invalid request URL.'},400);
    if(req.method!=='GET'&&req.method!=='POST')return send(res,{error:'Method not allowed.'},405);
    if(req.method==='POST'&&req.headers.origin&&req.headers.origin!==origin)return send(res,{error:'Cross-origin request denied.'},403);
    let length=0,chunks=[];for await(const chunk of req){length+=chunk.length;if(length>LIMIT){send(res,{error:'Request too large.'},413);return}chunks.push(chunk)}
    const body=Buffer.concat(chunks);
    if(url.pathname.startsWith('/api/local/'))return await authenticate(req,res,url.pathname,body);
    // Never accept identity headers sent by a browser or reverse proxy.
    const headers=new Headers(req.headers);for(const k of ['oai-authenticated-user-id','oai-authenticated-user-email','oai-authenticated-user-full-name'])headers.delete(k);
    const uid=identity(req);if(uid)headers.set('oai-authenticated-user-id',uid);
    const response=await app.fetch(new Request(url,{method:req.method,headers,body:req.method==='POST'?body:undefined}),{DB});
    res.statusCode=response.status;for(const [k,v] of response.headers)res.setHeader(k,v);
    res.setHeader('X-Frame-Options','DENY');res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    if(configured)res.setHeader('Strict-Transport-Security','max-age=31536000');
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch(e){console.error('Server error:',e?.message||'unknown');if(!res.headersSent)send(res,{error:e.status?e.message:'Request failed. Try again.'},e.status||500);else res.end()}
});
server.requestTimeout=15000;server.headersTimeout=10000;
server.listen(port,host,()=>console.log('Eighth Rank // Zero listening at '+(configured?.origin||('http://'+host+':'+port))+' — database: '+dbPath));
function shutdown(){server.close(()=>{sqlite.close();process.exit(0)})}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
