(() => {
  const C=window.ChessEngine,A=window.Arena,$=id=>document.getElementById(id);
  const symbols=['','♟','♞','♝','♜','♛','♚'], names=['','pawn','knight','bishop','rook','queen','king'],hardware=['','USB exploit','Hacker laptop','Signal router','Rack server','Compute core','Command mainframe'];
  let state=C.initial(),selected=-1,legal=[],history=[],gameStatus='active',mode='ai',busy=false,job=0,worker=null,repetition=new Map(),keyboardSquare=52,online=null;
  const notation=i=>'abcdefgh'[i%8]+(8-Math.floor(i/8));
  const sideName=side=>online?(side===1?online.white:online.black):(side===1?'GHOST':'PHANTOM');
  function key(s){return s.b.join(',')+'|'+s.turn+'|'+s.rights.join(',')+'|'+s.ep}
  function recount(){repetition=new Map();for(const s of [...history.map(h=>h.before),state]){const k=key(s);repetition.set(k,(repetition.get(k)||0)+1)}}
  function message(msg){$('message').textContent='› '+msg}
  function status(){if(online){gameStatus=online.status;return gameStatus}gameStatus=C.status(state);if((gameStatus==='active'||gameStatus==='check')&&(repetition.get(key(state))||0)>=3)gameStatus='draw';return gameStatus}
  function over(){return ['checkmate','stalemate','draw','resigned'].includes(gameStatus)}
  function captureInfo(side){const pieces=history.filter(h=>h.before.turn===side&&h.captured).map(h=>Math.abs(h.captured));return {symbols:pieces.map(p=>symbols[p]).join(' '),score:pieces.reduce((s,p)=>s+[0,1,3,3,5,9,0][p],0)}}
  function render(){
    status();
    let side=state.turn,name=sideName(side);
    $('turnChip').classList.toggle('pink',side===-1);
    $('turnLabel').textContent=over()?'OPERATION ENDED':busy?(online?'SENDING MOVE':'PHANTOM THINKING'):gameStatus==='check'?'CHECK / '+name:name+"'S TURN";
    $('whiteCard').classList.toggle('active',side===1&&!over());$('blackCard').classList.toggle('active',side===-1&&!over());
    $('whiteName').textContent=sideName(1);$('blackName').textContent=sideName(-1);$('logWhite').textContent=sideName(1);$('logBlack').textContent=sideName(-1);
    $('whiteName').title=sideName(1);$('blackName').title=sideName(-1);
    $('blackLabel').textContent=online?(online.yourSide===-1?'YOU / PURPLE':'RIVAL / PURPLE'):mode==='ai'?'AI / PURPLE':'PLAYER 2 / PURPLE';
    $('whiteLabel').textContent=online?(online.yourSide===1?'YOU / GREEN':'RIVAL / GREEN'):mode==='ai'?'YOU / GREEN':'PLAYER 1 / GREEN';
    $('difficultyWrap').style.display=mode==='ai'?'grid':'none';
    $('mode').disabled=!!online&&!over();$('mode').value=mode;
    $('connectionLabel').textContent=online?'ONLINE MATCH':'LOCAL MATCH READY';$('connectionDetail').textContent=online?'Synchronized network arena':'Local browser arena';
    $('sessionFooter').textContent=online?'ONLINE AUTOSAVE':'LOCAL AUTOSAVE';
    $('moveCount').textContent=String(history.length).padStart(2,'0');
    let w=captureInfo(1),b=captureInfo(-1);$('whiteScore').textContent=w.score;$('blackScore').textContent=b.score;$('whiteCaptures').textContent=w.symbols||'—';$('blackCaptures').textContent=b.symbols||'—';
    let rows=$('logRows');rows.replaceChildren();
    if(!history.length){const empty=document.createElement('div');empty.className='empty-log';empty.textContent='_ Awaiting first move.';rows.append(empty)}
    for(let i=0;i<history.length;i+=2){let row=document.createElement('div');row.className='log-row';for(let t of [String(Math.floor(i/2)+1).padStart(2,'0'),history[i].label,history[i+1]?.label||'—']){let s=document.createElement('span');s.textContent=t;row.append(s)}rows.append(row)}
    rows.scrollTop=rows.scrollHeight;$('undo').disabled=!!online||!history.length;
    $('newGame').textContent=online?(over()?'New practice game':'Resign match'):'⟳ New operation';
    $('newGame').disabled=online&&busy;
    let checkSq=C.in_check(state,state.turn)?state.b.indexOf(state.turn*6):-1;
    A.update(state,selected,selected<0?[]:legal.filter(m=>m[0]===selected).map(m=>m[1]),history.at(-1)?.move??null,checkSq);
    if(gameStatus==='checkmate')message(sideName(online?.winnerSide||-side)+' wins — checkmate. Network compromised.');
    else if(gameStatus==='resigned')message(sideName(online.winnerSide)+' wins — opponent resigned.');
    else if(gameStatus==='stalemate')message('Stalemate. Network locked.');
    else if(gameStatus==='draw')message('Draw. Neither hacker gains control.');
    else if(busy)message(online?'Transmitting move…':'PHANTOM is calculating an intrusion…');
    else if(online&&state.turn!==online.yourSide)message('Waiting for '+name+' to move.');
    else if(gameStatus==='check')message(name+' is in check. Protect your mainframe!');
    else if(selected!==-1)message(hardware[Math.abs(state.b[selected])].toUpperCase()+' · '+names[Math.abs(state.b[selected])]+' '+notation(selected)+'. Choose a highlighted tile.');
    else message('Select a '+(side===1?'green':'purple')+' piece to move.');
    $('board').setAttribute('aria-label','Chess board. '+name+' to move. '+(selected>=0?names[Math.abs(state.b[selected])]+' on '+notation(selected)+' selected.':'Use arrow keys and Enter or tap pieces.'));
  }
  function savePractice(){if(online)return;try{localStorage.setItem('eighth-rank-practice-v1',JSON.stringify({state,history,mode,difficulty:$('difficulty').value}))}catch{}}
  function restorePractice(){try{const data=JSON.parse(localStorage.getItem('eighth-rank-practice-v1')||'null');if(!data||!Array.isArray(data.state?.b)||data.state.b.length!==64||!Array.isArray(data.history)||!['ai','local'].includes(data.mode)||![1,-1].includes(data.state.turn))return;C.legal_moves(data.state);state=data.state;history=data.history;mode=data.mode;$('difficulty').value=['1','2','3'].includes(data.difficulty)?data.difficulty:'2';}catch{state=C.initial();history=[];mode='ai'}}
  function refresh(){legal=C.legal_moves(state);recount();savePractice();render()}
  function displayMove(m,captured,after,piece){
    if(m[3]===2)return 'O-O';if(m[3]===3)return 'O-O-O';
    const p=Math.abs(piece),prefix=p===1?'':('PNBRQK'[p-1]);const ending=C.status(after);
    return prefix+notation(m[0])+(captured?'×':'–')+notation(m[1])+(m[2]?'='+('PNBRQK'[m[2]-1]):'')+(ending==='checkmate'?'#':ending==='check'?'+':'');
  }
  function playLocal(m){
    if(!m)return;
    let captured=m[3]===1?state.b[m[1]+state.turn*8]:state.b[m[1]],next=C.apply_move(state,m);
    history.push({before:state,move:m,captured,label:displayMove(m,captured,next,state.b[m[0]])});
    state=next;selected=-1;busy=false;refresh();if(mode==='ai'&&state.turn===-1&&!over())scheduleAI();
  }
  async function sendRemote(action,data){
    if(!online||busy)return;const id=online.id,version=online.version;busy=true;render();
    try{const res=await Network.api('/api/matches/'+id+'/'+action,{...data,version});if(online?.id===id)syncOnline(res.match,true)}
    catch(e){if(online?.id===id){busy=false;render();message(e.message);try{const res=await Network.api('/api/matches/'+id);if(online?.id===id)syncOnline(res.match)}catch{}}}
  }
  function play(m){if(online)return sendRemote('move',{move:m});playLocal(m)}
  function selectSquare(i){
    if(busy||over()||(mode==='ai'&&state.turn===-1)||(online&&state.turn!==online.yourSide))return;
    keyboardSquare=i;
    if(selected===i){selected=-1;render();return}
    if(selected!==-1){let moves=legal.filter(m=>m[0]===selected&&m[1]===i);if(moves.length){if(moves.length>1)showPromotion(moves);else play(moves[0]);return}}
    if(Math.sign(state.b[i])===state.turn){selected=i;render()}
    else message('Select your own piece or a highlighted destination.');
  }
  A.onSelect(selectSquare);
  $('board').addEventListener('keydown',e=>{let delta={ArrowUp:-8,ArrowDown:8,ArrowLeft:-1,ArrowRight:1}[e.key];if(delta!==undefined){e.preventDefault();keyboardSquare=Math.max(0,Math.min(63,keyboardSquare+delta));message('Cursor: '+notation(keyboardSquare)+'. Press Enter to select.');return}if(e.key==='Enter'||e.key===' '){e.preventDefault();selectSquare(keyboardSquare)}});
  function scheduleAI(){
    busy=true;render();const id=++job,depth=Number($('difficulty').value);
    setTimeout(()=>{if(id!==job||mode!=='ai'||!busy)return;
      try{if(!worker){worker=new Worker('ai-worker.js');worker.onmessage=e=>{if(e.data.id!==job||!busy)return;playLocal(e.data.move)};worker.onerror=()=>{if(worker)worker.terminate();worker=null;if(busy&&mode==='ai')playLocal(C.choose_move(state,Math.min(depth,2)))}}
        worker.postMessage({state,depth,id});}catch(e){if(id===job)playLocal(C.choose_move(state,Math.min(depth,2)))}
    },260)
  }
  function cancelAI(){++job;busy=false;if(worker){worker.terminate();worker=null}}
  function reset(){cancelAI();online=null;state=C.initial();history=[];selected=-1;keyboardSquare=52;if(mode==='online')mode='ai';refresh()}
  function syncOnline(match,force=false){
    if(!match||online?.id!==match.id||(!force&&online.version>=match.version))return;
    online=match;state=match.state;history=match.history;selected=-1;busy=false;refresh();
  }
  function connectOnline(match){cancelAI();const fresh=online?.id!==match.id;online=match;state=match.state;history=match.history;selected=-1;busy=false;mode='online';if(fresh){A.reset();if(match.yourSide===-1)A.flip();$('viewLabel').textContent='PERSPECTIVE / 3D'}refresh()}
  function undo(){if(!history.length||online)return;cancelAI();let h=history.pop();state=h.before;if(mode==='ai'&&state.turn===-1&&history.length){h=history.pop();state=h.before}selected=-1;refresh()}
  function modal(title,html){$('modalTitle').textContent=title;$('modalContent').innerHTML=html;$('modal').showModal()}
  function close(){if($('modal').open)$('modal').close()}
  function confirmAction(title,body,text,onConfirm){
    modal(title,'<p>'+body+'</p><div class="dialog-actions"><button class="secondary-button" id="cancelReset">Keep playing</button><button class="primary-button" id="confirmReset">'+text+'</button></div>');
    $('cancelReset').onclick=close;$('confirmReset').onclick=()=>{close();onConfirm()};
  }
  function confirmReset(onConfirm){confirmAction('Start a new operation?','This will clear the current local match and its intrusion log.','Start new game',onConfirm)}
  function showPromotion(moves){modal('Upgrade your exploit','<p>Your USB exploit breached the final rank. Select its new hardware role.</p><div class="promotion-grid"></div>');let container=document.querySelector('.promotion-grid');for(let m of moves){const btn=document.createElement('button');btn.textContent=symbols[m[2]];btn.title=hardware[m[2]]+' ('+names[m[2]]+')';btn.setAttribute('aria-label','Promote to '+names[m[2]]);btn.onclick=()=>{close();play(m)};container.append(btn)}}
  $('closeModal').onclick=close;
  $('help').onclick=()=>modal('Chess protocol','<p><b>Green</b> plays first. <b>Purple</b> plays second. Each piece is a distinct piece of hacker hardware, with a chess symbol on its base.</p><ul><li>♙ USB exploit = pawn</li><li>♘ Hacker laptop = knight</li><li>♗ Signal router = bishop</li><li>♖ Rack server = rook</li><li>♕ Compute core = queen</li><li>♔ Command mainframe = king</li></ul><p>Tap a piece, then a highlighted square. Standard chess rules apply, including castling, en passant and promotion. Use the camera controls to rotate, flip, or switch to a top-down view.</p><p>Play AI or local games for practice; log in and visit Network for online matches and stats.</p>');
  $('undo').onclick=undo;
  $('newGame').onclick=()=>{if(online&&!over()){confirmAction('Resign this match?','Your opponent will receive a win and your online record will receive a loss.','Resign',()=>sendRemote('resign',{}));return}if(online){reset();return}history.length?confirmReset(reset):reset()};
  $('mode').onchange=e=>{const next=e.target.value;e.target.value=mode;if(next==='online')return;const change=()=>{mode=next;reset()};online?change():history.length?confirmReset(change):change()};
  $('rotateLeft').onclick=()=>A.rotate(-1);$('rotateRight').onclick=()=>A.rotate(1);
  $('topView').onclick=()=>{let top=A.top();$('viewLabel').textContent=top?'TOP VIEW / 2D':'PERSPECTIVE / 3D';$('topView').setAttribute('aria-pressed',String(top))};
  $('flip').onclick=()=>A.flip();
  window.Game={connectOnline,syncOnline,onlineId:()=>online?.id||null,onlineActive:()=>!!online&&!over(),practice:()=>{mode='ai';reset()},notify:message};
  $('difficulty').addEventListener('change',savePractice);restorePractice();refresh();if(mode==='ai'&&state.turn===-1&&!over())scheduleAI();
})();
