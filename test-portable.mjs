import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
const reserve=createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
const temp=mkdtempSync(join(tmpdir(),'eighth-rank-test-')),db=join(temp,'test.sqlite'),origin='http://127.0.0.1:'+port;let child;
const users={};
async function boot(){
 child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DB_PATH:db,PUBLIC_URL:'',TRUST_PROXY:'0'},stdio:['ignore','pipe','pipe']});
 await new Promise((resolve,reject)=>{let timeout=setTimeout(()=>reject(Error('Server did not start')),8000);child.stdout.on('data',b=>{if(b.toString().includes('listening')){clearTimeout(timeout);resolve()}});child.on('exit',code=>{clearTimeout(timeout);reject(Error('Server exited '+code))});child.stderr.on('data',b=>process.stderr.write(b))})
}
async function stop(){if(!child||child.exitCode!==null)return;await new Promise(r=>{child.once('exit',r);child.kill('SIGTERM')})}
async function call(path,who,body,code=200,extra={}){
 const headers={...extra};if(who&&users[who])headers.Cookie=users[who];if(body!==undefined){headers['Content-Type']='application/json';headers.Origin=origin}
 const res=await fetch(origin+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)});
 const data=await res.json();assert.equal(res.status,code,JSON.stringify(data));const cookie=res.headers.get('set-cookie');if(cookie&&who)users[who]=cookie.split(';')[0];return data;
}
try{
 await boot();
 let html=await (await fetch(origin+'/')).text();assert.ok(html.includes('EIGHTH RANK')&&html.includes('localLoginForm'));
 assert.equal((await call('/api/me',null,undefined,200,{'oai-authenticated-user-id':'forged'})).signedIn,false);
 for(let [u,h] of [['a','Ghost_qa'],['b','Phantom_qa']])await call('/api/local/register',u,{handle:h,password:'example-password-qa'},201);
 assert.equal((await call('/api/me','a')).player.handle,'Ghost_qa');
 await call('/api/local/register',null,{handle:'ghost_qa',password:'example-password-qa'},409);
 await call('/api/local/login',null,{handle:'Ghost_qa',password:'incorrect-password'},401);
 await call('/api/matchmake','a',{action:'find'});
 let id=(await call('/api/matchmake','b',{action:'find'})).matchId;
 let {match}=await call('/api/matches/'+id,'a');
 const white=match.yourSide===1?'a':'b';
 match=(await call('/api/matches/'+id+'/move',white,{version:0,move:[52,36,0,0]})).match;
 assert.equal(match.state.b[36],1);
 await stop();await boot();
 assert.equal((await call('/api/lobby','a')).activeMatch,id);
 match=(await call('/api/matches/'+id,'a')).match;assert.equal(match.state.b[36],1);
 await call('/api/matches/'+id+'/resign','b',{version:match.version});
 assert.equal((await call('/api/stats','a')).stats.wins,1);assert.equal((await call('/api/stats','b')).stats.losses,1);
 await call('/api/local/logout','a',{});assert.equal((await call('/api/me','a')).signedIn,false);
 await call('/api/local/login','a',{handle:'Ghost_qa',password:'example-password-qa'});
 assert.equal((await call('/api/me','a')).player.handle,'Ghost_qa');
 const sql=new DatabaseSync(db);const a=sql.prepare('SELECT password_hash,salt FROM accounts LIMIT 1').get();assert.equal(a.password_hash.length,128);assert.equal(a.salt.length,64);sql.close();
 console.log('PASS: standalone registration, session login/logout, forged header rejection, matchmaking, saved moves across process restart, persistent win/loss stats, password hashing');
}finally{await stop();rmSync(temp,{recursive:true,force:true})}
