(() => {
  const $=id=>document.getElementById(id);
  let me=null,lobby=null,queueing=false,polling=false,routeName='play',searchBusy=false,lastMatch=null;
  async function api(path,body){
    let response;
    try{response=await fetch(path,body===undefined?{credentials:'same-origin',cache:'no-store'}:{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}
    catch{throw new Error('Network unavailable. Check your connection.')}
    const data=await response.json().catch(()=>({error:'Network service is unavailable.'}));
    if(!response.ok)throw new Error(data.error||'Request failed.');
    return data;
  }
  function showNotice(id,text,style=''){const el=$(id);el.textContent=text;el.hidden=!text;el.className='notice '+style}
  function actionButton(label,fn,primary=false){let b=document.createElement('button');b.type='button';b.className=primary?'primary-button':'secondary-button';b.textContent=label;b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){showNotice('networkNotice',e.message,'error')}finally{b.disabled=false}};return b}
  function person(handle,sub,actions){let row=document.createElement('div');row.className='person-row';let info=document.createElement('div');info.className='info';let avatar=document.createElement('span');avatar.className='person-avatar';avatar.textContent=handle.slice(0,2).toUpperCase();let txt=document.createElement('div'),name=document.createElement('div'),desc=document.createElement('div');name.className='handle';name.textContent=handle;desc.className='sub';desc.textContent=sub||'';txt.append(name,desc);info.append(avatar,txt);let controls=document.createElement('div');controls.className='person-actions';controls.append(...actions);row.append(info,controls);return row}
  function empty(el,text){let p=document.createElement('p');p.className='empty';p.textContent=text;el.append(p)}
  function authUI(){
    $('authLoading').hidden=!!me;$('authSignedOut').hidden=!me||me.signedIn;$('authRegister').hidden=!me?.signedIn||!!me.player;$('authProfile').hidden=!me?.player;
    $('accountName').textContent=me?.player?.handle|| (me?.signedIn?'Register':'Login');if(me?.player)$('profileHandle').textContent=me.player.handle;
    $('networkGate').hidden=!!me?.player;$('networkContent').hidden=!me?.player;
    $('statsGate').hidden=!!me?.player;$('statsContent').hidden=!me?.player;
  }
  async function loadMe(){
    try{me=await api('/api/me');authUI();if(me.player){if(routeName==='network')await refreshLobby(false);if(routeName==='stats')await loadStats()}}
    catch(e){me={signedIn:false,player:null};authUI();showNotice('authNotice',e.message,'error')}
  }
  async function mutateFriend(handle,action){await api('/api/friends',{handle,action});showNotice('networkNotice',action==='add'?'Friend request sent.':action==='accept'?'Friend added.':'Friend request or friendship removed.','good');await refreshLobby(false);if($('searchHandle').value.trim().length>=2)await searchPlayers()}
  async function challenge(handle){await api('/api/challenge',{handle});showNotice('networkNotice','Challenge sent to '+handle+'.','good');await refreshLobby(false)}
  async function inviteAction(inv,action){const res=await api('/api/invites',{id:inv.id,action});if(res.matchId){await enterMatch(res.matchId);return}showNotice('networkNotice',action==='decline'?'Challenge declined.':'Challenge cancelled.','good');await refreshLobby(false)}
  function renderLobby(data){
    const friends=$('friendList'),requests=$('friendRequests'),challenges=$('challengeList');friends.replaceChildren();requests.replaceChildren();challenges.replaceChildren();
    const accepted=data.friends.filter(f=>f.status==='accepted'),pending=data.friends.filter(f=>f.status==='pending');
    $('friendCount').textContent=accepted.length;
    if(!accepted.length)empty(friends,'No friends yet. Search for a hacker handle above.');
    for(const f of accepted)friends.append(person(f.handle,'Connected',[actionButton('Challenge',()=>challenge(f.handle),true),actionButton('Remove',()=>mutateFriend(f.handle,'remove'))]));
    if(!pending.length)empty(requests,'No pending friend requests.');
    for(const f of pending)requests.append(person(f.handle,f.incoming?'Incoming request':'Request sent',f.incoming?[actionButton('Accept',()=>mutateFriend(f.handle,'accept'),true),actionButton('Decline',()=>mutateFriend(f.handle,'remove'))]:[actionButton('Cancel',()=>mutateFriend(f.handle,'remove'))]));
    $('challengeCount').textContent=data.invites.length;
    if(!data.invites.length)empty(challenges,'No pending challenges.');
    for(const inv of data.invites)challenges.append(person(inv.handle,inv.incoming?'Challenged you':'Challenge sent',inv.incoming?[actionButton('Accept',()=>inviteAction(inv,'accept'),true),actionButton('Decline',()=>inviteAction(inv,'decline'))]:[actionButton('Cancel',()=>inviteAction(inv,'cancel'))]));
    const active=!!data.activeMatch;
    $('activeTitle').textContent=active?'Battle in progress':'No active match';
    $('activeDescription').textContent=active?'Return to the synchronized arena to continue your match.':'Challenge a friend or enter matchmaking.';
    $('resumeMatch').disabled=!active;
    $('findMatch').disabled=active||queueing;
    $('cancelMatch').hidden=!queueing;
    $('queueStatus').textContent=active?'A match is already active.':queueing?'Searching for a live opponent…':'Ready to search.';
    $('queueStatus').className='notice '+(queueing?'good':'');
  }
  async function refreshLobby(auto=true){
    if(!me?.player)return;
    const data=await api('/api/lobby'),previous=lobby?.activeMatch;
    lobby=data;
    if(data.activeMatch){queueing=false;if(auto&&!previous&&Game.onlineId()!==data.activeMatch&&lastMatch!==data.activeMatch){await enterMatch(data.activeMatch);return}}
    else if(data.queued)queueing=true;
    renderLobby(data);
  }
  async function searchPlayers(){
    if(searchBusy)return;let term=$('searchHandle').value.trim();
    if(term.length<2)return;
    searchBusy=true;let target=$('searchResults');target.textContent='Searching…';
    try{const data=await api('/api/search?q='+encodeURIComponent(term));target.replaceChildren();if(!data.players.length)empty(target,'No hackers found. Check the spelling.');
      for(let handle of data.players){let selected=lobby?.friends.find(f=>f.handle.toLowerCase()===handle.toLowerCase());target.append(person(handle,selected?(selected.status==='accepted'?'Already friends':'Request pending'):'Hacker',[selected?actionButton('Connected',async()=>{},false):actionButton('Add friend',()=>mutateFriend(handle,'add'),true)]));if(selected)target.lastChild.querySelector('button').disabled=true}
    }catch(e){target.replaceChildren();empty(target,e.message)}finally{searchBusy=false}
  }
  async function enterMatch(id){
    if(!id)return;
    const res=await api('/api/matches/'+id);
    queueing=false;lastMatch=id;Game.connectOnline(res.match);location.hash='play';showNotice('networkNotice','');
  }
  async function findMatch(){
    if(queueing)return;
    queueing=true;if(lobby)renderLobby(lobby);showNotice('networkNotice','');
    try{const data=await api('/api/matchmake',{action:'find'});if(data.matchId){await enterMatch(data.matchId);return}queueing=data.queued;await refreshLobby(false)}
    catch(e){queueing=false;if(lobby)renderLobby(lobby);showNotice('networkNotice',e.message,'error')}
  }
  async function cancelMatch(){
    queueing=false;
    try{await api('/api/matchmake',{action:'cancel'});await refreshLobby(false)}catch(e){showNotice('networkNotice',e.message,'error')}
  }
  async function loadStats(){
    if(!me?.player)return;
    try{const data=await api('/api/stats'),s=data.stats;for(let [id,x] of [['statGames',s.games],['statWins',s.wins],['statLosses',s.losses],['statDraws',s.draws],['statRate',s.games?Math.round(s.wins/s.games*100)+'%':'0%']])$(id).textContent=x;
      const rows=$('statsRows');rows.replaceChildren();$('statsEmpty').hidden=data.matches.length>0;
      for(let m of data.matches){const tr=document.createElement('tr');const date=new Intl.DateTimeFormat(undefined,{dateStyle:'medium'}).format(new Date(m.date));for(let [i,v] of [m.opponent,m.result,m.status==='resigned'?'Resignation':m.status[0].toUpperCase()+m.status.slice(1),m.mode==='friend'?'Friend':'Random',date].entries()){const td=document.createElement('td');td.textContent=v;if(i===1)td.className=m.result==='Win'?'win-result':m.result==='Loss'?'loss-result':'';tr.append(td)}rows.append(tr)}
      showNotice('statsNotice','');
    }catch(e){showNotice('statsNotice',e.message,'error')}
  }
  function route(){
    const hash=location.hash.slice(1),fromPath=location.pathname.slice(1);
    routeName=['play','network','stats','login'].includes(hash)?hash:['network','stats','login','register'].includes(fromPath)?(fromPath==='register'?'login':fromPath):'play';
    for(let name of ['play','network','stats','login']){let page=$(name==='play'?'arenaPage':name+'Page');page.hidden=routeName!==name;let nav=$(name==='play'?'navPlay':name==='network'?'navNetwork':name==='stats'?'navStats':'accountLink');nav.classList.toggle('active',routeName===name);if(routeName===name)nav.setAttribute('aria-current','page');else nav.removeAttribute('aria-current')}
    if(routeName==='network'&&me?.player)refreshLobby(false).catch(e=>showNotice('networkNotice',e.message,'error'));
    if(routeName==='stats'&&me?.player)loadStats();
    window.scrollTo(0,0);
  }
  async function tick(){
    if(polling||!me?.player||document.hidden)return;polling=true;
    try{
      if(queueing){const data=await api('/api/matchmake',{action:'find'});if(data.matchId){await enterMatch(data.matchId);return}queueing=data.queued}
      if(routeName==='network'||queueing)await refreshLobby(true);
      const id=Game.onlineId();if(id&&Game.onlineActive()){const res=await api('/api/matches/'+id);Game.syncOnline(res.match);if(!Game.onlineActive()&&routeName==='stats')await loadStats()}
    }catch(e){if(routeName==='network')showNotice('networkNotice',e.message,'error');if(routeName==='play'&&Game.onlineActive())Game.notify('Connection interrupted. Retrying…')}
    finally{polling=false}
  }
  $('registerForm').onsubmit=async e=>{e.preventDefault();const btn=e.currentTarget.querySelector('button');btn.disabled=true;try{const data=await api('/api/register',{handle:$('handle').value.trim()});me={signedIn:true,player:data.player};authUI();showNotice('authNotice','Profile created.','good');location.hash='network'}catch(e){showNotice('authNotice',e.message,'error')}finally{btn.disabled=false}};
  $('friendSearch').onsubmit=e=>{e.preventDefault();searchPlayers()};
  $('practiceLink').onclick=()=>{if(Game.onlineId())Game.practice()};$('findMatch').onclick=findMatch;$('cancelMatch').onclick=cancelMatch;$('resumeMatch').onclick=()=>enterMatch(lobby?.activeMatch).catch(e=>showNotice('networkNotice',e.message,'error'));
  window.addEventListener('hashchange',route);
  window.Network={api};
  route();authUI();loadMe();setInterval(tick,2000);
})();
