import assert from 'node:assert/strict';
import app from './dist/server/index.js';
import {createDB} from './test-db.mjs';
const DB=createDB(),env={DB};
const base='https://game.example';
async function req(path,user,body,status=200){let headers={};if(user)headers['oai-authenticated-user-id']=user;if(body!==undefined){headers['Content-Type']='application/json';headers.Origin=base}
  const resp=await app.fetch(new Request(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)}),env);const data=await resp.json();assert.equal(resp.status,status,JSON.stringify(data));return data;
}
const a='user-a',b='user-b',c='user-c',d='user-d';
assert.equal((await req('/api/me',null)).signedIn,false);
await req('/api/register',null,{handle:'bad'},401);
await req('/api/register',a,{handle:'Ghost_01'},201);await req('/api/register',b,{handle:'Phantom_02'},201);
await req('/api/register',c,{handle:'ghost_01'},409);await req('/api/register',c,{handle:'Cipher_03'},201);await req('/api/register',d,{handle:'Zero_04'},201);
assert.deepEqual((await req('/api/search?q=pha',a)).players,['Phantom_02']);
await req('/api/friends',a,{action:'add',handle:'Phantom_02'});assert.equal((await req('/api/lobby',b)).friends[0].incoming,true);
await req('/api/friends',a,{action:'accept',handle:'Phantom_02'},409);
await req('/api/friends',b,{action:'accept',handle:'Ghost_01'});assert.equal((await req('/api/lobby',a)).friends[0].status,'accepted');
await req('/api/challenge',a,{handle:'Phantom_02'});const inv=(await req('/api/lobby',b)).invites[0];
await req('/api/invites',c,{action:'accept',id:inv.id},403);
let id=(await req('/api/invites',b,{action:'accept',id:inv.id})).matchId;
const matchPath='/api/matches/'+id;let {match}=await req(matchPath,a);const white=match.yourSide===1?a:b,black=white===a?b:a;
assert.equal((await req('/api/lobby',a)).activeMatch,id);await req(matchPath,c,undefined,404);
await req(matchPath+'/move',black,{version:0,move:[52,36,0,0]},409);
await req(matchPath+'/move',white,{version:0,move:[52,20,0,0]},400);
const idx=t=>(8-Number(t[1]))*8+t.charCodeAt(0)-97;
for(const [user,from,to] of [[white,'f2','f3'],[black,'e7','e5'],[white,'g2','g4'],[black,'d8','h4']]){
  const result=await req(matchPath+'/move',user,{version:match.version,move:[idx(from),idx(to),0,0]});match=result.match;
}
assert.equal(match.status,'checkmate');assert.equal(match.winnerSide,-1);
assert.equal((await req('/api/lobby',a)).activeMatch,null);
assert.equal((await req('/api/stats',black)).stats.wins,1);assert.equal((await req('/api/stats',white)).stats.losses,1);
assert.equal((await req('/api/matchmake',c,{action:'find'})).queued,true);
id=(await req('/api/matchmake',d,{action:'find'})).matchId;assert.ok(id);
assert.equal((await req('/api/lobby',c)).activeMatch,id);
match=(await req('/api/matches/'+id,c)).match;
await req('/api/matches/'+id+'/resign',c,{version:match.version});
assert.equal((await req('/api/stats',d)).stats.wins,1);
assert.equal((await req('/api/stats',c)).stats.losses,1);
assert.equal((await req('/api/lobby',d)).activeMatch,null);
assert.equal((await req('/api/matchmake',c,{action:'find'})).queued,true);await req('/api/matchmake',c,{action:'cancel'});assert.equal((await req('/api/lobby',c)).queued,false);
console.log('PASS: registration, handle uniqueness, friend requests, friendship, invitations, authorization, real chess moves, checkmate, win/loss records, matchmaking, resignation, queue cancel');
DB.close();
