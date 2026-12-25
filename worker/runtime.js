const Engine=globalThis.ChessEngine;
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new HttpError(status,message)};
const now=()=>Date.now();
const done=s=>!['active','check'].includes(s);
const key=s=>s.b.join(',')+'|'+s.turn+'|'+s.rights.join(',')+'|'+s.ep;
const notation=i=>'abcdefgh'[i%8]+(8-Math.floor(i/8));
const validHandle=h=>typeof h==='string'&&/^[A-Za-z0-9_]{3,20}$/.test(h.trim());
const query=(db,sql,...params)=>db.prepare(sql).bind(...params);
const first=async(db,sql,...params)=>query(db,sql,...params).first();
const all=async(db,sql,...params)=>(await query(db,sql,...params).all()).results;
const run=async(db,sql,...params)=>query(db,sql,...params).run();
const active=async(db,id)=>first(db,'SELECT match_id AS id FROM active_slots WHERE player_id=?',id);
const identity=req=>req.headers.get('oai-authenticated-user-id');
const getPlayer=(db,id)=>first(db,'SELECT id,handle,created_at FROM players WHERE id=?',id);
const publicPlayer=p=>p?{handle:p.handle,createdAt:p.created_at}:null;
async function handleBody(req){const len=Number(req.headers.get('Content-Length')||0);if(len>8192)fail(413,'Request too large.');try{let body=await req.json();if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'Invalid request.');return body}catch(e){if(e instanceof HttpError)throw e;fail(400,'Invalid request.')}}
async function requirePlayer(db,id){if(!id)fail(401,'Sign in to enter the network.');const p=await getPlayer(db,id);if(!p)fail(403,'Register a hacker handle first.');return p}
async function byHandle(db,h){if(!validHandle(h))fail(400,'Enter a valid hacker handle.');const p=await first(db,'SELECT id,handle FROM players WHERE handle=? COLLATE NOCASE',h.trim());if(!p)fail(404,'Hacker not found.');return p}
function pair(a,b){return a<b?[a,b]:[b,a]}
async function matchDetail(db,id,uid){
  const m=await first(db,'SELECT m.*,w.handle AS white,b.handle AS black FROM matches m JOIN players w ON w.id=m.white_id JOIN players b ON b.id=m.black_id WHERE m.id=? AND (m.white_id=? OR m.black_id=?)',id,uid,uid);
  if(!m)fail(404,'Match not found.');
  return {id:m.id,white:m.white,black:m.black,yourSide:m.white_id===uid?1:-1,state:JSON.parse(m.state),history:JSON.parse(m.history),status:m.status,winnerSide:m.winner_id?(m.winner_id===m.white_id?1:-1):null,version:m.version,mode:m.mode,updatedAt:m.updated_at};
}
async function createMatch(db,p1,p2,mode,inviteId){
  if(p1===p2)fail(400,'Choose another player.');
  if(await active(db,p1)||await active(db,p2))fail(409,'A player is already in an active match.');
  const id=crypto.randomUUID(),time=now(),state=JSON.stringify(Engine.initial()),white=crypto.getRandomValues(new Uint8Array(1))[0]%2?p1:p2,black=white===p1?p2:p1;
  const stmts=[query(db,'INSERT INTO matches(id,white_id,black_id,state,history,status,mode,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',id,white,black,state,'[]','active',mode,time,time),query(db,'INSERT INTO active_slots(player_id,match_id) VALUES (?,?),(?,?)',white,id,black,id),query(db,'DELETE FROM queue WHERE player_id IN (?,?)',white,black)];
  if(inviteId)stmts.push(query(db,"UPDATE invites SET status='accepted',match_id=? WHERE id=? AND status='pending'",id,inviteId));
  try{await db.batch(stmts)}catch(e){if(await active(db,p1)||await active(db,p2))fail(409,'A player has already joined another match.');throw e}
  return id;
}
function labelMove(m,captured,after,piece,end){
  if(m[3]===2)return 'O-O';if(m[3]===3)return 'O-O-O';
  const p=Math.abs(piece),prefix=p===1?'':'PNBRQK'[p-1];
  return prefix+notation(m[0])+(captured?'×':'–')+notation(m[1])+(m[2]?'='+'PNBRQK'[m[2]-1]:'')+(end==='checkmate'?'#':end==='check'?'+':'');
}
async function updateMatch(db,id,uid,body,resign){
  const m=await first(db,'SELECT * FROM matches WHERE id=? AND (white_id=? OR black_id=?)',id,uid,uid);if(!m)fail(404,'Match not found.');if(done(m.status))fail(409,'This game is already over.');
  if(!Number.isInteger(body.version)||body.version!==m.version)fail(409,'Position changed. Please retry.');
  const side=m.white_id===uid?1:-1, state=JSON.parse(m.state),history=JSON.parse(m.history);
  let next=state, status='resigned',winner=side===1?m.black_id:m.white_id;
  if(!resign){
    if(state.turn!==side)fail(409,'It is not your turn.');
    if(!Array.isArray(body.move)||body.move.length!==4||!body.move.every(Number.isInteger))fail(400,'Invalid move.');
    const move=Engine.legal_moves(state).find(x=>x.every((v,i)=>v===body.move[i]));if(!move)fail(400,'Illegal move.');
    const captured=move[3]===1?state.b[move[1]+state.turn*8]:state.b[move[1]];
    next=Engine.apply_move(state,move);status=Engine.status(next);
    const repetition=[...history.map(h=>h.before),state,next].filter(s=>key(s)===key(next)).length;
    if((status==='active'||status==='check')&&repetition>=3)status='draw';
    history.push({before:state,move,captured,label:labelMove(move,captured,next,state.b[move[0]],status)});
    winner=status==='checkmate'?(side===1?m.white_id:m.black_id):null;
  }
  const vers=m.version+1;
  const statements=[query(db,"UPDATE matches SET state=?,history=?,status=?,winner_id=?,version=?,updated_at=? WHERE id=? AND version=? AND status IN ('active','check')",JSON.stringify(next),JSON.stringify(history),status,winner,vers,now(),id,m.version)];
  if(done(status))statements.push(query(db,"DELETE FROM active_slots WHERE match_id=? AND EXISTS (SELECT 1 FROM matches WHERE id=? AND version=? AND status NOT IN ('active','check'))",id,id,vers));
  const result=await db.batch(statements);if(!result[0].meta.changes)fail(409,'Position changed. Please retry.');
  return matchDetail(db,id,uid);
}
async function api(req,env,url){
  const db=env.DB;if(!db)fail(503,'Network database is unavailable. Please try again.');
  const uid=identity(req),path=url.pathname,method=req.method;
  if(method!=='GET'&&method!=='POST')fail(405,'Method not allowed.');
  if(method==='POST'){
    const origin=req.headers.get('Origin');
    if(origin&&origin!==url.origin)fail(403,'Cross-origin request denied.');
    if(!req.headers.get('content-type')?.toLowerCase().includes('application/json'))fail(415,'JSON required.');
  }
  if(path==='/api/me'&&method==='GET')return json({signedIn:!!uid,player:uid?publicPlayer(await getPlayer(db,uid)):null});
  if(path==='/api/register'&&method==='POST'){
    if(!uid)fail(401,'Sign in before registering.');
    let body=await handleBody(req);
    if(!validHandle(body.handle))fail(400,'Use 3–20 letters, numbers or underscores.');
    const existing=await getPlayer(db,uid);if(existing)return json({player:publicPlayer(existing)});
    try{await run(db,'INSERT INTO players(id,handle,created_at) VALUES(?,?,?)',uid,body.handle.trim(),now())}
    catch(e){if(await first(db,'SELECT id FROM players WHERE handle=? COLLATE NOCASE',body.handle.trim()))fail(409,'That hacker handle is taken.');throw e}
    return json({player:publicPlayer(await getPlayer(db,uid))},201);
  }
  const player=await requirePlayer(db,uid);
  if(path==='/api/lobby'&&method==='GET'){
    const f=await all(db,'SELECT p.handle,f.status,f.requester FROM friendships f JOIN players p ON p.id=CASE WHEN f.a=? THEN f.b ELSE f.a END WHERE f.a=? OR f.b=? ORDER BY f.status,p.handle',uid,uid,uid);
    const inv=await all(db,"SELECT i.id,i.status,i.sender,i.created_at,p.handle FROM invites i JOIN players p ON p.id=CASE WHEN i.sender=? THEN i.recipient ELSE i.sender END WHERE (i.sender=? OR i.recipient=?) AND i.status='pending' AND i.created_at>? ORDER BY i.created_at DESC LIMIT 30",uid,uid,uid,now()-900000);
    const q=await first(db,'SELECT seen_at FROM queue WHERE player_id=? AND seen_at>?',uid,now()-45000);
    return json({friends:f.map(v=>({handle:v.handle,status:v.status,incoming:v.requester!==uid})),invites:inv.map(v=>({id:v.id,handle:v.handle,incoming:v.sender!==uid,createdAt:v.created_at})),activeMatch:(await active(db,uid))?.id||null,queued:!!q});
  }
  if(path==='/api/search'&&method==='GET'){
    const term=(url.searchParams.get('q')||'').trim();if(term.length<2||!/^[A-Za-z0-9_]{2,20}$/.test(term))return json({players:[]});
    const rows=await all(db,"SELECT handle FROM players WHERE instr(lower(handle),lower(?))=1 AND id<>? ORDER BY handle LIMIT 12",term,uid);return json({players:rows.map(r=>r.handle)});
  }
  if(path==='/api/friends'&&method==='POST'){
    const body=await handleBody(req),p=await byHandle(db,body.handle);if(p.id===uid)fail(400,'You cannot add yourself.');
    const [a,b]=pair(uid,p.id),rel=await first(db,'SELECT * FROM friendships WHERE a=? AND b=?',a,b);
    if(body.action==='add'){
      if(rel)fail(409,rel.status==='accepted'?'Already friends.':'A friend request is already pending.');
      const ct=await first(db,"SELECT COUNT(*) AS n FROM friendships WHERE requester=? AND status='pending'",uid);
      if(ct.n>=30)fail(429,'Too many pending friend requests.');
      await run(db,"INSERT INTO friendships(a,b,requester,status,updated_at) VALUES(?,?,?,'pending',?)",a,b,uid,now());
    }else if(body.action==='accept'){
      if(!rel||rel.status!=='pending'||rel.requester===uid)fail(409,'No incoming request.');
      await run(db,"UPDATE friendships SET status='accepted',updated_at=? WHERE a=? AND b=? AND status='pending'",now(),a,b);
    }else if(body.action==='remove'){
      await db.batch([query(db,'DELETE FROM friendships WHERE a=? AND b=?',a,b),query(db,"UPDATE invites SET status='cancelled' WHERE status='pending' AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?))",uid,p.id,p.id,uid)]);
    }else fail(400,'Unknown action.');
    return json({ok:true});
  }
  if(path==='/api/challenge'&&method==='POST'){
    const body=await handleBody(req),p=await byHandle(db,body.handle),[a,b]=pair(uid,p.id);
    if(!(await first(db,"SELECT 1 FROM friendships WHERE a=? AND b=? AND status='accepted'",a,b)))fail(403,'Add and accept this hacker as a friend first.');
    if(await active(db,uid)||await active(db,p.id))fail(409,'A player is already in a match.');
    if(await first(db,"SELECT 1 FROM invites WHERE sender=? AND recipient=? AND status='pending' AND created_at>?",uid,p.id,now()-900000))fail(409,'Challenge already sent.');
    await run(db,"INSERT INTO invites(id,sender,recipient,status,created_at) VALUES(?,?,?,'pending',?)",crypto.randomUUID(),uid,p.id,now());
    return json({ok:true});
  }
  if(path==='/api/invites'&&method==='POST'){
    const body=await handleBody(req);if(typeof body.id!=='string')fail(400,'Invalid challenge.');
    const inv=await first(db,"SELECT * FROM invites WHERE id=? AND status='pending' AND created_at>?",body.id,now()-900000);if(!inv)fail(404,'Challenge expired.');
    if(body.action==='accept'){
      if(inv.recipient!==uid)fail(403,'Only the invited player can accept.');
      const [a,b]=pair(inv.sender,inv.recipient);if(!(await first(db,"SELECT 1 FROM friendships WHERE a=? AND b=? AND status='accepted'",a,b)))fail(409,'Friendship no longer active.');
      const id=await createMatch(db,inv.sender,uid,'friend',inv.id);
      return json({matchId:id});
    }
    if((body.action==='decline'&&inv.recipient===uid)||(body.action==='cancel'&&inv.sender===uid)){await run(db,"UPDATE invites SET status=? WHERE id=? AND status='pending'",body.action==='decline'?'declined':'cancelled',inv.id);return json({ok:true})}
    fail(403,'Action not allowed.');
  }
  if(path==='/api/matchmake'&&method==='POST'){
    const body=await handleBody(req);
    if(body.action==='cancel'){await run(db,'DELETE FROM queue WHERE player_id=?',uid);return json({queued:false})}
    const existing=await active(db,uid);if(existing)return json({matchId:existing.id,queued:false});
    const stamp=now();await run(db,'INSERT INTO queue(player_id,joined_at,seen_at) VALUES(?,?,?) ON CONFLICT(player_id) DO UPDATE SET joined_at=CASE WHEN queue.seen_at<? THEN excluded.joined_at ELSE queue.joined_at END,seen_at=excluded.seen_at',uid,stamp,stamp,stamp-45000);
    const candidate=await first(db,'SELECT q.player_id FROM queue q LEFT JOIN active_slots a ON q.player_id=a.player_id WHERE q.player_id<>? AND q.seen_at>? AND a.player_id IS NULL ORDER BY q.joined_at LIMIT 1',uid,stamp-45000);
    if(candidate){try{return json({matchId:await createMatch(db,uid,candidate.player_id,'random'),queued:false})}catch(e){if(!(e instanceof HttpError)||e.status!==409)throw e;const current=await active(db,uid);if(current)return json({matchId:current.id,queued:false})}}
    return json({queued:true});
  }
  const matchPath=path.match(/^\/api\/matches\/([a-f0-9-]{36})(?:\/(move|resign))?$/i);
  if(matchPath){
    const [,id,action]=matchPath;
    if(method==='GET'&&!action)return json({match:await matchDetail(db,id,uid)});
    if(method==='POST'&&action)return json({match:await updateMatch(db,id,uid,await handleBody(req),action==='resign')});
  }
  if(path==='/api/stats'&&method==='GET'){
    const rows=await all(db,"SELECT m.id,m.status,m.winner_id,m.white_id,m.black_id,m.mode,m.updated_at,w.handle AS white,b.handle AS black FROM matches m JOIN players w ON w.id=m.white_id JOIN players b ON b.id=m.black_id WHERE (white_id=? OR black_id=?) AND m.status NOT IN ('active','check') ORDER BY m.updated_at DESC LIMIT 30",uid,uid);
    const tally=await first(db,"SELECT COUNT(*) AS games,COALESCE(SUM(CASE WHEN winner_id=? THEN 1 ELSE 0 END),0) AS wins,COALESCE(SUM(CASE WHEN winner_id IS NOT NULL AND winner_id<>? THEN 1 ELSE 0 END),0) AS losses,COALESCE(SUM(CASE WHEN winner_id IS NULL THEN 1 ELSE 0 END),0) AS draws FROM matches WHERE (white_id=? OR black_id=?) AND status NOT IN ('active','check')",uid,uid,uid,uid);
    return json({stats:tally,matches:rows.map(m=>({opponent:m.white_id===uid?m.black:m.white,result:m.winner_id?(m.winner_id===uid?'Win':'Loss'):'Draw',status:m.status,mode:m.mode,date:m.updated_at}))});
  }
  fail(404,'Network endpoint not found.');
}
export default {async fetch(req,env){
  try{const url=new URL(req.url);if(url.pathname.startsWith('/api/'))return await api(req,env,url);
    const name=url.pathname==='/'||['/login','/register','/network','/stats'].includes(url.pathname)?'index.html':url.pathname.substring(1);
    if(!Object.hasOwn(ASSETS,name))return new Response('Not found',{status:404});
    const mime=name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'text/javascript';
    return new Response(ASSETS[name],{headers:{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()'}});
  }catch(e){if(e instanceof HttpError)return json({error:e.message},e.status);console.error('EIGHTH_RANK_API',e?.message||'Unexpected error');return json({error:'Network request failed. Please try again.'},500)}
}};
