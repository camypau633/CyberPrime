(() => {
'use strict';
const H=24,D=9,TOL=7,G=1250,$=s=>document.querySelector(s),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),hsl=(h,s,l)=>'hsl('+((h%360)+360)%360+' '+s+'% '+l+'%)';
class NeonStack{
constructor(){this.canvas=$('#game-canvas');this.ctx=this.canvas.getContext('2d');this.frame=$('.game-frame');this.overlay=$('#game-overlay');this.resultOverlay=$('#game-result');this.hud=$('#stack-hud');this.onGameOver=()=>0;this.running=false;this.raf=0;this.lastTime=0;this.width=0;this.height=0;this.dpr=1;this.blocks=[];this.debris=[];this.particles=[];this.texts=[];this.waves=[];this.city=[];this.flyers=[];this.score=0;this.combo=0;this.current=null;this.cameraY=0;this.cameraTarget=0;this.shake=0;this.shakeTime=0;this.zoom=0;this.chip=null;this.audio=null;this.soundOn=true;this.roundPaid=false;this.roundId=null;this.perfectStreak=0;this.chipEarned=false;this.time=0;this.ambientParticles=[];this.bestScore=this.readBestScore();this.bind();this.makeCity();this.resize();document.addEventListener('visibilitychange',()=>{if(document.hidden){this.stopLoop();}else{this.lastTime=performance.now();if(this.running){this.raf=requestAnimationFrame(t=>this.loop(t));}else this.startAmbient();}});window.addEventListener('resize',()=>this.resize());if(window.ResizeObserver){this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(this.frame);}this.seedAmbientParticles();this.updateBestScoreLabel();this.draw();this.startAmbient();}
bind(){$('#start-game').addEventListener('click',()=>this.start());$('#play-again').addEventListener('click',()=>this.start());$('#exchange-prizes').addEventListener('click',()=>{if(window.CyberPrimeApp)window.CyberPrimeApp.navigate('terminal');});const b=$('#sound-toggle');if(b)b.addEventListener('click',()=>{this.soundOn=!this.soundOn;b.textContent=this.soundOn?'♫ ЗВУК ВКЛ.':'♪ ЗВУК ВЫКЛ.';b.classList.toggle('sound-muted',!this.soundOn);if(this.soundOn)this.initAudio();});this.frame.addEventListener('pointerdown',e=>{if(!this.running||e.target.closest('button'))return;e.preventDefault();this.placeBlock();});this.frame.addEventListener('contextmenu',e=>e.preventDefault());}
resize(){const container=this.canvas.parentElement;if(!container)return;const width=container.clientWidth,height=container.clientHeight;if(!width||!height)return;const old=this.width;this.width=width;this.height=height;const cores=navigator.hardwareConcurrency||8,memory=navigator.deviceMemory||8,maxDpr=(cores<=4||memory<=4)?1.25:1.5;this.dpr=Math.min(window.devicePixelRatio||1,maxDpr);this.canvas.width=Math.round(container.clientWidth*this.dpr);this.canvas.height=Math.round(container.clientHeight*this.dpr);this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);if(old&&this.blocks.length){const k=this.width/old;this.blocks.forEach(b=>{b.x*=k;b.w*=k;});if(this.current){this.current.x*=k;this.current.w*=k;}}this.makeCity();if(!this.running)this.draw();}
makeCity(){this.city=[];for(let layer=0;layer<3;layer++){let x=-8;while(x<this.width+20){const w=18+Math.random()*52,h=this.height*(.12+Math.random()*.32)*(layer===0?1:.72);this.city.push({x,w,h,layer,seed:Math.random()*100,windows:Array.from({length:Math.floor(h/13)},()=>Math.random()>.57)});x+=w+5+Math.random()*13;}}this.flyers=Array.from({length:8},()=>({x:Math.random()*Math.max(1,this.width),y:Math.random()*this.height*.7,speed:9+Math.random()*22,size:1+Math.random()*2,phase:Math.random()*7}));}readBestScore(){try{return Math.max(0,Number(localStorage.getItem('cyberprime.best.v1'))||0);}catch(e){return 0;}}
updateBestScoreLabel(){$('#best-score').textContent=String(this.bestScore);}
saveBestScore(){if(this.score>this.bestScore){this.bestScore=this.score;try{localStorage.setItem('cyberprime.best.v1',String(this.bestScore));}catch(e){}this.updateBestScoreLabel();}}
seedAmbientParticles(){this.ambientParticles=Array.from({length:34},()=>({x:Math.random()*Math.max(1,this.width),y:Math.random()*Math.max(1,this.height),r:.7+Math.random()*1.8,speed:5+Math.random()*13,phase:Math.random()*Math.PI*2,hue:255+Math.random()*75}));}
startAmbient(){if(this.running||this.raf)return;this.lastTime=performance.now();this.ambientFrameTime=0;const tick=t=>{if(this.running)return;const dt=Math.min((t-this.lastTime)/1000||0,.04);this.lastTime=t;this.time+=dt;this.flyers.forEach(f=>{f.x+=f.speed*dt;if(f.x>this.width+20){f.x=-20;f.y=Math.random()*this.height*.65;}});this.ambientParticles.forEach(p=>{p.y-=p.speed*dt;p.x+=Math.sin(this.time*.7+p.phase)*dt*5;if(p.y< -5){p.y=this.height+5;p.x=Math.random()*this.width;}});if(t-this.ambientFrameTime>=1000/30){this.ambientFrameTime=t;this.draw();}this.raf=requestAnimationFrame(tick);};this.raf=requestAnimationFrame(tick);}

start(){if(!this.width||!this.height)this.resize();this.stopLoop();this.roundId='run-'+Date.now()+'-'+Math.random().toString(36).slice(2,10);this.chipEarned=false;this.initAudio();this.score=0;this.combo=0;this.debris=[];this.particles=[];this.texts=[];this.waves=[];this.shake=0;this.shakeTime=0;this.zoom=0;this.chip=null;this.roundPaid=false;this.perfectStreak=0;const w=Math.min(this.width*.62,270),x=(this.width-w)/2,y=this.height-52;const baseCustomization=window.CyberPrimeApp&&window.CyberPrimeApp.getCustomization?window.CyberPrimeApp.getCustomization():null,baseHue=baseCustomization&&baseCustomization.tower?baseCustomization.tower.hue:284;this.blocks=[{x,y,w,h:H,hue:baseHue,level:0}];this.cameraY=0;this.cameraTarget=0;this.current=this.makeMovingBlock();this.running=true;this.overlay.classList.add('hidden');this.resultOverlay.classList.add('hidden');this.hud.classList.remove('hidden');this.updateHud();this.lastTime=performance.now();this.raf=requestAnimationFrame(t=>this.loop(t));this.vibrate(12);this.sound('start');}
makeMovingBlock(){const p=this.blocks[this.blocks.length-1],custom=window.CyberPrimeApp&&window.CyberPrimeApp.getCustomization?window.CyberPrimeApp.getCustomization():null,baseHue=custom&&custom.tower?custom.tower.hue:284,hue=(baseHue+(this.blocks.length%5)*3)%360,n=this.blocks.length;this.chip=!this.chipEarned&&n>0&&n%5===0?{x:p.x+p.w/2,y:p.y-20,phase:Math.random()*6}:null;return{x:0,y:p.y-H,w:p.w,h:H,hue,vx:Math.min(100+this.score*3,220)*Math.max(1,this.width/440)*(this.score%2?-1:1)};}
loop(t){if(!this.running)return;const dt=Math.min((t-this.lastTime)/1000||0,.032);this.lastTime=t;this.time+=dt;this.update(dt);this.draw();this.raf=requestAnimationFrame(n=>this.loop(n));}
update(dt){if(this.current){this.current.x+=this.current.vx*dt;if(this.current.x<=0){this.current.x=0;this.current.vx=Math.abs(this.current.vx);}if(this.current.x+this.current.w>=this.width){this.current.x=this.width-this.current.w;this.current.vx=-Math.abs(this.current.vx);}}this.cameraY+=(this.cameraTarget-this.cameraY)*Math.min(1,dt*4.5);this.debris=this.debris.filter(p=>{p.vy+=G*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.rotation+=p.spin*dt;p.life-=dt;return p.life>0&&p.y+p.h+this.cameraY<this.height+120;});this.particles=this.particles.filter(p=>{p.vx*=Math.pow(.985,dt*60);p.vy+=G*.42*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;return p.life>0;});this.texts=this.texts.filter(t=>{t.y-=34*dt;t.life-=dt;return t.life>0;});this.waves=this.waves.filter(w=>{w.r+=w.speed*dt;w.life-=dt;return w.life>0;});this.flyers.forEach(f=>{f.x+=f.speed*dt;if(f.x>this.width+20){f.x=-20;f.y=Math.random()*this.height*.65;}});if(this.shakeTime>0){this.shakeTime-=dt;this.shake*=Math.pow(.04,dt);if(this.shakeTime<=0)this.shake=0;}this.zoom=Math.max(0,this.zoom-dt*2.7);}
placeBlock(){if(!this.running||!this.current)return;const m=this.current,p=this.blocks[this.blocks.length-1],left=Math.max(m.x,p.x),right=Math.min(m.x+m.w,p.x+p.w),overlap=right-left;if(overlap<=0){this.combo=0;this.finishRound();return;}const offset=Math.abs((m.x+m.w/2)-(p.x+p.w/2)),perfect=offset<=TOL;let b;if(perfect){b={x:p.x,y:m.y,w:p.w,h:H,hue:m.hue,level:this.score+1};this.combo++;if(this.combo>=3){b.w=Math.min(p.w+2.5,this.width*.82);b.x=clamp(p.x-1.25,0,this.width-b.w);}this.burst(m.x+m.w/2,m.y+H/2,hsl(m.hue,100,72),true);this.waves.push({x:b.x+b.w/2,y:b.y,r:4,life:.65,max:.65,speed:190,color:hsl(m.hue,100,70)});this.zoom=.09;this.shake=2+Math.min(this.combo,6);this.shakeTime=.13;this.vibrate(this.combo>=3?[18,35,25]:14);this.sound('perfect');this.floatText(b.x+b.w/2,b.y-18,'ТОЧНО!',hsl(m.hue,100,75));if(this.combo>=2)this.floatText(b.x+b.w/2,b.y-39,'СЕРИЯ x'+this.combo,'#ec4899');}else{b={x:left,y:m.y,w:overlap,h:H,hue:m.hue,level:this.score+1};if(m.x<p.x)this.addDebris(m.x,m.y,p.x-m.x,m.h,m.hue,-90);if(m.x+m.w>p.x+p.w)this.addDebris(p.x+p.w,m.y,m.x+m.w-(p.x+p.w),m.h,m.hue,90);this.combo=0;this.burst(left+overlap/2,m.y+H/2,hsl(m.hue,95,68),false);this.vibrate(9);this.sound('place');}this.blocks.push(b);this.score++;this.perfectStreak=perfect?this.perfectStreak+1:0;if(this.chip){if(!this.chipEarned&&perfect&&this.perfectStreak>=5)this.collectChip();else this.chip=null;}this.current=this.makeMovingBlock();this.cameraTarget=Math.max(0,this.height*.36-b.y);this.updateHud(perfect);}
collectChip(){const x=this.current?this.current.x+this.current.w/2:this.chip.x,y=this.current?this.current.y-20:this.chip.y;this.chip=null;this.chipEarned=true;this.burst(x,y,'#ff4de1',true);for(let i=0;i<24;i++){const a=Math.random()*Math.PI*2,s=70+Math.random()*190;this.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,size:2+Math.random()*3,color:'#ff4de1',life:.8,maxLife:.8});}this.floatText(x,y-18,'+5 КР.','#ff4de1');this.sound('chip');this.shake=5;this.shakeTime=.2;}
addDebris(x,y,w,h,hue,direction){if(w<=0)return;this.debris.push({x,y,w,h,hue,vx:direction*(.7+Math.random()*1.3),vy:-30-Math.random()*65,spin:(Math.random()-.5)*7,rotation:0,life:2.2});}
burst(x,y,color,perfect){for(let i=0,n=perfect?34:17;i<n;i++){const a=Math.random()*Math.PI*2,s=(perfect?85:55)+Math.random()*(perfect?220:130);this.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,size:1.5+Math.random()*(perfect?3.5:2.5),color:i%4===0?'#ffffff':color,life:.35+Math.random()*.55,maxLife:.9});}}
floatText(x,y,text,color){this.texts.push({x,y,text,color,life:1,maxLife:1});}
updateHud(perfect){$('#stack-score').textContent=String(this.score);const c=$('#stack-combo');if(perfect&&this.combo>=2){c.textContent='СЕРИЯ x'+this.combo;c.classList.remove('combo-pop');void c.offsetWidth;c.classList.add('combo-pop');c.classList.remove('hidden');}else if(!perfect||this.combo<2)c.classList.add('hidden');}
finishRound(){if(!this.running)return;this.running=false;this.current=null;this.saveBestScore();this.shake=0;this.shakeTime=0;this.vibrate([45,35,70]);this.sound('fail');this.stopLoop();this.hud.classList.add('hidden');const payout=Math.max(5,this.score);if(!this.roundPaid){this.roundPaid=true;const actual=this.onGameOver(this.score,payout,this.roundId,this.chipEarned);$('#round-score').textContent=String(this.score);$('#round-reward').textContent='+'+String(actual)+' КР.';$('#game-result').classList.remove('hidden');}this.draw();this.startAmbient();}
draw(){if(!this.ctx||!this.width||!this.height)return;const c=this.ctx;c.clearRect(0,0,this.width,this.height);this.drawSky(c);const sx=this.shakeTime>0?(Math.random()-.5)*this.shake:0,sy=this.shakeTime>0?(Math.random()-.5)*this.shake:0,z=1+this.zoom,ox=this.width/2,oy=this.height*.58;c.save();c.translate(ox+sx,oy+sy);c.scale(z,z);c.translate(-ox,-oy);c.save();c.translate(0,this.cameraY);this.drawScene(c);if(!this.running&&!this.blocks.length)this.drawAmbientTower(c);this.blocks.forEach(b=>this.drawBlock(c,b));if(this.current)this.drawBlock(c,this.current);if(this.chip&&this.current)this.drawChip(c,this.current.x+this.current.w/2,this.current.y-20);this.debris.forEach(p=>this.drawDebris(c,p));this.particles.forEach(p=>this.drawParticle(c,p));this.waves.forEach(w=>this.drawWave(c,w));this.texts.forEach(t=>this.drawText(c,t));c.restore();if(!this.running&&!this.blocks.length)this.drawAmbientParticles(c);c.restore();this.drawVignette(c);}
drawSky(c){
const custom=window.CyberPrimeApp&&window.CyberPrimeApp.getCustomization?window.CyberPrimeApp.getCustomization():null,scene=custom&&custom.scene?custom.scene.id:'scene-night';
const palettes={
'scene-night':['#32104c','#1b1031','#100b20','#090713'],
'scene-aurora':['#073b49','#102b42','#10152d','#070b18'],
'scene-sunset':['#64264e','#3a1c43','#20132d','#090713'],
'scene-void':['#10102f','#171039','#0b1027','#03040d'],
'scene-grid':['#25104a','#170d35','#100a28','#05040d'],
'scene-reactor':['#3a123e','#24102d','#140c25','#05040b'],
'scene-abyss':['#063b55','#06283d','#041525','#010812'],
'scene-singularity':['#24103c','#100a25','#050512','#000005']
},colors=palettes[scene]||palettes['scene-night'];
const g=c.createLinearGradient(0,0,0,this.height);colors.forEach((v,i)=>g.addColorStop(i/3,v));c.fillStyle=g;c.fillRect(0,0,this.width,this.height);
if(scene==='scene-sunset'){
const sy=this.height*.28,sx=this.width*.72,pulse=1+Math.sin(this.time*1.25)*.035,glow=c.createRadialGradient(sx,sy,4,sx,sy,this.width*.43);glow.addColorStop(0,'rgba(255,214,145,.72)');glow.addColorStop(.42,'rgba(255,87,171,.3)');glow.addColorStop(1,'rgba(255,87,171,0)');c.fillStyle=glow;c.fillRect(0,0,this.width,this.height*.72);}
if(scene==='scene-void'){
const px=this.width*.72,py=this.height*.3,rad=this.width*.16,pg=c.createRadialGradient(px-rad*.3,py-rad*.3,2,px,py,rad);pg.addColorStop(0,'#d7caff');pg.addColorStop(.32,'#7662c8');pg.addColorStop(1,'#15102f');c.fillStyle=pg;c.beginPath();c.arc(px,py,rad,0,Math.PI*2);c.fill();c.strokeStyle='rgba(201,157,255,.7)';c.lineWidth=3;c.beginPath();c.ellipse(px,py,rad*1.65,rad*.38,-.25,0,Math.PI*2);c.stroke();}
if(scene==='scene-reactor'){
const px=this.width*.5,py=this.height*.3,pulse=1+Math.sin(this.time*2.4)*.075;c.save();c.translate(px,py);c.scale(pulse,pulse);for(let i=0;i<4;i++){c.rotate(.42);c.strokeStyle=i%2?'rgba(255,75,210,.7)':'rgba(190,92,255,.65)';c.lineWidth=3;c.beginPath();c.ellipse(0,0,this.width*(.13+i*.035),this.height*(.035+i*.009),0,0,Math.PI*2);c.stroke();}const rg=c.createRadialGradient(0,0,2,0,0,this.width*.17);rg.addColorStop(0,'#fff');rg.addColorStop(.2,'#ff7bdf');rg.addColorStop(1,'rgba(155,30,255,0)');c.fillStyle=rg;c.fillRect(-this.width*.2,-this.width*.2,this.width*.4,this.width*.4);c.restore();}
if(scene==='scene-singularity'){
const x=this.width*.5,y=this.height*.29,r=this.width*.115,halo=c.createRadialGradient(x,y,r*.45,x,y,r*2.8);halo.addColorStop(0,'rgba(0,0,0,0)');halo.addColorStop(.48,'rgba(166,88,255,.24)');halo.addColorStop(.72,'rgba(255,112,210,.15)');halo.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=halo;c.fillRect(x-r*3,y-r*3,r*6,r*6);
c.save();c.translate(x,y);c.rotate(-.16);c.strokeStyle='rgba(255,155,226,.82)';c.lineWidth=Math.max(2,this.width*.009);c.shadowColor='#b86cff';c.shadowBlur=22;c.beginPath();c.ellipse(0,0,r*2.05,r*.57,0,0,Math.PI*2);c.stroke();c.strokeStyle='rgba(100,190,255,.75)';c.lineWidth=2;c.beginPath();c.ellipse(0,0,r*1.62,r*.35,0,0,Math.PI*2);c.stroke();c.shadowBlur=0;c.fillStyle='#000';c.beginPath();c.arc(0,0,r*.78,0,Math.PI*2);c.fill();c.restore();}
if(scene==='scene-abyss'){
const glow=c.createRadialGradient(this.width*.5,this.height*.12,2,this.width*.5,this.height*.12,this.width*.7);glow.addColorStop(0,'rgba(70,220,255,.28)');glow.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=glow;c.fillRect(0,0,this.width,this.height*.7);
c.fillStyle='rgba(2,12,24,.75)';c.beginPath();c.moveTo(0,this.height*.68);for(let x=0;x<=this.width;x+=16)c.lineTo(x,this.height*(.64+Math.sin(x*.012)*.045));c.lineTo(this.width,this.height);c.lineTo(0,this.height);c.fill();}
if(scene==='scene-aurora'){for(let k=0;k<4;k++){c.save();c.globalAlpha=.2;c.strokeStyle=k%2?'#54ffd8':'#8b72ff';c.lineWidth=22;c.shadowColor=c.strokeStyle;c.shadowBlur=32;c.beginPath();c.moveTo(-30,this.height*(.2+k*.075));for(let x=0;x<=this.width+30;x+=18)c.lineTo(x,this.height*(.2+k*.075)+Math.sin(x*.012+k+this.time*.32)*35);c.stroke();c.restore();}}
for(let i=0;i<65;i++){const x=i*97.3%this.width,y=i*53.7%(this.height*.65);c.fillStyle='rgba(210,225,255,'+(.18+.2*Math.sin(this.time*1.3+i)+.2)+')';c.fillRect(x,y,1.2,1.2);}
if(scene==='scene-abyss'){for(let i=0;i<18;i++){const x=(i*83.7+Math.sin(this.time*.45+i)*12)%this.width,y=(i*47.3+this.time*(8+i%4)*-1)%(this.height*.72);c.fillStyle='rgba(100,230,255,.55)';c.beginPath();c.arc(x,y,1.2+i%3*.55,0,Math.PI*2);c.fill();}}
}
drawAmbientTower(c){const w=Math.min(this.width*.48,190),h=H,x=(this.width-w)/2,base=this.height*.79;for(let i=0;i<5;i++){const bw=w-i*5,bx=(this.width-bw)/2+(i%2===0?1:-1)*Math.sin(this.time*.65+i*.4)*2,by=base-(i+1)*(h-1);this.drawBlock(c,{x:bx,y:by,w:bw,h,hue:(((window.CyberPrimeApp&&window.CyberPrimeApp.getCustomization?window.CyberPrimeApp.getCustomization().tower.hue:284)+i*4+Math.sin(this.time*.42+i)*7+360)%360)});}}
drawAmbientParticles(c){this.ambientParticles.forEach(p=>{const pulse=.45+.4*(.5+.5*Math.sin(this.time*1.6+p.phase));c.save();c.globalAlpha=pulse;c.fillStyle=hsl(p.hue,100,78);c.shadowColor=hsl(p.hue,100,70);c.shadowBlur=12;c.beginPath();c.arc(p.x,p.y,p.r,0,Math.PI*2);c.fill();c.restore();});}
drawCity(c){
const w=this.width,h=this.height;
for(let layer=0;layer<3;layer++){
 const base=h*(.72+layer*.075),depth=layer===0?.42:layer===1?.68:1;
 c.save();c.globalAlpha=depth;
 this.city.filter(b=>b.layer===layer).forEach((b,i)=>{
  const bh=b.h,bx=b.x,by=base-bh;
  const grad=c.createLinearGradient(bx,by,bx+b.w,base);grad.addColorStop(0,layer===2?'#211534':layer===1?'#17152f':'#131329');grad.addColorStop(1,'#080914');
  c.fillStyle=grad;c.fillRect(bx,by,b.w,bh);
  c.fillStyle=layer===2?'rgba(181,104,255,.55)':'rgba(116,103,190,.25)';c.fillRect(bx,by,b.w,1.5);
  c.fillStyle='rgba(6,7,17,.8)';c.fillRect(bx+3,by+3,Math.max(1,b.w-6),2);
  const cols=Math.max(1,Math.floor((b.w-8)/7)),rows=Math.max(1,Math.floor((bh-12)/12));
  for(let ry=0;ry<rows;ry++)for(let rx=0;rx<cols;rx++){
   const lit=((Math.floor(b.seed*13)+rx*7+ry*11+i)%9)<(layer===2?5:3);
   if(lit){const hue=(rx+ry+i)%4===0?'rgba(89,225,255,.72)':'rgba(194,126,255,.68)';c.fillStyle=hue;c.fillRect(bx+5+rx*7,by+7+ry*12,2.4,4.2);}
  }
  if(layer===2&&b.w>37){
   c.fillStyle='rgba(235,95,255,.65)';c.fillRect(bx+b.w*.22,by-4,b.w*.56,2);
   c.fillStyle='rgba(101,225,255,.5)';c.fillRect(bx+b.w*.48,by-9,1.5,6);
  }
  if(layer===2&&i%4===0){c.strokeStyle='rgba(128,221,255,.4)';c.lineWidth=1;c.beginPath();c.moveTo(bx+b.w*.5,by);c.lineTo(bx+b.w*.5,by-10-(i%3)*5);c.stroke();}
 });
 c.restore();
}
const haze=c.createLinearGradient(0,h*.53,0,h);haze.addColorStop(0,'rgba(14,9,30,0)');haze.addColorStop(1,'rgba(5,5,14,.68)');c.fillStyle=haze;c.fillRect(0,h*.5,w,h*.5);
}
drawGrid(c){
const w=this.width,h=this.height,base=h*.74;
c.save();c.strokeStyle='rgba(153,91,255,.2)';c.lineWidth=1;
for(let i=-9;i<=9;i++){c.beginPath();c.moveTo(w*.5+i*3,base);c.lineTo(w*.5+i*w*.13,h);c.stroke();}
for(let y=base+(this.time*16%19);y<h;y+=19+(y-base)*.025){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
c.strokeStyle='rgba(91,220,255,.24)';c.beginPath();c.moveTo(0,base);c.lineTo(w,base);c.stroke();
c.restore();
}
drawScene(c){
const custom=window.CyberPrimeApp&&window.CyberPrimeApp.getCustomization?window.CyberPrimeApp.getCustomization():null;
const scene=custom&&custom.scene?custom.scene.id:'scene-night',w=this.width,h=this.height,t=this.time;
const polygon=(points,fill)=>{c.fillStyle=fill;c.beginPath();points.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fill();};
const mountain=(base,amp,phase,fill,step=12)=>{c.beginPath();c.moveTo(0,h);c.lineTo(0,base);for(let x=0;x<=w+step;x+=step)c.lineTo(x,base-Math.abs(Math.sin(x*.009+phase))*amp-Math.abs(Math.sin(x*.021+phase*2))*amp*.22);c.lineTo(w,h);c.closePath();c.fillStyle=fill;c.fill();};
if(scene==='scene-night'){
 this.drawCity(c);this.drawGrid(c);
 c.save();c.globalAlpha=.55;
 for(let i=0;i<5;i++){const x=(i*w/4+Math.sin(t*.12+i)*10),y=h*(.24+i*.055);c.strokeStyle=i%2?'rgba(94,220,255,.24)':'rgba(205,105,255,.24)';c.lineWidth=1;c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.sin(t*.3+i)*20,y+35);c.stroke();}
 c.restore();return;
}
if(scene==='scene-aurora'){
 c.save();
 const moon=c.createRadialGradient(w*.76,h*.2,1,w*.76,h*.2,w*.13);moon.addColorStop(0,'#e1fff9');moon.addColorStop(.25,'rgba(125,255,225,.6)');moon.addColorStop(1,'rgba(85,240,220,0)');c.fillStyle=moon;c.fillRect(w*.58,h*.02,w*.35,h*.38);
 for(let k=0;k<6;k++){c.beginPath();c.moveTo(-20,h*(.12+k*.045));for(let x=0;x<=w+30;x+=9)c.lineTo(x,h*(.16+k*.045)+Math.sin(x*.012+k+t*.24)*25+Math.sin(x*.026+k)*8);c.strokeStyle=k%2?'rgba(77,255,214,.2)':'rgba(153,125,255,.22)';c.lineWidth=12+k*2;c.shadowColor=c.strokeStyle;c.shadowBlur=22;c.stroke();}
 c.shadowBlur=0;mountain(h*.78, h*.29,.5,'#0b2032');mountain(h*.88,h*.2,1.7,'#102b3c');mountain(h*.98,h*.13,2.4,'#071522');
 c.strokeStyle='rgba(161,250,242,.5)';c.lineWidth=1.5;for(let i=0;i<13;i++){const x=i*w/12;c.beginPath();c.moveTo(x,h*.68);c.lineTo(x+(i%2?7:-6),h*.84);c.stroke();}
 c.restore();return;
}
if(scene==='scene-sunset'){
 c.save();const sx=w*.73,sy=h*.29,r=Math.min(w*.145,h*.155),pulse=1+Math.sin(t*1.25)*.035,haloPulse=.88+.12*Math.sin(t*1.05);
 const halo=c.createRadialGradient(sx,sy,2,sx,sy,r*2.35);halo.addColorStop(0,'rgba(255,239,197,'+(0.48*haloPulse)+')');halo.addColorStop(.38,'rgba(255,157,126,'+(0.28*haloPulse)+')');halo.addColorStop(1,'rgba(255,91,177,0)');c.fillStyle=halo;c.fillRect(sx-r*2.4,sy-r*2.4,r*4.8,r*4.8);
 c.save();c.translate(sx,sy);c.scale(pulse,pulse);const sun=c.createRadialGradient(-r*.25,-r*.3,1,0,0,r);sun.addColorStop(0,'#fff8dc');sun.addColorStop(.42,'#ffd09a');sun.addColorStop(.78,'#ff9b83');sun.addColorStop(1,'#ed65aa');c.fillStyle=sun;c.shadowColor='#ff8db8';c.shadowBlur=22+10*haloPulse;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();c.shadowBlur=0;
 c.save();c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.clip();for(let i=0;i<7;i++){c.fillStyle='rgba(80,29,75,.34)';c.fillRect(-r,-r+i*r*.24,r*2,r*.055);}c.restore();c.restore();
 mountain(h*.76,h*.12,.3,'#54234d');mountain(h*.85,h*.16,1.2,'#321b3e');mountain(h*.96,h*.11,2.1,'#170f25');
 for(let i=0;i<14;i++){const x=i*w/13,bh=h*(.07+(i*17%9)*.018),bw=w*.025+(i%3)*3;c.fillStyle=i%2?'#1a1027':'#241331';c.fillRect(x-bw/2,h*.92-bh,bw,bh);for(let yy=h*.92-bh+7;yy<h*.92-4;yy+=9){c.fillStyle='rgba(255,168,139,.55)';c.fillRect(x-bw*.25,yy,2,3);}}
 c.strokeStyle='rgba(255,184,158,.3)';c.lineWidth=2;c.beginPath();c.moveTo(0,h*.92);c.lineTo(w,h*.92);c.stroke();c.restore();return;
}
if(scene==='scene-void'){
 c.save();
 for(let i=0;i<100;i++){const x=(i*83.17)%w,y=(i*47.73)%h,r=.5+(i%4)*.35;c.fillStyle='rgba(220,210,255,'+(.25+.35*(.5+.5*Math.sin(t+i)))+')';c.fillRect(x,y,r,r);}
 const px=w*.72,py=h*.28,r=Math.min(w*.15,h*.17);
 const planet=c.createRadialGradient(px-r*.4,py-r*.45,2,px,py,r);planet.addColorStop(0,'#d7caff');planet.addColorStop(.3,'#8371d4');planet.addColorStop(.72,'#39336d');planet.addColorStop(1,'#11152e');c.fillStyle=planet;c.beginPath();c.arc(px,py,r,0,Math.PI*2);c.fill();
 c.save();c.translate(px,py);c.rotate(-.22);c.strokeStyle='rgba(177,154,255,.35)';c.lineWidth=11;c.beginPath();c.ellipse(0,0,r*1.75,r*.46,0,0,Math.PI*2);c.stroke();c.strokeStyle='rgba(225,213,255,.88)';c.lineWidth=2;c.beginPath();c.ellipse(0,0,r*1.75,r*.46,0,Math.PI,Math.PI*2);c.stroke();c.restore();
 for(let i=0;i<5;i++){c.strokeStyle='rgba(119,103,255,.13)';c.lineWidth=1;c.beginPath();c.ellipse(w*.35,h*.78+i*16,w*(.38+i*.09),h*(.07+i*.012),-.1,0,Math.PI*2);c.stroke();}
 c.restore();return;
}
if(scene==='scene-grid'){
 c.save();const horizon=h*.46;
 const glow=c.createLinearGradient(0,horizon,0,h);glow.addColorStop(0,'rgba(117,64,255,.12)');glow.addColorStop(1,'rgba(4,5,20,.8)');c.fillStyle=glow;c.fillRect(0,horizon,w,h-horizon);
 this.drawGrid(c);
 for(let i=0;i<9;i++){const x=i*w/8,bh=h*(.08+(i*13%7)*.035);c.fillStyle='rgba(19,15,45,.9)';c.fillRect(x-7,horizon-bh,14,bh);c.strokeStyle='rgba(92,228,255,.38)';c.strokeRect(x-7,horizon-bh,14,bh);c.fillStyle='rgba(185,100,255,.7)';c.fillRect(x-1,horizon-bh-5,2,5);}
 c.restore();return;
}
if(scene==='scene-reactor'){
 c.save();
 for(let i=0;i<8;i++){const y=h*.43+i*25+(t*12%25);c.strokeStyle='rgba(229,77,224,'+(.24-i*.018)+')';c.lineWidth=1.5;c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
 for(let side=0;side<2;side++){const x=side?w*.83:w*.17;c.fillStyle='rgba(25,11,39,.95)';c.fillRect(x-w*.07,h*.3,w*.14,h*.7);c.strokeStyle='rgba(255,94,224,.55)';c.lineWidth=2;c.strokeRect(x-w*.07,h*.3,w*.14,h*.7);for(let k=0;k<6;k++){c.fillStyle=k%2?'rgba(93,220,255,.6)':'rgba(255,94,224,.6)';c.fillRect(x-w*.045,h*.35+k*24,w*.09,3);}}
 const cx=w*.5,cy=h*.47,pulse=1+Math.sin(t*2.2)*.035;c.translate(cx,cy);c.scale(pulse,pulse);
 for(let k=0;k<5;k++){c.save();c.rotate(t*(k%2?-.08:.08)+k*.38);c.strokeStyle=k%2?'rgba(255,93,222,.75)':'rgba(109,224,255,.65)';c.lineWidth=2+k*.35;c.shadowColor=c.strokeStyle;c.shadowBlur=15;c.beginPath();c.ellipse(0,0,w*(.15+k*.025),h*(.045+k*.012),0,0,Math.PI*2);c.stroke();c.restore();}
 const core=c.createRadialGradient(0,0,1,0,0,w*.15);core.addColorStop(0,'#fff');core.addColorStop(.1,'#ffd7fa');core.addColorStop(.26,'#ed65ee');core.addColorStop(.55,'rgba(151,50,255,.55)');core.addColorStop(1,'rgba(151,50,255,0)');c.fillStyle=core;c.beginPath();c.arc(0,0,w*.15,0,Math.PI*2);c.fill();c.restore();
 c.restore();return;
}
if(scene==='scene-abyss'){
 c.save();
 const shaft=c.createLinearGradient(0,0,0,h*.8);shaft.addColorStop(0,'rgba(88,228,255,.28)');shaft.addColorStop(1,'rgba(0,30,53,0)');c.fillStyle=shaft;c.fillRect(w*.2,0,w*.6,h*.8);
 for(let i=0;i<8;i++){const x=(i*w/7+Math.sin(t*.25+i)*9);c.strokeStyle='rgba(42,193,215,.3)';c.lineWidth=2+(i%3);c.beginPath();c.moveTo(x,h*.42);c.bezierCurveTo(x-25,h*.57,x+18,h*.72,x-5,h*.96);c.stroke();for(let k=0;k<4;k++){c.fillStyle='rgba(70,219,218,.35)';c.beginPath();c.arc(x+Math.sin(k+i)*9,h*(.52+k*.09),2+k%2,0,Math.PI*2);c.fill();}}
 mountain(h*.81,h*.13,.7,'#062239');mountain(h*.94,h*.11,1.8,'#031321');
 for(let i=0;i<12;i++){const x=(i*71.3+t*(i%3+2)*-3)%w,y=(i*43.7+t*(i%4+3)*-7)%(h*.72);c.fillStyle='rgba(113,235,255,.6)';c.beginPath();c.arc((x+w)%w,y,1.3+i%3,0,Math.PI*2);c.fill();}
 c.restore();return;
}
if(scene==='scene-singularity'){
 c.save();const x=w*.5,y=h*.3,r=Math.min(w*.12,h*.14);
 const halo=c.createRadialGradient(x,y,r*.2,x,y,r*3.2);halo.addColorStop(0,'rgba(0,0,0,0)');halo.addColorStop(.35,'rgba(153,91,255,.2)');halo.addColorStop(.58,'rgba(255,100,204,.18)');halo.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=halo;c.fillRect(x-r*3.2,y-r*3.2,r*6.4,r*6.4);
 c.save();c.translate(x,y);c.rotate(-.15+t*.015);for(let k=0;k<5;k++){c.strokeStyle=k%2?'rgba(255,153,227,.8)':'rgba(113,187,255,.62)';c.lineWidth=2+k*.6;c.shadowColor=c.strokeStyle;c.shadowBlur=14;c.beginPath();c.ellipse(0,0,r*(1.3+k*.18),r*(.25+k*.045),0,0,Math.PI*2);c.stroke();}c.shadowBlur=0;c.fillStyle='#000';c.beginPath();c.arc(0,0,r*.76,0,Math.PI*2);c.fill();c.restore();
 for(let i=0;i<9;i++){const a=i*2.4+t*.04,dist=r*2.4+(i%4)*16,px=x+Math.cos(a)*dist,py=y+Math.sin(a)*dist*.56;c.save();c.translate(px,py);c.rotate(a);c.fillStyle='rgba(116,93,160,.45)';c.fillRect(-5,-2,10,4);c.fillStyle='rgba(211,143,255,.55)';c.fillRect(-2,-1,4,2);c.restore();}
 for(let i=0;i<5;i++){c.strokeStyle='rgba(130,94,190,.16)';c.lineWidth=1;c.beginPath();c.ellipse(w*.5,h*.78+i*17,w*(.35+i*.1),h*(.07+i*.012),-.08,0,Math.PI*2);c.stroke();}
 c.restore();return;
}
this.drawCity(c);this.drawGrid(c);
}
drawBlock(c,b){
const x=b.x,y=b.y,w=b.w,h=b.h||H,d=D,q=b.hue??270;
const custom=window.CyberPrimeApp&&window.CyberPrimeApp.getCustomization?window.CyberPrimeApp.getCustomization():null;
const effect=custom&&custom.effect?custom.effect.id:'effect-neon';
const pulse=effect==='effect-pulse'?(Math.sin(this.time*3+b.y*.02)+1)*.5:0;
const top=hsl(q,100,76+pulse*8),front=hsl(q,88,43+pulse*7),left=hsl(q,82,27),right=hsl(q,85,19);
c.save();
c.shadowColor=top;c.shadowBlur=effect==='effect-pulse'?19+pulse*17:(effect==='effect-glitch'||effect==='effect-prism')?25:14;
const body=c.createLinearGradient(x,y,x+w,y+h);body.addColorStop(0,hsl(q,85,52));body.addColorStop(.48,front);body.addColorStop(1,hsl(q,82,29));
c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y);c.lineTo(x+w,y+h);c.lineTo(x,y+h);c.closePath();c.fillStyle=body;c.fill();
c.beginPath();c.moveTo(x,y);c.lineTo(x+d,y-d*.62);c.lineTo(x+d,y+h-d*.62);c.lineTo(x,y+h);c.closePath();c.fillStyle=left;c.fill();
c.beginPath();c.moveTo(x+w,y);c.lineTo(x+w+d,y-d*.62);c.lineTo(x+w+d,y+h-d*.62);c.lineTo(x+w,y+h);c.closePath();c.fillStyle=right;c.fill();
c.beginPath();c.moveTo(x,y);c.lineTo(x+d,y-d*.62);c.lineTo(x+w+d,y-d*.62);c.lineTo(x+w,y);c.closePath();
const cap=c.createLinearGradient(x,y-d,x+w,y);cap.addColorStop(0,'#fff');cap.addColorStop(.18,top);cap.addColorStop(.72,hsl(q,100,60));cap.addColorStop(1,hsl(q,90,42));c.fillStyle=cap;c.fill();
c.shadowBlur=0;
if(w>34){
 c.globalAlpha=.22;c.fillStyle='#fff';c.fillRect(x+Math.max(4,w*.08),y+h*.35,Math.max(2,w*.24),1);
 c.globalAlpha=.12;c.fillRect(x+Math.max(5,w*.08),y+h*.56,Math.max(2,w*.42),1);c.globalAlpha=1;
}
if(effect==='effect-glass'||effect==='effect-prism'){
 c.save();c.globalAlpha=effect==='effect-prism'?.48:.3;
 const sheen=c.createLinearGradient(x,y,x+w*.7,y+h);sheen.addColorStop(0,'rgba(255,255,255,.9)');sheen.addColorStop(1,'rgba(255,255,255,0)');
 c.fillStyle=sheen;c.fillRect(x+2,y+2,Math.max(1,w*.38),Math.max(1,h*.7));c.restore();
}
if(effect==='effect-glitch'){
 c.globalAlpha=.8;c.fillStyle='#fff';c.fillRect(x+Math.sin(y*.2)*4,y+2,Math.max(2,w*.18),2);c.fillStyle='#ff4de1';c.fillRect(x+w*.7,y+h-4,Math.max(2,w*.2),2);c.globalAlpha=1;
}
c.strokeStyle='rgba(255,255,255,.52)';c.lineWidth=.8;c.stroke();
c.strokeStyle='rgba(255,255,255,.18)';c.beginPath();c.moveTo(x+2,y+4);c.lineTo(x+2,y+h-2);c.moveTo(x+w-2,y+3);c.lineTo(x+w-2,y+h-2);c.stroke();
c.strokeStyle='rgba(255,255,255,.42)';c.lineWidth=.65;c.beginPath();c.moveTo(x+d,y-d*.62+1);c.lineTo(x+w+d-2,y-d*.62+1);c.stroke();
c.fillStyle='rgba(255,255,255,.16)';c.fillRect(x+4,y+h-4,Math.max(0,w-8),1);
c.restore();
}drawDebris(c,p){c.save();c.translate(p.x+p.w/2,p.y+p.h/2);c.rotate(p.rotation);c.globalAlpha=clamp(p.life/.45,0,1);this.drawBlock(c,{x:-p.w/2,y:-p.h/2,w:p.w,h:p.h,hue:p.hue});c.restore();}
drawChip(c,x,y){const s=1+Math.sin(this.time*5)*.12;c.save();c.translate(x,y);c.scale(s,s);c.shadowColor='#ff4de1';c.shadowBlur=20;c.fillStyle='#ff4de1';c.beginPath();c.moveTo(0,-11);c.lineTo(8,-3);c.lineTo(5,8);c.lineTo(-5,8);c.lineTo(-8,-3);c.closePath();c.fill();c.fillStyle='#ffe6ff';c.beginPath();c.moveTo(0,-7);c.lineTo(3,-2);c.lineTo(0,5);c.lineTo(-3,-2);c.closePath();c.fill();c.restore();}
drawWave(c,w){c.save();c.globalAlpha=clamp(w.life/w.max,0,1);c.strokeStyle=w.color;c.shadowColor=w.color;c.shadowBlur=18;c.lineWidth=2.2;c.beginPath();c.ellipse(w.x,w.y,w.r,w.r*.42,0,0,Math.PI*2);c.stroke();c.restore();}
drawText(c,t){c.save();c.globalAlpha=clamp(t.life/t.maxLife,0,1);c.textAlign='center';c.font='800 13px Orbitron,sans-serif';c.shadowColor=t.color;c.shadowBlur=14;c.fillStyle=t.color;c.fillText(t.text,t.x,t.y);c.restore();}
drawParticle(c,p){c.save();c.globalAlpha=clamp(p.life/p.maxLife,0,1);c.fillStyle=p.color;c.shadowColor=p.color;c.shadowBlur=12;c.beginPath();c.arc(p.x,p.y,p.size,0,Math.PI*2);c.fill();c.restore();}
drawVignette(c){const g=c.createRadialGradient(this.width/2,this.height/2,this.height*.2,this.width/2,this.height/2,this.width*.75);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.4)');c.fillStyle=g;c.fillRect(0,0,this.width,this.height);}
initAudio(){if(!this.soundOn||this.audio)return;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;try{this.audio=new AC();if(this.audio.state==='suspended')this.audio.resume();}catch(e){this.audio=null;}}
tone(freq,dur,type,vol,delay){if(!this.soundOn)return;this.initAudio();if(!this.audio)return;const a=this.audio,t=a.currentTime+(delay||0),o=a.createOscillator(),g=a.createGain(),f=a.createBiquadFilter();o.type=type||'sawtooth';o.frequency.setValueAtTime(freq,t);f.type='lowpass';f.frequency.setValueAtTime(4200,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol||.08,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(f);f.connect(g);g.connect(a.destination);o.start(t);o.stop(t+dur+.03);}
sound(k){if(!this.soundOn)return;this.initAudio();if(k==='start'){this.tone(220,.16,'triangle',.04);this.tone(440,.2,'sine',.035,.08);}else if(k==='place'){this.tone(105,.12,'square',.12);this.tone(58,.18,'sine',.13,.015);}else if(k==='perfect'){const f=440*Math.pow(1.122,Math.min(this.combo,10)-1);this.tone(f,.2,'triangle',.075);this.tone(f*1.5,.24,'sine',.045,.045);}else if(k==='chip'){this.tone(880,.16,'sine',.08);this.tone(1320,.22,'triangle',.06,.08);this.tone(1760,.28,'sine',.04,.16);}else if(k==='fail'){this.tone(190,.32,'sawtooth',.09);this.tone(72,.4,'square',.055,.08);this.tone(45,.48,'sawtooth',.04,.18);}}
vibrate(p){if(navigator.vibrate)navigator.vibrate(p);}stopLoop(){if(this.raf)cancelAnimationFrame(this.raf);this.raf=0;}
}
window.CyberPrimeGame=new NeonStack();
})();