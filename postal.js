(() => {
  'use strict';
  const page = document.body;
  const get = selector => document.querySelector(selector);
  const scene=get('.scene'), svg=get('#cactus'), stems=get('#foliage');
  const tips=Array.from(document.querySelectorAll('.tip'));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const still=()=>reduced.matches || !Element.prototype.animate;
  const tau=Math.PI*2;
  const clip=x=>Math.max(0,Math.min(x,1));
  const ease=x=>clip(x)**2*(3-2*clip(x));
  const mix=(a,b,f)=>a+(b-a)*f;
  let seed=8074;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const scatter=()=>random()+random()+random()-1.5;
  const select=colors=>colors[Math.floor(random()*colors.length)];
  let elapsed=0, previous=0, frameId, gazeTimer;
  const pointerLight={x:280,y:365,power:0,stamp:-3,vx:0,vy:0};
  const gold=['#ac6b1c','#c78a25','#dc9c2a','#ffcd62','#ae7028','#e6b35b','#fffdf3'];
  const pink=['#bd165e','#e32b72','#ef5298','#f37caf','#f48f9d','#ffc789'];
  const emerald=['#1b613d','#48804c','#58853d','#7aa549','#899e47','#aeb953'];

  // Todas as coordenadas da luz e dos gestos usam o mesmo referencial do desenho.
  function layer(id) {
    const canvas=get(id);
    const ctx=canvas.getContext('2d',{alpha:true});
    function size(){
      const unit=scene.getBoundingClientRect().width/560;
      const rect=canvas.getBoundingClientRect();
      if(!unit || !rect.width) return;
      const ratio=Math.min(2,window.devicePixelRatio || 1,1600/rect.width);
      canvas.width=Math.round(rect.width*ratio);
      canvas.height=Math.round(rect.height*ratio);
      ctx.setTransform(unit*ratio,0,0,unit*ratio,canvas.width*.5-280*unit*ratio,95.2*unit*ratio);
      ctx.radius=rect.width/unit*.5;
      ctx.bottom=rect.height/unit-95.2;
      ctx.mobile=rect.height/unit>800;
    }
    size();
    return {ctx,size,clear(){ctx.clearRect(279-ctx.radius,-97,ctx.radius*2+2,ctx.bottom+100)}};
  }
  const front=layer('#pollen'),back=layer('#aurora');
  const ink=front.ctx, sky=back.ctx;
  function bead(ctx,x,y,r,color,a) {
    if(a<=.01) return;
    ctx.globalAlpha=Math.min(1,a);
    ctx.fillStyle=color;
    ctx.fillRect(x-r*.5,y-r*.5,r,r);
  }
  // Pequenos focos de luz desenhados uma só vez, reutilizados em cada fotograma.
  function makeLight(color,star){
    const c=document.createElement('canvas');
    c.width=c.height=128;
    const g=c.getContext('2d'),light=g.createRadialGradient(64,64,0,64,64,64);
    light.addColorStop(0,'#ffffed');
    light.addColorStop(.12,color+'eb');
    light.addColorStop(.38,color+'7f');
    light.addColorStop(1,color+'00');
    g.fillStyle=light;
    g.fillRect(0,0,128,128);
    if(star) {
      g.translate(64,64);
      g.fillStyle='#fffeed';
      g.beginPath();
      g.moveTo(0,-54);g.quadraticCurveTo(3,-2,38,0);
      g.quadraticCurveTo(2,3,0,54);g.quadraticCurveTo(-3,4,-38,0);g.quadraticCurveTo(-2,-3,0,-54);
      g.fill();
      g.fillStyle='white';g.beginPath();g.arc(0,0,5,0,tau);g.fill();
    }
    return c;
  }
  const glow=makeLight('#ffa62d',false),spark=makeLight('#ffa521',true);
  const pinkGlow=makeLight('#ff8c9f',false),pinkStar=makeLight('#ff7495',true);
  function light(ctx,sprite,x,y,w,a){
    if(a<.03)return;
    ctx.globalAlpha=Math.min(1,a);
    ctx.drawImage(sprite,x-w*.5,y-w*.5,w,w);
  }
  // O coração nasce com duas curvas, atrás da folhagem.
  const orbit=[[],[]],M=512;
  const cubic=(a,b,c,d,p)=>a*(1-p)**3+3*b*p*(1-p)**2+3*c*p*p*(1-p)+d*p**3;
  for(let side of [-1,1]) {
    const pts=orbit[side===1?1:0];
    for(let i=0;i<=M;i++){
      const s=i/M, t=s<.44?s/.44:(s-.44)/.56;
      const x=s<.44?cubic(0,105,279,269,t):cubic(269,254,88,0,t);
      const y=s<.44?cubic(103,-46,-6,167,t):cubic(167,329,386,497,t);
      pts.push([280+side*x,y]);
    }
  }
  const dust=Array.from({length:2090},(_,i)=>{
    const trail=i>1220;
    const spread=(i%5===1?36:8)*(trail?1.7:1);
    return {trail,side:i%2,p:random(),u:scatter()*spread,v:scatter()*spread,
      speed:.003+random()*.023,amp:random()*tau,
      r:.65+random()**3*3.1,c:select(gold),big:i%53===1};
  });
  const freckles=Array.from({length:175},(_,i)=>({
    x:280+scatter()*480,y:30+random()*508,z:random()*tau,shine:i%6===0,
    color:select(gold),r:random()**2*4+.9
  }));
  function ambient(t){
    const growth=growthAt(t);
    back.clear();
    const strength=.94+.09*Math.cos(t*1.6)+.21*Math.sin(t*.61)**2;
    const h=still()?1:ease((growth+.1)/2.3);
    const rose=still()?1:ease((growth-6.3)/4.5);
    for(const f of freckles){
      const x=f.x+14*Math.sin(t*.22+f.z), y=f.y+17*Math.cos(t*.43+f.z);
      const a=.5+.46*Math.cos(f.z+t*1.49);
      if(f.shine) light(sky,rose&&f.r<2?pinkGlow:glow,x,y,8+f.r*7,.3*a);
      bead(sky,x,y,f.r,f.color,a*.75);
    }
    for(const d of dust){
      const s=(d.p+t*d.speed)%1;
      const phase=t*1.64+d.amp;
      let x,y,b;
      if(d.trail) {
        const a=s*2-1;
        x=280+a*720+d.u*.64;
        y=426-81*Math.sin(a*4.6-.42+t*.23)-82*a*a+d.v*.65+16*Math.sin(d.amp+t*.4);
        b=1-Math.abs(a)**2;
      } else {
        const pt=orbit[d.side][Math.floor(s*M)];
        x=pt[0]+d.u*(1.12-.46*h)+Math.sin(s*9+t)*4;
        y=pt[1]+d.v*(1.14-.42*h)+Math.sin(phase*.5)*3;
        b=(1-Math.abs(2*s-1)**7)*(.34+.6*h);
      }
      const a=(.61+.39*Math.sin(phase))*b*strength;
      if(d.big)light(sky,glow,x,y,22+8*Math.sin(phase),a*.39);
      bead(sky,x,y,d.r,rose>.5&&d.r>3.1&&d.side?'#eb805c':d.c,a*.8);
    }
    // Apenas alguns fios finos de ouro no meio do pólen.
    for(let j=0;j<3;j++){
      const wave=sky.createLinearGradient(-230,0,790,0);
      wave.addColorStop(0,'#d4872100');wave.addColorStop(.3,'#cf811f');
      wave.addColorStop(.64,'#ffb735');wave.addColorStop(1,'#e08a1600');
      sky.strokeStyle=wave;sky.globalAlpha=.23-j*.042;sky.lineWidth=1.15;
      sky.beginPath();
      for(let i=-1;i<=1.002;i+=.014) {
        const y=426-81*Math.sin(i*4.6-.42+t*.23)-82*i*i+12*j*Math.sin(i*7+t*.42+j);
        sky.lineTo(280+i*720,y);
      }
      sky.stroke();
    }
    let i=0;
    for(const [x,y,size] of [[48,133,32],[123,48,26],[214,59,22],[447,47,33],[496,98,19],[551,231,29],[56,387,34],[482,455,34],[127,478,20],[-49,242,36],[631,276,44],[686,388,21]]) {
      const ph=1.41*t+2.56*i++;
      const l=.34+.66*(.5+.5*Math.sin(ph))**3;
      light(sky,spark,x+5*Math.sin(ph*.32),y+9*Math.sin(ph*.57),size*(.6+l*.8),l);
    }
    // Um risco de luz percorre cada metade da curva e acaba por se desfazer.
    for(let side=0;side<2;side++) {
      for (let j=0;j<62;j++) {
        const k=(t*.23+.48*side-j*.0023+1)%1;
        const [x,y]=orbit[side][Math.floor(k*M)];
        const a=(1-j/62)**2*ease(k*7)*ease((1-k)*7);
        if(j===0)light(sky,spark,x,y,32,a);
        else bead(sky,x+3*Math.sin(j),y+3*Math.cos(j*2.7),2.6*(1-j/75),gold[j%7],a);
      }
    }
    if(sky.mobile && growth<finish && !still()){
      const fade=.76*(1-ease((growth-8.6)/2.45));
      const w=sky.radius*2;
      const y0=sky.bottom-86;
      for (let j=0;j<800;j++){
        const d=dust[j];
        const q=(d.p+t*d.speed*.84)%1, x=280+w*(q-.5);
        const a=t*.5+q*4;
        const y=y0+62*Math.sin(a)-20*Math.cos(8*q+t*.41)+d.v*1.6+Math.sin(d.amp+t*.67)*9;
        const alpha=fade*(.6+.4*Math.sin(d.amp+t*1.4));
        if(j%94===0) light(sky,spark,x,y+12+d.u,16+d.r*3,alpha);
        if(j%17===0) light(sky,glow,x,y,32,alpha*.29);
        bead(sky,x,y,d.r*1.07,d.c,alpha*.82);
      }
    }
    sky.globalAlpha=1;
  }

  // Um mapa de cor calculado a partir dos próprios segmentos da Schlumbergera.
  // Os pontos regressam exatamente ao local onde nasceram, incluindo os dentes dos caules.
  const seeds=[];
  function sow(){
    const atlas=document.createElement('canvas');
    atlas.width=560;atlas.height=420;
    const g=atlas.getContext('2d',{willReadFrequently:true});
    const pad=new Path2D(get('#flat').getAttribute('d'));
    for(const node of document.querySelectorAll('#stems > use')) {
      const m=node.transform.baseVal.consolidate().matrix;
      g.setTransform(m.a,m.b,m.c,m.d,m.e,m.f);
      const grad=g.createLinearGradient(-24,-62,26,-32);
      for(const stop of get(node.getAttribute('fill').slice(4,-1)).children) {
        grad.addColorStop(stop.offset.baseVal,stop.getAttribute('stop-color'));
      }
      g.fillStyle=grad; g.fill(pad);
    }
    const pixels=g.getImageData(0,0,560,420).data;
    const stride=2.45;
    for(let i=0;i<420;i+=stride) for(let j=0;j<560;j+=stride){
      const x=j+random()*stride,y=i+random()*stride;
      const k=(Math.floor(y)*560+Math.floor(x))*4;
      if(!(pixels[k+3]>95))continue;
      const u=random(),v=random(),a=tau*random(),l=20+u*150;
      seeds.push({
        x,y,c:'rgb('+pixels[k]+','+pixels[k+1]+','+pixels[k+2]+')',
        source:u<.27?select(gold):select(emerald),
        size:1+random()*2.2, dx:Math.cos(a)*l,dy:Math.sin(a)*l,
        side:x<280?-1:1, drift:random(),shine:v,
        land:.72+(406-y)/172+scatter()*.36
      });
    }
  }

  const maskCircle=get('#touch-light'), edgeA=get('#m0'), edgeB=get('#m1');
  let intro=true, interacting=false;
  function form(t){
    const touch=pointerLight;
    const power=touch.power;
    const wave=440-166*(t-.95);
    if(intro) {
      if(t>=3.37 || still()) {
        stems.removeAttribute('mask');intro=false;
      } else {
        edgeA.setAttribute('offset',clip((wave-42)/560));
        edgeB.setAttribute('offset',clip((wave+36)/560));
      }
    }
    if(!intro && power<.02 && !interacting) return;
    if(!intro) {
      if(power<.02) {
        interacting=false;stems.removeAttribute('mask');return;
      }
      if(!interacting) {stems.setAttribute('mask','url(#touch-mask)');interacting=true}
      maskCircle.setAttribute('cx',touch.x);
      maskCircle.setAttribute('cy',touch.y);
      maskCircle.setAttribute('r',70*power);
    }
    for(const p of seeds){
      const remaining=p.land-t;
      let x=p.x,y=p.y, a=0, r=p.size, color=p.c;
      if(intro) {
        // Arcos convergentes: os grãos percorrem distâncias diferentes até assentar.
        const u=ease((remaining+.12)/1.82);
        const q=(1-p.shine)*u;
        const theta=.15+t*.9+p.drift*.84;
        x+=u*(p.dx+p.side*(185+125*p.shine)*Math.cos(theta))+q*76*Math.sin(theta*3.1);
        y+=u*(p.dy-60+(178*p.drift-105)*Math.sin(theta*2.7))-q*40;
        a=clip(1.13-1.09*u)*clip((wave-p.y+66)/76);
        if(u>.12+p.drift*.19)color=p.source;
        r+=2*(1-u)*a;
        if(p.shine>.995&&u>.01) light(ink,spark,x,y,20+15*p.drift,a);
      }
      if(power>.02){
        const dx=x-touch.x, dy=y-touch.y, d2=dx*dx+dy*dy;
        if(d2<12000){
          const d=Math.sqrt(d2);
          const f=ease(1-d/105)*power;
          x+=f*(dx*38/(d+2)+p.dx*.38+touch.vx*.6);
          y+=f*(dy*38/(d+2)+p.dy*.38-23+touch.vy*.5);
          a=Math.max(a,f*1.36);
          if(p.shine>.72)color=p.source;
        }
      }
      if(a>.015)bead(ink,x,y,r,color,a);
    }
  }

  const flying=[];
  function shed(x,y,count,kind,vx=0,vy=0) {
    if(still())return;
    const rose=kind==='rose',tap=kind==='tap';
    for(let i=0;i<count;i++){
      const angle=tau*random();
      const speed=(.12+random()**1.5)*(rose?165:tap?82:75);
      const shape=random();
      const c=select(rose?pink:gold);
      const star=shape>.935;
      flying.push({x,y,vx:Math.cos(angle)*speed+vx*.25,vy:Math.sin(angle)*speed-(tap?74:36)+vy*.25,
        d:elapsed,life:.54+random()*(rose?1.56:1),r:star?18+18*random():1+random()*3.5,
        a:angle,c,star,rose,petal:rose&&shape<.068,twist:random()*8-4});
    }
    if(flying.length>620)flying.splice(0,flying.length-620);
  }
  function flutter(t){
    for(let i=flying.length-1;i>=0;i--){
      const p=flying[i], age=t-p.d, u=age/p.life;
      if(u>=1){flying.splice(i,1);continue;}
      const ride=(1-Math.exp(-age*2.3))*.67;
      const x=p.x+ride*p.vx+age*Math.sin(age*3+p.a)*13;
      const y=p.y+ride*p.vy-16*age+(p.petal?49:12)*age**2;
      const a=clip((1-u)*1.6)*clip(u*18);
      if(p.star) light(ink,p.rose?pinkStar:spark,x,y,p.r*(.75+.32*Math.sin(age*8)),a);
      else if(p.petal){
        ink.save(); ink.translate(x,y);ink.rotate(p.a+age*p.twist);
        ink.scale(.18+Math.abs(Math.cos(age*7+p.a)),1);
        ink.beginPath();ink.moveTo(0,-6);ink.bezierCurveTo(8,-5,4,3,0,7);
        ink.bezierCurveTo(-3,4,-5,-5,0,-6);
        ink.globalAlpha=a*.78;ink.fillStyle=p.c;ink.fill();ink.restore();
      } else bead(ink,x,y,p.r,p.c,a);
    }
    ink.globalAlpha=1;
  }
  const gleams=[
    [135,225],[242,163],[309,109],[214,294],[351,218],[443,273],[386,348],[173,373],
    [156,417],[402,383],[204,509],[117,311],[220,178],[304,237],[343,291],[191,279],[367,194]
  ];
  function glitter(t,growth) {
    let i=0;
    for(const [x,y] of gleams){
      const s=t*1.78+(i++*3.7);
      const b=((Math.cos(s)+1)*.5)**12;
      if(b>.05 && (y>375 || growth>2.65))light(ink,spark,x,y,12+23*b,b*.8);
    }
  }
  function resize(){
    front.size(); back.size();
    if(still())ambient(4);
  }
  window.addEventListener('resize',resize);

  // Só o crescimento segue esta escala. O pólen e as carícias mantêm o ritmo natural.
  const bloomSeconds=4;
  const budAt=3.45, budsReady=5.75, openAt=7.1, finish=11.42;
  const growthAt=seconds=>finish*(seconds/bloomSeconds);
  const blossoms=tips.map((tip,i)=>{
    const flower=tip.querySelector('.flower'), bud=tip.querySelector('.bud');
    const use=flower.querySelector('use');
    const clone=get(use.getAttribute('href')).cloneNode(true);
    clone.removeAttribute('id');
    if(use.hasAttribute('transform'))clone.setAttribute('transform',use.getAttribute('transform'));
    use.replaceWith(clone);
    const m=tip.transform.baseVal.consolidate().matrix;
    return {tip,flower,bud,petals:Array.from(clone.children),m,
      budStart:budAt+.203*i,flowerStart:openAt+.13+.455*i,opened:false,formed:false};
  });
  const title=get('#plant-title');
  function phase(next,face,description) {
    if(page.dataset.stage===next)return;
    page.dataset.stage=next;page.dataset.face=face;
    title.textContent=description;
  }
  function finishNow(){
    stems.removeAttribute('mask');intro=false;
    for(const f of blossoms) {
      f.bud.style.opacity='0';
      f.flower.style.opacity='1';
      f.flower.style.transform='';
      for(const p of f.petals)p.style.transform='';
    }
    phase('bloom','joy','Cato-de-Natal com oito flores cor-de-rosa abertas e um sorriso no vaso.');
    page.dataset.ready='';
  }
  function grow(t) {
    if(t>=finish){if(page.dataset.stage!=='bloom')finishNow();return;}
    if(t<budAt)return;
    if(t>=openAt)phase('opening','surprise','As flores cor-de-rosa abrem-se uma a uma.');
    else if(t>=budsReady)phase('buds','happy','Cato-de-Natal com oito botões cor-de-rosa.');
    else phase('growing','joy','Começam a surgir pequenos botões cor-de-rosa.');
    for(const f of blossoms){
      const {tip,flower,bud,m}=f;
      if(t<f.budStart || f.done) continue;
      if(!f.formed){
        f.formed=true;
        tip.classList.add('sprouted');
        shed(m.e-m.c*13,m.f-m.d*13,22,'gold');
      }
      if(t<f.budStart+.8){
        const s=clip((t-f.budStart)/.72);
        bud.style.transform='scale('+(1-Math.pow(1-s,3)+.09*Math.sin(s*Math.PI))+')';
        bud.style.opacity=clip(s*4);
      } else if(!f.complete) {bud.style.opacity='1';bud.style.transform='';f.complete=true}
      if(t<f.flowerStart)continue;
      const age=t-f.flowerStart;
      if(!f.opened) {
        f.opened=true;
        shed(m.e-m.c*48,m.f-m.d*48,80,'rose');
      }
      const k=ease(age/.77);
      bud.style.opacity=1-ease(age/.35);
      flower.style.opacity=clip(age/.25);
      flower.style.transform='scale('+(.53+.47*k)+','+(.56+.44*k)+')';
      f.petals.forEach((petal,n)=>{
        const lift=ease((age-.013*n)/.66);
        petal.style.transform='scaleX('+(.23+.77*lift)+')';
      });
      if(age>.99)f.done=true;
    }
  }

  let cold=false, lastTrail=-1;
  function trailAt(e,press){
    if(still())return;
    const rect=scene.getBoundingClientRect(), l=pointerLight;
    const x=(e.clientX-rect.x)*560/rect.width,y=(e.clientY-rect.y)*560/rect.height;
    if(x<0||x>560||y<0||y>560)return;
    const speed=Math.hypot(l.x-x,l.y-y);
    l.vx=Math.max(-36,Math.min(36,x-l.x)); l.vy=Math.max(-36,Math.min(36,y-l.y));
    l.x=x;l.y=y;l.stamp=elapsed;
    if(press || (elapsed-lastTrail>.03&&speed>3)){
      shed(x,y,press?31:pointer!==undefined?9:4,'tap',l.vx,l.vy);
      lastTrail=elapsed;
    }
  }
  function paint(now){
    if(document.hidden)return;
    // Contar o tempo visível, mesmo quando o telemóvel salta fotogramas.
    const delta=previous?(now-previous)/1000:0;
    previous=now;
    elapsed+=delta;
    const t=elapsed;
    const growth=growthAt(t);
    if(still()){
      flying.length=0;elapsed=bloomSeconds;front.clear();finishNow();ambient(bloomSeconds);return;
    }
    if(!cold) {
      try {
        const l=pointerLight;
        l.power=mix(l.power,clip(1.7-(t-l.stamp)*2.8),1-Math.exp(-delta*14));
        front.clear();
        if(t<bloomSeconds+1 || !paint.last || t-paint.last>.042){ambient(t);paint.last=t}
        form(growth);glitter(t,growth);flutter(t);
      } catch {
        cold=true;front.clear();stems.removeAttribute('mask');
      }
    }
    grow(growth);
    frameId=requestAnimationFrame(paint);
  }
  function play(){
    previous=0;
    cancelAnimationFrame(frameId);
    if(!document.hidden)frameId=requestAnimationFrame(paint);
  }

  // Um toque pode arrancar um sorriso, sem interromper a leitura.
  function lookAt(event) {
    if (still()) return;
    const box = scene.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - .5;
    const y = (event.clientY - box.top) / box.height - .81;
    const clamp = n => Math.max(-1, Math.min(1, n));
    get('#gaze').style.transform = 'translate(' + 6 * clamp(2.3*x) + 'px, ' + 5 * clamp(2.3*y) + 'px)';
    clearTimeout(gazeTimer);
    gazeTimer = setTimeout(() => { get('#gaze').style.transform = ''; }, 1200);
  }

  const stroke = get('.stroke');
  const sway = get('#sway');
  const trail = get('#touch-hearts');
  let pointer, releaseTimer, lastHeart;

  function heartAt(x, y) {
    const time = performance.now();
    if (lastHeart && (time - lastHeart.time < 75 ||
        Math.hypot(x - lastHeart.x, y - lastHeart.y) < 24)) return;
    lastHeart = { x, y, time };
    const heart = document.createElementNS(trail.namespaceURI, 'use');
    heart.setAttribute('href', '#heart');
    heart.setAttribute('x', '-16');
    heart.setAttribute('y', '-16');
    trail.append(heart);
    const side = x < 280 ? -1 : 1;
    const drift = side * (32 + Math.random() * 48);
    const size = .66 + Math.random() * .52;
    const frame = (dx, dy, scale) =>
      `translate(${x + dx}px, ${y + dy}px) rotate(${side * 14}deg) scale(${size * scale})`;
    const effect = heart.animate([
      { transform: frame(0, -8, .25), opacity: 0 },
      { transform: frame(drift * .4, -58, 1), opacity: 1, offset: .27 },
      { transform: frame(drift, -125, .85), opacity: .95, offset: .7 },
      { transform: frame(drift * 1.15, -168, .65), opacity: 0 }
    ], { duration: 1120, easing: 'ease-out' });
    effect.onfinish = effect.oncancel = () => heart.remove();
  }

  function pet(event) {
    clearTimeout(releaseTimer);
    page.dataset.petting = '';
    if (still()) return;
    const rect = scene.getBoundingClientRect();
    const x = event ? (event.clientX - rect.left) * 560 / rect.width : 332;
    const y = event ? (event.clientY - rect.top) * 560 / rect.height : 422;
    const lean = Math.max(-3, Math.min(3, (x - 280) / 46));
    sway.style.transform = 'rotate(' + lean + 'deg)';
    if (x >= 0 && x <= 560 && y >= 0 && y <= 560) heartAt(x, y);
  }

  function release() {
    pointer = undefined;
    lastHeart = undefined;
    sway.style.transform = '';
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => { delete page.dataset.petting; }, 900);

  }

  window.addEventListener('pointermove', event => {
    if (!event.isPrimary)return;
    trailAt(event,false);
    if(pointer===event.pointerId)pet(event);
    else lookAt(event);
  },{ passive:true });
  stroke.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    trailAt(event,true);
    pointer = event.pointerId;

    if(stroke.hasPointerCapture && !stroke.hasPointerCapture(pointer)) stroke.setPointerCapture(pointer);
    pet(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stroke.addEventListener(type, event => {
      if (event.pointerId === pointer) release();
    });
  }
  stroke.addEventListener('click', event => {
    // Ativação pelo teclado ou por leitor de ecrã.
    if (event.detail === 0 && pointer === undefined) {
      pet();
      shed(282,424,35,'tap');
      release();
    }
  });

  get('.hint').addEventListener('click',event=>{
    event.preventDefault();
    stroke.click();
  });
  get('.repeat').addEventListener('click',()=>{
    elapsed=0;
    pointerLight.power=0;pointerLight.stamp=-3;lastTrail=-1;
    flying.length=0;
    phase('start','smile','Cato-de-Natal num vaso de terracota com um laço vermelho.');
    blossoms.forEach(f=>{
      f.done=f.formed=f.complete=f.opened=false;
      f.tip.classList.remove('sprouted');
      f.flower.style.opacity=''; f.bud.style.opacity='';
    });
    intro=seeds.length>300 && !still();
    if(intro) stems.setAttribute('mask','url(#fuse-mask)');
    paint.last=0;
    window.scrollTo(0,0);
    play();
  });
  document.addEventListener('visibilitychange',play);
  if(reduced.addEventListener)reduced.addEventListener('change',play);
  try{
    if(!still()){
      sow();
      if(seeds.length>300){
        stems.setAttribute('mask','url(#fuse-mask)');
        form(0);
      }else intro=false;
    }
  }catch{intro=false;stems.removeAttribute('mask')}
  page.dataset.ready='';
  play();
})();
