(() => {
  const canvas=document.getElementById('board'), ctx=canvas.getContext('2d');
  let W=0,H=0,scale=1,cx=0,cy=0,DPR=1,yaw=-0.12,pitch=0.98,targets=[],faces=[],piecesDrawn=[],game={b:Array(64).fill(0),turn:1},selected=-1,valid=[],last=null,check=-1,top=false;
  const TAU=Math.PI*2;
  const themes={1:{body:'#55ab52',dark:'#193c28',edge:'#75ff50',light:'#ccffae',label:'#d7ffce'},'-1':{body:'#9165ce',dark:'#36234f',edge:'#be7cff',light:'#e2c6ff',label:'#f2ddff'}};
  function project(v){
    let [x,y,z]=v, angle=top?Math.round(yaw/(Math.PI/2))*(Math.PI/2):yaw, X=x*Math.cos(angle)-z*Math.sin(angle), Z=x*Math.sin(angle)+z*Math.cos(angle),Y=y*Math.cos(pitch)-Z*Math.sin(pitch), depth=Z*Math.cos(pitch)+y*Math.sin(pitch);
    const f=top?1:15/(15-depth);
    return {x:cx+X*scale*f,y:cy-Y*scale*f,depth};
  }
  function polygon(ps){ctx.beginPath();ctx.moveTo(ps[0].x,ps[0].y);for(let p of ps.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();}
  function stroke3(pts,color,width=1){const ps=pts.map(project);ctx.beginPath();ctx.moveTo(ps[0].x,ps[0].y);for(let p of ps.slice(1))ctx.lineTo(p.x,p.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
  function flat(pts,color,stroke,width=1){const ps=pts.map(project);polygon(ps);ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}return ps}
  function shade(hex,f){const c=parseInt(hex.slice(1),16);const col=[c>>16,(c>>8)&255,c&255].map(v=>Math.round(Math.max(0,Math.min(255,v*f))));return 'rgb('+col.join(',')+')'}
  function face(pts,color,owner=-1,lum=null,outline=false){
    const a=pts[0],b=pts[1],c=pts[2], u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;
    const normal=n.map(k=>k/l), diffuse=Math.abs(normal[0]*-.36+normal[1]*.86+normal[2]*.36);
    const pp=pts.map(project);faces.push({p:pp,d:pp.reduce((s,x)=>s+x.depth,0)/pp.length,color:shade(color,lum===null?.54+.60*diffuse:lum),owner,outline});
  }
  function flush(hit=false){faces.sort((a,b)=>a.d-b.d);for(let f of faces){polygon(f.p);ctx.fillStyle=f.color;ctx.fill();if(f.outline){ctx.strokeStyle='#08131d66';ctx.lineWidth=.65;ctx.stroke()}if(hit&&f.owner>=0)piecesDrawn.push(f)}faces=[]}
  function box(x,z,y,w,d,h,col,topCol=null,owner=-1){
    const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2,y1=y+h;
    let pts=[[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]];
    for(let [i,f] of [[0,[0,1,5,4]],[1,[1,2,6,5]],[2,[2,3,7,6]],[3,[3,0,4,7]],[4,[4,5,6,7]]])face(f.map(k=>pts[k]),i===4&&topCol?topCol:col,owner,i===4?1:null,true);
  }
  function lathe(x,z,rings,theme,owner,n=12,rot=0){
    const rr=rings.map(([y,r,material])=>({material,p:Array.from({length:n},(_,i)=>[x+Math.cos(rot+i*TAU/n)*r,y,z+Math.sin(rot+i*TAU/n)*r])}));
    for(let j=1;j<rr.length;j++){let a=rr[j-1],b=rr[j],c=theme[b.material]||theme.body;for(let i=0;i<n;i++){let k=(i+1)%n;face([a.p[i],a.p[k],b.p[k],b.p[i]],c,owner,b.material==='edge'?1.12:null,true)}}
    const t=rr[rr.length-1];face(t.p,theme[t.material]||theme.body,owner,1.04,true);
  }
  function prism(poly,x,z,width,theme,owner){
    const a=poly.map(([dx,y])=>[x+dx,y,z-width/2]), b=poly.map(([dx,y])=>[x+dx,y,z+width/2]);
    face(a,theme.body,owner,null,true);face(b,theme.body,owner,null,true);
    for(let i=0;i<a.length;i++){let j=(i+1)%a.length;face([a[i],a[j],b[j],b[i]],i%3===0?theme.edge:theme.dark,owner,null,true)}
  }
  function square(i,small=0,y=.03){const x=i%8-3.5,z=Math.floor(i/8)-3.5,s=.5-small;return [[x-s,y,z-s],[x+s,y,z-s],[x+s,y,z+s],[x-s,y,z+s]]}
  function ring(x,z,r,y,color,width=1){const pts=[];for(let i=0;i<=36;i++)pts.push([x+Math.cos(i*TAU/36)*r,y,z+Math.sin(i*TAU/36)*r]);stroke3(pts,color,width)}
  function deviceFace(x,z,y,w,h,t,owner){
    // Front-facing OLED panel and three illuminated status bars.
    face([[x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z]],'#071119',owner,1,false);
    for(let n=0;n<3;n++){const yy=y+h*.2+n*h*.23;face([[x-w*.35,yy,z+.004],[x+w*(.32-n*.09),yy,z+.004],[x+w*(.32-n*.09),yy+h*.08,z+.004],[x-w*.35,yy+h*.08,z+.004]],t.edge,owner,1.15,false);}
  }
  function piece(i,value){
    const x=i%8-3.5,z=Math.floor(i/8)-3.5,p=Math.abs(value),t=themes[Math.sign(value)];
    // The glowing docking pad unifies very different hardware models.
    lathe(x,z,[[.035,.31,'dark'],[.075,.35,'body'],[.10,.35,'edge'],[.15,.31,'dark'],[.19,.27,'body']],t,i,8,Math.PI/8);
    if(p===1){ // USB exploits / pawns
      box(x,z,.18,.34,.29,.54,t.dark,t.body,i);
      box(x,z+.015,.24,.28,.32,.32,t.body,t.edge,i);
      box(x,z,.69,.23,.22,.25,'#9ca9b2','#cedbe1',i);
      box(x-.059,z+.117,.765,.044,.018,.075,'#18232e','#18232e',i);
      box(x+.059,z+.117,.765,.044,.018,.075,'#18232e','#18232e',i);
      box(x,z+.18,.35,.17,.018,.055,t.edge,t.light,i);
    } else if(p===2){ // Laptop / knight
      box(x,z,.18,.65,.55,.11,t.dark,t.edge,i);
      box(x,z+.08,.29,.53,.30,.04,t.body,t.dark,i);
      for(let r=0;r<3;r++)for(let c=0;c<5;c++)box(x+(c-2)*.09,z+.03+r*.071,.33,.06,.045,.015,t.edge,t.body,i);
      const a=[x-.30,.32,z-.20],b=[x+.30,.32,z-.20],c=[x+.30,1.05,z-.34],d=[x-.30,1.05,z-.34];
      face([a,b,c,d],t.edge,i,1.05,true);
      face([[x-.25,.38,z-.185],[x+.25,.38,z-.185],[x+.25,.98,z-.315],[x-.25,.98,z-.315]],'#08121c',i,1,true);
      for(let k=0;k<4;k++){let yy=.44+k*.11,zz=z-.19-(yy-.38)*.18;face([[x-.19,yy,zz],[x+.15-(k%2)*.12,yy,zz],[x+.15-(k%2)*.12,yy+.035,zz-.006],[x-.19,yy+.035,zz-.006]],t.edge,i,1.13,false)}
      box(x,z,.29,.54,.07,.06,t.body,t.light,i);
    } else if(p===3){ // Signal router / bishop
      box(x,z,.18,.50,.46,.25,t.dark,t.body,i);
      box(x,z+.20,.29,.43,.03,.075,t.edge,t.light,i);
      for(let k=0;k<3;k++)box(x-.14+k*.14,z-.10,.42,.05,.05,.83-k*.095,t.body,t.light,i);
      lathe(x,z,[[.43,.12,'body'],[.69,.11,'dark'],[.94,.20,'edge'],[1.13,.045,'light']],t,i,6);
      for(let k=0;k<3;k++)box(x-.15+k*.15,z+.245,.22,.045,.023,.05,t.edge,t.light,i);
    } else if(p===4){ // Rack server / rook
      box(x,z,.18,.50,.49,.97,t.dark,t.body,i);
      for(let k=0;k<4;k++){let yy=.25+k*.21;box(x,z+.245,yy,.43,.07,.15,t.body,t.dark,i);box(x-.15,z+.287,yy+.055,.06,.014,.035,t.edge,t.light,i);box(x+.04,z+.287,yy+.055,.22,.014,.024,'#0b131a',t.dark,i)}
      box(x,z,1.15,.56,.55,.10,t.body,t.edge,i);
      for(let a of [-1,1])for(let b of [-1,1])box(x+a*.19,z+b*.19,1.25,.13,.13,.11,t.dark,t.light,i);
    } else if(p===5){ // Distributed compute core / queen
      box(x,z,.18,.50,.50,.34,t.dark,t.edge,i);
      lathe(x,z,[[.46,.25,'body'],[.58,.30,'edge'],[.78,.26,'dark'],[.99,.32,'body'],[1.17,.25,'edge'],[1.35,.17,'light'],[1.58,.015,'edge']],t,i,8);
      for(let j=0;j<4;j++){const a=Math.PI/4+j*Math.PI/2;box(x+Math.cos(a)*.25,z+Math.sin(a)*.25,.54,.13,.13,.68,t.body,t.edge,i)}
      box(x,z+.28,.65,.19,.03,.12,t.dark,t.light,i);
    } else if(p===6){ // Command mainframe / king
      box(x,z,.18,.58,.50,.26,t.body,t.edge,i);
      box(x,z,.44,.47,.45,.87,t.dark,t.body,i);
      box(x,z+.235,.60,.40,.045,.54,t.body,t.edge,i);
      deviceFace(x,z+.264,.65,.33,.43,t,i);
      box(x,z,1.31,.60,.51,.12,t.body,t.edge,i);
      box(x,z,1.43,.10,.13,.28,t.edge,t.light,i);
      box(x,z,1.53,.40,.13,.10,t.edge,t.light,i);
      for(let a of [-1,1])box(x+a*.28,z,.54,.12,.33,.57,t.body,t.edge,i);
    }
  }
  function text3(text,pt,color,size){const p=project(pt);ctx.font='600 '+size+'px Consolas, monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(text,p.x,p.y);}
  function draw(){
    if(!W||!H)return;
    ctx.clearRect(0,0,W,H);targets=[];piecesDrawn=[];
    scale=1;cx=0;cy=0;
    const bounds=[];
    for(const x of [-4.57,4.57])for(const z of [-4.57,4.57])for(const y of [-.70,.04])bounds.push(project([x,y,z]));
    for(const x of [-3.83,3.83])for(const z of [-3.83,3.83])bounds.push(project([x,1.8,z]));
    const loX=Math.min(...bounds.map(p=>p.x)),hiX=Math.max(...bounds.map(p=>p.x)),loY=Math.min(...bounds.map(p=>p.y)),hiY=Math.max(...bounds.map(p=>p.y));
    scale=Math.min(W*.92/(hiX-loX),H*.86/(hiY-loY));
    cx=W/2-(loX+hiX)/2*scale;cy=H*.52-(loY+hiY)/2*scale;
    // Floating circuit platform and atmospheric ground shadow.
    const p=project([0,-.64,0]);const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,scale*5.3);g.addColorStop(0,'#0efbe32a');g.addColorStop(.65,'#0de9ca0d');g.addColorStop(1,'#00ffff00');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    for(let v=-7;v<=7;v++){stroke3([[-8,-.91,v],[8,-.91,v]],'#1b4c5b35',.7);stroke3([[v,-.91,-8],[v,-.91,8]],'#1b4c5b35',.7)}
    box(0,0,-.66,8.86,8.86,.14,'#152633','#1a3543');box(0,0,-.51,8.76,8.76,.09,'#238f97','#24b3b5');box(0,0,-.42,8.95,8.95,.15,'#142a3b','#24475a');box(0,0,-.26,8.65,8.65,.26,'#142534','#183142');flush();
    const border=[[-4.18,.012,-4.18],[4.18,.012,-4.18],[4.18,.012,4.18],[-4.18,.012,4.18],[-4.18,.012,-4.18]];
    ctx.shadowBlur=8;ctx.shadowColor='#74ff64';stroke3(border,'#72ee72',1.4);ctx.shadowBlur=0;
    for(let i=0;i<64;i++){
      const r=Math.floor(i/8),c=i%8,x=c-3.5,z=r-3.5,even=(r+c)%2===0;
      const pts=square(i,.018,.014);const isLast=last&&(last[0]===i||last[1]===i),chosen=i===selected,checked=i===check;
      let col=even?'#315469':'#142b3d';if(isLast)col=even?'#275e66':'#234654';if(chosen)col='#397c39';if(checked)col='#7139a0';
      let screen=flat(pts,col,chosen?'#9dff82':checked?'#d49aff':isLast?'#3f9f9e':'#50718755',chosen||checked?2:.7);targets.push({i,p:screen});
      if(!chosen&&!checked){const off=.36;stroke3([[x-off,.02,z+off],[x-.12,.02,z+off],[x-.05,.02,z+.27]],even?'#79b1bd38':'#3c6c853c',.65);}
      if(valid.includes(i)){
        if(game.b[i]){ctx.shadowColor='#ff7b9f';ctx.shadowBlur=8;ring(x,z,.39,.037,'#d7b2ff',2.5);ctx.shadowBlur=0}
        else{const pt=project([x,.04,z]);ctx.fillStyle='#adff89cc';ctx.shadowColor='#7eff65';ctx.shadowBlur=7;ctx.beginPath();ctx.arc(pt.x,pt.y,Math.max(4,scale*.10),0,TAU);ctx.fill();ctx.shadowBlur=0}
      }
      if(game.b[i]){
        const q=project([x,.049,z]);ctx.save();ctx.translate(q.x,q.y);ctx.scale(1,.52);const gg=ctx.createRadialGradient(0,0,0,0,0,scale*.48);gg.addColorStop(0,'#0009');gg.addColorStop(1,'#0000');ctx.fillStyle=gg;ctx.beginPath();ctx.arc(0,0,scale*.48,0,TAU);ctx.fill();ctx.restore();
        ring(x,z,.38,.04,Math.sign(game.b[i])===1?'#9dff6475':'#c78cff75',.9);
      }
    }
    const font=Math.max(9,Math.min(13,scale*.22));
    for(let i=0;i<8;i++){text3('abcdefgh'[i],[i-3.5,.03,4.35],'#81bbcd',font);text3('abcdefgh'[i],[i-3.5,.03,-4.35],'#81bbcd',font);text3(String(8-i),[-4.35,.03,i-3.5],'#81bbcd',font);text3(String(8-i),[4.35,.03,i-3.5],'#81bbcd',font)}
    for(let i=0;i<64;i++)if(game.b[i])piece(i,game.b[i]);
    flush(true);
    for(let i=0;i<64;i++)if(game.b[i]){
      const v=game.b[i],p=project([i%8-3.5,top?1.85:.04,Math.floor(i/8)-3.5]);
      const y=p.y+(top?0:Math.max(5,scale*.29)),symbol='♙♘♗♖♕♔'[Math.abs(v)-1];
      const size=Math.max(10,scale*(top?.42:.29));ctx.font='bold '+size+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#071017';ctx.lineWidth=3;ctx.strokeText(symbol,p.x,y);ctx.fillStyle=themes[Math.sign(v)].label;ctx.fillText(symbol,p.x,y);
    }
  }
  function contains(p,x,y){let inside=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside}return inside}
  function hit(x,y){if(top){for(let v of targets)if(contains(v.p,x,y))return v.i}
    for(let i=piecesDrawn.length-1;i>=0;i--)if(contains(piecesDrawn[i].p,x,y))return piecesDrawn[i].owner;
    for(let v of targets)if(contains(v.p,x,y))return v.i;return -1;
  }
  function resize(){const rect=canvas.getBoundingClientRect();W=rect.width;H=rect.height;DPR=Math.min(window.devicePixelRatio||1,2);canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0);draw()}
  new ResizeObserver(resize).observe(canvas);
  let onSelect=()=>{};
  canvas.addEventListener('click',e=>{let r=canvas.getBoundingClientRect(),i=hit(e.clientX-r.left,e.clientY-r.top);if(i!==-1)onSelect(i)});
  window.Arena={
    update(s,sel,moves,lastMove,checked){game=s;selected=sel;valid=moves;last=lastMove;check=checked;draw()},
    onSelect(fn){onSelect=fn},
    rotate(d){yaw+=d*(top?Math.PI/2:Math.PI/8);draw()},
    flip(){yaw+=Math.PI;draw()},
    top(){top=!top;pitch=top?Math.PI/2:.98;draw();return top},
    reset(){yaw=-.12;pitch=.98;top=false;draw()}
  };
})();
