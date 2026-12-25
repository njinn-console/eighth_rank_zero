(() => {
  const overlay=document.getElementById('bootScreen'),canvas=document.getElementById('matrixRain'),ctx=canvas.getContext('2d'),status=document.getElementById('bootStatus');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const chars='01ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789アイウエオカキクケコサシスセソタチツテトナニヌネノ';
  let W,H,dpr,font=16,cols=[],last=0,raf=0,done=false;
  function resize(){dpr=Math.min(devicePixelRatio||1,1.5);W=innerWidth;H=innerHeight;canvas.width=Math.floor(W*dpr);canvas.height=Math.floor(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);font=W<500?13:17;cols=Array.from({length:Math.ceil(W/font)},(_,i)=>({y:Math.random()*H/font,vel:.45+Math.random()*1.4,head:Math.random()>.55?'#d0afff':'#dcffd5',color:i%3===0?'#ab5dff':'#60fe70'}));ctx.fillStyle='#030607';ctx.fillRect(0,0,W,H)}
  function frame(t){if(done)return;if(t-last>45){last=t;ctx.fillStyle='#02040532';ctx.fillRect(0,0,W,H);ctx.font=font+'px Consolas,monospace';ctx.textAlign='center';for(let i=0;i<cols.length;i++){const c=cols[i],x=i*font+font/2,y=c.y*font;ctx.fillStyle=c.color;ctx.globalAlpha=.7;ctx.fillText(chars[Math.floor(Math.random()*chars.length)],x,y-font);ctx.fillStyle=c.head;ctx.globalAlpha=.9;ctx.fillText(chars[Math.floor(Math.random()*chars.length)],x,y);c.y+=c.vel;if(y>H+80&&Math.random()>.94)c.y=-Math.random()*15}ctx.globalAlpha=1;}raf=requestAnimationFrame(frame)}
  const start=performance.now();
  function finish(){if(done)return;const wait=Math.max(0,(reduced?100:1450)-(performance.now()-start));setTimeout(()=>{if(done)return;done=true;cancelAnimationFrame(raf);removeEventListener('resize',resize);overlay.classList.add('boot-out');setTimeout(()=>{overlay.hidden=true},reduced?0:280)},wait)}
  if(!reduced){resize();addEventListener('resize',resize);raf=requestAnimationFrame(frame);setTimeout(()=>{if(!done)status.textContent='ESTABLISHING BATTLE GRID'},650)}else overlay.classList.add('reduced-motion');
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',finish,{once:true});else finish();
  setTimeout(finish,4500);
})();
