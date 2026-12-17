(() => {
  'use strict';
  const $ = sel => document.querySelector(sel);
  const body = document.body, scene = $('.scene'), svg = $('#cactus');
  const canvas = $('#pollen'), button = $('#caress');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tips = [...svg.querySelectorAll('.tip')];
  const title = $('#plant-title');
  const descriptions = {
    start: title.textContent,
    growing: 'O cato-de-Natal ganha pequenos botões cor-de-rosa.',
    buds: 'Cato-de-Natal com oito botões cor-de-rosa.',
    opening: 'As flores cor-de-rosa abrem-se uma a uma.',
    bloom: 'Cato-de-Natal com oito flores cor-de-rosa abertas e um sorriso no vaso.'
  };
  const timeToBloom = 4;
  const clip = n => n < 0 ? 0 : n > 1 ? 1 : n;
  const smooth = n => (n=clip(n), n*n*(3-2*n));
  const tau = 2*Math.PI;
  let seed = 120369;
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  let elapsed=0, frame, lastTime, lastDraw, engine, groups, generation=0;
  let width, height, scale, left, top, resolution, refresh=true;
  const hand={x:280, y:272, px:280, py:272, id:null, power:0, since:-2, lean:0, gazeX:0, gazeY:0};
  let timer;

  // Um único mapa de cor, criado em memória. Os desenhos de cada flor e
  // botão ocupam zonas próprias para que os pontos acompanhem a abertura.
  async function palette() {
    const source=svg.cloneNode(false);
    source.setAttribute('viewBox','0 0 560 1360');
    source.setAttribute('width',1120);
    source.setAttribute('height',2720);
    source.append(svg.querySelector('defs').cloneNode(true));
    function layer(selector, transform, remove='') {
      const node=svg.querySelector(selector).cloneNode(true);
      if (remove) node.querySelectorAll(remove).forEach(n=>n.remove());
      node.setAttribute('transform',transform);
      source.append(node);
    }
    layer('#pot','translate(0 0)');
    layer('#foliage','translate(0 560)');
    for (const [id,x] of [['tube',64],['corolla',194],['button',292]]) {
      const node=document.createElementNS(svg.namespaceURI,'use');
      node.setAttribute('href','#'+id);
      node.setAttribute('transform','translate('+x+' 1236)');
      source.append(node);
    }
    layer('#face','translate(438 1160)', '.squint,.rest,.grin,.gasp');
    layer('#face','translate(438 1238)', '#gaze,.rest,.smile,.gasp');
    layer('#face','translate(438 1316)', '.squint,.rest,.smile,.gasp');
    layer('#face','translate(172 1316)', '.squint,.rest,.smile,.grin');
    const bitmap = new Image();
    const xml=new XMLSerializer().serializeToString(source);
    await new Promise((ok,fail)=>{
      bitmap.onload=ok; bitmap.onerror=fail;
      bitmap.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml);
    });
    const map=document.createElement('canvas');
    map.width=1120; map.height=2720;
    const c=map.getContext('2d',{willReadFrequently:true});
    c.drawImage(bitmap,0,0);
    return c.getImageData(0,0,map.width,map.height).data;
  }

  // Amostras estratificadas com intervalos irregulares. Não há uma imagem
  // por baixo dos pontos. As sombras resultam da sua cor, opacidade e área.
  function sample(pixels, stride) {
    const batches=[];
    const byte = n => Math.round(255*clip(n/255));
    const at = (x,y) => 4*(Math.floor(y*2)*1120+Math.floor(x*2));
    function scan(ox,oy,x0,y0,x1,y1,step,emit) {
      for(let y=y0; y<y1; y+=step) for(let x=x0; x<x1; x+=step) {
        const u=x+step*rand(), v=y+step*rand();
        const i=at(ox+u,oy+v);
        if(pixels[i+3] < 30) continue;
        emit(u,v,i);
      }
    }
    function batch(kind, index=0, ax=0, ay=0) {
      const b={kind,index,ax,ay,points:[]};
      batches.push(b);
      return b;
    }
    function point(b,x,y,i,size,bx=x,by=y,bi=i) {
      const a=pixels[i+3]/255;
      const r=pixels[i], g=pixels[i+1], blue=pixels[i+2];
      const isFace=b.kind==='face';
      const leaf=b.kind==='green' && g>r;
      const flower=b.kind==='flower';
      const tint=isFace ? 0 : (rand()-.56)*48;
      const R=byte((r-125)*(leaf?1.32:1.16)+108+tint);
      const G=byte((g-119)*1.31+92+tint+(leaf?0:8));
      const B=byte((blue-100)*1.13+79+tint+(leaf?20:flower?26:0));
      const value=(r*.25+g*.6+blue*.15)/255;
      const fine=rand(), wobble=rand();
      const depth = b.kind==='pot' ? 1-((x-280)/154)**2 : value;
      const start = (b.kind==='pot'||isFace ? .28 : flower ? .73 : .41)+
        (1-y/560)*.3+rand()*.4;
      const radius=size*(isFace?1.62:(1.54+fine*.48-.47*value));
      const opacity=isFace ? a : a*(.81+.18*rand());
      b.points.push({
        x,y,bx,by, r:R,g:G,b:B, br:pixels[bi],bg:pixels[bi+1],bb:pixels[bi+2],
        color:'rgb('+R+','+G+','+B+')', radius,opacity,
        sx:rand()-.5, sy:rand()-.5, z:rand(), start, twist:rand()*1.7+.26,
        phase:tau*rand(), wander:wobble, depth, fleck:rand(),
        dx:0, dy:0, vx:0, vy:0
      });
    }
    const pot=batch('pot');
    scan(0,0,126,316,434,539,stride,(x,y,i)=>{
      if(y<360 && pixels[at(x,y+560)+3]>230) return;
      point(pot,x,y,i,stride);
    });
    const leaves=batch('green');
    scan(0,560,0,48,559,428,stride,(x,y,i)=>point(leaves,x,y,i,stride));
    if(pot.points.length<2000 || leaves.points.length<3000) throw Error('Desenho incompleto');

    const bud=[];
    scan(292,1236,-23,-70,24,4,.85,(x,y,i)=>bud.push({x,y,i}));
    // Do botão para a corola. Cada grão tem duas posições no mesmo eixo
    // floral. Os grãos do topo do botão acompanham as pétalas mais longas.
    tips.forEach((tip,index)=>{
      const m=tip.transform.baseVal.consolidate().matrix;
      const use=tip.querySelector('.flower use');
      const sign=use.hasAttribute('transform')?-1:1;
      const origin=use.getAttribute('href')==='#tube'?64:194;
      const b=batch('flower',index,m.e,m.f);
      const step=stride*.93;
      const petals=[];
      scan(origin,1236,-61,-114,60,30,step/Math.hypot(m.a,m.b),
        (x,y,i)=>petals.push({x:x*sign,y,i}));
      if(petals.length<80 || !bud.length) throw Error('Flor incompleta');
      petals.forEach((p,n)=>{
        const q=bud[Math.min(bud.length-1,Math.floor((n+rand())/petals.length*bud.length))];
        point(b,m.e+m.a*p.x+m.c*p.y,m.f+m.b*p.x+m.d*p.y,p.i,step,
              m.e+m.a*q.x+m.c*q.y,m.f+m.b*q.x+m.d*q.y,q.i);
      });
    });
    const faces=[[438,1160],[438,1238],[438,1316],[172,1316]];
    faces.forEach(([ox,oy],index)=>{
      const b=batch('face',index), step=stride*.62;
      scan(ox,oy,-111,-28,111,35,step,(x,y,i)=>point(b,x+280,y+459,i,step));
    });
    return batches;
  }

  // Uma passagem de pontos quadrados com antialiasing. A alternativa 2D
  // usa as mesmas coordenadas, cores e forças quando não há WebGL.
  function renderer() {
    const gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,
      powerPreference:'low-power',preserveDrawingBuffer:false});
    if(!gl) {
      const c=canvas.getContext('2d');
      return {
        name:'canvas',
        begin(){ c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,canvas.width,canvas.height); },
        dot(x,y,d,a,r,g,b,p) {
          c.globalAlpha=clip(a);
          c.fillStyle=p.color;
          c.fillRect(x-d*.5,y-d*.5,d,d);
        },
        end(){ c.globalAlpha=1; }
      };
    }
    const program=gl.createProgram();
    function attach(type,code) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    attach(gl.VERTEX_SHADER,[
      'attribute vec3 coords; attribute vec4 pigment; uniform vec2 projection;',
      'varying lowp vec4 ink; varying mediump float side;',
      'void main(){ gl_Position=vec4(coords.xy*projection+vec2(-1.,1.),0.,1.);',
      'gl_PointSize=max(1.,coords.z); side=gl_PointSize; ink=pigment; }'
    ].join('\n'));
    attach(gl.FRAGMENT_SHADER,[
      'precision mediump float; varying lowp vec4 ink; varying mediump float side;',
      'void main(){ vec2 p=abs(gl_PointCoord-.5);',
      'float edge=clamp((.5-max(p.x,p.y))*side+.2,0.,1.);',
      'gl_FragColor=vec4(ink.rgb,ink.a*edge); }'
    ].join('\n'));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const projection=gl.getUniformLocation(program,'projection');
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    const pos=gl.getAttribLocation(program,'coords'),color=gl.getAttribLocation(program,'pigment');
    gl.enableVertexAttribArray(pos); gl.enableVertexAttribArray(color);
    gl.vertexAttribPointer(pos,3,gl.FLOAT,false,16,0);
    gl.vertexAttribPointer(color,4,gl.UNSIGNED_BYTE,true,16,12);
    let stream,rgba,count;
    return {
      name:'webgl',
      begin(maxCount){
        if(!stream || stream.length<4*maxCount){
          stream=new Float32Array(maxCount*4);
          rgba=new Uint8ClampedArray(stream.buffer);
        }
        count=0;
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.uniform2f(projection,2/canvas.width,-2/canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT);
      },
      dot(x,y,d,a,r,g,b) {
        const off=count*4, i=off*4+12;
        stream[off]=x;stream[off+1]=y;stream[off+2]=d;
        rgba[i]=r;rgba[i+1]=g;rgba[i+2]=b;rgba[i+3]=a*255;
        count++;
      },
      end() {
        gl.bufferData(gl.ARRAY_BUFFER,stream.subarray(0,count*4),gl.STREAM_DRAW);
        gl.drawArrays(gl.POINTS,0,count);
      }
    };
  }

  let capacity=0;
  function fit() {
    const rect=canvas.getBoundingClientRect(), s=scene.getBoundingClientRect();
    resolution=Math.min(Math.max(1.5,devicePixelRatio||1),2.5,2560/rect.width,3200/rect.height);
    width=Math.round(rect.width*resolution); height=Math.round(rect.height*resolution);
    if(canvas.width!==width) canvas.width=width;
    if(canvas.height!==height) canvas.height=height;
    scale=s.width*resolution/560;
    left=(s.left-rect.left)*resolution;
    top=(s.top-rect.top)*resolution;
    refresh=false;
  }

  // A nuvem atravessa o campo de visão, descreve um arco no espaço e
  // assenta no desenho. Depois, cada partícula conserva a própria velocidade.
  function draw(t,dt) {
    if(refresh)fit();
    const h=hand;
    const down = h.id!==null;
    const active=down || t-h.since<.16;
    h.power+=(Number(active)-h.power)*(1-Math.exp(-dt*(active?32:8)));
    const look=clip(1.5-(t-h.since)*.78);
    h.gazeX+=((h.x-280)*.019*look-h.gazeX)*(1-Math.exp(-dt*12));
    h.gazeY+=((h.y-406)*.012*look-h.gazeY)*(1-Math.exp(-dt*12));
    h.lean+=((h.x-280)*.055*look-h.lean)*(1-Math.exp(-dt*7));
    const mx=h.x-h.px, my=h.y-h.py, travel=mx*mx+my*my;
    const inverse=travel>2 && travel<42000?1/travel:0;
    const touchRadius=(down?99:87)*Math.sqrt(h.power);
    const r2=touchRadius*touchRadius;
    const blink=Math.abs((t+1.66)%4.4-2.2);
    const lid=1-.95*(1-smooth((blink-.018)/.09));
    const face=body.hasAttribute('data-petting')?1:t>2.42 && t<3.86?3:t>1.91?2:0;
    const phase=t*1.04;
    const breeze=(Math.sin(phase)*4.8+h.lean);
    const drift=Math.sin(t*.71)*1.8;
    const floatY=Math.sin(t*1.42)*2.1;
    const w=width/scale, v=height/scale;
    const cx=(width/2-left)/scale, cy=(height/2-top)/scale;
    const pull=1-smooth((t-.18)/.98);
    const force=Math.min(.045,dt);
    const damping=Math.exp(-14*force);
    const appearance=.24+.76*smooth(t/.44);
    const dot=engine.dot;
    engine.begin(capacity);
    for(const group of groups) {
      const {kind,index,points}=group;
      const isFace=kind==='face', flower=kind==='flower', leaf=kind==='green';
      if(isFace && index!==face) continue;
      const delay=index*.147;
      const age=t-2.24-delay;
      const emergence=smooth((t-1.49-.035*index)/.51);
      const moving=flower||leaf;
      const pitch=Math.sin(t*1.77+index*1.39)*2.8;
      for(let j=0;j<points.length;j++) {
        const p=points[j];
        let x=p.x, y=p.y, a=p.opacity, d=p.radius;
        let r=p.r, g=p.g, b=p.b;
        if(flower) {
          const opening=smooth((age-p.wander*.103)/.57);
          const fold=opening*(1-opening);
          x=group.ax+((p.bx-group.ax)+(p.x-p.bx)*opening)*emergence+
            fold*(p.sx*44+group.ay-p.y)*.48;
          y=group.ay+((p.by-group.ay)+(p.y-p.by)*opening)*emergence-
            fold*(12+36*p.z);
          // As pontas desenrolam-se em espiral, com uma pequena parte do
          // pólen a avançar à frente da superfície de cada pétala.
          if(fold>0) {
            const sweep=fold*(.52+p.wander**3*3.35);
            const theta=opening*4.8+p.phase;
            x+=Math.cos(theta)*(19+p.z*31)*sweep;
            y+=Math.sin(theta)*(22+p.z*36)*sweep;
            a*=1-fold*1.25;
          }
          const flex=1-Math.min(1,Math.hypot(p.x-group.ax,p.y-group.ay)/105);
          x+=pitch*(1-flex)*opening;
          y+=Math.cos(index+phase)*1.7*opening;
          d*=.58+.42*opening+fold*.38;
          r+=(p.br-r)*(1-opening);g+=(p.bg-g)*(1-opening);b+=(p.bb-b)*(1-opening);
        } else if(isFace && face!==1 && Math.abs(y-459)<22 &&
                  Math.abs(Math.abs(x-280)-56)<16) {
          x+=h.gazeX; y=459+(y-459)*lid+h.gazeY;
        }
        const wave=phase+p.phase;
        const motion=p.wander*p.wander;
        const stray=p.fleck>(flower ? .936 : .975);
        const jitter=isFace ? .1 : motion*(stray ? 7.5 : 1.04);
        x+=jitter*Math.sin(wave)+drift*(p.depth-.5)*.51;
        y+=jitter*Math.cos(wave*.84);
        if(moving){
          const lever=(367-y)/360;
          x+=lever*breeze;
          y+=lever*floatY;
        }
        if(stray && !isFace) {
          a*=.69; d*=.65+.46*Math.cos(wave*1.6);
        } else if(!isFace) {
          a*=.94+.06*Math.cos(wave*1.75);
        }
        if(t<2.34) {
          const duration=flower ? .92 : .81;
          const away=1-smooth((t-p.start+.15)/duration);
          if(away>0) {
            const angle=away*p.twist*.84+p.z*pull*.38;
            const sin=Math.sin(angle), cos=Math.cos(angle);
            const z=(p.z-.4)*(.95+Math.sin(2.7*t+p.phase)*.24);
            const perspective=1/(1-z*away);
            const u=p.sx*w*1.21, q=p.sy*v*1.22;
            const x0=cx+(cos*u-sin*q*.78)*perspective;
            const y0=cy+(sin*u*.89+cos*q)*perspective;
            x+=(x0-x)*away;
            y+=(y0-y)*away;
            const accent=p.fleck>.963;
            const scatter=away*appearance;
            d*=1+away*(perspective*(.36+motion*1.04)*(accent?2:1)-1);
            a*=1-away+scatter*(accent ? .88 : .11+.46*motion);
            if(flower) a*=clip(away+emergence);
          } else if(flower) a*=emergence;
        }
        // Distância ao traço, incluindo o espaço entre dois eventos táteis.
        // Um impulso lateral abre caminho. Uma mola amortecida volta a fechar o traço.
        let tx=0, ty=0;
        if(h.power>.012){
          const dx=x-h.x, dy=y-h.y;
          const k=clip(-(dx*mx+dy*my)*inverse);
          const ux=dx+mx*k, uy=dy+my*k;
          const dist2=ux*ux+uy*uy;
          if(dist2<r2) {
            const dist=Math.sqrt(dist2+.01);
            const influence=(1-dist/touchRadius);
            const repel=influence*((flower ? 29 : 41)+74*p.wander)*h.power;
            const spin=repel*(p.z-.43)*.84;
            tx=(ux*repel-uy*spin)/dist + repel*(p.sx*.65+mx*.006);
            ty=(uy*repel+ux*spin)/dist + repel*(p.sy*.65+my*.006);
          }
        }
        if(tx || ty || p.dx || p.dy) {
          const k=(176+p.wander*91)*force;
          p.vx=(p.vx+(tx-p.dx)*k)*damping;
          p.vy=(p.vy+(ty-p.dy)*k)*damping;
          p.dx+=p.vx*force; p.dy+=p.vy*force;
          const power=Math.abs(p.dx)+Math.abs(p.dy);
          if(power<.045 && Math.abs(p.vx)+Math.abs(p.vy)<.7){
            p.vx=p.vy=p.dx=p.dy=0;
          } else {
            x+=p.dx; y+=p.dy;
            const lift=clip(power/48);
            const gleam=lift*motion;
            d*=1+lift*(p.fleck*1.13-.49);
            a*=1-lift*.2;
            if(flower){ r+=gleam*90; g+=gleam*51; b+=gleam*69; }
            else { r+=(255-r)*gleam; g+=(149-g)*gleam; b+=(29-b)*gleam; }
          }
        }
        const px=left+x*scale, py=top+y*scale;
        if(px < -12 || px > width+12 || py < -12 || py > height+12 || a<.02)continue;
        dot(px,py,d*scale,a,r,g,b,p);
      }
    }
    engine.end();
    h.px=h.x; h.py=h.y;
  }

  function phase(next) {
    if(body.dataset.stage===next)return;
    body.dataset.stage=next;
    body.dataset.face=next==='opening'?'surprise':next==='start'?'smile':'joy';
    title.textContent=descriptions[next];
    refresh=true;
  }
  function still() {
    cancelAnimationFrame(frame);
    body.dataset.renderer='svg';
    body.dataset.landed='';
    phase('bloom');
  }
  function run(now) {
    if(document.hidden)return;
    try {
      if(lastTime==null)lastTime=now;
      const dt=(now-lastTime)/1000;
      lastTime=now;
      elapsed+=dt;
      if(elapsed>1.01 && !body.hasAttribute('data-landed'))body.dataset.landed='';
      phase(elapsed>=timeToBloom?'bloom':elapsed>=2.24?'opening':
        elapsed>=2.03?'buds':elapsed>=1.64?'growing':'start');
      const calm=elapsed>4.7 && elapsed-hand.since>1.4 && hand.id==null;
      if(refresh || !calm || now-lastDraw>31) {
        draw(elapsed,lastDraw==null ? .016 : (now-lastDraw)/1000);
        lastDraw=now;
      }
      frame=requestAnimationFrame(run);
    } catch (error) {
      console.warn('Não foi possível animar a planta.',error);
      still();
    }
  }
  function play() {
    cancelAnimationFrame(frame);
    lastTime=lastDraw=null;
    if(!document.hidden && groups && !reduced.matches && body.dataset.renderer!=='svg')
      frame=requestAnimationFrame(run);
  }
  async function begin(){
    const id=++generation;
    if(reduced.matches) {still();return}
    try {
      if(!groups){
        const pixels=await palette();
        if(id!==generation)return;
        if(!engine)engine=renderer();
        const small=scene.getBoundingClientRect().width<480;
        const step=engine.name==='webgl'?(small?1.77:1.19):(small?2.16:1.74);
        groups=sample(pixels,step);
        capacity=groups.reduce((n,g)=>n+g.points.length,0);
      }else{
        for(const group of groups)for(const p of group.points)p.dx=p.dy=p.vx=p.vy=0;
      }
      body.dataset.renderer=engine.name;
      delete body.dataset.landed;
      elapsed=0; hand.power=0;hand.since=-2;hand.lean=0;
      phase('start');
      refresh=true;
      play();
    }catch(error){
      console.warn('A usar a ilustração em SVG.',error);
      still();
    }
  }
  function follow(e){
    const box=scene.getBoundingClientRect();
    const x=(e.clientX-box.x)*560/box.width;
    const y=(e.clientY-box.y)*560/box.height;
    if(elapsed-hand.since>.25){hand.px=x; hand.py=y}
    hand.x=x; hand.y=y; hand.since=elapsed;
    if(body.dataset.renderer==='svg' && !reduced.matches){
      $('#gaze').style.transform='translate('+(x-280)*.016+'px,'+(y-360)*.012+'px)';
    }
  }
  function cuddle(){
    clearTimeout(timer);
    body.dataset.petting='';
  }
  function release(){
    hand.id=null;
    clearTimeout(timer);
    timer=setTimeout(()=>{delete body.dataset.petting},820);
  }
  // Inclui também as extremidades das oito flores junto à margem da cena.
  button.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0)return;
    hand.id=e.pointerId;
    button.setPointerCapture?.(hand.id);
    follow(e);cuddle();
  });
  button.addEventListener('pointermove',e=>{
    if(e.isPrimary && (hand.id===e.pointerId || e.pointerType!=='touch'))follow(e);
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    button.addEventListener(event,e=>{if(e.pointerId===hand.id)release()});
  }
  button.addEventListener('click',e=>{
    if(e.detail!==0)return;
    hand.x=hand.px=280;hand.y=hand.py=235;hand.since=elapsed;
    cuddle();release();
  });
  $('.hint').addEventListener('click',e=>{e.preventDefault();button.click()});
  $('.repeat').addEventListener('click',()=>{window.scrollTo(0,0);begin()});
  document.addEventListener('visibilitychange',play);
  window.addEventListener('resize',()=>{refresh=true});
  if('ResizeObserver' in window)new ResizeObserver(()=>{refresh=true}).observe(scene);
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();still()});
  canvas.addEventListener('webglcontextrestored',()=>{engine=groups=null;begin()});
  reduced.addEventListener?.('change',begin);
  body.dataset.ready='';
  begin();
})();
