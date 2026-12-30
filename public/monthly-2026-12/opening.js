// air.js
(() => {
  "use strict";

  // A fixed set of grains per seam. Position is the clock for all large motion.
  // Real time only bends the tips and twinkles the embers while the reader stops.
  const {sin,cos,PI,abs,sqrt,min,max} = Math;
  const TAU = PI*2;
  const mix = (a,b,t) => a+(b-a)*t;
  const limit = n => min(1,max(0,n));
  const ramp = (a,b,x) => {const t=limit((x-a)/(b-a));return t*t*(3-2*t)};
  const wave = (p,a,b) => ramp(a,a+.16,p)*(1-ramp(b-.19,b,p));
  const panels = new WeakMap();
  let seed = 20261226;
  const random = () => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const grains = Array.from({length:450},(_,i) => ({
    index:i, phase:random()*TAU,life:.32+.58*random(),birth:random()*.77-.185,
    depth:random()**3, u:random(),v:random(),wind:random()*2-1,
    drift:random()*2-1,weight:random(),heat:random(),mode:random()
  })).sort((a,b)=>a.depth-b.depth);

  function atlas(canvas) {
    const ctx=canvas.getContext("2d",{alpha:true});
    function make(stops) {
      const cv=document.createElement("canvas");cv.width=cv.height=96;
      const g=cv.getContext("2d"),glow=g.createRadialGradient(48,48,0,48,48,48);
      for(const [p,color] of stops)glow.addColorStop(p,color);
      g.fillStyle=glow;g.fillRect(0,0,96,96);
      return cv;
    }
    const result={
      ctx,empty:false,
      ember:make([[0,"#fffbdc"],[.11,"#ffca53f5"],[.27,"#ff690ea8"],[.56,"#e9360636"],[1,"#f03d0000"]]),
      amber:make([[0,"#fffbd7ff"],[.22,"#ffe8a1f0"],[.44,"#ffc55a82"],[.8,"#ef872f24"],[1,"#ed902700"]]),
      ice:make([[0,"#fff"],[.13,"#edffff"],[.34,"#4adfff94"],[.61,"#2279e938"],[1,"#206aff00"]]),
      flake:make([[0,"#fff"],[.22,"#fffffffc"],[.47,"#eff7ffc5"],[.66,"#95b4dd68"],[1,"#8fa9cb00"]]),
      mist:make([[0,"#f5fcffcb"],[.48,"#ebf5ffd0"],[.65,"#cadef1cd"],[.84,"#b7cce437"],[1,"#afcded00"]])
    };
    panels.set(canvas,result);
    return result;
  }

  // The UV lookup is sampled as a sparse mesh on the two bending film frames.
  // Interpolation keeps the cost of camera projection independent of grain count.
  function surface(locate,j,w,h) {
    const cols=10,rows=3,points=[];
    for(let y=0;y<=rows;y++){
      for(let x=0;x<=cols;x++){
        const p=locate(j,x/cols,y/rows);
        points.push(p&&Number.isFinite(p[0])&&Number.isFinite(p[1])?p:[x/cols*w,y/rows*h]);
      }
    }
    return (u,v)=>{
      const x=limit(u)*cols,y=limit(v)*rows;
      const i=min(cols-1,x|0),k=min(rows-1,y|0),a=k*(cols+1)+i,b=a+cols+1;
      const coord=n=>mix(mix(points[a][n],points[a+1][n],x-i),mix(points[b][n],points[b+1][n],x-i),y-k);
      return [coord(0),coord(1)];
    };
  }

  function dot(c,x,y,r,color){
    c.fillStyle=color;c.beginPath();c.arc(x,y,max(.05,r),0,TAU);c.fill();
  }
  function haze(c,cv,x,y,r){c.drawImage(cv,x-r,y-r,r*2,r*2)}
  function slash(c,x,y,X,Y,width,tint){
    c.strokeStyle=tint;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
  }
  function shard(c,x,y,r,turn,f,coal){
    // Fibrous torn perimeter; only the edge still facing the fire is hot.
    c.save();c.translate(x,y);c.rotate(turn);
    c.scale(r*(.38+.62*abs(cos(turn*1.56))),r*(.23+.49*f.heat));
    c.beginPath();
    for(let j=0;j<13;j++){
      const a=j*TAU/13,b=.69+.23*sin(5*a+f.phase)+.18*cos(3*a-f.phase);
      c.lineTo(b*cos(a)+.12*sin(2*a),b*sin(a));
    }
    c.closePath();
    c.fillStyle=coal?(f.heat>.5?"#3b201a":"#211c1c"):(f.heat>.52?"#273950":"#617e9b");
    c.fill();
    c.save();c.clip();
    c.fillStyle=coal?"#cb481c":"#c5d3dc";
    c.beginPath();c.moveTo(-1,-.7);c.lineTo(.81,-.2);c.lineTo(-.3,coal?-.37:.26);c.fill();
    c.restore();c.restore();
  }
  // Local units are thousandths of the stage height. The origin is the filament,
  // not the top of the holder; it is also the registration point on the print.
  function tungsten(c,data,w,h,p,t,locate){
    const drop=ramp(.083,.366,p),settle=ramp(.591,.889,p);
    const light=ramp(.255,.453,p),join=ramp(.755,.89,p);
    const opacity=ramp(.082,.167,p)*(1-ramp(.822,.923,p));
    if(opacity<.001)return;
    const compact=w/h<=1.2;
    // The centered crop in film.js removes a little of the artwork in one axis.
    // Map the 954 × 366 lamp on the 1672 × 941 print back into the perforated frame.
    const aspect=(compact?1.27:1.722)*1.177/(1672/941);
    const lampU=.5+(954/1672-.5)*.968/min(1,aspect);
    const lampV=.5+(366/941-.5)*.822/min(1,1/aspect);
    const target=locate(4,mix(.576,lampU,join),mix(.345,lampV,join));
    const tx=Number.isFinite(target?.[0])?target[0]:w*.55;
    const ty=Number.isFinite(target?.[1])?target[1]:h*.38;
    const pendulum=sin((p-.5)*22)*(1-settle)*(.4+.6*(1-drop));
    const x=mix(.5*w+min(w,h)*.045*pendulum,tx,settle);
    const y=mix(h*(mix(-.09,.31,drop)+.009*sin((p-.5)*29)*wave(p,.22,.5)),ty,settle);
    const size=h*.001*mix(1,compact?.064:.175,settle);
    const warmth=light*(.96+.017*sin(t*3.6)+.013*cos(t*5.2));
    const r=max(.62,min(w,h)/790);
    function colorRamp(g,stops){
      for(const [at,tint] of stops)g.addColorStop(at,tint);
      return g;
    }
    function halo(radius,strength,stops){
      const g=colorRamp(c.createRadialGradient(x,y,0,x,y,radius),stops);
      c.globalAlpha=opacity*warmth*strength;c.fillStyle=g;
      c.fillRect(x-radius,y-radius,2*radius,2*radius);
    }
    halo(232*size,.78,[[0,"#fff6c6"],[.22,"#ffd480b3"],[.43,"#ffba464f"],[.7,"#ffb7491d"],[1,"#ffb05500"]]);
    halo(108*size,.94,[[0,"#fff3bf"],[.22,"#ffd26ce8"],[.55,"#fa9e3d6b"],[1,"#f78c2600"]]);

    // A few wet ink marks remain at the outer edges. Closer to the bulb the
    // particles become floating, partly defocused lint lit by the tungsten.
    for(const f of grains){
      if(f.index>(compact?168:227))continue;
      const age=limit((p-f.birth*.46-.065)/(.55+.34*f.life));
      const alpha=wave(age,0,1)*opacity*(1-.85*settle);
      if(alpha<.004)continue;
      const a=f.phase+age*.58+sin(t*.28+f.phase)*.079;
      const distance=(.035+.365*age)*(.44+f.weight);
      const dx=(cos(a)*distance+.018*sin(a*3+t*.62))*min(w,h*1.55);
      const dy=(sin(a)*distance*.71-.048*age+.009*sin(f.phase+t*.7))*h;
      const X=x+dx,Y=y+dy;
      const keep=1-ramp(.397,.472,Y/h)*(1-ramp(.17,.32,abs(X/w-.5)));
      const rad=r*(.44+f.depth*1.35);
      if(keep<.001||X<0||X>w||Y<0||Y>h)continue;
      const falloff=1-ramp(.065,.39,Math.hypot(dx,dy)/h);
      if(f.mode<.26&&falloff<.68){
        c.globalAlpha=keep*alpha*(.12+.26*f.heat);
        c.fillStyle="#523823";c.beginPath();c.ellipse(X,Y,rad*1.33,rad*.71,a,0,TAU);c.fill();
        dot(c,X+rad*2,Y-rad*.9,rad*.36,"#694932");
      }else{
        c.globalAlpha=keep*alpha*(.13+.73*warmth)*(.14+.86*falloff);
        haze(c,data.amber,X,Y,rad*(f.weight>.82?5.8:3.5));
        if(f.weight<.83){
          dot(c,X,Y,rad*.66,"#c48638");
          dot(c,X-rad*.1,Y-rad*.14,rad*.48,"#fff6c8");
        }
      }
    }

    // Braided cloth lead. Retract the free end into the little lintel in October.
    const cap=y-size*128,wireTop=mix(-9,y-221*size,ramp(.589,.861,p));
    const bend=-pendulum*min(w,h)*.028;
    const wireW=max(.74,4.35*size);
    if(wireTop<cap){
      c.globalAlpha=opacity;
      slash(c,x+bend,wireTop,x,cap+size*5,wireW,"#261916");
      slash(c,x+bend-wireW*.19,wireTop,x-wireW*.19,cap,wireW*.23,"#80604d");
      if(size>.37)for(let n=cap;n>wireTop;n-=wireW*1.31){
        const wx=x+bend*(cap-n)/(cap-wireTop);
        slash(c,wx-wireW*.32,n,wx+wireW*.36,n-wireW*.55,wireW*.21,"#a0785378");
      }
    }
    c.save();c.translate(x,y);c.rotate(pendulum*.064);c.scale(size,size);
    c.globalAlpha=opacity;
    function outline(fill,edge,line=1){
      if(fill){c.fillStyle=fill;c.fill()}
      if(edge){c.strokeStyle=edge;c.lineWidth=line;c.stroke()}
    }
    function horizontal(half,stops){return colorRamp(c.createLinearGradient(-half,0,half,0),stops)}
    const brass=horizontal(24,[[0,"#351e15"],[.11,"#714831"],[.25,"#d1a56d"],[.39,"#936230"],[.69,"#543321"],[.84,"#a27940"],[1,"#301f18"]]);
    const baker=horizontal(24,[[0,"#130f0e"],[.11,"#2c2119"],[.24,"#665449"],[.32,"#362923"],[.45,"#271b16"],[.76,"#17110e"],[.91,"#402c21"],[1,"#100d0b"]]);
    // Old dark phenolic socket, knurled collar, rolled brass threads.
    c.fillStyle=baker;c.fillRect(-7,-130,14,13);
    for(let i=0;i<3;i++)slash(c,-6,-129+4*i,6,-129+4*i,1.1,"#846245");
    c.beginPath();c.moveTo(-21,-91);c.lineTo(-20,-109);
    c.quadraticCurveTo(-20,-119,-7,-121);c.lineTo(7,-121);
    c.quadraticCurveTo(20,-119,20,-109);c.lineTo(21,-91);c.closePath();
    outline(baker,"#2c201a",1.4);
    c.fillStyle=brass;c.fillRect(-21,-103,42,4.5);
    c.fillStyle=baker;c.fillRect(-23,-95,46,16);
    for(let i=-20;i<=20;i+=3.4){
      slash(c,i,-93,i,-82,1.25,"#0f0b0aa1");
      slash(c,i+1,-93,i+1,-82,.75,"#ffe9c462");
    }
    c.fillStyle=brass;c.fillRect(-18,-79,36,14);
    for(let i=0;i<4;i++){
      slash(c,-18,-78+i*3.6,18,-80+i*3.6,2.1,"#402517");
      slash(c,-17,-77+i*3.6,18,-79+i*3.6,1.05,"#f1c27c");
    }
    c.fillStyle=baker;c.fillRect(-24,-83,48,5);
    slash(c,-22,-81,22,-81,1.4,"#93744a");
    c.globalAlpha=opacity*warmth*.84;
    slash(c,-18,-65,18,-65,2.55,"#ffbf4e");

    function glass(){
      c.beginPath();c.moveTo(-17,-66);c.lineTo(-18,-55);
      c.bezierCurveTo(-19,-34,-46,-28,-46,2);
      c.bezierCurveTo(-46,28,-27,49,-1,50);
      c.bezierCurveTo(25,51,46,30,46,2);
      c.bezierCurveTo(46,-28,19,-34,18,-55);c.lineTo(17,-66);c.closePath();
    }
    glass();c.globalAlpha=opacity;
    outline(horizontal(46,[[0,"#9d653fd9"],[.08,"#ffdeb6b0"],[.21,"#c179315a"],[.51,"#edb25e6c"],[.88,"#af6d3399"],[1,"#ffe5c4ce"]]),"#804e2bd2",1.55);
    c.globalAlpha=opacity*warmth;
    outline(colorRamp(c.createRadialGradient(0,2,2,0,2,65),[
      [0,"#fff9ca"],[.31,"#ffe590"],[.62,"#f3a230db"],[.81,"#d36b187d"],[1,"#b3572654"]
    ]),"#fff1a8",1.85);
    // Fused-glass stem and the two dark lead-in wires.
    c.globalAlpha=opacity*.84;
    c.beginPath();c.moveTo(-10,-65);c.quadraticCurveTo(-6,-42,-4,-32);
    c.lineTo(-4,-16);c.quadraticCurveTo(0,-13,4,-16);
    c.lineTo(4,-32);c.quadraticCurveTo(6,-42,10,-65);
    outline("#ffe4a185","#ab631f92",1.2);
    slash(c,-4,-44,-2,-19,1.4,"#fff6bd");
    for(const sign of [-1,1]){
      c.beginPath();c.moveTo(sign*5,-65);c.lineTo(sign*3.3,-38);
      c.quadraticCurveTo(sign*4,-30,sign*14,-24);
      c.lineTo(sign*24,-7);outline(null,"#854825",1.33);
      slash(c,0,-17,sign*12,12,.84,"#87532b");
      dot(c,sign*24,-7,1.55,"#6e3a1b");
    }
    slash(c,0,-17,0,-5,.85,"#75401b");

    // A wound W-shaped wire glows from red to white, with no on/off strobe.
    const bends=[[-24,-7],[-12,12],[0,-5],[12,12],[24,-7]];
    c.beginPath();c.moveTo(...bends[0]);
    for(let i=1;i<bends.length;i++){
      const [ax,ay]=bends[i-1],[bx,by]=bends[i];
      for(let n=1;n<=43;n++){
        const q=n/43;
        c.lineTo(mix(ax,bx,q)+.57*sin(10*TAU*q),mix(ay,by,q)+2*sin(PI*q));
      }
    }
    c.globalAlpha=opacity;
    outline(null,"#713619",1.65);
    for(const [line,color,alpha] of [[13,"#ff801a",.19],[8,"#ff9722",.39],[4.9,"#ffbd30",.95],[2.55,"#fffbba",1],[1.25,"#ffffff",1]]){
      c.globalAlpha=opacity*warmth*alpha;outline(null,color,line);
    }
    c.globalAlpha=opacity*.9;
    c.beginPath();c.moveTo(-33,-21);c.quadraticCurveTo(-43,-10,-40,7);
    outline(null,"#fffae1",3);
    c.beginPath();c.moveTo(36,-17);c.quadraticCurveTo(51,10,27,32);
    outline(null,"#fff1ba",1.7);
    c.beginPath();c.moveTo(-21,38);c.quadraticCurveTo(-7,48,14,42);
    outline(null,"#fff6c8",1.7);
    slash(c,-15,-56,-16,-48,1.78,"#fff9dd");
    dot(c,-37,14,1.8,"#fff8d9");
    c.restore();
  }
  function crystal(c,x,y,r,turn){
    c.save();c.translate(x,y);c.rotate(turn);
    for(let i=0;i<6;i++){
      c.rotate(PI/3);
      slash(c,0,0,r,0,.92,"#f9fcff");
      slash(c,r*.51,0,r*.74,r*.24,.72,"#ffffff");
      slash(c,r*.51,0,r*.74,-r*.24,.72,"#ffffff");
    }
    c.restore();
  }
  function pulse(c,p,t,a,b,mag,scale){
    // Frayed waveform. Slow phase drift avoids abrupt full-frame flashes.
    for(let j=0;j<3;j++){
      const amp=mag*wave(p,.08+j*.065,.81+j*.055);
      if(amp<.01)continue;
      const height=[.31,.53,.73][j]+.083*sin(p*TAU+j);
      const start=a(.86,height),end=b(.14,height+.09*cos(j*4+p*6));
      const dx=end[0]-start[0],dy=end[1]-start[1];
      const count=max(22,min(117,Math.round(abs(dx)/(5*scale))));
      c.beginPath();
      for(let i=0;i<=count;i++){
        const u=i/count,k=i*2.73+7*j+5.5*p;
        const jitter=sin(k+t*.2)*sin(1.62*k)+cos(k*4.22+t*.54)*.52;
        const crest=Math.exp(-((u-(1-p))**2)*90);
        const signal=sin(u*TAU*7+p*TAU*2+j)*crest*21;
        const up=sin(u*PI)*(jitter*4.7+signal+4*cos(u*13+j));
        c.lineTo(start[0]+u*dx,start[1]+u*dy+up*scale);
      }
      for(const [alpha,width,color] of [[.13,8,"#268ef6"],[.48,2.65,"#218cf8"],[.94,1.18,"#eafdff"]]){
        c.globalAlpha=alpha*amp;c.lineWidth=width*scale;c.strokeStyle=color;c.stroke();
      }
    }
  }

  window.paintAir=(canvas,width,height,pos,time,locate)=>{
    if(!canvas||!(width>0&&height>0))return;
    const w=width,h=height,ratio=min(1.5,window.devicePixelRatio||1);
    const data=panels.get(canvas)||atlas(canvas),c=data.ctx;
    const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
    if(canvas.width!==pw||canvas.height!==ph){
      canvas.width=pw;canvas.height=ph;data.empty=true;
    }
    const seam=Math.floor(pos),p=pos-seam;
    const mag=wave(p,.035,.965);
    if(!data.empty){
      c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,pw,ph);data.empty=true;
    }
    if(seam<1||seam>7||mag<.002)return;
    data.empty=false;
    const t=Number.isFinite(time)?time:0;
    if(seam===4){
      c.save();c.setTransform(pw/w,0,0,ph/h,0,0);
      c.lineCap="round";c.lineJoin="round";
      tungsten(c,data,w,h,p,t,locate);c.restore();return;
    }
    const incoming=seam<7?surface(locate,seam,w,h):null;
    const outgoing=surface(locate,seam-1,w,h);
    const unit=min(1.55,max(.62,Math.sqrt(w*h/1200000)));
    const hot=seam===2||seam===6;
    const density=min(1,max(.56,Math.sqrt(w*h/1090000)));
    const limitIndex=[0,320,445,384,201,227,408,338][seam]*density;
    c.save();c.setTransform(pw/w,0,0,ph/h,0,0);
    c.lineCap="round";c.lineJoin="round";
    if(seam===5)pulse(c,p,t,outgoing,incoming,mag,unit);
    const centerX=outgoing(1-p,.5)[0],nextX=incoming?incoming(1-p,.5)[0]:w*.5;
    const front=mix(w*(.93-.86*p),mix(centerX,nextX,.5),.3);
    for(const f of grains){
      if(f.index>=limitIndex)continue;
      // A particle is born near a torn outline. The long-lived foreground
      // layer is already in the air, outside the film's projected rectangle.
      const fall=seam===7||seam===3;
      const age=fall?limit((p+.13-f.birth*.49)/(.81+f.life*.33)):limit((p-f.birth)/f.life);
      const alpha=mag*wave(age,0,1);
      if(alpha<.012)continue;
      const z=f.depth,q=f.phase;
      const drift=sin(t*.78+q+age*5.1);
      const flicker=.76+.24*sin(t*2.9+q+age*24);
      const r=unit*(.5+z*2.4)*(.6+f.weight*.88);
      const slope=f.wind*.16+f.drift*.12;
      const u=limit(mix(.95,.05,p)+slope);
      const b=incoming&&f.mode>.6?incoming:outgoing;
      const [bx,by]=b(u,f.v);
      let x=mix(bx,front+f.wind*w*.21,.22+.36*z);
      let y=mix(by,h*(f.v*1.18-.09),.23+.41*z);
      const roll=q+age*(3+f.wind*6)+drift*.16;
      if(seam===1){
        x-=w*age*(.043+.32*z+.17*f.weight);
        y+=h*(slope*age*1.4+.14*age*age)+drift*unit*(3+8*z);
      }else if(hot){
        const direction=seam===6?1:-1;
        x+=direction*w*age*(.04+.17*f.wind+.09*z)+unit*(4+23*age)*drift;
        y-=h*age*(.12+.41*f.weight+.11*z);
        y+=age*age*.13*h+unit*6*sin(t*.5+age*7+q);
      }else if(seam===3){
        x=(f.u*1.38-.18)*w+(age-.5)*w*(.17+.13*z)+7*unit*drift;
        y=mix(y,(f.v*1.31-.17)*h,.76)+(age-.5)*h*(.32+.29*z)+4*unit*sin(q+t);
      }else if(seam===5){
        const level=f.index%3;
        const v=[.31,.53,.73][level]+.083*sin(p*TAU+level);
        const [ax,ay]=outgoing(.86,v),[dx,dy]=incoming(.14,v+.09*cos(level*4+p*6));
        x=mix(ax,dx,age)+f.wind*w*.08;
        y=mix(ay,dy,age)+f.drift*h*(.022+.12*z)+unit*(4+12*z)*drift;
      }else{
        x=w*(f.u*1.27-.125)+w*(.5-age)*(.08+.19*z)+unit*(12+12*z)*drift;
        y=h*(f.v*1.75-.43+(age-.5)*(.62+.74*z));
      }
      if(x < -70||x > w+70||y < -70||y > h+70)continue;
      const edge=ramp(-.03,.055,y/h)*(1-ramp(.92,1.03,y/h));
      const gain=alpha*edge;
      if(gain<.014)continue;
      if(seam===1){
        c.globalAlpha=gain*(.44+.52*f.heat);
        if(f.index%9===0){
          shard(c,x,y,r*(2.05+f.heat*2.7),roll,f,false);
        }else{
          const radius=r*(.32+.63*f.heat);
          const blue=f.weight>.66?"#172b41":"#326697";
          if(f.index%4===1){
            slash(c,x,y,x+radius*4,y-radius*slope*7,radius*.86,blue);
            dot(c,x+radius*5.48,y-radius*2,radius*.32,blue);
          }
          dot(c,x,y,radius,blue);
          if(z>.35)dot(c,x-r*2.7,y+r*.62,r*.24,"#4d7996");
        }
      }else if(hot){
        const active=gain*flicker;
        if(f.index%8===0){
          c.globalAlpha=gain*(.65+f.heat*.35);
          shard(c,x,y,r*(1.3+f.heat*2.62),roll,f,true);
          if(f.weight<.32)haze(c,data.ember,x-r,y+r*.23,r*2.55);
        }else{
          const size=r*(.37+.51*f.heat),trail=r*(1.3+f.heat**4*8.2)*(1-age*.65);
          const tx=x+trail*((seam===6?-.32:.34)+f.wind*.59+drift*.23),ty=y+trail;
          c.globalAlpha=active*.77;
          haze(c,data.ember,x,y,size*(4.8+f.heat*3.5));
          c.globalAlpha=active*.53;
          slash(c,x,y,tx,ty,max(.65,size*1.11),f.heat>.57?"#ff7623":"#b93a0f");
          c.globalAlpha=active;
          slash(c,x,y,mix(x,tx,.52),mix(y,ty,.52),max(.6,size*.64),"#ffbc3c");
          dot(c,x,y,size*.62,"#fff1b7");
        }
      }else if(seam===3){
        const focus=f.weight>.84&&z>.55;
        c.globalAlpha=gain*flicker*(focus?.46:.69);
        haze(c,data.amber,x,y,focus?r*6.6:r*2.95);
        if(!focus){
          c.globalAlpha=gain*.76;dot(c,x,y,r*.49,"#e6a240");
          c.globalAlpha=gain*flicker;dot(c,x-r*.14,y-r*.12,r*.38,"#fff5b0");
          if(f.index%13===0){
            const len=r*(2.5+2*drift);
            slash(c,x-len,y+len*.42,x+len,y-len*.42,r*.25,"#fff8d6");
            slash(c,x-len*.25,y-len*.6,x+len*.25,y+len*.6,r*.26,"#fff8d6");
          }
        }
      }else if(seam===5){
        c.globalAlpha=gain*flicker*.72;haze(c,data.ice,x,y,r*4.1);
        c.globalAlpha=gain*.88;
        slash(c,x,y,x+(f.index%7===0?9:2)*r,y-1.37*r,r*.56,"#b2f4ff");
        dot(c,x,y,r*.39,"#f8feff");
      }else{
        const soft=z>.67&&f.weight<.63;
        c.globalAlpha=gain*(.55+.4*f.heat);
        haze(c,soft?data.mist:data.flake,x,y,r*(soft?3.99:2.33));
        if(!soft){
          if(f.index%21===0&&z>.27)crystal(c,x,y,r*2.65,roll*.53);
          else dot(c,x,y,r*.53,"#fafdff");
        }
      }
    }
    c.restore();
  };
})();
;
// emulsion.js
window.emulsionGLSL = `
// A lattice cell supplies its four corners without a noise texture.
highp vec4 emSeeds(highp vec2 cell) {
    highp uvec2 k = uvec2(ivec2(cell));
    highp uint s = k.x * 378551u + k.y * 19349663u;
    highp uvec4 a = uvec4(s) + uvec4(0u, 378551u, 19349663u, 19728214u);
    a ^= a >> 15u;
    a *= 0x7feb352du;
    a ^= a >> 16u;
    a *= 0x846ca68bu;
    a ^= a >> 16u;
    return vec4(a >> 8u) * (1.0 / 16777216.0);
}
float emNoise(vec2 p) {
    vec4 v = emSeeds(floor(p));
    vec2 g = fract(p);
    g *= g * (3.0 - 2.0 * g);
    vec2 sides = mix(v.xz, v.yw, g.x);
    return mix(sides.x, sides.y, g.y) * 2.0 - 1.0;
}
float emJoin(float a, float b, float softness) {
    float h = max(softness - abs(a - b), 0.0);
    return min(a, b) - h * h * (0.25 / softness);
}

// Local failures of the emulsion start ahead of the advancing burn.
// The jitter footprint stays inside one cell so a nearest-site search is unnecessary.
float emPinhole(vec2 u, float t, float size) {
    vec2 cell = floor(u);
    vec4 seeds = emSeeds(cell * 5.0 + vec2(17.0, -41.0));
    vec2 p = fract(u) - 0.5 + (seeds.xy - 0.5) * 0.292;
    float r = length(p);
    float onset = 0.055 + (size > 0.2 ? 0.91 : 1.85) * seeds.z;
    float swollen = smoothstep(onset - 0.027, onset + 0.152, t);
    float reach = (0.12 + 0.168 * seeds.w) * swollen;
    float dormant = 1.0 - smoothstep(onset - 0.085, onset + 0.018, t);
    return size * (r - reach + 0.7 * smoothstep(0.292, 0.352, r)) + 0.24 * dormant;
}

// Sub-pixel drifting embers. The animation phase affects light, never the holes.
vec2 emAmber(vec2 p, float time, float pixel) {
    float phase = time * 0.94;
    vec2 u = p * vec2(34.0, 21.0);
    u.x += 0.65 * sin(p.y * 7.5 + phase * 1.2) - phase * 0.68;
    u.y += phase * 3.15;
    vec4 seed = emSeeds(floor(u) * 3.0 + vec2(43.0, 7.0));
    vec2 q = fract(u) - 0.5 + (seed.xy - 0.5) * 0.56;
    q.x += q.y * (seed.y - 0.55);
    q.y *= 0.38 + 0.45 * seed.w;
    float r = length(q);
    float flicker = 0.64 + 0.36 * sin(9.0 * phase + 58.0 * seed.y);
    float alive = smoothstep(0.62, 0.89, seed.z) * flicker;
    float core = 1.0 - smoothstep(0.005, 0.046 + 0.034 * seed.w + pixel * 14.0, r);
    return alive * vec2(core, exp2(-r * 22.0));
}

vec4 erode(vec2 uv, vec3 rgb, float damage, float time, float fire, float direction) {
    if (damage <= 0.0) return vec4(rgb, 1.0);
    if (damage >= 1.0) return vec4(0.0);
    float kind = clamp(fire, 0.0, 1.0);
    float t = damage;
    vec2 p = vec2((direction > 0.0 ? 1.0 - uv.x : uv.x) * 1.72, uv.y);
    float pixel = clamp(max(fwidth(p.x), fwidth(p.y)), 0.00036, 0.006);
    vec2 bend = vec2(emNoise(p * 2.41 + vec2(2.8, 0.55)),
                     emNoise(p * 3.92 + vec2(-1.1, 2.7)));
    mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
    vec2 q = p + 0.066 * bend.yx;
    float large = emNoise(turn * q * 6.8);
    float medium = emNoise((q + 0.025 * vec2(large, bend.x)) * 15.7);
    float small = emNoise(turn * (q + 0.013 * vec2(medium, large)) * 40.3);
    float fiber = emNoise(p * vec2(142.0, 183.0) + vec2(small, medium));
    float tooth = emNoise(turn * p * 376.0);
    float shred = 0.012 * small + 0.005 * fiber + 0.0022 * tooth;
    float start = max(0.0, 1.0 - t * 5.4);
    float end = max(0.0, 1.0 - (1.0 - t) * 5.4);
    float delay = 0.367 * t * (1.0 - t);
    float ridge = p.x - 1.72 * (t - delay) + 0.41 * (start * start - end * end);
    ridge += dot(bend, vec2(0.222, 0.129)) + 0.077 * large + 0.039 * medium;
    vec2 defects = p + 0.034 * bend + 0.015 * vec2(large, medium);
    float holes = emPinhole(defects * 3.46 + vec2(0.43, -0.12), t, 0.289);
    float pits = emPinhole(turn * defects * 8.17 + vec2(-2.8, 8.51), t, 0.14);
    float d = emJoin(emJoin(ridge, holes, 0.022), pits, 0.012) + shred;
    vec2 grad = vec2(dFdx(d), dFdy(d));
    float aa = clamp(length(grad) * 0.58, 0.00058, 0.006);
    if (d > 0.114) return vec4(rgb, 1.0);
    if (d < -0.232) return vec4(0.0);

    float live = smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.944, 1.0, t));
    float keep = smoothstep(-aa, aa, d);
    float depth = max(0.0, d);
    float grain = 0.5 + 0.28 * fiber + 0.22 * tooth;
    float nx = grad.x / max(0.0001, length(grad));
    float wrap = max(0.0, -nx * 0.52 + grain * 0.84);
    vec3 ink = rgb;
    if (kind < 1.0 && keep > 0.0) {
        // Transparent indigo washes pool against two thin drying rims.
        float capillary = max(0.0, depth + 0.011 * small + 0.0032 * fiber);
        float wash = (1.0 - smoothstep(0.0, 0.098, capillary)) * (0.45 + 0.35 * grain);
        float sediment = 1.0 - smoothstep(0.012, 0.047, capillary);
        float tide = 1.0 - smoothstep(0.0, 0.004 + aa, abs(capillary - 0.043));
        float cobalt = 1.0 - smoothstep(0.001, 0.017 + aa, depth);
        float salt = 1.0 - smoothstep(0.0, 0.0027 + aa, depth);
        vec3 stain = mix(vec3(0.012, 0.047, 0.139), vec3(0.047, 0.225, 0.52), grain);
        ink = mix(rgb, rgb * vec3(0.26, 0.5, 0.84) + stain * 0.4, wash);
        ink = mix(ink, stain * (0.3 + 0.28 * grain), max(sediment, tide * 0.43));
        ink = mix(ink, vec3(0.018, 0.27, 0.98) * (0.69 + 0.42 * wrap), cobalt);
        ink += salt * vec3(0.26, 0.49, 0.58) * (0.44 + 0.95 * grain);
    }
    vec3 coal = rgb;
    float alpha = keep;
    if (kind > 0.0) {
        // Charcoal blister, singed varnish, incandescent lip, and the light
        // of thin rising flames are distinct strata, not a single outline.
        float soot = depth + 0.009 * small + 0.006 * fiber;
        float crust = 1.0 - smoothstep(0.024, 0.061, soot);
        float singe = 1.0 - smoothstep(0.032, 0.095, soot);
        float curl = 1.0 - smoothstep(0.0, 0.008 + aa, abs(soot - 0.039));
        float carbon = 0.018 + 0.079 * grain * grain;
        coal = mix(rgb, rgb * vec3(0.91, 0.52, 0.23) + vec3(0.13, 0.029, 0.002), singe);
        coal = mix(coal, vec3(carbon, carbon * 0.59, carbon * 0.49), crust);
        coal += vec3(0.43, 0.19, 0.047) * curl * wrap;
        if (d > -0.082 && d < 0.068) {
            float plume = emNoise(p * vec2(48.0, 14.0) + vec2(large + 0.4 * medium, time * 1.9));
            float pulse = emNoise(p * vec2(102.0, 38.0) + vec2(plume, time * 3.3));
            float hot = clamp(0.63 + 0.39 * plume + 0.26 * pulse + 0.17 * small, 0.1, 1.0);
            float ember = 1.0 - smoothstep(0.0, 0.013 + hot * 0.020, depth);
            float heart = 1.0 - smoothstep(0.0006, 0.003 + 0.007 * hot + aa, depth);
            coal += vec3(1.22, 0.225, 0.007) * ember * ember * hot;
            coal += vec3(1.25, 0.81, 0.155) * heart * (0.46 + hot * hot);
            float flameHeight = 0.003 + 0.065 * pow(max(0.0, plume + pulse * 0.19), 2.0);
            float flame = smoothstep(-flameHeight - aa, aa, d) * (1.0 - keep);
            float flameAlpha = flame * hot * live * kind;
            coal = mix(coal, vec3(1.0, 0.19 + 0.57 * flame, 0.013), flame);
            alpha += flameAlpha;
        }
        if (d < -aa && d > -0.232) {
            vec2 spark = emAmber(p, time, pixel);
            float power = kind * live * smoothstep(-0.232, -0.043, d);
            float speck = min(1.0, spark.x + 0.66 * spark.y) * power;
            coal = mix(coal, vec3(1.0, 0.31 + 0.47 * spark.x, 0.047), step(alpha, speck));
            alpha = max(alpha, speck);
        }
    }
    if (alpha <= 0.0001) return vec4(0.0);
    return vec4(clamp(mix(ink, coal, kind), 0.0, 1.0), alpha);
}
`;
;
// celluloid.js
// Canvas 2D path. All camera motion comes from the same world-space sampler as the GL renderer.
(()=>{
	"use strict";
	const screens=new WeakMap();
	const clamp=v=>Math.max(0,Math.min(1,v));
	const smooth=(a,b,v)=>{const x=clamp((v-a)/(b-a));return x*x*(3-2*x)};
	const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
	const valid=p=>p&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
	const rounded=(ctx,x,y,w,h,r)=>{
		if(ctx.roundRect){ctx.roundRect(x,y,w,h,r);return}
		ctx.moveTo(x+r,y);
		ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
		ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
	};

	// Tear a little of the emulsion away from the leading and trailing edges.
	// The contour is a pure function of film position so reverse travel repairs the same holes.
	function erode(c,w,h,frame,depth,time,fire,side){
		if(depth<.002)return;
		c.save();
		if(side>0){c.translate(w,0);c.scale(-1,1)}
		const dy=.078*h*frame;
		c.beginPath();c.rect(0,dy,w,h-2*dy);c.clip();
		const points=[],theta=depth*2.9+side;
		for(let i=0;i<=104;i++){
			const v=i/104;
			const ripple=.21*Math.sin(12*v+theta)+.09*Math.cos(34*v-theta)+.062*Math.sin(72*v+1.4)+.032*Math.cos(160*v)+.022*Math.sin(511*v);
			points.push([(1+ripple)*depth*w,v*h]);
		}
		c.beginPath();
		c.moveTo(-1,-10);for(const p of points)c.lineTo(...p);c.lineTo(-1,h+10);c.closePath();
		c.lineJoin="round";
		const glow=clamp(depth*14);
		for(const [width,color] of fire?[[.07,"#bc4d244a"],[.034,"#45271be3"],[.017,"#f65f13"],[.006,"#ffe09f"]]:[[.09,"#16427f64"],[.05,"#122f5688"],[.018,"#091938"],[.006,"#6698cf"]]){
			c.globalAlpha=glow;c.lineWidth=width*h;c.strokeStyle=color;c.stroke()
		}
		c.globalAlpha=1;c.globalCompositeOperation="destination-out";c.fillStyle="#000";c.fill();
		c.beginPath();
		for(let i=0;i<19;i++){
			const [x,y]=points[3+(i*17)%98],r=h*(.002+.009*(.5+.5*Math.sin(i*13.79+1)))*glow;
			const px=x+w*(.009+.043*(.5+.5*Math.sin(i*1.7)));
			c.moveTo(px+r,y);c.arc(px,y,r,0,Math.PI*2);
		}
		c.fill();
		if(fire){
			c.globalCompositeOperation="source-over";c.fillStyle="#ffc663";
			for(let k=1;k<16;k++){
				const [x,y]=points[k*6];
				c.globalAlpha=glow*(.5+.46*Math.cos(time*4.6+k));
				c.fillRect(x*(.48+.26*Math.sin(k)),y-7*Math.sin(time*2+k),1.7,3);
			}
		}
		c.restore();
	}

	// An unwarped plate is later projected onto the reel. Crop for the projected
	// aspect, not the fixed size of the intermediate canvas.
	function positive(c,image,x,y,w,h,aspect){
		const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
		const sw=Math.min(iw,ih*aspect),sh=Math.min(ih,iw/aspect);
		c.drawImage(image,(iw-sw)*.5,(ih-sh)*.5,sw,sh,x,y,w,h);
	}

	// A small rolling cache of unwarped positives. No pixel readback or per-frame image decoding.
	function texture(state,j,image,frame,depth,fire,side,time,aspect,city,evening){
		let entry=state.plates[j];
		if(!entry){
			const sheet=document.createElement("canvas");
			sheet.width=state.width;sheet.height=Math.round(sheet.width/1.75);
			entry=state.plates[j]={sheet,c:sheet.getContext("2d"),key:""};
		}
		const {sheet,c}=entry,w=sheet.width,h=sheet.height;
		const key=[Math.round(frame*160),Math.round(depth*400),depth>0?side:0,depth>0&&fire,Math.round(aspect*2048),Math.round(evening*400)].join("/");
		if(entry.key===key&&entry.image===image&&entry.city===city)return sheet;
		entry.key=key;entry.image=image;entry.city=city;
		c.clearRect(0,0,w,h);
		const edge=h*.08*frame,margin=w*.015*frame;
		const tw=w-2*margin,th=h-2*edge;
		positive(c,image,margin,edge,tw,th,aspect);
		if(evening>0&&city){
			c.save();
			c.beginPath();c.moveTo(w,0);c.lineTo(w,h);
			const x=(1-evening*1.65)*w;
			c.lineTo(x+.47*w,h);c.lineTo(x-.18*w,0);c.closePath();c.clip();
			positive(c,city,margin,edge,tw,th,aspect);
			c.restore();
		}
		if(frame>.001){
			const gradient=c.createLinearGradient(0,0,0,h);
			gradient.addColorStop(0,"#302820");gradient.addColorStop(.13,"#131313");
			gradient.addColorStop(.8,"#100f10");gradient.addColorStop(1,"#2b2219");
			c.fillStyle=gradient;c.beginPath();c.rect(0,0,w,h);
			rounded(c,margin,edge,w-2*margin,h-2*edge,edge*.23);
			c.fill("evenodd");
			const count=23,unit=w/count;
			c.fillStyle="#e49042";
			for(let n=0;n<2*count;n++)for(const y of [.84*edge,h-.9*edge]){
				c.fillRect((n+.65)*unit*.5,y,unit*.13,edge*.06);
			}
			c.save();c.globalCompositeOperation="destination-out";c.beginPath();
			for(let n=0;n<count;n++)for(const y of [.245*edge,h-.755*edge]){
				rounded(c,(n+.274)*unit,y,.452*unit,.51*edge,.105*edge);
			}
			c.fill();c.restore();
		}
		erode(c,w,h,frame,depth,time,fire,side);
		return sheet;
	}

	// A, B, C correspond to uv, uv + du and uv + dv. The opposing half of the
	// quad uses its opposite corner and signed increments, keeping both UVs coincident.
	function fragment(c,sheet,a,b,d,u,v,du,dv,pad){
		const abx=b[0]-a[0],aby=b[1]-a[1],adx=d[0]-a[0],ady=d[1]-a[1];
		const area=Math.abs(abx*ady-aby*adx);
		if(area<.08)return;
		const ax=abx/du,ay=aby/du,bx=adx/dv,by=ady/dv;
		// Inflate by a constant screen-space gutter to prevent hairline antialias seams.
		const gx=(a[0]+b[0]+d[0])/3,gy=(a[1]+b[1]+d[1])/3;
		const span=Math.max(Math.hypot(abx,aby),Math.hypot(adx,ady),Math.hypot(abx-adx,aby-ady));
		const bleed=Math.min(.18,pad*span*3/area);
		c.save();c.beginPath();
		c.moveTo(a[0]+(a[0]-gx)*bleed,a[1]+(a[1]-gy)*bleed);
		c.lineTo(b[0]+(b[0]-gx)*bleed,b[1]+(b[1]-gy)*bleed);
		c.lineTo(d[0]+(d[0]-gx)*bleed,d[1]+(d[1]-gy)*bleed);
		c.closePath();c.clip();
		c.transform(ax,ay,bx,by,a[0]-ax*u-bx*v,a[1]-ay*u-by*v);
		c.drawImage(sheet,0,0);c.restore();
	}

	function project(c,sheet,locate,j,W,H,cols,rows,pad){
		const du=sheet.width/cols,dv=sheet.height/rows;
		let left=Array.from({length:rows+1},(_,i)=>locate(j,0,i/rows));
		for(let x=0;x<cols;x++){
			const right=Array.from({length:rows+1},(_,i)=>locate(j,(x+1)/cols,i/rows));
			for(let y=0;y<rows;y++){
				const a=left[y],b=right[y],d=left[y+1],k=right[y+1];
				if(!valid(a)||!valid(b)||!valid(d)||!valid(k))continue;
				if(Math.max(a[0],b[0],d[0],k[0])<0||Math.min(a[0],b[0],d[0],k[0])>W||
				   Math.max(a[1],b[1],d[1],k[1])<0||Math.min(a[1],b[1],d[1],k[1])>H)continue;
				fragment(c,sheet,a,b,d,x*du,y*dv,du,dv,pad);
				fragment(c,sheet,k,d,b,(x+1)*du,(y+1)*dv,-du,-dv,pad);
			}
			left=right;
		}
	}

	window.paintFilm2D=(canvas,W,H,pos,time,locate,images,unroll=1,loose=false,tail=0,leadAspect=16/9)=>{
		if(!(W>0&&H>0))return;
		let state=screens.get(canvas);
		if(!state){
			const c=canvas.getContext("2d",{alpha:true});
			if(!c)return;
			state={c,width:0,plates:[]};screens.set(canvas,state);
		}
		const c=state.c,ratio=Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(2800000/(W*H)));
		const dw=Math.max(1,Math.round(W*ratio)),dh=Math.max(1,Math.round(H*ratio));
		if(canvas.width!==dw||canvas.height!==dh){
			canvas.width=dw;canvas.height=dh;
			canvas.style.width=W+"px";canvas.style.height=H+"px";
			c.setTransform(dw/W,0,0,dh/H,0,0);
		}
		const width=Math.min(1600,Math.max(672,112*Math.ceil(Math.max(dw,dh)/112)));
		if(width!==state.width){state.plates=[];state.width=width}
		c.clearRect(0,0,W,H);
		const focus=Math.max(0,Math.min(6,pos-1)),start=smooth(.38,.90,pos),finish=smooth(7.03,7.42,pos);
		const compact=W/H<=1.2,stripAspect=(compact?1.27:1.722)*1.177;
		const order=[0,1,2,3,4,5,6].sort((i,j)=>Math.abs(j-focus)-Math.abs(i-focus));
		for(const j of order){
			if(j===0&&pos>0)continue;
			const image=images[j],delta=pos-j-1;
			if(Math.abs(j-focus)>2.34){state.plates[j]=null;continue}
			if(!image||!(image.naturalWidth||image.width))continue;
			if(loose&&j!==6)continue;
			const alpha=(j>0?start:1)*(j<6?1-finish:1)*(j===2?1:unroll)*(j<3?1:1-tail);
			if(alpha<.003)continue;
			const corners=[locate(j,0,0),locate(j,1,0),locate(j,1,1),locate(j,0,1),locate(j,.5,0),locate(j,.5,1),locate(j,.5,.5)];
			if(!corners.every(valid))continue;
			const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
			if(Math.min(...xs)>W+24||Math.max(...xs)<-24||Math.min(...ys)>H+24||Math.max(...ys)<-24)continue;
			const [a,b,k,d,mid,,center]=corners;
			const size=Math.max(dist(a,b),dist(d,k)),bend=dist(mid,[(a[0]+b[0])/2,(a[1]+b[1])/2]);
			const stretch=Math.abs(dist(a,d)-dist(b,k))+Math.abs(dist(a,b)-dist(d,k));
			if(size<1||!valid(center))continue;
			const cols=Math.max(4,Math.min(24,Math.ceil(size/108+Math.sqrt(bend*.35))));
			const rows=stretch>180?4:stretch>32?3:2;
			const frame=j===0?0:j===6?(loose?0:1-smooth(7.09,7.538,pos)):j===2?unroll:1;
			const gap=Math.abs(delta);
			const depth=(j===0&&delta<0||j===6&&delta>0)?0:.31*smooth(.13,.72,gap)*(1-smooth(.72,1.03,gap));
			const step=delta<0?j-1:j;
			const aspect=j===0?leadAspect
				:j===6?(loose?16/9:stripAspect+(16/9-stripAspect)*smooth(7,7.585,pos)):j===2?16/9+(stripAspect-16/9)*unroll:stripAspect;
			const sheet=texture(state,j,image,frame,depth,step===1||step===5,delta>0?1:-1,time,
				aspect,pos>=8.51?images[8]:images[7],j===6?smooth(7.15,7.585,pos):0);
			c.globalAlpha=alpha;
			const skew=dist(k,[b[0]+d[0]-a[0],b[1]+d[1]-a[1]]);
			if(bend+skew<.45&&dist(center,[(a[0]+k[0])/2,(a[1]+k[1])/2])<.45){
				c.save();c.transform(b[0]-a[0],b[1]-a[1],d[0]-a[0],d[1]-a[1],a[0],a[1]);
				c.drawImage(sheet,0,0,1,1);c.restore();
			}else project(c,sheet,locate,j,W,H,cols,rows,.79/ratio);
		}
		c.globalAlpha=1;
	};
})();
;
// film.js
(()=>{
"use strict";
const VERT=`#version 300 es
layout(location=0) in vec4 pos;
uniform vec2 res;
out vec2 st;
void main(){
 st=pos.zw;
 gl_Position=vec4((pos.xy/res*2.-1.)*vec2(1.,-1.),0.,1.);
}`;
const FRAG=`#version 300 es
precision highp float;
in vec2 st;out vec4 color;
uniform sampler2D art,city,dawn;
uniform float evening,future;
uniform vec2 sizes, res;
uniform float sec, cover, edge, proximity, damage, direction, stepNo, id, entrance, shine;
uniform vec2 pointer, viewport;

`+window.emulsionGLSL+`
float hash21(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float paperNoise(vec2 p){
 vec2 b=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash21(b),hash21(b+vec2(1,0)),f.x),mix(hash21(b+vec2(0,1)),hash21(b+1.),f.x),f.y);
}
float flow(vec2 p){
 return paperNoise(p)*.51+paperNoise(p*2.12+3.)*.26+paperNoise(p*4.11)*.13+paperNoise(p*8.5)*.07+paperNoise(p*19.2)*.03;
}
float box(vec2 p, vec2 b,float r){vec2 d=abs(p)-b+r;return min(max(d.x,d.y),0.)+length(max(d,0.))-r;}
// The cover glass and the night-to-morning print use the same art sampler.
vec3 sampleArt(vec2 p){
 p=clamp(p,.0002,.9998);
 if(id==6.&&evening>0.){
  vec2 sky=(p-.5)*vec2(.889,1.)+.5;
  vec3 night=texture(city,sky).rgb;
  if(future>0.){
   vec3 morning=texture(dawn,p).rgb;
   if(future>.999)return morning;
   vec2 v=(p-vec2(.687,.30))*vec2(1.78,1.);
   float fly=future*1.72-.16-length(v)+.19*(flow(p*vec2(11.,7.))-.5);
   float glow=exp(-abs(fly)*11.)*sin(future*3.14159);
   return mix(night,morning,smoothstep(-.12,.047,fly))+glow*vec3(1.24,.85,.43);
  }
  if(evening>=.999)return night;
  float light=evening*1.48-.235-(1.-p.x)*.68-p.y*.32+.18*(flow(p*vec2(9.,6.))-.5);
  float white=exp(-abs(light)*17.)*sin(evening*3.14159);
  vec3 old=texture(art,p).rgb;
  return mix(old,night,smoothstep(-.088,.041,light))+white*vec3(1.25,.77,.31);
 }
 if(id!=0.) return texture(art,p).rgb;
 vec2 delta=(p-vec2(.469,.445))*vec2(1.777,1.);
 float dist=length(delta);
 vec3 photo=texture(art,p).rgb;
 float glass=1.-smoothstep(.131,.156,dist);
 float caustic=sin(dist*95.-sec*3.1+.5*sin(sec*3.));
 float twinkle=pow(max(.0,sin(sec*1.19+3.*delta.x+8.*delta.y)),13.);
 photo+=glass*(caustic*.018+twinkle*.085)*vec3(1.,.82,.62);
 return photo;
}
float ink(vec3 a){return dot(a,vec3(.22,.68,.10));}
void main(){
 vec2 q=st;
 float e=.089*edge;
 float grain=hash21(floor(gl_FragCoord.xy))-.5;
 vec2 uv=(q-.5)/vec2(1.-.032*edge,1.-2.*e)+.5;
 float fw=fwidth(st.x)*.93;
 float solid=1.;
 vec3 rgb;
 bool frame=edge>0. && any(greaterThan(abs(uv-.5),vec2(.5)));
 float nearY=min(q.y,1.-q.y);
 float bend=(q.x-.5)+proximity;
 float farAway=smoothstep(.39,1.23,abs(bend));
 float strip=1.-smoothstep(.48,.99,abs(bend));
 if(cover>.98 && min(min(st.x,st.y),min(1.-st.x,1.-st.y))<.005) discard;
 if(frame){
  vec2 sq=vec2((fract(q.x*23.)-.5)/23., (nearY-e*.503)*.626);
  float punch=box(sq,vec2(.012,.012*edge),.00245*edge);
  if(punch<0.) discard;
  float m=sin(q.y*150.)*.01+.04+.044*grain+.14*exp(-abs(nearY-.008)*305.);
  m+=.17*(1.-smoothstep(.0,fw*1.8,abs(punch-.0009)));
  rgb=vec3(m+.023,m+.026,m+.039);
  float track=step(.716,fract(q.x*46.))*step(abs(nearY-e*.825),.0033);
  rgb+=vec3(.89,.57,.25)*track*.85;
  if(nearY>e*.91 && nearY<e*.925)rgb+=vec3(.22,.17,.11);
  if(q.x<.011&&abs(q.y-.5)<.04)rgb+=vec3(.87,.46,.117);
 }else{
  float r=sizes.x / max(sizes.y,.0001);
  vec2 crop=vec2(min(1.,r),min(1.,1./r));
  vec2 p=(uv-.5)*crop+.5;
  // The 'negative' at the outer turn of the reel is a split-toned contact print.
  float glitch=(stepNo==4.)?damage:0.;
  if(glitch>.001){
   float slice=floor(uv.y*76.);
   p.x+=glitch*.086*step(.69,hash21(vec2(slice,floor(sec*13.))))*sin(slice*37.+sec*.913);
  }
  if(stepNo==3.&&damage>0.){
   vec2 l=(uv-vec2(.64,.424))*vec2(1.74,1.);
   float radius=length(l);
   p+=sin(radius*69.-damage*17.)*.047*l*damage*exp(-2.3*radius);
  }
  if(cover>0.){
   vec2 z=uv*vec2(1.8,1.);
   vec2 drop=(z-pointer*vec2(1.8,1.));
   float rad=length(drop);float ring=sin(57.*rad-mod(sec*6.,6.283))*exp(-rad*8.);
   p-=cover*ring*normalize(drop+1.e-6)*.007;
  }
  rgb=sampleArt(p);
  if(glitch>.005){
   float off=glitch*(.013+.012*sin(uv.y*107.));
   rgb.r=sampleArt(p+vec2(off,0)).r;
   rgb.b=sampleArt(p-vec2(off,0)).b;
   rgb*=.92+.08*sin(uv.y*350.*3.14);
  }
  if(cover>.001){
   vec2 inkUV=uv*vec2(2.,1.);
   float stain=flow(inkUV*6.);
   float dist=min(min(uv.y,1.-uv.y)*1.53,min(uv.x,1.-uv.x)*2.);
   dist+=.27*(stain-.48)+grain*.033;
   float cut=cover*(.16+max(.0,.24-uv.x)*.7);
   float mask=smoothstep(cut-.018,cut+.018,dist);
   float screentone=step(distance(fract(gl_FragCoord.xy/6.),vec2(.5)),.31);
  solid=mix(1.,max(mask,screentone*smoothstep(cut-.154,cut-.052,dist)),cover);
  solid*=mix(1.,smoothstep(0.,.053,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y))),cover);
   rgb=mix(rgb,vec3(.045,.068,.143),(1.-mask)*.66*cover);
  }
  if(edge>.005){
   float grey=ink(rgb);
   vec3 duotone=mix(vec3(.062,.071,.117),vec3(.896,.889,.837),grey);
   float v=clamp((grey-.32)*1.4,0.,1.);
   vec3 alt=mix(vec3(.092,.071,.11),vec3(.937,.803,.677),v);
   rgb=mix(rgb,mix(duotone,alt,.2),farAway*.68*edge);
  }
  if(cover>.1){
   // Thin glints caught in the lens, without bending faces or letters.
   float halo=length((p-vec2(.465,.459))*vec2(1.77,1.));
   float streak=exp(-38.*abs(p.x+p.y*.43-.7-.37*sin(sec*.8)));
   rgb+=vec3(.62,.78,1.)*streak*cover*(1.-smoothstep(.12,.175,halo))*.34;
  }
 }
 if(damage>.001){
  if(stepNo==2.){
   // A row of independently timed silver shutters, rim lit by September sun.
   float cc=q.x*21.;
   float fraction=fract(cc);
   float turn=clamp((damage-.19*hash21(vec2(floor(cc),id)))*1.17,0.,1.);
   float slit=abs(fraction-.5)*2.;
   float v=cos(turn*1.571);
   float outside=abs(uv.x-.5-.5*direction);
   v*=smoothstep(.045,.515,outside+.566-1.47*damage);
   solid*=1.-smoothstep(v-.025,v+.025,slit);
   rgb=mix(rgb,vec3(1.,.756,.388),.4*turn)+vec3(1.,.68,.31)*pow(max(0.,1.-abs(slit-v)*8.),2.)*.76;
  }else if(stepNo==4.){
   vec2 px=floor(uv*vec2(87.,51.));
   float gate=clamp(.4+direction*(.5-uv.x)*.47+.41*hash21(px)+.04*sin(px.y),.01,1.);
   solid*=smoothstep(damage-.06,damage+.016,gate);
   solid*=smoothstep(.0,.15,abs(uv.x-.5-.5*direction)+.30-1.05*damage);
   rgb+=vec3(0.,.88,.985)*exp(-abs(damage-gate)*18.);
  }else{
   float burn=(stepNo==1.||stepNo==5.)?1.:0.;
   vec4 r=erode(q,rgb,damage,sec,burn,direction);
   solid*=r.a;rgb=r.rgb;
   if(stepNo==3.){
    float gray=ink(rgb);rgb=mix(rgb,vec3(gray*.91,gray*.9,gray*.812),smoothstep(.08,.68,damage));
   }
  }
 }
 float ribbon=abs(bend);
 float gloss=pow(max(0.,cos(5.3*bend+shine)),34.)*.22*smoothstep(.23,.71,ribbon);
 rgb+=edge*(gloss+.019*grain);
 rgb*=1.-edge*(farAway*.257+.045*pow(abs(q.y-.5)*2.,3.));
 color=vec4(rgb,solid*entrance);
}`;
const ease=(t,a=0,b=1)=>{const q=Math.max(0,Math.min(1,(t-a)/(b-a)));return q*q*(3-2*q)};
function init(canvas,imgs){
 const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:true,depth:false,stencil:false,preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL 2 unavailable');
 const shader=(kind,src)=>{
  const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh
 };
 const pr=gl.createProgram();gl.attachShader(pr,shader(gl.VERTEX_SHADER,VERT));gl.attachShader(pr,shader(gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(pr);
 if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
 gl.useProgram(pr);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 gl.clearColor(0,0,0,0);
 const uniforms={};const loc=name=>uniforms[name]??=gl.getUniformLocation(pr,name);
 const f=(name,val)=>gl.uniform1f(loc(name),val);
 const tex=imgs.map(img=>{
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);return t;
 });
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tex[7]);
 gl.uniform1i(loc('city'),1);
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,tex[8]);
 gl.uniform1i(loc('dawn'),2);
 gl.activeTexture(gl.TEXTURE0);
 const nx=114,ny=8,mesh=new Float32Array((nx+1)*(ny+1)*4),indices=[];
 for(let n=0;n<nx;n++)for(let j=0;j<ny;j++){const a=n*(ny+1)+j,b=a+ny+1;indices.push(a,a+1,b,b,b+1,a+1)}
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh.byteLength,gl.DYNAMIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
 return function draw(W,H,p,time,locate,params){
  const ratio=Math.min(1.6,window.devicePixelRatio,2400/Math.max(W,H));
  const x=Math.round(W*ratio),y=Math.round(H*ratio);
  if(canvas.width!==x||canvas.height!==y){canvas.width=x;canvas.height=y;gl.viewport(0,0,x,y)}
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(loc('viewport'),x,y);
  gl.uniform2f(loc('res'),W,H);gl.uniform2f(loc('pointer'),params.mx,params.my);f('sec',time);
  const center=params.c,step=Math.min(5,Math.floor(center)),offset=center-step;
  f('future',ease(p,8.26,8.818));f('evening',ease(p,7.15,7.585));f('stepNo',step);f('shine',time*.63+center);
  const order=[0,1,2,3,4,5,6].filter(k=>Math.abs(k-center)<2.34).sort((a,b)=>Math.abs(b-center)-Math.abs(a-center));
  for(const j of order){
   if(j===0&&p>0)continue;
   const away=Math.abs(j-center),isCurrent=j===step,isNext=j===step+1;
   if(params.loose&&j!==6)continue;
   const entrance=(j===0?1:(j===6?1:ease(p,.38,.9)*(1-ease(p,7.03,7.42))))*(j===2?1:params.unroll??1)*(j<3?1:1-(params.tail||0));
   if(entrance<=.001)continue;
   const rail=j===0?0:j===6?(params.loose?0:1-ease(p,7.09,7.538)):j===2?params.unroll??1:1;
   f('entrance',entrance);f('id',j);f('proximity',j-center);f('cover',j===0?1-ease(p,.08,.74):0);f('edge',rail);
   let intensity=0;
   if(isCurrent)intensity=ease(offset,.141,.847)*(1-ease(offset,.825,1.));
   if(isNext)intensity=ease(offset,.006,.239)*(1-ease(offset,.217,.887));
   if(step===4)intensity*=1.06;
   if(step!==2&&step!==4)intensity*=W/H<1.2?.68:.829;
   f('damage',params.calm?0:intensity);f('direction',isCurrent?1:-1);
   const source=imgs[j];
   const ratio=source.naturalWidth/source.naturalHeight;
   gl.uniform2f(loc('sizes'),j===2?ratio+(params.ratio(j)-ratio)*rail:params.ratio(j),ratio);
   gl.bindTexture(gl.TEXTURE_2D,tex[j]);
   let m=0,minX=W,maxX=0;
   for(let i=0;i<=nx;i++){
    const u=i/nx;
    const top=locate(j,u,0),btm=locate(j,u,1);
    for(let l=0;l<=ny;l++){
     const v=l/ny;
     const a=top[0]+v*(btm[0]-top[0]),b=top[1]+v*(btm[1]-top[1]);
     mesh[m++]=a;mesh[m++]=b;mesh[m++]=u;mesh[m++]=v;
     minX=Math.min(minX,a);maxX=Math.max(maxX,a)
    }
   }
   if(maxX<=0||minX>=W)continue;
   gl.bufferSubData(gl.ARRAY_BUFFER,0,mesh);
   gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)
  }
 };
}
window.makeProjector=async()=>{
 const imgs=await Promise.all([7,1,2,3,4,5,6,15,16].map(async slot=>{const im=new Image();im.src=window.albumArt[slot];await im.decode();return im}));
 const reel=document.getElementById("reel"),fallback=document.getElementById("backup");
 const useCPU=()=>{reel.hidden=true;fallback.hidden=false;reel.dataset.engine="2d";return(w,h,p,t,locate,params)=>window.paintFilm2D(fallback,w,h,p,t,locate,imgs,params.unroll,params.loose,params.tail,params.lead.w/params.lead.h)};
 let draw;
 const enable=()=>{
  try{draw=init(reel,imgs);reel.dataset.engine="webgl2";reel.hidden=false;fallback.hidden=true}
  catch(error){reel.dataset.error=String(error);draw=useCPU()}
 };
 enable();
 reel.addEventListener('webglcontextlost',ev=>{ev.preventDefault();draw=useCPU()});reel.addEventListener('webglcontextrestored',enable);
 return (...args)=>draw(...args)
};
})();
;
// tea-burn.js
(()=>{
"use strict";
// The paper cut and the fire sample the same displacement field, in CSS pixels.
// Paper fibres live in page space. Only the vapour travels when scrolling stops.
const vert=`#version 300 es
out vec2 uv;
void main(){
 vec2 v=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 gl_Position=vec4(v*2.-1.,0.,1.);
 uv=vec2(v.x,1.-v.y);
}`;
const frag=`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D ridge;
uniform vec2 screen;
uniform float heat,time,unit;
out vec4 color;
float hash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 i=floor(p),u=fract(p);
 u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float fold(vec2 p){
 mat2 m=mat2(1.63,1.25,-1.25,1.63);
 float v=.54*noise(p);
 p=m*p+13.;v+=.27*noise(p);
 p=m*p+16.;v+=.13*noise(p);
 return v+.06*noise(m*p);
}
float edge(vec2 point){
 // Linearly filter two channels so detail survives wide screens.
 float row=(point.y/screen.y*512.+.5)/513.;
 vec2 encoded=texture(ridge,vec2(row,.5)).rg;
 float cut=(dot(encoded,vec2(256.,1.))/257.*4.-1.5)*screen.x;
 return (point.x-cut)/unit;
}
void main(){
 vec2 at=uv*screen;
 float d=edge(at);
 if(d< -132.||d>146.)discard;
  vec2 p=at/unit;
 // Break up the front in two dimensions to keep the charred lip soft on steep edges.
 float smudge=fold(p*.041)-.5;
 d+=smudge*22.;
 float fibre=fold(p*.182);
 float pulp=noise(p*.87);
 float soot=fold(p*.048);
 float lip=d+(fibre-.5)*6.+(pulp-.5)*2.2;
 float crust=lip+6.+14.*soot+3.*pulp;
 float coal=smoothstep(-4.,3.,crust)*(1.-smoothstep(-1.,5.,lip));
 float stain=smoothstep(-23.,0.,crust)*(1.-smoothstep(.0,6.,lip));
 float phase=time*1.52;
 vec2 flow=vec2(p.x*.033,p.y*.023+phase);
 float drift=fold(flow*.74-vec2(.07*phase,.14*phase));
 flow.x+=1.83*(drift-.5);
 float curl=fold(flow*vec2(1.68,1.)+vec2(0.,phase*.43));
 float plume=fold(flow*vec2(3.32,1.51)+vec2(2.13*curl,phase));
 float pulse=clamp(1.31*soot+.86*drift+.42*plume-.56,.0,1.);
 // Bend the tips upwards. Keep the roots pinned to the moving sheet.
 vec2 upstream=at+unit*vec2(21.*(curl-.5)+12.*(drift-.5),26.+19.*drift);
 float wake=edge(upstream);
 float dist=min(abs(lip),abs(wake)*.67+10.);
 float gas=.66*curl+.51*plume+.29*drift-.27-dist*.009;
 float tongue=smoothstep(.28,.58,gas)*smoothstep(-17.,2.,lip)*pulse;
 float hot=exp(-abs(lip)*(.115+.096*(1.-pulse)))*(.4+.93*pulse);
 float core=exp(-abs(lip)*.61)*(.12+1.1*pulse);
 float crack=smoothstep(.60,.87,fibre+.21*pulp)*coal;
 float flame=clamp(hot+.98*tongue+.44*crack,.0,1.5);
 float glow=exp(-abs(d)*.039)*(.17+.43*pulse);
 vec3 rgb=vec3(.18,.068,.021)*stain;
 rgb=mix(rgb,vec3(.037,.016,.011)*(.62+pulp),coal);
 rgb+=vec3(.74,.103,.007)*glow;
 rgb+=vec3(1.78,.41,.024)*flame*flame;
 rgb+=vec3(.68,.58,.28)*(core+smoothstep(.83,1.41,flame)*.6);
 float opacity=clamp(.43*stain+.68*coal+glow*.75+flame,.0,1.);
 float shade=smoothstep(-1.,3.,d)*exp(-abs(d)*.066)*.55;
 color=vec4(mix(vec3(.145,.049,.017),rgb,min(1.,opacity*1.75)),heat*max(opacity,shade));
}`;
window.teaBurn=root=>{
 const canvas=document.createElement("canvas");
 canvas.className="tea-prop burn";
 canvas.hidden=true;
 const gl=canvas.getContext("webgl2",{alpha:true,premultipliedAlpha:false,antialias:false,depth:false});
 if(!gl)return null;
 const program=gl.createProgram();
 for(const [type,text] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
  const s=gl.createShader(type);
  gl.shaderSource(s,text);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){console.warn(gl.getShaderInfoLog(s));return null}
  gl.attachShader(program,s);gl.deleteShader(s)
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS)){console.warn(gl.getProgramInfoLog(program));return null}
 gl.useProgram(program);
 const values=new Uint8Array(513*2);
 gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,513,1,0,gl.RG,gl.UNSIGNED_BYTE,values);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 const loc={};
 for(const name of ["screen","time","heat","unit"])loc[name]=gl.getUniformLocation(program,name);
 root.appendChild(canvas);
 return {
  canvas,
  draw(w,h,cut,z,level,t){
   const d=Math.min(devicePixelRatio||1,2,Math.sqrt(2900000/(w*h)));
   if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    gl.viewport(0,0,canvas.width,canvas.height)
   }
   canvas.hidden=false;
   gl.clear(gl.COLOR_BUFFER_BIT);
   for(let i=0;i<cut.length;i++){
    const v=Math.round((cut[i]/w+1.5)*16383.75);
    values[2*i]=v>>8;values[2*i+1]=v&255
   }
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,513,1,gl.RG,gl.UNSIGNED_BYTE,values);
   gl.uniform2f(loc.screen,w,h);
   gl.uniform1f(loc.time,t);gl.uniform1f(loc.heat,level);gl.uniform1f(loc.unit,z);
   gl.drawArrays(gl.TRIANGLES,0,3)
  }
 }
};
})();
;
// tea-light.js
// The wind eats away the November page from one corner.
(()=>{
"use strict";
const {sin,cos,PI,min,max,round,sqrt}=Math;
const ease=(v,a,b)=>{const u=max(0,min(1,(v-a)/(b-a)));return u*u*(3-2*u)};
const tau=PI*2;
function ember(c,x,y,size,k){
 if(k<.001||size<.01)return;
 c.save();c.globalAlpha*=k;
 const glow=c.createRadialGradient(x,y,0,x,y,size);
 for(const [f,col] of [[0,"#fffbd8"],[.075,"#ffe781f5"],[.21,"#ffa33999"],[.55,"#fc671630"],[1,"#fc420000"]])glow.addColorStop(f,col);
 c.fillStyle=glow;c.fillRect(x-size,y-size,2*size,2*size);c.restore()
}

function sparks(c,edge,w,h,t,k,z,level){
 c.save();
 for(let i=3;i<512;i+=5){
  const age=(t*(.46+.13*sin(i*43))+11.387*i+k*.83)%1;
  const x=edge[i]+z*age*(22+83*(.5+.5*cos(i*84)))+z*sin(i+age*7)*12;
  const y=h*i/512-age*z*(38+34*sin(i*2.4));
  if(x<0||x>w)continue;
  const r=z*(1.38+.79*sin(i))*(1-.59*age);
  c.globalAlpha=level*sin(age*PI)**1.5;
  if(i%3===0)ember(c,x,y,r*6,.57);
  c.fillStyle=i%3?"#d95b14":"#ffd77c";
  c.beginPath();c.ellipse(x,y,r*.58,r*(1.62+.63*cos(i*5)),.88+.37*sin(i+t),0,tau);c.fill()
 }
 c.restore()
}
const cuts=new Float32Array(513);
function shear(c,w,h,k,t,burn){
 const z=max(.54,min(1.45,h/870,w/1100)),level=ease(k,.0,.077)*(1-ease(k,.853,.999));
 const offset=w*(1.32-1.64*k),lean=min(w*.45,h*.79);
 const points=["-2px -2px"];
 const path=new Path2D();
 for(let i=0;i<=512;i++){
  const u=i/512;
  // Fine tooth fixed to the paper. Broader cavities open as the edge advances.
  const fibre=.038*sin(56*u+4*sin(u*9)+9*k)+.018*cos(141*u-14*k)+.009*cos(374*u+18*k)+.006*sin(828*u);
  const drift=.081*sin(12.7*u+k*6.5)+.033*cos(28*u-7*k);
  const x=offset+lean*(u-.5)+min(w*.39,z*970)*(fibre*.225+drift*.76);
  const y=u*h;
  cuts[i]=x;
  points.push(x.toFixed(2)+"px "+y.toFixed(2)+"px");
  if(i)path.lineTo(x,y);else path.moveTo(x,y)
 }
 points.push("-2px "+(h+2)+"px");
 if(burn)burn.draw(w,h,cuts,z,level,t);
 else{
  c.save();c.globalAlpha=level;c.lineJoin="round";
  for(const [weight,tone] of [[31,"#36140763"],[15,"#4b210f"],[9,"#b13305"],[5,"#fd7125"],[1.8,"#ffe49a"]]){
   c.lineWidth=weight*z;c.strokeStyle=tone;c.stroke(path)
  }
  c.restore()
 }
 sparks(c,cuts,w,h,t,k,z,level);
 return "polygon("+points.join(",")+")"
}
window.makeTeaLight=root=>{
 const burn=window.teaBurn(root);
 const cv=document.createElement("canvas");cv.className="tea-prop";cv.hidden=true;
 root.appendChild(cv);
 const c=cv.getContext("2d");
 return (w,h,gutter,p,t,calm)=>{
  const k=max(0,min(1,(p-6.185)/.336));
  if(burn)burn.canvas.hidden=calm||k<=0||k>=1;
  cv.hidden=calm||k<=0||k>=1;
  if(calm||k<=0)return;
  if(k>=1)return "inset(0 100% 0 0)";
  const H=h+2*gutter,d=min(devicePixelRatio||1,2,sqrt(3200000/(w*H)));
  if(cv.width!==round(w*d)||cv.height!==round(H*d)){cv.width=round(w*d);cv.height=round(H*d)}
  c.setTransform(cv.width/w,0,0,cv.height/H,0,0);c.clearRect(0,0,w,H);
  if(k>0)return shear(c,w,H,k,t,burn)
 }
};
})();
;
// ginkgo.js
// A leaf from the eaves settles into the corner of the December print.
(()=>{
"use strict";
const {sin,cos,min,max,abs,round,PI}=Math;
const mix=(a,b,k)=>a+(b-a)*k;
function ease(x,a,b){
 const u=min(1,max(0,(x-a)/(b-a)));return u*u*(3-2*u)
}
// Build a ruffled fan from the stalk outwards. The two lobes flex separately
// while the leaf turns, catching the window light on alternating pleats.
function leaf(c,phase,flight){
 const pitch=.15+flight*(.68+1.37*sin(phase*2.3)),twist=.17+flight*.43*sin(phase);
 function point(u,v){
  const theta=u*(1.029-.096*v+.055*sin(3*u));
  const r=v*(1.08-.09*u*u+.061*sin(8*u)+.028*cos(19*u)+.013*sin(61*u)-.36*Math.exp(-abs(u-.035)*27));
  const x=r*sin(theta);
  const y=.42-r*cos(theta)+.12*v*u;
  const z=.21*x*x+twist*x*v+.037*v**2*sin(u*18)+.24*flight*v*v*cos(phase*1.63+u*2);
  return [x+.16*z,y*cos(pitch)+z*sin(pitch)]
 }
 const path=new Path2D();path.moveTo(...point(0,0));
 for(let i=-100;i<=100;i++)path.lineTo(...point(i*.01,1));
 path.closePath();
 const [x,y]=point(0,0);
 c.lineCap="round";c.lineWidth=.029;c.strokeStyle="#94521a";c.beginPath();
 c.moveTo(x,y);c.bezierCurveTo(x+.08,y+.27,.04,.89*cos(pitch),-.22,1.18*cos(pitch));c.stroke();
 c.lineWidth=.012;c.strokeStyle="#f4be4a";c.stroke();
 const tint=c.createLinearGradient(-.9,-.55,.74,.37);
 for(const [k,color] of [[0,"#bf6620"],[.19,"#ffc732"],[.39,"#f7a51e"],[.54,"#ffdb69"],[.8,"#eda12a"],[1,"#aa4910"]])tint.addColorStop(k,color);
 c.fillStyle=tint;c.fill(path);c.shadowColor='transparent';c.strokeStyle="#9948059c";c.lineWidth=.017;c.stroke(path);
 c.save();c.clip(path);
 for(let i=-26;i<=26;i++){
  const a=i/26;
  c.beginPath();c.moveTo(x,y);
  c.quadraticCurveTo(...point(a,.42),...point(a,1));
  c.lineWidth=.008+.003*cos(i*23);
  c.strokeStyle=i%3?"#99431653":"#fff7adca";c.stroke()
 }
 for(let i=0;i<130;i++){
  const u=sin(i*192.7),v=.51+.48*cos(i*34.3);
  c.fillStyle=i%7?"#8e3e0729":"#fff6ae99";
  c.beginPath();c.arc(...point(u,v),.004+.012*(1+cos(i*54))*.5,0,2*PI);c.fill()
 }
 c.restore()
}
window.makeGinkgo=root=>{
 const cv=document.createElement("canvas"),c=cv.getContext("2d");
 cv.hidden=true;cv.style.cssText="position:absolute;z-index:3;pointer-events:none";
 root.append(cv);
 let previous="";
 return (w,h,page,calm,field,gutter)=>{
  const active=!calm&&page>6.18&&page<7.18;
  if(cv.hidden===active)cv.hidden=!active;
  if(!active)return;
  const m=min(w,h),u=ease(page,6.18,6.74);
  const key=[w,h,field,gutter,u,page>7?page:0].join("/");
  if(key===previous)return;
  previous=key;
  const iw=min(w*.94,field*1672/941*.99),ih=iw*941/1672;
  const left=(w-iw)*.5,top=gutter+(field-ih)*(left<128&&field-ih>62?.61:.5);
  const dock=ease(page,6.50,6.664);
  const endX=mix(max(.064*w,.5*w-(h-2*gutter)*.50),left+.021*iw,dock),endY=mix(h*.097,top+.086*ih,dock);
  const peaks=sin(PI*u),lift=1-ease(u,.71,1);
  const phase=5.5*u+.3;
  // Lift the leaf from the underside of the left bough, where the lantern catches it.
  const shop=window.teaBounds(w,h-2*gutter,gutter,field);
  const release=1-ease(page,6.185,6.363);
  const branchX=max(.094*w,shop.x+.146*shop.w);
  const branchY=max(.035*h,shop.y+.144*shop.h);
  const x=mix(mix(.148*w,branchX,release),endX,u)+peaks*w*(.112-.051*cos(2*PI*u))+.039*m*sin(4*PI*u)*peaks;
  const y=mix(mix(-.015*h,branchY,release),endY,u)+h*(.405*peaks+.094*sin(4.1*PI*u)*peaks);
  const size=mix(m*.022,mix(min(w*.94,(h-2*gutter)*1.047),iw,dock)*.061,u)+.072*m*peaks*peaks;
  const turn=-.88-.46*lift+sin(phase*1.65)*1.66*lift+u*2*PI;
  const span=round(m*.415),d=min(2,devicePixelRatio||1.25);
  if(cv.width!==round(span*d)||cv.height!==round(span*d)){
   cv.width=cv.height=round(span*d);cv.style.width=cv.style.height=span+"px"
  }
  cv.style.left=(x-span*.5)+"px";cv.style.top=(y-span*.5)+"px";
  cv.style.opacity=ease(page,6.18,6.231)*(1-ease(page,7.005,7.18));
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cv.width,cv.height);
  c.setTransform(size*d,0,0,size*d,cv.width/2,cv.height/2);c.rotate(turn);
  c.shadowBlur=(.075+.26*lift)*size*d;c.shadowColor="rgba(69,32,4,"+(.39-.24*lift)+")";
  c.shadowOffsetY=(.078+.34*lift)*size*d;
  leaf(c,phase,lift);
  if(release>0){
   c.globalCompositeOperation="source-atop";c.shadowColor="transparent";
   const rim=c.createLinearGradient(-.9,0,.85,0);
   rim.addColorStop(0,"#ff8b0d00");rim.addColorStop(1,"#fff8a9");
   c.globalAlpha=release*.7;c.fillStyle=rim;c.fillRect(-1.3,-1.3,2.6,2.6);
   c.globalAlpha=1;c.globalCompositeOperation="source-over"
  }
 }
};
})();
;
// foliage.js
(() => {
  "use strict";
  const tones = [
    ["#d6e8a0", "#84bb79", "#5b9e72"],
    ["#aecf82", "#4da881", "#3e9472"],
    ["#90caa4", "#398f82", "#1c796f"],
    ["#6eb49a", "#267970", "#135f60"],
    ["#a9dbb3", "#66bba0", "#3a9d8e"],
    ["#f1ecaa", "#aad277", "#82b764"]
  ];
  const round = n => +n.toFixed(2);
  function spray(prefix) {
    let seed = prefix === "postJulyA" ? 829 : 1925;
    const rnd = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const paint = i => "url(#"+prefix+i+")";
    const parts = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 330" fill="none" aria-hidden="true" focusable="false" stroke-linejoin="round" stroke-linecap="round"><defs>`];
    tones.forEach(([hi,mid,lo],i)=>parts.push(
      `<linearGradient id="${prefix}${i}" x1="1" y1="0" x2="0" y2=".7"><stop stop-color="${hi}"/><stop offset=".57" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient>`
    ));
    parts.push(`<radialGradient id="${prefix}Petal" cx=".5" cy="1" r="1"><stop stop-color="#ffdda0"/><stop offset=".37" stop-color="#fff8d6"/><stop offset="1" stop-color="#fffefa"/></radialGradient></defs>`);
    function leaf([x,y,a,l,b,i,opacity=1]){
      const bend=round((rnd()-.5)*18),turn=rnd()>.5?1:-1;
      const tip=round(bend*.55),rib=round(bend*.54);
      const spots=Array.from({length:4},()=>`<ellipse cx="${round(33+rnd()*39)}" cy="${round(-3-rnd()*7)}" rx="${round(.7+rnd()*2.2)}" ry=".52" fill="#f8ffdb" opacity=".47"/>`).join("");
      parts.push(`<g transform="translate(${x} ${y}) rotate(${a}) scale(${round(l/100)} ${round(turn*b/44)})" opacity="${opacity}">
        <path d="M0 0Q18 -25 48 ${bend-19}C72 ${bend-18} 86 ${tip-4} 100 ${tip}C81 ${tip+3} 72 ${bend+25} 38 ${bend+19}Q15 18 0 0Z" fill="${paint(i)}"/>
        <path d="M0 0Q38 ${bend} 100 ${tip}C84 ${tip+2} 70 ${bend+24} 38 ${bend+19}Q16 17 0 0Z" fill="#075550" opacity=".16"/>
        <path d="M2 -.5Q29 -30 64 ${bend-16}Q28 -16 2 -.5Z" fill="#fffecb" opacity=".26"/>
        <path d="M-5 0Q40 ${bend} 96 ${tip}M24 ${rib}Q31 ${rib-3} 39 ${bend-14}M35 ${rib}Q44 ${rib+4} 55 ${bend+14}M48 ${rib}Q56 ${rib-3} 67 ${bend-10}M61 ${rib}L73 ${bend+9}" stroke="#effbcc" stroke-width="1.1" opacity=".64"/>
        ${spots}</g>`);
    }
    function stem(d,width,ink="#3f816b",alpha=1){
      parts.push(`<path d="${d}" stroke="${ink}" stroke-width="${width}" opacity="${alpha}"/>`);
      if(width>=3)parts.push(`<path d="${d}" stroke-width="${round(width*.24)}" stroke="#e5e699" transform="translate(0 -1.5)" opacity=".67"/>`);
    }
    function flower([x,y,r,angle,tip=false]){
      let petals="";
      for(let i=0;i<5;i++){
        petals+=`<path transform="rotate(${i*72}) scale(1 ${round(.87+rnd()*.2)})" d="M0 1C-2 -.6 -6 -7 -2.1 -9.4Q-1 -10 0 -9Q2.7 -11 3.4 -7.5C4.4 -4.2 1 0 0 1Z" fill="${paint("Petal")}" stroke="#e6d499" stroke-width=".44"/>`;
      }
      parts.push(`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${round(r/10)})">
       ${tip?'<path d="M0 4C-9 0 -4 -10 0 -11Q8 -6 3 2Z" fill="#fff6c9"/><path d="M0 7L-5 -1L0 2L5 -3Z" fill="#79a65e"/>':petals+'<circle r="2.55" fill="#edac32"/><circle cx="-.65" cy="-.84" r="1.36" fill="#fff199"/><path d="M2 -1L3 -2M0 2L.3 3.2M-2 0L-3 .5" stroke="#d3a03f" stroke-width=".58"/>'}
       </g>`);
    }
    function glint(x,y,r) {
      parts.push(`<path transform="translate(${x} ${y}) scale(${round(r/10)})" d="M0 -10Q0 -.6 6 0Q0 0 0 10Q0 0 -6 0Q0 -.6 0 -10Z" fill="#ffd167"/>`);
    }
    const leaves=a=>a.forEach(leaf);
    const flowers=a=>a.forEach(flower);
    return {stem,leaves,flowers,glint,svg:()=>parts.join("")+"</svg>"};
  }

  const top=spray("postJulyA");
  top.leaves([
    [-7,20,20,127,70,1,.26],[69,15,40,116,59,4,.31],[107,20,8,116,44,0,.45],
    [146,29,-30,95,40,0,.56],[198,36,42,78,39,4,.45],[5,59,70,97,54,3,.38],
    [38,99,48,76,40,0,.51],[59,150,82,61,28,2,.3]
  ]);
  top.stem("M-16 -9C41 28 89 5 143 36S263 75 333 44",6);
  top.stem("M-8 5Q57 69 60 132T111 244",4.2);
  top.stem("M92 19Q93 63 159 99T228 154M177 51Q214 22 222 -8M254 62Q277 88 296 96",2.5);
  top.stem("M53 88Q85 101 90 131L117 153M67 175Q37 188 32 231M235 57Q250 30 269 26L287 25M317 50Q349 35 382 53M102 230Q105 254 87 270",1.65);
  top.leaves([
    [14,14,-42,96,44,1],[23,18,11,80,38,3],[49,18,-31,88,43,0],[96,20,17,74,38,2],
    [128,29,-46,78,40,4],[179,50,-61,67,22,0],[193,49,-7,73,27,1],[202,55,35,58,24,3],
    [258,61,-28,64,22,0],[276,58,18,56,23,4],[320,48,-25,65,22,1],[346,44,30,53,16,5],
    [287,92,35,54,18,1],[288,92,-7,45,17,0],
    [101,52,70,68,31,0],[140,88,4,76,31,2],[160,99,70,59,31,4],[199,128,18,62,25,0],
    [222,145,50,48,17,1],[22,42,115,85,49,3],[43,70,28,81,38,1],[52,96,125,83,41,2],
    [61,131,44,73,37,3],[68,176,106,64,24,0],[86,210,13,57,24,4],[95,221,73,62,20,1],
    [47,188,146,42,21,4],[38,210,85,48,19,1],[107,143,6,36,16,0]
  ]);
  top.stem("M255 60L257 34L247 18M263 31L281 13M97 135L127 122M105 142L139 160M100 240L79 242",1.3,"#92a258");
  top.flowers([[260,31,12,-5],[244,20,8,-38,true],[282,12,9,17],[284,29,6,60,true],[123,123,14,-16],[139,158,8,18],[107,146,11,58],[90,132,7,35,true],[76,242,9,19],[87,269,7,-144,true],[383,53,5,127,true]]);
  top.glint(174,69,7);top.glint(60,214,5);top.glint(301,84,5);

  const bottom=spray("postJulyB");
  bottom.leaves([
    [455,315,-126,155,79,4,.37],[406,328,-134,133,60,0,.43],[359,322,-178,148,68,4,.45],
    [327,319,-133,105,52,1,.33],[375,265,-89,106,48,0,.35],[443,221,-108,120,52,2,.29]
  ]);
  bottom.stem("M462 346Q385 319 358 253Q330 187 340 112M434 350Q397 264 416 151Q428 84 405 52",5,"#397a70");
  bottom.stem("M441 334C355 280 314 320 238 292Q186 272 144 290M416 329Q351 304 302 255Q267 218 226 203",4.3);
  bottom.stem("M358 252Q364 202 388 171M349 227Q295 192 307 144M249 293Q223 307 209 331M238 292Q218 247 162 250M334 286Q290 276 274 238",2.1);
  bottom.leaves([
    [414,194,-111,102,36,1],[416,166,-53,82,35,2],[419,120,-112,85,27,4],
    [417,98,-61,65,24,0],[410,66,-123,56,21,1],[415,222,-34,73,45,3],
    [421,258,-135,94,33,4],[411,283,-57,91,42,2],[409,305,-120,90,39,3],
    [359,251,-51,79,32,1],[372,195,-80,77,24,4],[345,210,-79,82,27,2],
    [336,163,-143,76,30,4],[335,136,-64,66,28,0],[342,115,-113,78,27,1],
    [308,182,-134,62,23,0],[314,180,-90,53,19,1],[366,269,-155,110,40,3],
    [315,265,-118,86,29,4],[279,234,-164,83,33,2],[248,215,-123,56,21,0],
    [235,205,174,67,26,1],[331,307,-146,84,33,0],[308,306,159,79,32,3],
    [249,294,-101,64,23,1],[220,281,-151,67,25,4],[202,278,161,82,28,0],
    [183,281,-163,74,26,1],[149,289,153,71,22,2],[132,297,-174,50,16,0],
    [347,309,165,104,43,2],[395,323,-166,92,45,1],[407,324,151,96,38,3]
  ]);
  bottom.stem("M377 288Q361 250 383 202L369 177M378 224L405 202L399 186M295 301C269 288 274 252 260 241L246 235M265 254L282 227M256 244L233 255M161 282L134 270L132 249",1.5,"#7b9c53");
  bottom.flowers([[377,227,14,-5],[367,180,8,-37,true],[387,199,11,14],[406,201,9,37],[401,183,6,35,true],
    [245,232,11,-13],[282,227,7,32,true],[233,255,8,-40],[267,252,14,23],[279,276,9,-17],[220,245,6,-44,true],
    [136,270,9,-21],[131,250,6,-34,true],[154,272,7,-21]]);
  bottom.glint(312,237,8);bottom.glint(352,185,7);bottom.glint(187,296,6);bottom.glint(391,101,5);
  window.julyFoliage={top:top.svg(),bottom:bottom.svg()};
})();
;
// skyline.js
(() => {
  // One path per ink per plane. Keep all corners on the same 640-pixel grid.
  let seed = 826, paths = "", inks = new Map();
  const roll = n => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) * n / 4294967296) | 0;
  const dot = (ink, x, y, w = 1, h = 1) => {
    inks.set(ink, (inks.get(ink) || "") + `M${x} ${y}h${w}v${h}h-${w}Z`);
  };
  function flush() {
    for (const [ink, d] of inks) paths += `<path fill="#${ink}" d="${d}"/>`;
    inks.clear();
  }
  function finish() {
    flush();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 110" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true">${paths}</svg>`;
    paths = "";
    return svg;
  }
  const edge = x => Math.max(0, (Math.abs(x - 320) - 157) / 163);
  const lights = ["ffbd86", "ffe0a6", "e98e9e", "76b9df", "8085d0", "61578e"];
  function blocks(layer) {
    const front = layer === 2;
    const [wall, side, trim, dark] = [
      ["78568a", "684e83", "aa719c", "504471"],
      ["453662", "392e5b", "765286", "302952"],
      ["17142e", "252044", "453763", "100f25"]
    ][layer];
    const roofs = [];
    for (let x = -4; x < 640;) {
      const w = front ? 18 + roll(23) : 7 + roll(15);
      const e = edge(x + w/2);
      let h = 26 - 7*layer + roll(10) + Math.round(e * (16 + roll(42)));
      if (Math.abs(x + w/2 - 64) < 24) h = Math.min(h, front ? 26 : 43);
      if (front && x < 15) h = 52;
      if (front && x + w > 622) h = Math.max(h, 48);
      const y = 110 - h, width = w - roll(3);
      roofs.push({x, y, w:width, e});
      dot(e || layer ? wall : dark, x, y, width, h);
      dot(side, x, y, Math.floor(width/4), h);
      dot(trim, x, y, width, 1);
      if (roll(3)) dot(wall, x + 2, y-3, Math.floor(width/2), 3);
      if (roll(4) === 1) dot(side, x + 4, y-6, 1, 6);
      x += w;
    }
    flush();
    for (const {x,y,w,e} of roofs) {
      const step = front ? 5 : 3;
      for (let u = x+2; u < x+w-2; u += step)
        for (let v = y+3; v < 109; v += step) {
          if (!roll(e ? 4 : 11)) dot(e ? lights[roll(6)] : lights[4+roll(2)], u, v, front ? 2 : 1, front ? 2 : 1);
          else if (front && roll(3)) dot(dark,u,v,2,2);
        }
      if (!front || !e) continue;
      if (roll(2)) {
        // Roof tank, pipework and an old television aerial.
        dot(dark,x+4,y-5,8,5); dot(side,x+4,y-9,8,6);
        dot(trim,x+5,y-10,6); dot(trim,x+5,y-7,1,3);
        dot(wall,x+w-5,y-14,1,14);
        for (let i=0;i<3;i++) dot(wall,x+w-8+i,y-13+i*2,7-i*2);
      } else {
        dot(wall,x+2,y-9,1,9); dot(wall,x+w-3,y-9,1,9);
        const line = i => y-8+Math.round(2*Math.sin(Math.PI*i/(w-5)));
        for (let i=0;i<w-4;i++) dot(side,x+2+i,line(i));
        for (let i=2;i<w-8;i+=5) {
          const c = ["a76b93","6566a0","bf9999","424275"][roll(4)];
          dot(c,x+2+i,line(i),3,3+roll(2));
          if (roll(2)) dot(c,x+1+i,line(i)+1,5);
        }
      }
      if (roll(2)) {
        dot("332b50",x+w-7,y+5,5,4); dot("625580",x+w-7,y+5,5);
        dot(dark,x+w-6,y+6,2,2);
      }
    }
    flush();
  }
  blocks(0);
  // Canton Tower, illuminated lattice around the narrowing waist.
  dot("755587",64,3,1,22); dot("ec89b0",64,2); dot("dca6bf",63,12,3,10);
  for (let y=20;y<91;y++) {
    const r = Math.round(3 + ((y-43)/13)**2 * (y<43 ? 1.45 : .7));
    const c = y<31 ? "fc9dab" : y<46 ? "b58be1" : y<60 ? "78cde2" : "a27adb";
    dot("594886",64-r,y,2*r+1);
    dot(c,64-r,y); dot(c,64+r,y);
    const braid = Math.round((r-1)*Math.sin((y-20)*.25));
    dot(c,64+braid,y); dot("dda5d8",64-braid,y);
  }
  flush();
  dot("624e89",56,21,17,4); dot("ffd1b8",57,21,15); dot("f397c8",56,24,17);
  // Two stepped glass towers on the opposite bank.
  for (const [x,y] of [[540,28],[578,11]]) {
    dot("574478",x,y+7,18,85); dot("574478",x+3,y+3,13,8);
    dot("574478",x+6,y,8,5); dot("ed94b5",x+6,y,8);
    dot("957abd",x+3,y+3,2,60); dot("b291c9",x+15,y+5,1,54);
    for(let j=10;j<65;j+=3) dot(roll(4) ? "79649f" : "e4a0bd",x+7,y+j,6);
  }
  flush();
  blocks(1);
  const far = finish();
  blocks(2);
  // Loosely strung wires at the edges of the foreground.
  for (const [x, y, n] of [[0,58,79],[534,50,111]]) {
    if (x) {
      dot("17142e",x,y-4,2,64); dot("17142e",x-3,y,9,2);
    }
    dot("17142e",x+n-3,y-3,2,65); dot("17142e",x+n-7,y,10,2);
    for (let i=0;i<n;i++) {
      const sag = Math.round(11*Math.sin(Math.PI*i/n));
      dot("17142e",x+i,y+sag); dot("241d3e",x+i,y+3+sag);
    }
  }
  window.augustSkyline = {far, near:finish()};
})();
;
// tea-rain.js
(() => {
  "use strict";
  const {sin,cos,PI,min,max,abs}=Math, TAU=PI*2;
  const clamp=n=>min(1,max(0,n));
  const frac=n=>n-Math.floor(n);
  const fade=(a,b,n)=>{const x=clamp((n-a)/(b-a));return x*x*(3-2*x)};
  const openSky=(x,y)=>1-.94*fade(.215,.366,x)*(1-fade(.634,.785,x))*fade(.105,.25,y)*(1-fade(.625,.778,y));
  const blue=["#a5c5dd","#b5d9eb","#ceeafa"];
  const honey=["#e3b376","#ffda99","#ffe9bd"];
  const leafShape=[
    [0,0,-.22,-.57,-.94,-.53,-.96,-.97],
    [-.96,-.97,-.87,-.99,-.91,-1.15,-.72,-1.13],
    [-.72,-1.13,-.69,-1.29,-.54,-1.19,-.48,-1.35],
    [-.48,-1.35,-.34,-1.33,-.22,-1.49,-.105,-1.34],
    [-.105,-1.34,-.01,-.84,.02,-.8,.09,-1.31],
    [.09,-1.31,.17,-1.52,.29,-1.31,.42,-1.4],
    [.42,-1.4,.49,-1.25,.65,-1.36,.69,-1.22],
    [.69,-1.22,.81,-1.25,.82,-1.11,.93,-1.07],
    [.93,-1.07,.94,-.59,.23,-.54,0,0]
  ];
  function leaf(c,x,y,r,phase,alpha){
    c.save();c.translate(x,y);
    c.rotate(.84*sin(phase)+.56*cos(phase*.59)+.46);
    c.scale(r*(.63+.36*cos(phase*1.62)),r);
    c.globalAlpha=alpha;
    c.lineWidth=.084;c.strokeStyle="#bc8432";
    c.beginPath();c.moveTo(0,-.15);c.quadraticCurveTo(.08,.56,-.32,.91);c.stroke();
    c.fillStyle="#d99538";c.beginPath();c.moveTo(0,0);
    for(const segment of leafShape)c.bezierCurveTo(...segment.slice(2));
    c.fill();c.clip();
    c.fillStyle="#efbe59";c.beginPath();c.moveTo(0,.04);
    c.lineTo(-1.4,-.99);c.lineTo(-.2,-1.85);c.lineTo(.18,-1.36);c.closePath();c.fill();
    c.lineWidth=.047;c.strokeStyle="#ffe7a1";c.globalAlpha=.69*alpha;
    for(let j=-3;j<=3;j++){
      c.beginPath();c.moveTo(0,0);
      c.quadraticCurveTo(j*.22,-.77,j*.29,-1.47);c.stroke();
    }
    c.restore();
  }
  function ring(c,x,y,rx,ry,u,phase,alpha,warm,scale){
    const color=warm?honey:blue;
    const strength=fade(0,.11,u)*(1-fade(.18,1,u))*alpha;
    if(strength<.009)return;
    c.lineWidth=.72*scale;c.globalAlpha=.6*strength;
    c.strokeStyle=color[0];c.beginPath();
    c.ellipse(x,y,rx,ry,0,0,TAU);c.stroke();
    c.globalAlpha=strength;c.strokeStyle=color[2];
    c.lineWidth=1.05*scale;c.beginPath();
    c.ellipse(x,y+.18*scale,rx,ry,0,phase,phase+1.72);
    c.stroke();
    if(u>.2){
      const k=1-.18/u;
      c.globalAlpha=strength*.56*fade(.2,.33,u);
      c.lineWidth=.62*scale;c.beginPath();
      c.ellipse(x,y,rx*k,ry*k,0,phase+2.3,phase+5.7);c.stroke();
    }
    if(u<.25){
      const h=3.9*scale*sin(u*PI*4);
      c.globalAlpha=strength*.83;c.beginPath();
      c.moveTo(x-.8*scale,y-h*.5);c.lineTo(x-1.2*scale,y-h);
      c.moveTo(x+.8*scale,y-.4*h);c.lineTo(x+1.32*scale,y-.82*h);c.stroke();
    }
  }
  window.makeTeaRain=canvas=>{
    const c=canvas.getContext("2d",{alpha:true});
    let seed=20261119;
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    // Normalized phases keep the fall and its impact continuous across resizes.
    const drops=Array.from({length:620},(_,i)=>{
      const z=i%13===0?2:i%3===0?1:0;
      const side=rnd()<.5?-1:1;
      return {
        x:rnd()<.66?.5+side*(.194+rnd()*.425):rnd()*1.32-.16,
        z,phase:rnd(),rate:(.79+z*.5)*(.84+rnd()*.36),
        len:(5+z*5.8)*(.58+rnd()*.77),slope:.08+.092*rnd(),
        a:(.083+z*.046)*(.65+rnd()*.66),wind:rnd()*TAU
      };
    });
    const puddles=Array.from({length:51},()=>({
      x:.014+rnd()*.972,y:.803+.187*rnd(),r:9+rnd()*23,
      duration:1.48+rnd()*2.28,phase:rnd(),angle:TAU*rnd(),a:.26+rnd()*.32
    }));
    let clear=false,last="";
    return (w,height,t,power,calm,px=.5,py=.5,pavement=1)=>{
      if(!(w>0&&height>0))return;
      const dpr=min(1.5,window.devicePixelRatio||1);
      const W=Math.round(w*dpr),H=Math.round(height*dpr);
      if(canvas.width!==W||canvas.height!==H){
        canvas.width=W;canvas.height=H;clear=true;last="";
      }
      const strength=clamp(power);
      if(!strength){
        if(!clear){c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,W,H);clear=true}
        last="";return;
      }
      const time=calm?3.72:t;
      const state=calm?W+"/"+H+"/"+strength:"";
      if(calm&&state===last)return;
      last=state;clear=false;
      const density=min(1,max(.34,w*height/1160000));
      const s=max(.66,min(1.48,Math.sqrt(w*height/1100000)));
      const tilt=.021*sin(time*.79)+.018*sin(time*1.28)+(calm?0:(clamp(px)-.5)*.034);
      const breeze=sin(.56*time)*.006;
      const mix=strength*(calm?.57:1);
      c.save();c.setTransform(W/w,0,0,H/height,0,0);
      c.clearRect(0,0,w,height);c.lineCap="round";c.lineJoin="round";
      const n=Math.floor(density*(calm?315:620));
      for(let i=0;i<n;i++){
        const d=drops[i],v=frac(time*d.rate+d.phase),y=v*1.12-.06;
        const slope=d.slope+tilt+.013*sin(d.wind+time*.9);
        const x=d.x+(y-.5)*slope*height/w+breeze*(1+d.z*.25);
        if(x<-.04||x>1.04)continue;
        const alpha=mix*d.a*openSky(x,y)*fade(0,.087,v)*(1-fade(.89,1,v));
        if(alpha<.011)continue;
        const length=d.len*s;
        c.globalAlpha=alpha;
        c.strokeStyle=(abs(x-.5)<.19?honey:blue)[d.z];
        c.lineWidth=(.56+d.z*.22)*s;
        c.beginPath();c.moveTo(x*w,y*height);
        c.lineTo(x*w-slope*length,y*height-length);c.stroke();
      }
      const count=pavement?Math.floor((.27+.73*density)*(calm?19:51)):0;
      for(let i=0;i<count;i++){
        const q=puddles[i],phase=frac(time/q.duration+q.phase);
        const u=phase*q.duration/(.79+.32*q.a);
        const depth=clamp((q.y-.8)/.2);
        const warm=abs(q.x-.5)<.176+.05*depth;
        const x=q.x*w,y=q.y*height;
        if(u<1){
          const r=q.r*s*(.5+.73*depth)*(.069+.93*(1-(1-u)**2));
          ring(c,x,y,r,r*(.135+.103*depth),u,q.angle,pavement*mix*q.a,warm,s);
        }else if((1-phase)*q.duration<.13){
          // The last few centimetres of a drop end at the actual ripple.
          const dy=(1-phase)*q.duration*height*1.54;
          c.globalAlpha=pavement*mix*q.a*.57*(1-fade(.08,.13,dy/height));
          c.strokeStyle=warm?honey[1]:blue[1];c.lineWidth=.78*s;c.beginPath();
          c.moveTo(x-dy*(.12+tilt),y-dy);c.lineTo(x-(dy+s*11)*(.12+tilt),y-dy-s*11);c.stroke();
        }
      }
      const leaves=w<600||calm?1:2;
      for(let i=0;i<leaves;i++){
        const u=frac(time/(i?12.6:15.1)+(i?.714:.146));
        const phase=time*(i?1.33:1.56)+i*3.4;
        const x=(i?.76:.104)+u*.084+.052*sin(phase*.67)+.017*cos(phase*1.16);
        const y=u*1.14-.058+.014*cos(phase*.76);
        const gain=fade(.01,.17,u)*(1-fade(.8,.975,u));
        leaf(c,w*x,height*y,(i?5.45:7.8)*s,phase,.84*mix*gain);
      }
      c.restore();
    };
  };
})();
;
// tea-lantern.js
// Left fixture on the painted shop, measured in the 2172 × 724 artwork.
// The shop and its paper lantern share a single optical centre through the pull-back.
(()=>{
"use strict";
const {sin,cos,min,max,PI,sqrt}=Math,TAU=2*PI;
const mix=(a,b,t)=>a+(b-a)*t;
function step(p,a,b){const t=min(1,max(0,(p-a)/(b-a)));return t*t*(3-2*t)}
const fixture={u:758/2172,v:176/724,rx:45.5/2172,ry:37.5/724};
window.teaFixture=fixture;
window.teaProjection=(w,h,b,p,calm)=>{
 const tall=w/h<1.19;
 const R=min(w*(tall?.304:.117),h*(tall?.142:.204));
 const home=calm?1:step(p,5.56,5.784);
 const cx=b.x+fixture.u*b.w,cy=b.y+fixture.v*b.h;
 const end=b.w*fixture.rx;
 const arc=sin(home*PI);
 const x=mix(w*.5,cx,home)+R*.14*arc;
 const y=mix(h*(tall?.269:.417),cy,home)-R*.18*arc;
 const zoom=mix(R/end,1,home);
 const ink=calm?0:1-step(p,5.659,5.701);
 return {x,y,dx:x-cx,dy:y-cy,zoom,home,R,radius:end*zoom,ink,aspect:b.h*fixture.ry/(end*.824)};
};
function palette(g,stops){
 for(const [at,paint] of stops)g.addColorStop(at,paint);
 return g
}
function line(c,path,color,width){
 c.strokeStyle=color;c.lineWidth=width;c.stroke(path)
}
function stroke(c,x,y,X,Y,col,l){
 c.strokeStyle=col;c.lineWidth=l;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
}
function oval(c,x,y,rx,ry,col){
 c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill()
}
function bloom(c,x,y,r,k){
 if(k<=0||r<=0)return;
 c.save();c.globalAlpha*=k;c.globalCompositeOperation="lighter";
 c.fillStyle=palette(c.createRadialGradient(x,y,0,x,y,r),[
  [0,"#fff3b9"],[.09,"#ffb137c2"],[.23,"#ff911778"],[.45,"#f958182e"],[.76,"#fd6b090e"],[1,"#e84f0400"]
 ]);
 c.fillRect(x-r,y-r,2*r,2*r);c.restore()
}
// The painted fixture has a flat, triangular bail and a pair of short brass sleeves.
function hardware(c,top,bottom){
 const metal=palette(c.createLinearGradient(-42,0,42,0),[
  [0,"#69310f"],[.1,"#a3561d"],[.28,"#d08a36"],[.43,"#9f521f"],[.51,"#ffe38a"],[.57,"#cf832c"],[.83,"#a85f22"],[1,"#52250f"]
 ]);
 const y=top-43;
 const bail=new Path2D();
 bail.moveTo(-23,top-9);bail.quadraticCurveTo(-14,top-33,0,y);
 bail.quadraticCurveTo(14,top-33,23,top-9);
 line(c,bail,"#48230f",4.9);line(c,bail,"#b36e2a",2.1);
 stroke(c,0,y,0,top-10,"#5e300d",4.6);stroke(c,-.66,y,0,top-12,"#ffc266",1.5);
 oval(c,0,y,3.6,4.3,"#744014");oval(c,-.8,y-1,1.51,2,"#eda749");
 c.save();c.translate(0,top);
 const cap=new Path2D("M-42 3V-7C-42 -20 42 -20 42 -7V3Q0 -2 -42 3Z");
 c.fillStyle=metal;c.fill(cap);line(c,cap,"#69300d",2.3);
 line(c,new Path2D("M-40 -7Q-1 -19 40 -7"),"#ffbb61",1.1);
 c.restore();
 c.save();c.translate(0,bottom);
 const ring=new Path2D("M-36 4V-3C-33 -13 33 -13 36 -3V4Q0 14 -36 4Z");
 c.fillStyle=metal;c.fill(ring);line(c,ring,"#78380b",1.64);
 oval(c,0,5,34,5.3,"#723102");oval(c,0,5.4,28,3.83,"#ffcc4f");oval(c,0,5,17,2.2,"#fff29c");
 for(const side of [-1,1]){
  c.save();c.scale(side,1);
  const sleeve=new Path2D("M2 9L26 7L25 39L3 42Z");
  c.fillStyle=palette(c.createLinearGradient(2,0,26,0),[
   [0,"#8a400c"],[.24,"#d37a1b"],[.42,"#fcad3d"],[.57,"#c6711a"],[.84,"#ffb444"],[1,"#833f12"]
  ]);c.fill(sleeve);line(c,sleeve,"#a14e0e",1.6);
  for(let j=6;j<=24;j+=4.5)stroke(c,j,10,j-.5,38,"#8b370762",.92);
  c.restore()
 }
 c.restore()
}
function pendant(c,sway,t,still){
 stroke(c,0,4,0,61,"#6b2c08",3.2);
 stroke(c,-.5,12,-.5,52,"#fab541",.92);
 oval(c,0,40,4,6.3,"#7e3308");oval(c,-.6,39,2.45,4.08,"#ffbd55");
 oval(c,0,56,5.2,5.5,"#bb5714");oval(c,-1,54.5,1.63,2.03,"#ffe89a");
 const colors=["#b63c09","#d8520b","#9c2e04","#ff9933","#f9690b","#ed6813","#f98721"];
 for(let i=-16;i<=16;i++){
  const q=i/16,drift=still*(sin(t*2+q)*2.21-38*sway);
  const end=122+2.6*sin(i*17.8)-q*q*2;
  c.beginPath();c.moveTo(5*q,61);
  c.bezierCurveTo(7*q,79,9*q+.38*drift,102,11*q+drift+sin(i*2.1),end);
  c.lineWidth=1.28;c.strokeStyle=colors[(i+16)%colors.length];c.stroke()
 }
 for(let k=0;k<5;k++)stroke(c,-5.4,61+k,5.4,61+k,k%2?"#bb4f09":"#ffb945",1.34);
}
function paperTexture(){
 const cv=document.createElement("canvas");cv.width=cv.height=512;
 const ctx=cv.getContext("2d");let seed=687;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<12800;i++){
  const x=rand()*512,y=rand()*512;
  stroke(ctx,x,y,x+rand()*(i%4?1:8),y+rand()*5-2.5,i%3?"#87260729":"#fff9cf63",.33+.85*rand())
 }
 return cv
}
// Horizontal bamboo coils are pale. The four darker upright splints define the round volume.
function globe(c,pattern,opening,spin,t){
 c.save();c.scale(1,opening);
 const silhouette=new Path2D("M-34 -78 C-75 -71 -100 -39 -100 1 C-100 38 -75 70 -36 78 Q-2 87 36 78 C75 70 100 38 100 1 C100 -39 75 -71 34 -78 Q0 -87 -34 -78Z");
 c.save();c.scale(1,.87);
 c.fillStyle=palette(c.createRadialGradient(-4,8,3,0,0,106),[
  [0,"#fffae2"],[.39,"#fff2c1"],[.69,"#ffe198"],[.87,"#ffd072"],[.95,"#ffbc50"],[1,"#df7824"]
 ]);
 c.scale(1,1/.87);c.clip(silhouette);c.fillRect(-101,-85,202,170);
 c.save();c.globalAlpha*=.59;c.drawImage(pattern,-103,-86,206,172);c.restore();
 for(let j=-7;j<=7;j++){
  const k=j/7,level=74*sin(k*1.13)/sin(1.13),bow=13*k;
  const r=new Path2D();r.moveTo(-104,level-bow);
  r.quadraticCurveTo(0,level+bow,104,level-bow);
  line(c,r,"#d3781225",3.95);line(c,r,"#c0600a5c",1.05);
  c.save();c.translate(0,1.54);line(c,r,"#fffed29e",1.26);c.restore()
 }
 for(const angle of [-1.027,-.466,.338,.954]){
  const x=sin(angle+spin*.21);
  const b=new Path2D();b.moveTo(x*39,-82);
  b.bezierCurveTo(x*120,-54,x*120,53,x*39,82);
  line(c,b,"#db720e45",4.32);line(c,b,"#b5521078",1.98);
  c.save();c.translate(1.7,0);line(c,b,"#fffac878",1.09);c.restore()
 }
 const soft=palette(c.createRadialGradient(-3,8,0,0,5,82),[[0,"#ffffdb8a"],[.33,"#fffeca47"],[1,"#fff7a300"]]);
 c.globalAlpha*=.91+.076*cos(2.7*t);c.fillStyle=soft;c.fillRect(-100,-84,200,168);
 c.restore();line(c,silhouette,"#ab4917",1.45);c.restore()
}
window.teaLantern=canvas=>{
 const c=canvas.getContext("2d"),pattern=paperTexture();
 return (w,h,p,t,source,camera,mouse)=>{
  const power=step(p,5.165,5.262)*camera.ink;
  canvas.hidden=power<.001;
  if(canvas.hidden)return;
  const dpr=min(devicePixelRatio||1,1.85,sqrt(3100000/(w*h)));
  const width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  c.setTransform(width/w,0,0,height/h,0,0);c.clearRect(0,0,w,h);
  c.lineCap="round";c.lineJoin="round";
  const {x:targetX,y:targetY,R,home,aspect}=camera;
  const travel=step(p,5.224,5.454);
  const appear=step(p,5.258,5.373),unfold=step(p,5.302,5.47);
  const spring=sin((p-5.47)*48)*.061*step(p,5.443,5.47)*(1-step(p,5.47,5.604));
  const open=.113+.887*unfold+sin(unfold*PI)*.145+spring;
  const breeze=sin(t*1.85)*.024+(mouse-.5)*.055;
  const float=1-step(p,5.56,5.648);
  const sway=(travel*breeze-.24*sin(PI*travel)+.17*sin(PI*home))*float;
  const r=mix(1,camera.radius,step(p,5.257,5.46));
  const x=mix(source[0],targetX,travel)+R*(.53*sin(PI*travel)+travel*breeze*float);
  const y=mix(source[1],targetY,travel)-.16*R*sin(PI*travel)+.018*R*travel*float*cos(t*1.68);
  const level=step(p,5.193,5.33)*(1-step(p,5.603,5.69));
  c.save();c.globalAlpha=power;
  // The wake of the filament traces a reflected path. The 29 points refer to the comments.
  if(level>0)for(let i=0;i<29;i++){
   const angle=i*2.39996+(p-5.228)*8+t*.147,depth=.5+.5*sin(angle);
   const a=.47+.53*sin(3.64*i+.22*t);
   const radius=R*level*(1.12+.86*(.5+.5*sin(i*18.71)));
   const dx=x+cos(angle)*radius,dy=y+(.18*sin(angle)+.62*cos(1.64*i+t*.38))*radius+.24*(x-dx);
   c.save();c.globalAlpha*=level*(.22+.64*depth)*(.87+.13*a);
   const dot=R*(.0034+.0064*depth);
   bloom(c,dx,dy,dot*8,.66);oval(c,dx,dy,dot,dot,"#ffea9b");
   if(i%4===0)stroke(c,dx-dot*.6,dy+dot,dx-dot*6,dy+dot*3,"#ffd0737d",dot*.69);
   c.restore()
  }
  bloom(c,x,y,max(51,r*2.77),(.81+.03*sin(t*3.57))*(1-step(p,5.555,5.683)));
  const flash=step(p,5.17,5.245)*(1-step(p,5.282,5.43));
  if(flash>0){
   bloom(c,x,y,R*.94,flash);
   c.save();c.translate(x,y);c.scale(1,.09);bloom(c,0,0,R*1.21,flash);c.restore();
   oval(c,x,y,flash*R*.056,flash*R*.056,"#fffbe7")
  }
  if(appear>0){
   c.save();c.globalAlpha*=appear;
   c.translate(x,y);c.rotate(sway);c.scale(r/100,r/100*mix(1,aspect,1-float));
   const top=-82*open,base=82*open;
   // Lacquered cap, plaited suspension and articulated pendant.
   const hanger=step(p,5.304,5.469)*(1-step(home,.24,.76));
   if(hanger>0){
    c.save();c.globalAlpha*=hanger;
    const a=((w*.5-x)*100/r+sway*y*100/r)*float;
    const cord=new Path2D();cord.moveTo(0,top-43);
    cord.bezierCurveTo(-6,top-109,a*.8,-y*78/r,a,-y*126/r-56);
    line(c,cord,"#271618",3.44);line(c,cord,"#ac6326",1.26);
    c.save();c.setLineDash([2,4]);line(c,cord,"#ffd578",.68);c.restore();
    c.restore()
   }
   c.save();c.translate(0,base);
   c.rotate((-sway*1.2+.05*sin(t*2.45))*float);
   pendant(c,sway,t,float);c.restore();
   globe(c,pattern,open,1.7*sway+.08*float*sin(t*1.7),t);
   hardware(c,top,base);c.restore()
  }
  c.restore()
 };
};
})();
;
// water.js
(()=>{
"use strict";
// Distances are radii of the incident drop. Y is up, Z points toward the reader.
// Render the liquid sheet and the free drops in the same depth buffer, so a
// falling bead is occluded by the front rim as the impact cavity opens.
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec2 uv;
uniform vec2 scale;
uniform float age;
uniform vec4 bead;
uniform float stretch;
out vec3 pos,normal;
const float pi=3.14159265;
float sq(float x){return x*x;}
float bell(float x){return exp(-x*x);}
float wave(float r,float t){
 float front=t*3.62+1.18;
 float x=r-front;
 // Longer waves travel ahead, fine capillary ripples follow.
 float width=1.36+.54*t;
 return .169*exp(-.48*t)*bell(x/width)*cos(2.52*x-.083*x*x+.26*t)*smoothstep(.0,.38,t)*smoothstep(.0,1.,r);
}
float heightAt(float r,float a){
 float t=max(0.,age);
 float wobble=.028*sin(a*3.+t*1.7)+.016*sin(a*7.-2.*t)+.008*sin(a*12.);
 float q=r*(1.+wobble*min(1.,r)*exp(-t*.3));
 float rim=.34+1.91*(1.-exp(-5.*t))+.45*t;
 float peak=smoothstep(.0,.37,t)*(1.-smoothstep(.43,1.21,t));
 float lobe=pow(.5+.5*sin(11.*a+.85*sin(a*4.)+.21*sin(7.*a)+.45*t),3.);
 float spikes=.49*lobe*(1.+.45*sin(a*3.+.8)+.32*sin(a*7.-.4))*bell((t-.50)/.245);
 float height=peak*(.89+spikes+.096*cos(5.*a+1.2))*bell((q-rim)/(.34+.11*t));
 height-=1.04*smoothstep(0.,.35,t)*(1.-smoothstep(.58,1.26,t))*bell(sq(q/(rim*.77)));
 // The cavity closes toward the centre and throws up a narrow jet.
 float lift=smoothstep(.81,1.59,t)*(1.-smoothstep(1.59,2.29,t));
 height+=lift*(1.92*bell(q/(.36+.42*(1.-lift)))+.72*bell(q/1.05));
 height+=.26*bell((t-1.41)/.43)*bell((q-1.32)/.88)*smoothstep(0.,.9,q);
 height+=wave(q,t)+.47*wave(q,max(0.,t-1.17))+.25*wave(q,max(0.,t-2.97));
 height-=.26*bell((t-2.39)/.28)*bell(r/.79);
 height+=.31*bell((t-3.22)/.31)*bell(r/.62);
 return height;
}
void main(){
 float a=uv.x*2.*pi;
 vec3 d=vec3(cos(a),0.,sin(a));
 if(bead.w==0.){
  float r=.0005+uv.y*(4.2+uv.y*46.);
  pos=d*r;
  normal=vec3(0.,1.,0.);
  if(age>0.&&r<age*7.3+6.){
   pos.y=heightAt(r,a);
   float dr=(heightAt(r+.006,a)-heightAt(max(.0,r-.006),a))/.012;
   float da=(heightAt(r,a+.004)-heightAt(r,a-.004))/(.008*r);
   normal=vec3(-dr*d.x+da*d.z,1.,-dr*d.z-da*d.x);
  }
 }else{
  float b=(uv.y-.5)*pi;
  vec3 unit=cos(b)*d+vec3(0.,sin(b),0.);
  float side=inversesqrt(stretch);
  vec3 axes=vec3(side,stretch,side);
  pos=bead.xyz+bead.w*unit*axes;
  normal=unit/axes;
 }
 float y=pos.y*.97014-pos.z*.242535;
 float z=pos.z*.97014+pos.y*.242535;
 gl_Position=vec4(pos.x*scale.x,y*scale.y-.336,-z*.016,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 pos,normal;
uniform float age;
uniform vec4 bead,mainDrop;
uniform sampler2D street;
uniform float photo;
out vec4 pixel;
const vec3 eye=vec3(0.,.242535,.97014);
const vec3 white=vec3(1.),ink=vec3(.073,.165,.274),sky=vec3(.72,.861,.97);
float sq(float x){return x*x;}
float g(float x){return exp(-x*x);}
float panel(vec3 dir,vec3 target,float width,float height){
 vec3 center=normalize(target);
 vec3 right=normalize(cross(vec3(0.,1.,0.),center));
 vec3 up=cross(center,right);
 vec2 p=abs(vec2(dot(dir,right),dot(dir,up))/vec2(width,height));
 return (1.-smoothstep(.91,1.05,max(p.x,p.y)))*step(.0,dot(dir,center));
}
// A high-key studio with window strips, a dark horizon and a warm sidelight.
vec3 room(vec3 d){
 float h=d.y+.075*d.x+.035*d.z;
 vec3 col=mix(ink,sky,smoothstep(-.13,.44,h));
 col=mix(col,white,smoothstep(.27,.88,h));
 col=mix(col,vec3(.95,.984,1.),1.-smoothstep(-.55,-.085,h));
 col-=vec3(.22,.17,.12)*g((h+.21)*10.)*(.5+.5*d.x);
 col+=vec3(1.52)*panel(d,vec3(-.87,.56,-.87),.16,.53);
 col+=vec3(.97)*panel(d,vec3(-.52,.61,-.94),.044,.5);
 col+=vec3(1.,.77,.5)*panel(d,vec3(1.,.26,-.57),.09,.45);
 col+=vec3(.74,.89,1.)*panel(d,vec3(.38,.41,.72),.39,.048);
 return col;
}
vec3 glass(vec3 n,vec3 view){
 float facing=clamp(dot(view,n),.0,1.);
 vec3 ray=refract(-view,n,.7502);
 vec3 exitN=normalize(n-2.*dot(n,ray)*ray);
 vec3 through=refract(ray,-exitN,1.333);
 vec3 r=reflect(-view,n);
 float fr=.034+.966*pow(1.-facing,4.);
 vec3 c=room(through)*vec3(.935,.978,.998);
 // Through the curved face of the bead the sunset above the river is inverted.
 vec2 uv=vec2(through.x, -through.y-.155+.072*age);
 vec3 sunset=texture(street,vec2(.442,.496)+uv*vec2(.237,.42)).rgb;
 float focus=photo*(1.-smoothstep(.40,.73,length(uv)))*smoothstep(.12,.38,facing);
 c=mix(c,mix(vec3(.52,.755,.925),white,smoothstep(-.43,.15,n.y)),.47);
 c=mix(c,sunset*vec3(.93,1.04,1.10)+vec3(.039,.078,.13),focus*.79);
 c+=.50*vec3(.83,.95,1.)*g((n.y+.58)*5.)*g((n.x+.15)*1.88);
 c-=vec3(.221,.18,.135)*g((facing-.39)*12.);
 c+=vec3(.257)*g((facing-.50)*12.)*max(.0,n.y);
 c=mix(c,room(r),fr);
 c+=vec3(.86,.95,1.)*pow(max(.0,dot(r,normalize(vec3(-.66,.86,.46)))),55.);
 c+=vec3(1.6)*panel(r,vec3(-.77,.81,.36),.17,.26);
 c+=vec3(.87)*panel(r,vec3(-.37,.85,.65),.08,.185);
 c+=vec3(1.,.85,.65)*panel(r,vec3(.86,.42,-.45),.058,.45);
 c+=vec3(.52,.72,.84)*g((facing-.33)*19.)*max(.0,-n.y);
 return c;
}
void main(){
 vec3 n=normalize(normal);
 if(bead.w>0.){
  if(dot(n,eye)<0.)discard;
  pixel=vec4(glass(n,eye),1.);
  return;
 }
 float r=length(pos.xz);
 float t=max(0.,age);
 float mask=exp(-sq(r/(7.+1.68*t)));
 float slope=1.-n.y;
 vec3 ray=reflect(-eye,n);
 float f=.021+.979*pow(1.-abs(dot(n,eye)),5.);
 vec3 refl=room(ray);
 vec3 bottom=mix(vec3(.73,.864,.958),vec3(.96,.99,1.),smoothstep(.0,.6,ray.y));
 float p=ray.y+.04*ray.x;
 vec3 c=mix(bottom,refl,min(1.,f+.20));
 c-=vec3(.24,.175,.115)*g((p-.037)*12.);
 c+=vec3(.37)*g((p-.37)*11.);
 c+=vec3(.39,.28,.115)*g((p-.5)*18.)*max(0.,ray.x);
 c=mix(c,room(ray)*vec3(.83,.918,.996),smoothstep(.034,.29,slope));
 c+=vec3(.51)*g((ray.y-.79)*12.)*smoothstep(.015,.48,slope);
 // Broken skylight reflections on the two sides of the rising rim.
 float face=smoothstep(.10,.52,slope)*smoothstep(.0,.36,pos.y);
 c-=vec3(.32,.245,.16)*g((ray.z+.59)*5.)*face;
 c+=vec3(.47,.31,.13)*g((ray.x-.68)*16.)*face;
 c-=vec3(.20,.17,.12)*max(0.,-pos.y);
 float weight=.34*mask+smoothstep(.00001,.009,slope)*.78;
 weight+=.36*smoothstep(.008,.09,abs(pos.y));
 c=mix(white,c,min(1.,weight));
 // Mirror the descending droplet on the water plane and concentrate light under it.
 float y=mainDrop.y;
 if(mainDrop.w>0.){
  vec3 toward=mainDrop.xyz-pos;
  float b=dot(toward,ray);
  vec3 delta=toward-ray*b;
  float d=length(delta)/mainDrop.w;
  float visible=exp(-.30*max(0.,y))*(1.-smoothstep(.84,1.04,d))*step(0.,b);
  if(visible>0.){
   vec3 m=normalize(-delta/mainDrop.w-ray*sqrt(max(.0,1.-d*d)));
   c=mix(c,glass(m,-ray),.58*visible);
  }
  float shadow=g(r/(.94+abs(y)*.39))*exp(-abs(y)*.64);
  c-=vec3(.24,.175,.12)*shadow;
  c+=white*.28*g((r-.43)*3.5)*exp(-abs(y));
 }
 float wash=smoothstep(1.25,3.34,t);
 float soften=smoothstep(4.4,13.5,r)*.87;
 float margin=smoothstep(2.5,5.2,abs(pos.z));
 c=mix(c,white,max(soften,margin*wash));
 c=mix(c,white,smoothstep(5.,10.,t)*.8);
 pixel=vec4(c,1.);
}`;
function renderer(canvas){
 const gl=canvas.getContext("webgl2",{alpha:false,antialias:true,preserveDrawingBuffer:true});
 if(!gl)return null;
 const program=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const s=gl.createShader(type);
  gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);gl.deleteShader(s)
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const uniform=name=>gl.getUniformLocation(program,name);
 // The offline file already embeds the cover. Reuse its light instead of fetching a panorama.
 const plate=gl.createTexture(),photo=uniform("photo");
 gl.bindTexture(gl.TEXTURE_2D,plate);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 const lens=new Image();
 let refresh;
 lens.onload=()=>{
  gl.bindTexture(gl.TEXTURE_2D,plate);
  const tile=document.createElement("canvas");tile.width=640;tile.height=360;
  tile.getContext("2d").drawImage(lens,0,0,640,360);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tile);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform1f(photo,1);refresh?.()
 };
 lens.src=window.albumArt[7];
 const size=uniform("scale"),age=uniform("age"),bead=uniform("bead"),stretch=uniform("stretch"),main=uniform("mainDrop");
 function grid(nx,ny){
  const mesh=gl.createVertexArray();
  gl.bindVertexArray(mesh);
  const uv=[],faces=[];
  for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
   uv.push(x/nx,y/ny);
   const i=y*(nx+1)+x;
   if(x*y)faces.push(i-nx-2,i-nx-1,i,i-1,i-nx-2,i)
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(uv),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(faces),gl.STATIC_DRAW);
  return ()=>{gl.bindVertexArray(mesh);gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_INT,0)}
 }
 const pool=grid(228,384),sphere=grid(64,40),spray=grid(16,10);
 gl.clearColor(1,1,1,1);gl.enable(gl.DEPTH_TEST);
 return function draw(w,h,r,t,drops){
  refresh=()=>draw(w,h,r,t,drops);
  gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniform2f(size,2*r/w,2*r/h);gl.uniform1f(age,t);
  if(drops[0]?.[3]>.14)gl.uniform4f(main,...drops[0].slice(0,4));else gl.uniform4f(main,0,0,0,0);
  gl.uniform4f(bead,0,0,0,0);pool();
  for(const [x,y,z,radius,ratio] of drops){
   gl.uniform4f(bead,x,y,z,radius);gl.uniform1f(stretch,ratio);
   if(radius>.14)sphere();else spray()
  }
 }
}
function fallback(canvas){
 const ctx=canvas.getContext("2d");
 return (w,h,r,t,drops)=>{
  ctx.setTransform(canvas.width/w,0,0,canvas.height/h,canvas.width/2,canvas.height*.668);
  ctx.clearRect(-w,-h,w*2,h*2);
  for(let j=0;j<6;j++){
   const a=t-.22*j;
   if(a<=0)continue;
   const d=r*(.76+a*4.7);
   ctx.globalAlpha=.55*Math.exp(-.61*a);ctx.beginPath();ctx.ellipse(0,0,d,d*.235,0,0,Math.PI*2);
   ctx.lineWidth=r*.084;ctx.strokeStyle="#95b2ca";ctx.stroke()
  }
  ctx.globalAlpha=1;
  for(const [x,y,z,b,s] of drops){
   ctx.save();ctx.translate(x*r,(z*.2425-y*.9701)*r);ctx.scale(r*b/Math.sqrt(s),r*b*s);
   const g=ctx.createRadialGradient(.22,.44,.16,0,0,1);
   ["#fff","#c4edff","#719bc1","#315981","#c8e3f7"].forEach((color,i)=>g.addColorStop(i/4,color));
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();
   ctx.fillStyle="white";ctx.beginPath();ctx.ellipse(-.45,-.59,.24,.115,-.58,0,Math.PI*2);ctx.fill();ctx.restore()
  }
 }
}
window.makeRain=canvas=>{
 let paint;
 try{paint=renderer(canvas)}catch(e){
  console.warn(e);const copy=canvas.cloneNode();canvas.replaceWith(copy);canvas=copy
 }
 canvas.dataset.engine=paint?"webgl2":"2d";
 paint??=fallback(canvas);
 const {sin,cos,min,max,round,sqrt,exp}=Math;
 let lastFrame='';
 return (w,h,time,opacity)=>{
  canvas.style.opacity=opacity;
  if(!opacity)return;
  const d=min(2.6,max(devicePixelRatio,1.35),sqrt(4000000/(w*h)));
  if(canvas.width!==round(w*d)||canvas.height!==round(h*d)){
   canvas.width=round(w*d);canvas.height=round(h*d)
  }
  const frame=[w,h,d,time].join("/");
  if(lastFrame===frame)return;
  lastFrame=frame;
  const r=min(h*.052,w*.083),fall=h*.34/r,t=time-2.52;
  const drops=[];
  if(t<.68){
   const p=time/2.52;
   // A nearly spherical bead accelerates under gravity. Preserve its volume
   // through the oscillation and the brief compression on contact.
   const y=1+(fall-1)*(1-.22*p-.78*p*p);
   if(y>-.98)drops.push([0,y,0,1,1+.082*cos(time*5.52)-.22*min(1,max(0,t*3.5))])
  }
  if(t>1.37&&t<3.12){
   const q=(t-1.37)/1.75;
   const y=2.18*(1-q)+6.25*q*(1-q);
   const b=.333*min(1,(t-1.37)*5);
   drops.push([.047*q,y,0,b,1.02+.15*cos(t*11.)*exp(-2*q)])
  }
  // The eleven peaks of the crown shed beads in their own radial planes.
  for(let i=0;i<11;i++){
   let a=(i+.25)*2*Math.PI/11;
   for(let j=0;j<5;j++)a=((i+.25)*2*Math.PI-.85*sin(4*a)-.21*sin(7*a)-.22)/11;
   for(let j=0;j<2;j++){
    const u=t-.40-j*.10-.048*cos(i*41);
    if(u<=0)continue;
    const speed=1.18+.68*sin(i*13.5)+j*.74;
    const dist=2.24+u*speed;
    const y=1.26+.215*sin(a*3+.8)+u*(2.56+1.52*cos(i*2.18+.31*j)+.66*j-(4.37+.27*sin(i*1.33))*u);
    if(y<-.16)continue;
    const b=(.084+.04*cos(3.32*i))*(1-j*.56)*min(1,14*u);
    drops.push([cos(a)*dist,y,sin(a)*dist,b,1+.21*exp(-3*u)])
   }
  }
  paint(w,h,r,t,drops)
 }
};
})();
;
// summer.js
(()=>{
"use strict";
const get=id=>document.getElementById(id);
const stage=get("stage"),viewport=get("viewport"),reel=get("reel"),backup=get("backup"),air=get("air"),base=stage.querySelector(".cyanotype");
const clamp=v=>Math.min(1,Math.max(0,v)),mix=(a,b,v)=>a+(b-a)*v;
const ease=(v,a,b)=>{v=clamp((v-a)/(b-a));return v*v*(3-2*v)};
const px=x=>x.toFixed(2)+"px",sin=Math.sin,cos=Math.cos;
const opacity=(el,x)=>{el.style.opacity=clamp(x).toFixed(4);el.style.visibility=x<=.001?"hidden":"visible"};
const box=(el,x,y,w,h)=>{el.style.left=px(x);el.style.top=px(y);el.style.width=px(w);el.style.height=px(h)};
const add=(parent,cls,html="",tag="div")=>{const e=document.createElement(tag);e.className=cls;e.innerHTML=html;parent.append(e);return e};
const back=document.createElement("div");
back.id="summer";back.setAttribute("aria-hidden","true");back.hidden=true;
viewport.insertBefore(back,stage);
const night=add(back,"pixel-night");
const moon=add(night,"moon-eight",`<svg viewBox="0 0 32 32" shape-rendering="crispEdges">
 <path fill="#ffc5a8" d="M12 1h8v1h3v2h3v2h2v3h2v3h1v8h-1v3h-2v3h-2v2h-3v2h-3v1h-8v-1H9v-2H6v-2H4v-3H2v-3H1v-8h1V9h2V6h2V4h3V2h3z"/>
 <path fill="#fff3c7" d="M12 1h8v1h3v2h3v2h2v3h1v5h-1v4h-2v4h-3v2h-2v2h-4v2H9v-1H6v-2H4v-2H2v-3H1v-8h1V9h2V6h2V4h3V2h3z"/>
 <path fill="#ffdfb2" d="M22 8h4v3h-4zM19 10h2v2h-2zM6 16h3v1h2v3H6zM13 20h2v2h-2z"/>
 <path fill="#e697be" d="M18 21h6v-1h7v1h5v1H18zM-3 25h19v1H-3z"/></svg>`);
const far=add(night,"blocks far",window.augustSkyline.far),near=add(night,"blocks near",window.augustSkyline.near);
const stars=add(night,"summer-stars");
const day=add(back,"fresh-mail");
const bough=add(day,"bough top",window.julyFoliage.top),bough2=add(day,"bough bottom",window.julyFoliage.bottom);
const gulls=add(day,"swallows",`<svg viewBox="0 0 174 123" fill="#286675">
 <path d="M12 57q23 3 36 20Q57 55 86 48 60 60 53 82l8 10-11-5-10 9 4-14Q36 65 12 57"/>
 <path d="M101 23q14-2 26 8 4-13 24-20-18 12-21 23l5 4-7-1-5 8 1-10q-9-9-23-12"/>
 <path d="M110 88q9 0 15 7 5-7 17-8-14 5-17 14-5-9-15-13"/></svg>`);
const post=add(day,"summer-mail",`
 <div class="paperface">
   <img draggable="false" alt="">
   <div class="post-foot"><i></i><b>Aemeath</b><i></i></div>
 </div>
 <svg class="postal-mark" viewBox="0 0 254 142" fill="none" stroke="currentColor">
   <g stroke-width="2.2">
   <path d="M3 41C49 19 73 67 124 44M3 53C49 31 73 79 124 56M3 65C49 43 73 91 124 68M3 77C49 55 73 103 124 80"/>
   <circle cx="183" cy="71" r="64"/><circle cx="183" cy="71" r="59" stroke-width="1"/>
   <path d="M139 50Q183 -11 227 50M139 92Q183 153 227 92M127 55H239M127 86H239"/>
   <path fill="currentColor" stroke="none" d="M177 38q-5 9 6 9t6-9l-6-11zM180 102h6l-3 6z"/>
   </g>
   <text x="183" y="77.5" font-size="19" text-anchor="middle" fill="currentColor" stroke="none" font-family="Consolas,monospace" font-weight="bold">16 JUL 26</text>
 </svg>`);
post.querySelector("img").src=window.albumArt[9];
const stamp=post.querySelector("svg"),gust=add(day,"summer-wind");
const dust=add(back,"shards","","canvas"),ctx=dust.getContext("2d");
const pick=n=>{const f=Math.sin(n*137.54)*2093.13;return f-Math.floor(f)};
const leaves=Array.from({length:13},(_,k)=>add(gust,"small-leaf",""));
const glints=Array.from({length:76},(_,k)=>{
 const el=add(stars,k%6===1?"spark":"dot");
 el.style.cssText="left:"+100*pick(k+23)+"%;top:"+pick(k+131)*78+"%;width:"+(k%6===1?7+k%10:1+k%3)+"px";
 return el
});
// Each digit has its own reel. Stop at the departure time.
const alphabet={0:["01110","11011","11011","11011","11011","11011","01110"],8:["01110","11011","11011","01110","11011","11011","01110"],":":["00000","00100","00100","00000","00100","00100","00000"]};
function tile(c){
 let d="";
 alphabet[c].forEach((row,y)=>[...row].forEach((v,x)=>{if(v==="1")d+="M"+x+" "+y+"h1v1h-1z"}));
 return '<svg viewBox="0 0 5 7" shape-rendering="crispEdges"><path fill="currentColor" d="'+d+'"/></svg>'
}
const offer=add(night,"pixel-offer",'<div>'+[..."08:00"].map(tile).join("")+'</div><strong>列车准时出发。</strong>');
const digits=[...offer.querySelectorAll("svg")];
const chip=add(stage,"console-body",`
 <div class="caseback"></div>
 <div class="screen-rim"></div>
 <div class="screen-glass"><img alt="八月的旅途" draggable="false"><img alt="背面插画" draggable="false"></div>
 <div class="joy left">
   <div class="power"><i></i>ON</div>
   <button class="pad" aria-label="回到七月"><i></i></button>
   <div class="vents"></div>
 </div>
 <div class="joy right">
   <div class="lives">${'<svg viewBox="0 0 9 8" shape-rendering="crispEdges"><path fill="currentColor" d="M1 0h3v1h1V0h3v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1z"/></svg>'.repeat(3)}</div>
   <button class="key-a" aria-label="查看背面插画" aria-pressed="false">A</button>
   <button class="key-b" aria-label="翻到九月">B</button>
   <div class="vents"></div>
 </div>
 <i class="scan"></i>`);
chip.id="handheld";chip.hidden=true;
const screen=chip.querySelector(".screen-glass"),a=chip.querySelector(".key-a");
const [desk,original]=screen.querySelectorAll("img");
desk.src=window.albumArt[2];original.src=window.albumArt[11];
chip.querySelector(".pad").onclick=()=>window.issue.go(2);
chip.querySelector(".key-b").onclick=()=>window.issue.go(4);
function reveal(on){
 chip.classList.toggle("actual",on);
 hint.querySelector("span").textContent=on?"看正面":"看背面";
 a.setAttribute("aria-pressed",String(on));
 a.setAttribute("aria-label",on?"换回正面插画":"查看背面插画")
}
a.onclick=()=>reveal(!chip.classList.contains("actual"));
const hint=add(chip,"howto","<b>A</b> <span>看背面</span>　 <b>B</b> 下一月");
hint.setAttribute("aria-hidden","true");
const path=add(day,"airmail-arc",`<svg viewBox="0 0 740 320" fill="none">
<path d="M-20 246C142 299 249 188 208 159C153 120 115 263 296 222Q443 192 530 69" stroke="#31716e" stroke-width="1.6" stroke-dasharray="7 7"/>
<g transform="translate(515 44) rotate(-18)" stroke="#38716c" stroke-width="2" stroke-linejoin="round"><path d="M0 7 69 -4 29 38 22 18Z" fill="#fffdf3"/><path d="M22 18 69 -4 29 25 18 32Z" fill="#c4e6d9"/></g></svg>`);

// Wavefront runs in screen coordinates so border, leaves and paper break into the same pixels.
function dissolve(p,w,h){
 if(p<=0||p>=1){dust.hidden=true;day.hidden=p>=1;day.style.clipPath="none";return}
 day.hidden=false;dust.hidden=false;
 if(dust.width!==w||dust.height!==h){dust.width=w;dust.height=h}
 ctx.clearRect(0,0,w,h);
 const s=Math.max(7,Math.round(w/81)),points=["0 0","100% 0"];
 for(let i=Math.ceil(w/s)-1;i>=0;i--){
  const x=i*s;
  const y=s*Math.round((1.36-1.77*p-.3*x/w+.065*sin(x*7/w+3*p)+.059*pick(i+90))*h/s);
  points.push((x+s)+"px "+y+"px",x+"px "+y+"px");
  ctx.fillStyle=i%4?"#fff1b4":"#ffacc9";ctx.fillRect(x,y-1,s,s);
  for(let j=0;j<6;j++){
   const k=i*7+j,r=(pick(k+136)+p*3)%1,size=s*(1-r)*(.4+pick(k));
   ctx.fillStyle=["#ffb4d0","#fc6c96","#ffbb77","#fffef6"][k%4];
   ctx.globalAlpha=1-r;
   ctx.fillRect(x+(pick(k+95)-.5)*s*r*7,y+r*r*h*.33,size,size);
  }
  ctx.globalAlpha=1
 }
 day.style.clipPath="polygon("+points.join(",")+")"
}
function mail(pos,w,h,t,g,gutter){
 const open=ease(pos,1.535,1.835),depart=ease(pos,2.18,2.48),move=g.calm?0:1;
 const wide=Math.min(w*.895,g.field*1.76),tall=wide*.545;
 const angle=-1.25+move*(.14*sin(.96*t)-7*depart);
 const x=w*.5,y=g.field*.50-h*.102*depart*move;
 box(post,x-wide/2,gutter+y-tall/2,wide,tall);
 post.style.transformOrigin="50% 50%";
 const land=ease(pos,1.58,1.846),swing=move*(1-land);
 // July's illustration travels on the card all the way in.
 post.style.transform="perspective("+px(wide*2.6)+") translate("+px(wide*.27*swing)+","+px(wide*.12*swing)+") rotateY("+(-64*swing)+"deg) rotateX("+(13*swing)+"deg) rotateZ("+(angle+8*swing)+"deg)";
 opacity(post,ease(pos,1.576,1.748));
 const hit=ease(pos,1.785,1.889);
 stamp.style.transform="rotate(14deg) scale("+(1+(1-hit)*.47*move-.06*sin(hit*Math.PI)) +")";
 opacity(stamp,ease(pos,1.788,1.86));
 const drift=move*(g.px-.5)*3;
 bough.style.transform="translate("+(-70*(1-open)+drift)+"%,"+(-60*(1-open)-drift)+"%) rotate("+(1.2*sin(t*.71))+"deg)";
 bough2.style.transform="translate("+(73*(1-open)-drift)+"%,"+(55*(1-open))+"%) rotate("+(1.6*sin(t*.88))+"deg)";
 path.style.transform="translate("+(-70*(1-open)+drift)+"%,"+(-23*(1-open))+"%)";
 gulls.style.transform="translateX("+(80*(1-open)+2*drift+4*sin(t))+"%)";
 opacity(path,ease(pos,1.675,1.832));
 path.querySelector("g").style.opacity=ease(pos,1.797,1.833);
 g.mailAnchor=path.querySelector("g");
 for(let i=0;i<leaves.length;i++){
  const r=(pick(i+2)+t*.026+depart*.42+(1-open)*.55)%1;
  const x=pick(i+16)*.26+(i%2?.756:0)+.055*sin(7*r+2*i);
  leaves[i].style.transform="translate("+px(x*w)+","+px((h+gutter*2)*r)+") rotate("+(r*382+i*77)+"deg) scale("+(.4+pick(i+11))+", "+(.64*sin(r*12+i))+")";
  leaves[i].style.opacity=.82*sin(r*Math.PI)
 }
}
function city(p,t,g){
 const lift=ease(p,2.25,2.76),drop=ease(p,3.18,3.47);
 const depth=g.calm?0:(1-lift+drop);
 const drift=g.calm?0:1.6*(g.px-.5)+.43*sin(t*.55);
 far.style.transform="translate("+drift+"%,"+depth*58+"%)";
 near.style.transform="translate("+2.5*drift+"%,"+depth*96+"%)";
 moon.style.transform="translate("+(-drift*3)+"%,"+((1-lift)*192+drop*150)+"%)";
 for(let i=0;i<glints.length;i+=1){
  if(i%6===1)glints[i].style.transform="scale("+(.78+.32*sin(t*2.1+i*9))+")";
 }
 const leave=ease(p,2.556,2.671),arrive=ease(p,2.332,2.448);
 opacity(offer,arrive*(1-leave));
 if(arrive>0&&leave<1){
  offer.lastElementChild.style.opacity=ease(p,2.431,2.484)*(1-ease(p,2.554,2.615));
  offer.style.transform="translate(-50%,-50%) scale("+(g.calm?1:1-.44*leave)+")";
  for(let i=0;i<5;i++){
   const a=1-ease(p,2.33+.013*i,2.418+.014*i),b=ease(p,2.56+.008*i,2.67+.006*i);
   digits[i].style.transform=g.calm?"none":"perspective(400px) translateY("+((i%2?-1:1)*a*103-b*150)+"%) rotateX("+(a*290-b*125)+"deg)"
  }
 }
}
function consoleFrame(p,w,h,g){
 // The same four screen edges become UV bounds for the first bent strip.
 const width=Math.min(w*.726,g.field*1.518),height=width*9/16;
 const x=(w-width)/2,y=(g.field-height)*.50,move=g.calm?0:1;
 const land=ease(p,2.575,2.78),away=ease(p,3.17,3.305),roll=ease(p,3.26,3.512);
 const show=land*(1-away);
 chip.hidden=show<=0;
 if(!chip.hidden){
  box(chip,x,y,width,height);
  opacity(chip,show);
  const lift=move*height*((1-land)*1.02-.057*sin(land*Math.PI));
  chip.style.transform="perspective("+px(width*1.7)+") translateY("+px(lift)+") rotateX("+(move*46*(1-land))+"deg) rotateZ("+(move*-13*(1-land))+"deg)";
  chip.style.setProperty("--apart",away);
  chip.inert=p<2.796||p>3.168;
  if(chip.inert&&chip.classList.contains("actual"))reveal(false)
 }
 if(p<3.155)return;
 const strip=g.locate;
 g.unroll=roll;
 g.locate=(j,u,v)=>{
  const [ax,ay]=strip(j,u,v);
  if(roll===1)return [ax,ay];
  // The adjacent frames share their seam with the moving display at either end.
  const edge=j===2?u:j<2?0:1;
  const [sx,sy]=j===2?[ax,ay]:strip(2,edge,v);
  const bend=sin(roll*Math.PI)*move;
  return [ax+(x+width*edge-sx)*(1-roll),ay+(y+height*v-sy)*(1-roll)+bend*height*(.056-.092*cos(edge*5.65))]
 }
}
let active=false;
window.summer={update(p,w,h,t,g){
 const inside=p>1.516&&p<3.51;
 if(!inside){
  if(active){
   active=false;back.hidden=true;chip.hidden=true;reveal(false);
   viewport.removeAttribute("data-season");
   for(const el of [base,reel,backup,air]){el.style.removeProperty("opacity");el.style.removeProperty("visibility")}
  }
  return true
 }
 active=true;back.hidden=false;
 const gutter=stage.offsetTop,dayIn=ease(p,1.516,1.737),wipe=ease(p,2.204,2.49),out=ease(p,3.26,3.474);
 const amount=dayIn*(1-out);
 const film=ease(p,3.16,3.212);
 opacity(reel,film);opacity(backup,film);
 opacity(back,amount);opacity(base,1-amount);
 // A flare travelling over the skyline leads into the sunlight on the balcony.
 night.style.setProperty("--sunrise",out.toFixed(3));
 opacity(air,ease(p,3.3,3.47));
 const season=p<1.58||p>3.343?"":p<2.295?"day":"night";
 if(viewport.dataset.season!==season)viewport.dataset.season=season;
 dissolve(wipe,w,h+gutter*2);
 if(wipe<1)mail(p,w,h,t,g,gutter);
 night.hidden=wipe<=0;
 if(wipe>0)city(p,t,g);
 consoleFrame(p,w,h,g);
 return film>.001
}};
})();
;
// autumn.js
(() => {
  "use strict";
  const {sin,cos,PI,min,max,abs,pow}=Math;
  const clamp=n=>max(0,min(1,n));
  const ease=(t,a,b)=>{const p=clamp((t-a)/(b-a));return p*p*(3-2*p)};
  const mix=(a,b,t)=>a+(b-a)*t;
  const TAU=PI*2;
  const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const rand=rng(928);
  const fieldNoise=Float32Array.from({length:65536},()=>rand()-.5);
  function noise(x,y){
    const a=Math.floor(x),b=Math.floor(y),i=a&255,j=(a+1)&255,k=(b&255)<<8,l=((b+1)&255)<<8;
    const u=ease(x-a,0,1),v=ease(y-b,0,1);
    return mix(mix(fieldNoise[i+k],fieldNoise[j+k],u),mix(fieldNoise[i+l],fieldNoise[j+l],u),v);
  }
  function terrain(x,y){
    return noise(x,y)+.48*noise(2.3*x,2.3*y)+.27*noise(5*x,5*y)+.17*noise(11*x,11*y)+.1*noise(23*x,23*y);
  }
  // Time of arrival of the water front and pigment retained by the cotton.
  // A fixed field makes both the large blooms and the dry bristles reversible.
  function makeMask(){
    const cv=document.createElement("canvas"),w=cv.width=780,h=cv.height=456;
    const c=cv.getContext("2d"),pixels=c.createImageData(w,h);
    const pigment=new Uint8Array(w*h),arrival=new Float32Array(w*h),retreat=new Float32Array(w*h);
    const rnd=rng(200909);
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
      const u=x/w,v=y/h,dx=abs(2*u-1),dy=abs(2*v-1);
      const dist=pow(dx**4.5+dy**4.5,1/4.5);
      const stain=terrain(u*10+6,v*7);
      const paper=(rnd()-.5)*.032;
      const brush=noise(x/43,y*.67)*.044+noise(x/9,y/8)*.028;
      const edge=dist+.175*stain+paper+brush;
      const fiber=ease(min(u,1-u,v,1-v),0,.038);
      const opacity=1-ease(edge,.765,1.015);
      const pool=.12*ease(edge,.79,.838)*(1-ease(edge,.838,.885));
      pigment[i]=255*clamp(opacity+pool)*fiber;
      arrival[i]=clamp(.024+Math.hypot(u-.34,(v-.48)*.76)*1.16+.17*stain+brush+paper+.14*terrain(u*3,v*2+11));
      retreat[i]=clamp(.008+Math.hypot(u-.81,(v-.155)*.72)*.99+.14*stain+brush+paper);
    }
    let last=-1;
    return (progress,leaving)=>{
      const key=Math.round(progress*430)+(leaving?431:0);
      if(key===last)return cv;
      last=key;
      const map=leaving?retreat:arrival;
      for(let i=0;i<pigment.length;i++){
        const d=progress*1.18-.008-map[i];
        const wet=clamp(d*7.6);
        pixels.data[i*4+3]=pigment[i]*(wet*wet*(3-2*wet));
      }
      c.putImageData(pixels,0,0);
      return cv;
    };
  }

  function resize(cv,w,h,ratio){
    cv.width=Math.max(1,Math.round(w*ratio));
    cv.height=Math.max(1,Math.round(h*ratio));
    const c=cv.getContext("2d");
    c.setTransform(cv.width/w,0,0,cv.height/h,0,0);
    return c;
  }
  function spot(c,x,y,rx,ry,color,angle=0){
    c.beginPath();c.ellipse(x,y,rx,ry,angle,0,TAU);c.fillStyle=color;c.fill();
  }
  function mountains(c,w,g,field){
    const rnd=rng(909);
    const sm=w<field*2,scale=Math.min(w*.001,field/380);
    c.save();c.translate(0,g);
    // Faint, receding banks continue the line of the hills in the illustration.
    const layers=[
      [.19,.58,.25,.145,"#93a29b"],[.84,.57,.21,.17,"#a09680"],
      [.048,.73,.26,.19,"#809089"],[.97,.76,.224,.21,"#768779"],
      [-.065,.87,.237,.22,"#788671"],[1.078,.91,.26,.27,"#94804e"]
    ];
    const sw=min(1.2,max(.64,w/1480));
    for(const [cx,base,peak,alpha,col] of layers){
      for(let x=0;x<w;x+=sw){
        const u=x/w,d=clamp(1-abs(u-cx)*3.05);
        if(!d)continue;
        const wash=d*(.84+.34*terrain(u*15,cx*111+6));
        const y=(base-wash*peak-.037*terrain(x*.048,u*16+base*32)*d)*field;
        const a=d*alpha*(sm?.68:1);
        c.globalAlpha=a;
        const height=field*.22;
        const ink=c.createLinearGradient(0,y,0,y+height);
        ink.addColorStop(0,col);ink.addColorStop(.43,col+"91");ink.addColorStop(1,col+"00");
        c.fillStyle=ink;c.fillRect(x,y,sw+.31,height);
        for(let k=0;k<3;k++){
          c.globalAlpha=a*rnd()*.8;
          spot(c,x,y+height*rnd()**3,sw*(1+rnd()*4),sw*(1+rnd()*5),col,.51);
        }
      }
    }
    for(let i=0;i<250;i++){
      const side=rnd()<.5,u=side?rnd()**1.64*.38:1-rnd()**1.64*.39;
      c.globalAlpha=.016+rnd()*.1;
      spot(c,u*w,(.8+rnd()*.22)*field,1+scale*rnd()*57,.24+.87*rnd(),"#9e783d",-.011);
    }
    // Hazy sunlit wash behind the outer edge, keeping the faces unobscured.
    const x=w*.716,y=field*.17,rad=min(field*.7,w*.41);
    const light=c.createRadialGradient(x,y,0,x,y,rad);
    light.addColorStop(0,"#ffd17478");light.addColorStop(.46,"#ffd99244");light.addColorStop(1,"#ffe5a500");
    c.globalAlpha=.75;c.fillStyle=light;c.fillRect(0,-g,w,g+field*1.27);
    c.restore();
  }

  function branch(c){
    const rnd=rng(1610);
    const colors=["#465b38","#607144","#768142","#91913c","#aba13d","#cbc052"];
    function stem(d,line){
      const shape=new Path2D(d);c.strokeStyle="#594728";c.lineWidth=line;c.stroke(shape);
      c.save();c.translate(0,-line*.24);c.lineWidth=line*.24;c.strokeStyle="#c59b53";c.stroke(shape);c.restore();
    }
    function leaf(x,y,a,l,b,i){
      c.save();c.translate(x,y);c.rotate(a*PI/180);c.scale(l/100,b/48);
      const grad=c.createLinearGradient(0,10,93,-14);
      grad.addColorStop(0,colors[i]);grad.addColorStop(.83,colors[i+1]);grad.addColorStop(1,"#d3bd57");
      const bend=(rnd()-.5)*32;
      c.beginPath();c.moveTo(0,0);
      c.bezierCurveTo(32,bend-38,61,bend-12,100,bend);
      c.bezierCurveTo(74,bend+5,37,bend+47,0,0);
      c.fillStyle=grad;c.fill();
      c.fillStyle="#3f52285c";c.beginPath();c.moveTo(0,0);
      c.quadraticCurveTo(54,bend*.84,100,bend);
      c.bezierCurveTo(74,bend+5,37,bend+47,0,0);c.fill();
      c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(52,bend*.8,99,bend);
      for(let n=1;n<5;n++){
        c.moveTo(16*n,n*bend*.18);c.lineTo(16*n+13,n*bend*.2+(n%2?13:-12));
      }
      c.strokeStyle="#f7db79a6";c.lineWidth=1.1;c.stroke();
      c.restore();
    }
    function bloom(x,y,size){
      for(let i=0;i<12;i++){
        const a=rnd()*TAU,rx=(rnd()-.5)*size*4.3,ry=(rnd()-.5)*size*3.9,r=size*(.26+rnd()*.43);
        c.save();c.translate(x+rx,y+ry);c.rotate(a);
        for(let j=0;j<4;j++){
          c.rotate(PI/2);
          spot(c,r*.62,0,r*.62,r*.47,["#ffce46","#fff6b2","#ffe378","#efad2a"][(i+j)%4],.2);
        }
        spot(c,0,0,r*.28,r*.23,"#b36c19");c.restore();
      }
    }
    c.lineCap="round";
    c.globalAlpha=.34;
    leaf(295,48,159,119,64,4);leaf(378,88,118,131,72,2);
    leaf(390,139,92,69,46,4);leaf(192,55,207,97,35,4);
    c.globalAlpha=.97;
    stem("M423 -10 Q351 63 278 53 T162 77 Q122 100 62 85",7);
    stem("M395 19 Q337 90 348 136 T287 213M357 46 Q292 14 215 24",3.5);
    stem("M280 54 Q271 93 204 121L174 145M309 53L277 24L235 8M350 139Q370 163 383 206M180 68L132 51L98 59M342 162L299 150L250 153M120 91Q95 117 77 145",2);
    for(const args of [
      [379,17,156,93,47,0],[361,41,194,78,39,1],[343,48,130,88,43,2],[314,54,203,79,33,4],
      [278,54,162,97,43,0],[283,48,221,64,28,2],[233,54,202,104,44,1],
      [201,61,143,85,39,2],[146,83,188,80,30,3],[94,88,163,71,24,4],
      [105,105,140,65,24,2],[224,110,103,66,33,4],[238,106,163,80,29,1],
      [365,69,67,96,44,1],[345,104,137,91,38,0],[352,123,88,75,44,2],
      [345,164,142,66,26,3],[313,195,127,67,26,1],[382,201,115,75,28,2],
      [300,149,173,78,36,4],[322,157,82,55,22,3],[231,23,166,93,26,3],
      [166,73,222,63,26,4],[94,59,161,55,16,4],[285,215,156,52,18,4]
    ])leaf(...args);
    stem("M265 66L254 94L234 104M348 118L322 124L312 143M171 75L158 94M305 175L283 185",1.5);
    for(const args of [[253,91,10],[236,106,6],[161,91,8],[120,79,5],[319,130,10],[298,144,6],[276,186,7],[359,80,11],[339,22,8],[212,44,6],[83,128,5]])bloom(...args);
  }

  window.september=root=>{
    const el=(tag,name)=>{
      const node=document.createElement(tag);node.className="sep-"+name;
      node.setAttribute("aria-hidden","true");root.append(node);return node;
    };
    const paper=el("div","ground"),back=el("canvas","distance"),art=el("canvas","painting"),
      twig=el("canvas","osmanthus"),air=el("canvas","air");
    const picture=new Image();
    const source=window.albumArt[3];
    picture.src=typeof source==="string"?source:source.src;
    picture.decoding="async";
    branch(resize(twig,400,290,2));
    const flecks=Array.from({length:37},()=>[rand(),rand(),rand(),rand(),rand()]);
    let mask,previous="",lastPaint="",ink,wind,iw,ih,ix,iy,redraw;
    picture.onload=()=>{if(redraw)redraw()};
    if(typeof requestIdleCallback==="function")requestIdleCallback(()=>{if(!mask)mask=makeMask()});
    return (w,h,gutter,field,t,arrive,leave,calm,px=.5,py=.5)=>{
      if(w<1||field<1||h<1)return;
      const vh=h+gutter*2,dpr=min(1.8,window.devicePixelRatio||1);
      const size=[w,h,gutter,field,dpr].join("/");
      if(previous!==size){
        previous=size;lastPaint="";
        const narrow=w/vh<.96;
        iw=min(.94*w,field*1.777);ih=min(field,iw/(narrow?1.36:1.69));
        ix=(w-iw)/2;iy=gutter+(field-ih)*.5;
        Object.assign(art.style,{width:iw+"px",height:ih+"px",left:ix+"px",top:iy+"px"});
        ink=resize(art,iw,ih,dpr);
        mountains(resize(back,w,vh,min(1.5,dpr)),w,gutter,field);
        wind=resize(air,w,vh,min(1.5,dpr));
        twig.style.width=min(w*(narrow?.37:.247),field*.89)+"px";
        twig.style.top=gutter*.72+"px";
      }
      const enter=ease(arrive,.12,.95),exit=ease(leave,0,.785);
      const painted=enter*(1-exit);
      const span=ease(arrive,.085,.47)*(1-ease(leave,.3,.785));
      const tick=calm?0:t;
      const key=Math.round(painted*430)+"/"+(leave>0);
      const dab=()=>{
        if(!picture.naturalWidth||!ink||lastPaint===key)return;
        lastPaint=key;
        ink.clearRect(0,0,iw,ih);
        if(painted<=0)return;
        if(!mask)mask=makeMask();
        const ar=picture.naturalWidth/picture.naturalHeight,drawW=max(iw,ih*ar),drawH=drawW/ar;
        ink.imageSmoothingEnabled=true;ink.imageSmoothingQuality="high";
        ink.drawImage(picture,(iw-drawW)/2,(ih-drawH)/2,drawW,drawH);
        ink.save();ink.globalCompositeOperation="destination-in";
        ink.drawImage(mask(painted,leave>0),0,0,iw,ih);ink.restore();
      };
      redraw=dab;dab();
      paper.style.opacity=String(span);
      back.style.opacity=String(span);
      twig.style.opacity=String(ease(arrive,.3,.81)*(1-ease(leave,.16,.72)));
      twig.style.transform="rotate("+((1-enter)*-18+exit*14+sin(tick*.66)*.85+(calm?0:(px-.5)*1.6))+"deg)";
      wind.clearRect(0,0,w,vh);
      if(span<.001)return;
      wind.lineCap="round";
      const unit=min(1.5,max(.58,field/430));
      for(let i=0;i<7;i++){
        const x=ix+(i-3)*unit*23+unit*15*sin(tick*.24+i*.75);
        const y=iy+ih*(.235+.062*sin(i*2.16))+(i-3)*unit*6;
        const size=unit*(5.4+3*cos(i*1.2)),wing=(2.35+1.1*sin(tick*2.6+i*1.7))*unit;
        wind.globalAlpha=span*.74;wind.lineWidth=1.2*unit;wind.strokeStyle="#675641";
        wind.beginPath();wind.moveTo(x-size,y-wing);
        wind.quadraticCurveTo(x-size*.34,y-wing*.83,x,y);
        wind.quadraticCurveTo(x+size*.36,y-wing,x+size,y-wing*1.46);wind.stroke();
      }
      for(const [a,b,f,q,k] of flecks){
        const phase=(b+tick*(.029+.043*f)+(arrive+leave)*.52)%1;
        const x=w*(1.04-.35*a-phase*.78)+sin(phase*9+q*TAU)*iw*.073;
        const y=gutter+phase*(field+.43*(h-field))+cos(phase*5+f)*unit*13;
        const rx=(x-ix)/iw,ry=(y-iy)/ih;
        const free=(1-ease(rx,.12,.245)*ease(1-rx,.12,.245)*ease(ry,.055,.185)*ease(1-ry,.12,.37));
        const alpha=span*ease(phase,0,.15)*(1-ease(phase,.74,1))*(.42+.53*f)*free;
        if(alpha<.02)continue;
        const radius=unit*(1.45+4.1*k);
        wind.save();wind.globalAlpha=alpha;
        wind.translate(x,y);wind.rotate(phase*8+q*TAU);
        wind.scale(radius,radius*(.12+.6*abs(sin(phase*11+q))));
        wind.fillStyle=f>.71?"#e89922":f>.35?"#edb746":"#d98d35";
        wind.beginPath();wind.moveTo(-1,0);wind.bezierCurveTo(-.62,-1.15,.79,-1.21,1,0);
        wind.quadraticCurveTo(.67,1.25,-1,0);wind.fill();
        wind.fillStyle="#ffe692";wind.beginPath();wind.moveTo(-1,0);wind.quadraticCurveTo(.33,-1.72,1,0);wind.fill();
        wind.restore();
      }
      wind.globalAlpha=1;
    };
  };
})();
;
// teahouse.js
// The two lamps pick up the first exchange, and fade as the desk is uncovered.
(()=>{
"use strict";
const {min,max,sin,cos,PI}=Math;
const ease=(x,a,b)=>{const v=min(1,max(0,(x-a)/(b-a)));return v*v*(3-2*v)};
const px=n=>n.toFixed(2)+"px";

// Share the same coordinates for the shop, the rain and the paper edge.
window.teaBounds=(w,h,gutter,field)=>{
 const end=gutter+field,desired=end+min(h*.102,field*.21);
 const H=min(w*.974,max(desired,min(w/3,desired*1.115)));
 const W=max(w,H*3);
 const y=min(gutter+field*.18,max(-.103*H,min(desired-H,end-.96*H)));
 return {x:(w-W)*.5,y,w:W,h:H,roof:.145*ease(y,0,19)};
};
window.november=root=>{
 root.classList.add("tea-november");
 root.innerHTML=`
  <div class="tea-night">
  <div class="tea-window">
   <img alt="" draggable="false">
   <i class="paper-lamp"></i><i class="paper-lamp"></i>
   <svg class="kettle" viewBox="0 0 56 104" fill="none" stroke-linecap="round">
    <path stroke-width="5" stroke="#ffeec9"></path><path stroke-width="3" stroke="#ffedc8"></path>
   </svg>
  </div>
  <canvas class="tea-weather"></canvas>
  <div class="eave-light"></div>
  <div class="tea-shade"></div>
  <div class="tea-letters">
   <div><b>旅伴</b><span>到站了吗？</span></div>
   <div><b>我</b><span>到了，窗边刚好有空位。</span></div>
  </div></div>`;
 const night=root.querySelector(".tea-night");
 const pane=root.querySelector(".tea-window"),rain=root.querySelector("canvas");
 const {u,v}=window.teaFixture;
 pane.style.transformOrigin=(100*u)+"% "+(100*v)+"%";
 pane.firstElementChild.src=window.albumArt[5];
 const shower=window.makeTeaRain(rain);
 const light=window.makeTeaLight(root);
 const shade=root.querySelector(".tea-shade"),eaves=root.querySelector(".eave-light");
 const lamps=pane.querySelectorAll(".paper-lamp");
 const vapour=pane.querySelectorAll(".kettle path");
 const words=root.querySelectorAll(".tea-letters div");
 return (w,h,y,field,t,arrive,leave,calm,px0,py0,p,camera)=>{
  const box=window.teaBounds(w,h,y,field);
  const {w:W,h:H}=box;
  pane.style.setProperty("--roof",100*box.roof+"%");
  const settle=ease(p,5.568,5.727);
  const show=calm?ease(p,5.425,5.753):ease(p,5.541,5.702);
  const edge=light(w,h,y,p,t,calm);
  night.style.clipPath=edge||"none";
  // The light stays on the building. The paper cut clips the warm sky with the roof.
  const spread=ease(p,6.163,6.257);
  const warmth=calm?0:ease(p,6.157,6.221)*(1-ease(p,6.245,6.301));
  eaves.hidden=!warmth;
  if(warmth){
   const right=box.x+.65*W;
   const roof=box.y+H*.126;
   eaves.style.opacity=warmth;
   eaves.style.left=px(right-.26*H);
   eaves.style.top=px(roof-.245*H);
   eaves.style.width=px(w-right+.54*H);
   eaves.style.height=px(.49*H);
   eaves.style.setProperty("--spill",(18+spread*86)+"%");
  }
  const {zoom,dx,dy}=camera;
  shade.style.opacity=show*(1-ease(p,5.714,5.778));
  Object.assign(pane.style,{
   left:px(box.x),top:px(box.y),width:px(W),height:px(H),
   transform:zoom===1?"none":"translate("+px(dx)+","+px(dy)+") scale("+zoom+")",
   filter:settle===1||calm||!show?"none":"blur("+px((1-settle)*10/zoom)+")",
   opacity:show
  });
  rain.style.height=px(box.y+H);
  shower(w,box.y+H,t,(.28+.72*arrive)*(1-ease(p,6.247,6.449)),calm,px0,py0,calm?1:ease(p,5.75,5.79));
  for(let i=0;i<2;i++){
   const side=i?1:-1;
   const flicker=.49+.084*sin(t*2.42)+.042*sin(t*3.91);
   const shift=i*.026;
   const pulse=calm?0:ease(p,6.125+shift,6.187+shift)*(1-ease(p,6.202+shift,6.305+shift));
   lamps[i].style.opacity=min(.94,flicker*(1-leave)+.38*pulse);
   const path=vapour[i],phase=t*1.72+PI*i;
   const wave=z=>28+sin(phase-z*.095)*(.13*z+1.8)+z*.08;
   let d="M28 102";
   for(let z=4;z<=100;z+=4)d+=" L"+wave(z).toFixed(2)+" "+(102-z);
   path.setAttribute("d",d);
   path.style.opacity=.19+.08*cos(phase);
   const start=ease(p,5.281+i*.078,5.389+i*.067);
   const end=ease(p,5.537+i*.018,5.615+i*.028);
   const alpha=start*(1-end);
   words[i].style.opacity=alpha;
   words[i].style.transform=calm?"none":"translate("+px(side*w*.037*(1-start))+","+px(h*(.054*(1-start)-.047*end))+")";
  }
 };
};
})();
;
// ledger.js
(()=>{
	"use strict";
	const clamp=x=>Math.max(0,Math.min(1,x));
	const ease=(lo,hi,x)=>{const v=clamp((x-lo)/(hi-lo));return v*v*(3-2*v)};
	const n=x=>Math.round(x*1000)/1000;
	const box=(el,x,y,w,h)=>{
		el.style.left=n(x)+"px";el.style.top=n(y)+"px";el.style.width=n(w)+"px";
		if(h!==undefined)el.style.height=n(h)+"px"
	};
	const pose=(el,x,y,angle,scale=1)=>{
		el.style.transform="translate("+n(x)+"px,"+n(y)+"px) rotate("+n(angle)+"deg) scale("+n(scale)+")"
	};
	const draw=(el,p)=>el.style.strokeDashoffset=n(1-clamp(p));
	const check='<svg viewBox="0 0 31 32" fill="none" stroke="#347658" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" stroke-dasharray="1" d="M4 18Q10 20 12 27Q16 17 29 4"/></svg>';
	window.december=root=>{
		const layer=document.createElement("div");
		layer.className="ldg-paper";layer.setAttribute("aria-hidden","true");
		layer.innerHTML=`
		<div class="ldg-books">
			<div class="ldg-stamp"><b>装箱</b>12.24</div>
			<div class="ldg-list">${['明信片','邮票','信封'].map(item=>'<span>'+check+item+'</span>').join('')}</div>
			<div class="ldg-sum">还差一句祝福。
				<svg viewBox="0 0 160 17" fill="none" stroke="#cf4023" stroke-width="2.4" stroke-linecap="round"><path d="M3 11Q70 1 157 7Q106 6 36 14" pathLength="1" stroke-dasharray="1"/></svg>
			</div>
		</div>
		<div class="ldg-art">
			<img alt="" draggable="false">
			<svg class="ldg-ink" viewBox="0 0 1672 941" preserveAspectRatio="none" fill="none" stroke-linecap="round" stroke-linejoin="round">
				<g stroke="#fff9e9" stroke-width="4" opacity=".7">
					<path class="ldg-steam" d="M57 730C-19 654 118 650 64 574S55 478 82 466"/>
					<path class="ldg-steam" d="M108 720C61 643 162 637 112 582S123 460 143 438"/>
				</g>
			</svg>
			<i class="ldg-tape"></i><i class="ldg-tape"></i>
		</div>
		<div class="ldg-track">
			<svg viewBox="0 0 220 184" fill="none" stroke="#ab5730" stroke-width="2" stroke-linecap="round">
				<path stroke-dasharray="3 7" d="M0 40C62 4 222 84 143 98S115 11 171 35S219 138 136 161"/>
				<path stroke-width="2.5" d="M147 147l-15 16 21 4"/>
			</svg>
		</div>
		<div class="ldg-parcel">
			<svg viewBox="0 0 240 210" stroke="#744020" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none">
				<g class="ldg-flap">
					<path fill="#dca267" d="M27 77L49 27 136 9 192 46 213 85Z"/>
					<path fill="#f3c887" d="M28 78L3 48 70 11 91 49Z"/>
					<path fill="#e8ac6a" d="M92 49L130 9 236 33 211 76Z"/>
				</g>
				<path fill="#9b5b32" d="M26 74L93 43 211 74 153 118Z"/>
				<path fill="#784527" d="M93 43L211 74 153 118 94 100Z"/>
				<g class="ldg-post">
					<path fill="#ffe8b3" d="M89 89L87 27 158 18 182 37 187 83Z"/>
					<path d="M158 18L157 41 182 37" fill="#dfaa60"/>
					<path d="M99 46L130 41M101 54L150 47" opacity=".7"/>
					<path d="M104 66Q129 62 146 65" stroke="#c94f36" stroke-width="3"/>
				</g>
				<path fill="#cb8a4a" d="M26 74L144 106 212 74 206 166 140 199 33 166Z"/>
				<path fill="#edb670" d="M26 74L144 106 140 199 33 166Z"/>
				<path fill="#e9aa65" d="M144 106L212 74 234 102 168 138Z"/>
				<path fill="#ffd394" d="M26 74L144 106 120 136 9 104Z"/>
				<path fill="#cd6133" d="M72 86L94 92 72 122 52 116Z" stroke="none"/>
				<path fill="#ffe7b8" d="M44 130L97 146 96 173 46 157Z" stroke="#b67444"/>
				<path stroke-width="2.5" d="M52 138v14m4-13v14m6-13v14m3-12v14m8-11v14m7-12v14m5-13v14m4-13v14"/>
				<path d="M165 171l1-18m-6 7 6-9 5 5m9 8 1-18m-6 8 6-9 5 5m-28 27 30-14"/>
			</svg>
		</div>
		<div class="ldg-ruler"></div>`;
		const $=selector=>layer.querySelector(selector),all=selector=>[...layer.querySelectorAll(selector)];
		const art=$(".ldg-art"),ledger=$(".ldg-books"),pack=$(".ldg-parcel"),track=$(".ldg-track");
		const steam=all(".ldg-steam"),ticks=all(".ldg-list path");
		const sum=$(".ldg-sum path"),post=$(".ldg-post"),flap=$(".ldg-flap");
		$("img").src=window.albumArt[6];
		root.append(layer);
		let size="";
		return (w,h,gutter,field,t,arrive,leave,calm,px=.5,py=.5,page)=>{
			if(!(field>0&&w>0&&h>0))return;
			const ratio=1672/941,iw=Math.min(w*.94,field*ratio*.99),ih=iw/ratio;
			const side=(w-iw)/2,room=field-ih,wide=side>=128,slim=!wide&&room>62;
			const top=gutter+room*(slim?.61:.5);
			const key=[w,h,gutter,field].join("/");
			if(key!==size){
				size=key;
				layer.dataset.ledger=wide?"wide":slim?"slim":"tight";
				box(art,side,top,iw,ih);
				if(wide){
					const width=Math.min(side*.59,field*.43,241);
					const parcel=Math.min(side*.71,field*.5,290);
					box(ledger,side*.51-width*.5,gutter+field*.52-width*.685,width);
					box(pack,w-side*.53-parcel*.5,gutter+field*.71-parcel*.45,parcel,parcel*.875);
					box(track,w-side*1.06,gutter+field*.045,side*.85,field*.54);
					box($(".ldg-ruler"),side*.19,gutter+field*.96,side*.54);
				}else if(slim){
					const parcel=Math.min(room*.75,w*.25,132);
					box(ledger,w*.095,top-Math.min(room*.40,58),w*.46);
					box(pack,w*.89-parcel,top-parcel*.72,parcel,parcel*.875);
				}
			}
			const intro=ease(.12,.95,arrive),out=ease(.02,.785,leave);
			const lag=calm?0:1-intro,exit=calm?0:out,dx=calm?0:(clamp(px)-.5),dy=calm?0:(clamp(py)-.5);
			const drift=calm?0:Math.sin(t*1.54);
			// Keep the entire desk in the frame. The sheet floats into registration as the wind dies.
			const travel=calm?1:ease(6.24,6.714,page);
			// The reading height changes at 6.5. Until then, use a paper size independent of both texts.
			const ref=Math.min(w*.94,h*.595*ratio*.99);
			const dock=calm?1:ease(6.50,6.716,page);
			const rest=1-travel,widePaper=w>ref*1.52;
			const tx=(widePaper?.21:.029)*ref*rest;
			const target=(h+gutter*2)*.494-(h+gutter*2)*.177*travel;
			const ty=(target-top-ih*.5)*(1-dock);
			const tilt=rest*(widePaper?7.4:3.4)-.86*Math.sin(Math.PI*travel);
			const scale=(1+rest*(widePaper?.134:-.116))*(ref/iw*(1-dock)+dock);
			layer.style.opacity=n(1-ease(.54,.8,leave));
			art.style.opacity=n(1-ease(.04,.18,leave));
			pose(art,tx,ty,tilt,scale);
			const roomForNotes=slim?ease(.91,1,travel):ease(.34,.87,travel);
			const layDown=ease(.32,.86,travel);
			art.style.setProperty("--laid",layDown);
			ledger.style.opacity=n(roomForNotes*ease(.19,.61,arrive)*(1-ease(.06,.46,leave)));
			pose(ledger,-lag*side*.25+dx*9,-exit*field*.28+dy*6,-5-8*lag+5*exit);
			pack.style.opacity=n(roomForNotes*ease(.21,.76,arrive)*(1-ease(.19,.7,leave)));
			pose(pack,lag*side*.34-dx*11,lag*field*.13-dy*6+drift*3-13*exit,9+drift*1.2+lag*21+exit*27,1-.3*exit);
			post.setAttribute("transform","translate(0 "+n(28*lag+drift*2.6-28*exit)+")");
			flap.setAttribute("transform","rotate("+n(lag*8+drift*.85)+" 100 72)");
			track.style.opacity=n(.75*ease(.33,.83,arrive)*(1-ease(.13,.61,leave)));
			ticks.forEach((tick,i)=>draw(tick,calm?1:ease(.25+i*.11,.43+i*.11,arrive)*(1-ease(.15,.59,leave))));
			draw(sum,calm?1:ease(.59,.85,arrive)*(1-ease(.13,.43,leave)));
			steam.forEach((stroke,i)=>{
				const a=calm?.46:(t*.225+i*.5)%1;
				stroke.setAttribute("transform","translate("+n((calm?0:Math.sin(a*5+i)*9))+" "+n(-a*74)+")");
				stroke.style.opacity=n(Math.sin(a*Math.PI)*.50)
			})
		}
	}
})();
;
// chapters.js
// The second half of the journal. Each handoff is a function of scroll position.
(()=>{
"use strict";
const find=id=>document.getElementById(id),stage=find("stage"),view=find("viewport");
const sheets=[find("reel"),find("backup")];
const {sin,cos,PI,min,max}=Math,clamp=t=>max(0,min(1,t));
const ease=(x,a,b)=>{const f=clamp((x-a)/(b-a));return f*f*(3-2*f)};
const mix=(a,b,v)=>a+(b-a)*v,px=x=>x.toFixed(2)+"px";
const add=(parent,cls,markup="",tag="div")=>{const el=document.createElement(tag);el.className=cls;el.innerHTML=markup;parent.append(el);return el};
const set=(el,x,y,w,h)=>{const l=el.style;l.left=px(x);l.top=px(y);l.width=px(w);l.height=px(h)};
const show=(el,alpha)=>{el.hidden=alpha<=.0001;if(!el.hidden)el.style.opacity=alpha.toFixed(4);return !el.hidden};
const book=document.createElement("div");
book.id="late-year";book.hidden=true;book.setAttribute("aria-hidden","true");view.insertBefore(book,stage);
const ground=add(book,"horizon");
function scene(fn,name){
 const layer=add(book,name+" chapter-sheet");
 const draw=fn(layer);
 return (alpha,w,h,y,g,t,a,b)=>{if(show(layer,alpha))draw(w,h,y,g.field,t,a,b,g.calm,g.px,g.py,g.page,g.tea)}
}
const september=scene(window.september,"balcony");
const lantern=add(book,"late-glow");
const night=add(book,"alley chapter-sheet");
const artwork=add(night,"city-print",'<img alt="" draggable="false"><i></i>');
artwork.firstChild.src=window.albumArt[4];
const dial=add(night,"brass-clock"),lines=[];
for(let i=0;i<120;i++){
 const a=i*3;
 lines.push('<path transform="rotate('+a+')" stroke-width="'+(i%10?.67:2.4)+'" d="M0 -227v'+(i%10?i%5?7:14:24)+'"/>');
 if(i%10===0)lines.push('<text transform="rotate('+a+') translate(0 -177) rotate('+(-a)+')" text-anchor="middle" stroke="none" fill="currentColor">'+(i/10||12)+'</text>')
}
dial.innerHTML='<svg viewBox="-255 -255 510 510" stroke="currentColor" fill="none"><circle r="250" stroke-width=".7"/><circle r="243" stroke-width="3"/><circle r="234"/><circle r="153" stroke-width=".6"/><g>'+lines.join("")+'</g><g class="clock-short"><path fill="currentColor" d="M0 -145L6 -82 2 -73 2 27H-2V-73L-6 -82Z"/></g><g class="clock-long"><path fill="currentColor" d="M0 -192L3 -86 1 -70 1 48H-1V-70L-3 -86Z"/></g><circle r="13"/><circle r="6" fill="currentColor"/></svg>';
const hands=[dial.querySelector(".clock-short"),dial.querySelector(".clock-long")];
const pend=add(night,"pendulum",'<i></i>');
const rain=Array.from({length:54},(_,i)=>add(night,i%9===0?"rain-light":"rain-line"));
// The ledger is physically underneath the last page of the past.
const december=scene(window.december,"shop");
const november=scene(window.november,"tea");
const prop=add(book,"tea-prop","","canvas"),projectLamp=window.teaLantern(prop);

const ginkgo=window.makeGinkgo(book);
const sky=add(book,"flight");
const thread=add(sky,"flight-thread",'<svg viewBox="0 0 1500 800" preserveAspectRatio="none"><path pathLength="1" d="M-45 703 C174 637 392 397 193 397 S110 720 535 449 S1172 60 1267 282 S972 501 1152 214 Q1243 82 1563 32" fill="none" stroke="currentColor" stroke-width="1.65" stroke-dasharray="1"/></svg>');
const route=thread.querySelector("path");
const sparkle=Array.from({length:24},()=>add(sky,"sky-dot"));

const seed=k=>{const a=Math.sin(k*98.46)*23716;return a-Math.floor(a)};
function hours(p,w,h,y,g,t){
 const a=ease(p,4.42,4.836),b=ease(p,5.17,5.549),small=w<h*1.18;
 const W=min(w*.989,g.field*(small?1.82:2.24)),H=min(g.field*1.01,W*.687);
 const cx=w/2,cy=g.field*.49;
 const bw=max(W,H*1672/941),bulb=[cx+bw*(954/1672-.5),cy+(bw*941/1672)*(366/941-.5)];
 if(g.tea&&g.tea.ink>0){
  projectLamp(w,h+2*y,p,t,[bulb[0],y+bulb[1]],g.tea,g.px);
 }else prop.hidden=true;
 const fade=ease(p,4.254,4.576)*(1-ease(p,5.337,5.526));
 const shown=show(night,fade);
 if(shown){
  set(artwork,cx-W/2,y+cy-H/2,W,H);
  const mask=clamp(ease(a,.11,.92)*(1-ease(b,.054,.91)));
  const focus=100*mask;
  artwork.style.setProperty("--globe",focus.toFixed(2)+"%");
  artwork.style.opacity=ease(a,.11,.53)*(1-ease(b,.42,.89));
  artwork.lastChild.style.opacity=.78+.17*sin(t*2.5)+.046*sin(t*11);
  night.style.maskImage=b>0?"radial-gradient(circle "+px(1+(1-ease(p,5.297,5.49))*Math.hypot(w,h))+" at "+px(bulb[0])+" "+px(y+bulb[1])+",black 51%,transparent 100%)":"none";
  const side=min(w*.59,h*.94);
  set(dial,-side*.46,y+.51*h-side*.5,side,side);
  const roller=1-a+b;
  dial.style.transform="translateX("+(-27*roller)+"%)";
  dial.style.opacity=.46*(1-.69*roller);
  hands[0].setAttribute("transform","rotate("+(80+a*30+b*15)+")");
  hands[1].setAttribute("transform","rotate("+(83+a*290+b*188+(g.calm?0:6*Math.floor(t)))+")");
  pend.style.transform="rotate("+(g.calm?0:5.1*sin(t*1.63)-7*(1-a)+11*b)+"deg)";
  pend.style.opacity=.66*mask;
  rain.forEach((el,i)=>{
    const glow=i%9===0,u=(seed(i+53)+t*(glow?.042:.39)+a*.28+b*.33)%1,q=seed(i+409);
    const x=(q<.5?(.44*q):.56+.44*q)*w;
    const d=glow?18+seed(i+2)*41:(.9+seed(i)*1.3);
    set(el,x,h*u,d,glow?d:min(h*.067,17+q*42));
    el.style.opacity=(glow?.22:.16)*sin(PI*u)*mask
  });
 }
 if(p>=4&&p<5){
  const phase=ease(p,4.198,4.845);
  if(phase>0&&phase<1){
   const strip=g.locate;g.locate=(j,u,v)=>j===4?bulb:strip(j,u,v);
   g.airTime=4+phase
  }
  const lead=ease(p,4.178,4.418);
  if(show(lantern,sin(lead*PI))){
   const ih=min(g.field,w*.94/(small?1.36:1.69));
   const x0=min(w*.92,w*.5+.332*ih*1.777);
   const d=min(w,h)*(.074+.19*sin(lead*PI));
   set(lantern,mix(x0,cx,lead)-d*.5,y+mix((g.field-ih)*.5+ih*.11,h*.31,lead)-d*.5,d,d)
  }
 }else lantern.hidden=true;

}

// The hand-drawn ten opens into the city at dusk, keeping the paper in place.
function toPrint(p,w,h,g){
 const r=1672/941,iw=min(w*.94,g.field*r*.99),ih=iw/r;
 const top=(g.field-ih)*((w-iw)/2<128&&g.field-ih>62?.61:.5);
 const arc=g.calm?0:sin(PI*g.end);
 const turn=ease(p,7.229,7.592);
 const {px0,py0,printW,border}=g;
 const pane=printW-2*border;
 g.loose=true;
 g.ratio=()=>mix(r,16/9,turn);
 g.locate=(j,u,v)=>[
  mix((w-iw)/2+u*iw,px0+border+u*pane,turn)-.104*printW*(v-.5)*arc,
  mix(top+v*ih,py0+border+v*pane*.5625,turn)+(.094*(u-.5)-.046)*printW*arc
 ];
}
let on=false;
window.afterSummer=(p,w,h,t,g,visible)=>{
 if(p<=3.436){
  if(on){
   on=false;book.hidden=true;view.removeAttribute("data-season-late");view.classList.remove("paper-under-menu");
   if(p<=1.516||p>=3.51)for(const s of sheets)s.style.removeProperty("opacity")
  }
  return visible
 }
 book.hidden=false;on=true;
 const y=stage.offsetTop;
 const theme=p<4.415?"sun":p<5.426?"lamplit":p<6.401?"tea":p<7.57?"kraft":p<8.5?"evening":"morning";
 if(view.dataset.seasonLate!==theme)view.dataset.seasonLate=theme;
 view.classList.toggle("paper-under-menu",p>(w<h*.8?6.274:6.235)&&p<6.402);
 const first=ease(p,3.436,3.636);

 book.style.opacity=(first*(1-ease(p,9.235,9.797))).toFixed(4);
 g.page=p;
 const activeSheet=(1-ease(p,3.49,3.604))+ease(p,7.182,7.267);
 for(const el of sheets)el.style.opacity=activeSheet.toFixed(4);
 const next=ease(p,4.16,4.59);
 september(first*(1-ease(p,4.248,4.56)),w,h,y,g,t,ease(p,3.484,3.868),next);
 const serve=ease(p,5.263,5.804),pay=ease(p,6.151,6.534);
 if(p>5.16&&p<6.6)g.tea=window.teaProjection(w,h+2*y,window.teaBounds(w,h,y,g.field),p,g.calm);
 november(ease(p,5.215,5.398)*(1-(g.calm?ease(p,6.247,6.441):ease(p,6.487,6.52))),w,h,y,g,t,serve,pay);
 hours(p,w,h,y,g,t);

 const k=ease(p,6.385,6.824),fold=ease(p,7.151,7.603);
 december(ease(p,6.133,6.19)*(1-ease(p,7.357,7.56)),w,h,y,g,t,k,fold);
 ginkgo(w,h+2*y,p,g.calm,g.field,y);
 if(p>=4&&p<5&&g.airTime==null)g.airTime=4;
 if(p>7&&p<7.59)toPrint(p,w,h,g);
 if(p<3.62)g.tail=ease(p,3.436,3.551);
 if(show(sky,ease(p,7.254,7.856)*(1-ease(p,9.256,9.645)))){
  const blue=ease(p,8.255,8.831);
  sky.style.setProperty("--blue",blue.toFixed(4));
  route.style.strokeDashoffset=1-ease(p,8.127,9.11);
  sparkle.forEach((el,i)=>{
   const ph=(seed(i+55)+t*.023+blue*.26)%1;
   el.style.left=px((i%2===0?1-seed(i+86)*.26:seed(i+81)*.26)*w);
   el.style.top=px((1-ph)*(h+2*y));el.style.opacity=(.25+.55*seed(i+74))*sin(ph*PI)
  })
 }
 ground.style.opacity=(ease(p,5.05,5.235)*(1-ease(p,6.39,6.616))).toFixed(4);
 return activeSheet>.0001
};
})();
;
// letter.js
// The four measured corners on the painted desk become the four corners of
// the paper model. Intro and exit share the same view of the window.
(()=>{
"use strict";
const {min,max,PI,sin,cos}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const ramp=(x,a,b)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const px=n=>n.toFixed(3)+"px";
const get=id=>document.getElementById(id);
const stage=get("stage"),viewport=get("viewport"),title=get("opening");
const windowView=document.createElement("div");
windowView.id="correspondence";windowView.hidden=true;
windowView.innerHTML='<div class="sunset"><img draggable="false" alt="写给未来的一封信。"><canvas aria-hidden="true"></canvas></div>';
viewport.insertBefore(windowView,stage);
const scene=windowView.firstChild,art=scene.firstChild,light=scene.lastChild;
art.src=window.albumArt[7];
light.width=1168;light.height=658;
const ctx=light.getContext("2d");
const refW=1672,refH=941;
const corners=[[537,783.3],[838.7,769.3],[889.1,864.7],[541,883.3]];
const seed=i=>{let z=(i^1433)*4973;z=Math.imul(z^(z>>>15),2246822519);return ((z^(z>>>13))>>>0)/4294967296};
// Paper edge and screen-printed ink share the same irregular contour.
// Generate both once. The dot field extends past the illustration on every side.
const tone=document.createElement("canvas");
tone.className="tone";tone.setAttribute("aria-hidden","true");windowView.insertBefore(tone,scene);
function edgeMap(){
 const tile=document.createElement("canvas"),w=1300,h=732;
 tile.width=w;tile.height=h;
 const c=tile.getContext("2d"),data=c.createImageData(w,h);
 const lattice=Float32Array.from({length:65536},(_,i)=>seed(i)-.5);
 const v=(x,y)=>lattice[(x&255)+((y&255)<<8)];
 function noise(x,y){
  const a=Math.floor(x),b=Math.floor(y),t=ramp(x-a,0,1);
  return mix(mix(v(a,b),v(a+1,b),t),mix(v(a,b+1),v(a+1,b+1),t),ramp(y-b,0,1))
 }
 function distance(x,y){
  const u=x/w,v=y/h;
  const base=min(x-72-30*sin(y*.018),w-x-46,y-55-12*cos(x*.012),h-y-49+24*ramp(u,.19,.31)*(1-ramp(u,.54,.65)));
  if(base>72||base< -119)return base;
  const f=noise(x/95,y/79)*60+noise(x/32,y/29)*28+noise(x/10,y/11)*11+noise(x/4,y/4)*5;
  return base+f*(v>.76&&u>.28&&u<.56?.23:.94)
 }
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const d=distance(i,j);
  data.data[(i+j*w)*4+3]=255*ramp(d+seed(i+j*w)*3,-5,3)*ramp(min(i,j,w-i,h-j),0,13);
 }
 c.putImageData(data,0,0);
 const pad=78;
 tone.width=(w+2*pad)*2;tone.height=(h+2*pad)*2;
 const ink=tone.getContext("2d");ink.scale(2,2);ink.translate(pad,pad);
 // Small staggered navy dots thin out into the margin like the old opening.
 for(let k=-18;k<180;k++)for(let i=-12;i<165;i++){
  const x=i*8.9+(k&1)*4.45,y=k*4.45,d=distance(x,y);
  if(d>25||d< -114)continue;
  const edge=ramp(min(x+pad,y+pad,w+pad-x,h+pad-y),5,54);
  const a=ramp(d,-109,-9)*edge;
  if(a<.008)continue;
  ink.globalAlpha=.23+.74*a;
  ink.fillStyle="#102544";
  ink.beginPath();ink.arc(x,y,.86+1.66*a,0,PI*2);ink.fill()
 }
 tone.style.width=px(refW*(1+2*pad/w));tone.style.height=px(refH*(1+2*pad/h));
 tone.style.left=tone.style.top="0px";
 tone.dataset.shift=" translate("+px(-refW*pad/w)+","+px(-refH*pad/h)+")";
 return 'url("'+tile.toDataURL()+'")'
}
scene.style.maskImage=edgeMap();
function atmosphere(t,glint){
 const c=ctx;
 c.setTransform(light.width/refW,0,0,light.height/refH,0,0);
 c.clearRect(0,0,refW,refH);
 c.globalCompositeOperation="lighter";
 // Fine drips only on the side panes, not on the silhouette or the river.
 for(let i=0;i<40;i++){
  const q=(seed(i+18)+t*(.048+seed(i)*.095))%1;
  const x=i%2?117+151*seed(i+80):1380+87*seed(i+88);
  const y=q*(i%2?402:214);
  c.globalAlpha=(.18+.59*seed(i+78))*sin(PI*q);
  c.beginPath();c.moveTo(x,y-12);c.lineTo(x-.27,y);c.strokeStyle="#b5d9f9";c.lineWidth=.8;c.stroke();
  c.beginPath();c.ellipse(x,y,1.25,2.2,0,0,PI*2);c.fillStyle="#fff7db";c.fill();
 }
 for(let i=0;i<88;i++){
  const q=seed(i+172),x=765+(q-.5)*(85+seed(71+i)*125)+6*sin(t*.8+i),y=535+seed(2*i)*42;
  c.globalAlpha=.92*Math.pow(max(0,sin(i+t*(1.5+.9*q))),4);
  c.fillStyle="#ffe68f";c.fillRect(x,y,2+8*q,1.55)
 }
 // Splashes of sun on the river, rising steam, drifting flecks of dust.
 c.lineCap="round";
 for(let i=0;i<6;i++){
  c.beginPath();
  for(let j=0;j<=24;j++){
   const x=319+sin(i)*14+sin(j*.26-t*1.27+i*.8)*(3+j*.44)+j*.64;
   c.lineTo(x,710-4*j);
  }
  c.lineWidth=4+i*1.66;c.globalAlpha=.036+.021*cos(t+i);
  const plume=c.createLinearGradient(0,710,0,611);plume.addColorStop(0,"#fff5d8");plume.addColorStop(1,"#ffe6bb00");c.strokeStyle=plume;c.stroke();
 }
 for(let i=0;i<34;i++){
  const f=(seed(i+384)+t*(.029+seed(i+96)*.038))%1;
  const x=181+seed(55+i)*995+f*100,y=859-f*590+27*cos(i+t*.58);
  c.globalAlpha=sin(f*PI)*(.39+.29*cos(t+i));
  c.beginPath();c.arc(x,y,.54+seed(i+113)*2.1,0,2*PI);c.fillStyle="#fff1c4";c.fill()
 }
 function shine(x,y,r,a){
  const brush=c.createRadialGradient(x,y,0,x,y,r);
  brush.addColorStop(0,"#fff6b6");brush.addColorStop(.29,"#ffac4e73");brush.addColorStop(1,"#ff994600");
  c.fillStyle=brush;c.globalAlpha=a;c.fillRect(x-r,y-r,2*r,2*r)
 }
 shine(627,396,228,.19+.07*sin(t*.9));
 shine(706,819,81,.035+.025*cos(2.12*t)+glint*.16);
 c.globalAlpha=1
}

// Use the desk painting as the UV map for the moving paper. The seal is part
// of the painted flap, so even its uneven rim travels with the fold.
const EW=760,EH=384;
function panel(id){
 const el=document.createElement("div");el.className="post-piece";el.id=id;
 el.setAttribute("aria-hidden","true");el.hidden=true;
 stage.append(el);return el
}
const pouch=panel("pouch"),pocket=panel("pocket"),closure=panel("closure");
function surface(parent){
 const canvas=document.createElement("canvas");canvas.width=EW;canvas.height=EH;
 parent?.append(canvas);return canvas.getContext("2d")
}
const front=surface(closure),inside=surface(closure),bag=surface(pocket);
const fold="M0 0H760Q751 32 732 44L403 221Q389 229 373 222L34 47Q14 37 0 0Z";
const lid=new Path2D(fold);
const stamp=new Path2D("M323 210C324 195 334 192 338 175Q345 150 374 138Q402 133 423 147Q452 169 447 207Q447 228 428 245Q417 265 401 265Q366 278 338 251Q319 235 323 210Z");
const mouth=new Path2D("M0 0Q13 26 35 36L366 207Q388 218 407 207L729 33Q750 20 760 0V384H0Z");

// Read the small area of the existing illustration once, at image load.
// Only the three cached surfaces and their shadows move while scrolling.
function bindPaper(){
 const tex=document.createElement("canvas");
 const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
 const ox=Math.floor(min(...xs))-3,oy=Math.floor(min(...ys))-3;
 tex.width=Math.ceil(max(...xs))-ox+3;tex.height=Math.ceil(max(...ys))-oy+3;
 const c=tex.getContext("2d");
 c.drawImage(art,-ox,-oy,refW,refH);
 const pixels=c.getImageData(0,0,tex.width,tex.height).data;
 const painted=surface(),lining=surface();
 const paint=painted.createImageData(EW,EH),paper=lining.createImageData(EW,EH);
 // Cubic reconstruction keeps the tiny leaf impression legible in close-up.
 const m=paperMatrix(corners);
 function cubic(l,a,b,r,t){
  const k=.72,d=b-a;
  return a+t*(k*(b-l)+t*(3*d-k*(2*(b-l)+r-a)+t*(k*(b-l+r-a)-2*d)))
 }
 function scan(i,t){
  return cubic(pixels[i-4],pixels[i],pixels[i+4],pixels[i+8],t)
 }
 for(let y=0;y<EH;y++)for(let x=0;x<EW;x++){
  const u=x+.5,v=y+.5,inv=1/(m[3]*u+m[7]*v+1);
  const sx=(m[0]*u+m[4]*v+m[12])*inv-ox-.5,sy=(m[1]*u+m[5]*v+m[13])*inv-oy-.5;
  const i=Math.floor(sx),j=Math.floor(sy),a=sx-i,b=sy-j;
  const k=(i+j*tex.width)*4,row=4*tex.width,n=4*(x+y*EW);
  // Where the flap hides the paper, continue its warm fibres under the wax.
  const seam=min(28+.516*x,436-.536*x);
  const wax=Math.hypot(x-385+.16*(y-205),y-216);
  const grain=(seed(n)-.5)*14+(seed((x>>2)+EW*(y>>1))-.5)*6;
  const visible=ramp(y-seam,22,34)*ramp(wax,86,102);
  // Continue each lower diagonal to the lip when the lid flips up.
  const edge=y-max(360-.55*x,.535*x-48);
  const crease=32*ramp(edge,-3,1)*(1-ramp(edge,1,5))-23*ramp(edge,-14,-6)*(1-ramp(edge,-5,0));
  const warm=grain+(1-x/EW)*22-y*.05+crease;
  for(let ch=0;ch<3;ch++){
   const p=k+ch;
   const color=cubic(scan(p-row,a),scan(p,a),scan(p+row,a),scan(p+2*row,a),b);
   paint.data[n+ch]=color+grain*.66;
   paper.data[n+ch]=mix((ch===0?245:ch===1?198:152)+warm,color+grain*.66,visible)
  }
  paint.data[n+3]=paper.data[n+3]=255
 }
 painted.putImageData(paint,0,0);lining.putImageData(paper,0,0);
 bag.save();bag.clip(mouth);bag.drawImage(lining.canvas,0,0);
 bag.strokeStyle="#fff1c3";bag.lineWidth=2;bag.stroke(mouth);bag.restore();
 const face=new Path2D(lid);face.addPath(stamp);
 front.save();front.clip(face);front.drawImage(painted.canvas,0,0);front.restore();
 inside.save();inside.clip(lid);inside.drawImage(lining.canvas,0,0);
 const shade=inside.createLinearGradient(0,0,0,220);
 shade.addColorStop(0,"#7b361d8a");shade.addColorStop(.085,"#aa613632");
 shade.addColorStop(.63,"#fff3cd55");shade.addColorStop(1,"#d2916144");
 inside.fillStyle=shade;inside.fillRect(0,0,EW,EH);
 inside.lineWidth=24;inside.strokeStyle="#b677452a";inside.stroke(lid);
 inside.lineWidth=3;inside.strokeStyle="#ffebbbbd";inside.stroke(lid);inside.restore()
}
art.addEventListener("load",bindPaper,{once:true});
// Unit-square homography. CSS matrices are column-major, with division by w.
function paperMatrix([[x,y],[b,e],[c,f],[d,i]]){
 const bx=b-c,by=e-f,dx=d-c,dy=i-f;
 const ux=x-b+c-d,uy=y-e+f-i,det=bx*dy-dx*by;
 const q=(ux*dy-dx*uy)/det,r=(bx*uy-ux*by)/det;
 return [(b-x+q*b)/EW,(e-y+q*e)/EW,0,q/EW,
  (d-x+r*d)/EH,(i-y+r*i)/EH,0,r/EH,
  0,0,1,0,x,y,0,1]
}
function paperPose(x,y,scale,w,h,p,sw,sh,cx,cy){
 const lift=ramp(p,.177,.378),open=ramp(p,.336,.497);
 const pull=ramp(p,.454,.677),fly=ramp(p,.535,.744);
 const stretch=ramp(p,.45,.585);
 const size=min(sw*.89,h*.85,w*.86);
 const a=size/EW,b=a*EH;
 const ox=w*.5,oy=h*.50+.148*b+.112*b*stretch;
 const drop=(h*.59+b*.92)*pull;
 // A slight counterclockwise turn as the letter leaves the desk.
 const phi=-.116*sin(PI*lift)+.059*pull;
 const m=paperMatrix(corners.map(([u,v],j)=>{
  const dx=(j===0||j===3?-.5:.5)*size,dy=(j<2?-.5:.5)*b;
  return [mix(x+scale*u,ox+dx*cos(phi)-dy*sin(phi),lift),
   mix(y+scale*v,oy+dy*cos(phi)+dx*sin(phi)+drop,lift)-.036*h*sin(PI*lift)]
 }));
 const transform="matrix3d("+m.join(",")+")";
 const opacity=ramp(p,.13,.171)*(1-ramp(p,.527,.641));
 for(const el of [pouch,pocket,closure]){
  el.hidden=opacity<=.001;
  if(!el.hidden){
   el.style.transform=transform;
   // Stagger the hidden layers so the lining never washes out the printed wax.
   el.style.opacity=opacity*(el===closure?1:el===pocket?ramp(p,.171,.195):ramp(p,.195,.225))
  }
 }
 if(!closure.hidden){
  const angle=open*176,back=angle>=90,arch=sin(angle*PI/180);
  const flap=(back?inside:front).canvas;
  front.canvas.hidden=back;inside.canvas.hidden=!back;
  closure.style.zIndex=back?1:4;
  pouch.style.setProperty("--lift",lift);
  flap.style.transform="perspective(1200px) rotateX("+angle+"deg)";
  flap.style.filter="brightness("+(1+arch*.12)+") drop-shadow(0 "+(back?1:5+arch*17)+"px "+(back?1:3+arch*11)+"px #59260866)"
 }
 // The June page is always a single DOM image. Pull it clear of the pocket
 // before it meets the text. At rest it has no filters or transforms.
 const size0=size*.934;
 const sheetY=oy-b*.5+.055*b+size0*sh/sw*.5;
 const currentX=mix(ox,cx,fly),currentY=mix(sheetY,cy,ramp(p,.444,.709));
 return {opacity:ramp(p,.339,.372),
  transform:p>=.744?"none":"translate("+px(currentX-cx)+","+px(currentY-cy)+") scale("+mix(size0/sw,1,fly)+")"}
}

window.letterBounds=(w,h,gutter)=>{
 const H=innerHeight,portrait=matchMedia("(max-aspect-ratio:1.19)").matches;
 const width=portrait?min(w*1.515,(h-title.offsetHeight-h*.09)*1.71):min(H*1.65,w*.614);
 const height=width*refH/refW;
 const margin=(portrait?h-title.offsetHeight-.048*h:H)-height;
 const left=portrait?mix((w-width)*.5,w*.5-width*.611,ramp(width/w,1,1.46)):w*.67-width*.5;
 const top=portrait?gutter+margin*.485:margin*.5;
 return {H,portrait,width,height,left,top}
};
const flat={opacity:1,transform:"none"};
let visible=false;
window.letterScene=(p,w,h,gutter,g,t,sw,sh,cx,cy)=>{
 if(p>=.744){
  if(visible){windowView.hidden=pouch.hidden=pocket.hidden=closure.hidden=true;visible=false}
  return flat
 }
 visible=true;
 const {H,portrait,width,height,left,top}=window.letterBounds(w,h,gutter);
 const enter=g.calm?0:(window.prologue?.push??0);
 const walk=g.calm?0:ramp(p,.015,.307);
 const fade=g.calm?ramp(p,.12,.454):ramp(p,.176,.338);
 const drift=g.calm?0:1-walk;
 const startScale=width/refW;
 // The travelling camera first follows the paper aeroplane, then the desk.
 const wideScale=max(w/(refW*.75),H/(refH*.704));
 const sc=mix(startScale,wideScale,enter);
 const X=mix(left,w*.5-sc*730,enter)+drift*(g.px-.5)*width*.012;
 const Y=mix(top,H*.5-sc*365,enter)+drift*(g.py-.5)*height*.014;
 const scale=sc*(1+walk*(portrait?.82:1.18));
 const x=mix(X+sc*706,w*.5,walk)-scale*706,y=mix(Y+sc*825,H*.559,walk)-scale*825;
 windowView.hidden=fade===1;
 if(!windowView.hidden){
  windowView.style.opacity=1-fade;
  scene.style.transform="translate3d("+px(x)+","+px(y)+",0) scale("+scale+")";
  tone.style.transform=scene.style.transform+tone.dataset.shift;
  tone.style.opacity=(1-ramp(enter,.18,.76))*(1-ramp(walk,.18,.76));
  scene.style.setProperty("--sun",ramp(p,.176,.263));
  windowView.style.setProperty("--halo",ramp(p,.034,.096));
  atmosphere(t,sin(walk*PI))
 }
 if(g.calm){
  pouch.hidden=pocket.hidden=closure.hidden=true;
  return {opacity:ramp(p,.168,.46),transform:"none"}
 }
 return paperPose(x,y-gutter,scale,w,h,p,sw,sh,cx,cy)
}
})();
;
// june.js
// Slide the original June screen out of the letter, then follow its pink aeroplane.
(()=>{
"use strict";
const {min,max,sin,PI,hypot,round}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const ramp=(x,a,b)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const px=n=>n.toFixed(2)+"px";
const get=id=>document.getElementById(id);
const stage=get("stage"),viewport=get("viewport"),caption=get("intertitle");
function add(tag,id,parent){
 const el=document.createElement(tag);el.id=id;el.setAttribute("aria-hidden","true");
 parent.appendChild(el);return el
}
const paper=add("div","june-paper",viewport);viewport.insertBefore(paper,stage);
const guides=add("canvas","june-guides",paper);
const print=add("div","june-print",stage);
const capture=new Image();capture.src=window.albumArt[8];capture.draggable=false;capture.alt="";print.appendChild(capture);
const flight=add("canvas","post-flight",viewport);
for(const el of [paper,print,flight])el.hidden=true;
function prepare(cv,w,h){
 const d=min(devicePixelRatio||1,2,Math.sqrt(3200000/(w*h)));
 if(cv.width!==round(w*d)||cv.height!==round(h*d)){cv.width=round(w*d);cv.height=round(h*d)}
 const c=cv.getContext("2d");c.setTransform(cv.width/w,0,0,cv.height/h,0,0);
 c.clearRect(0,0,w,h);return c
}
function corners(c,w,h,x,y,sw,sh,focus,field){
 c.save();c.translate(x,y);
 const size=min(w,h),available=(w-sw)*.5;
 const pad=min(size*.016,available*.51,max(3,(field-sh)*.46));
 const len=min(23,max(9,size*.024));
 for(const sx of [-1,1])for(const sy of [-1,1]){
  c.save();c.scale(sx,sy);c.translate(sw*.5+pad+(1-focus)*size*.09,sh*.5+pad+(1-focus)*size*.045);
  c.strokeStyle="#27558d";c.lineWidth=1.55;c.beginPath();
  c.moveTo(-len,0);c.lineTo(0,0);c.lineTo(0,-len);c.stroke();c.restore();
 }
 c.restore()
}
// The tiny pink aeroplane already printed in the lower right of the app takes flight.
// Its last pose uses the SVG's local axes, even on the narrower mobile postcard.
const face=new Path2D("M0 7L69 -4L29 38L22 18Z");
const fold=new Path2D("M22 18L69 -4L29 25L18 32Z");
function plane(p,w,h,x0,y0,sw,g){
 const m=g.mailAnchor?.getScreenCTM();
 const endX=m?m.e+31*m.a+15*m.c:w*.171;
 const endY=m?m.f+31*m.b+15*m.d:h*.654;
 const mobile=w<h*1.19;
 const r=min(w,h);
 const at=ramp(p,1.159,1.818);
 const faded=ramp(p,1.155,1.193)*(1-ramp(p,1.799,1.833));
 flight.hidden=faded<=0||g.calm;
 if(flight.hidden)return;
 const c=prepare(flight,w,h);
 const reach=min(w*.924,x0+r*.148),high=mobile?.205:.17;
 const key=[
  [0,x0,y0,.35*r,-.29*r],
  [.23,reach,h*(high+.053),-.58*r,-.98*r],
  [.44,w*.50,h*high,-1.68*w,.202*h],
  [.66,w*(mobile?.123:.133),h*(mobile?.371:.526),-.24*w,.91*h],
  [.84,w*(mobile?.096:.073),h*(mobile?.442:.704),.23*r,.02*r],
  [1,endX,endY,r*.7,-r*.55]
 ];
 function point(v){
  const i=max(1,key.findIndex(a=>a[0]>=v)),a=key[i-1],b=key[i];
  const d=b[0]-a[0],u=(v-a[0])/d;
  const coord=k=>mix(a[k],b[k],u*u*(3-2*u))+u*(1-u)*d*((1-u)*a[k+2]-u*b[k+2]);
  return [coord(1),coord(2)]
 }
 const [x,y]=point(at);
 const before=point(max(0,at-.003)),after=point(min(1,at+.003));
 const direction=Math.atan2(after[1]-before[1],after[0]-before[0]);
 const land=ramp(at,.819,1),size=m?hypot(m.a,m.b):.6;
 const scale=mix(mix(sw*.015/69,r*.173/69,sin(PI/2*ramp(at,.0,.272))),size,land);
 const bank=.45*sin(PI*at)*sin(9.4*at);
 const turn=mix(direction+.464,-PI/10,land);
 c.save();
 c.globalAlpha=faded*(1-land*.88);
 c.setLineDash([4.3,7]);c.strokeStyle="#4f839bb0";c.lineWidth=1.4;
 c.beginPath();for(let i=0;i<=86;i++){
  const here=point(mix(max(0,at-.28),at,i/86));
  if(i===0)c.moveTo(...here);else c.lineTo(...here);
 }
 c.stroke();c.restore();
 c.save();c.globalAlpha=faded;
 c.translate(x,y);c.rotate(turn);c.scale(scale,scale*(1-bank));
 c.translate(-31,-15);
 const cool=ramp(at,.259,.567);
 const ink=(a,b)=>"rgb("+a.map((v,i)=>round(mix(v,b[i],cool))).join(",")+")";
 c.lineWidth=1.8;c.lineJoin="round";c.strokeStyle=ink([188,94,122],[56,113,108]);
 c.shadowColor="#23476537";c.shadowBlur=14*scale;c.shadowOffsetY=8*scale;
 c.fillStyle=ink([255,236,241],[255,253,243]);c.fill(face);c.shadowColor="transparent";c.stroke(face);
 c.fillStyle=ink([255,148,175],[196,230,217]);c.fill(fold);c.stroke(fold);
 c.restore()
}
let active=false;
window.juneFrame=(p,w,h,t,g,visible)=>{
 if(p>=1.85){
  if(active){
   active=false;paper.hidden=print.hidden=flight.hidden=true;
   window.letterScene(p);
   delete viewport.dataset.focus;
  }
  return visible
 }
 active=true;
 const gutter=stage.offsetTop,H=h+gutter*2;
 const cover=p<.744,subject=ramp(p,g.calm?.101:.171,.32),land=ramp(p,.638,.787);
 const clear=ramp(p,1.175,1.443),exit=ramp(p,1.257,1.595);
 const sw=round(min(w*.938,(g.field-min(23,h*.033))*1920/911));
 const sh=round(sw*911/1920);
 const left=round((w-sw)*.5),top=round((g.field-sh)*.50);
 const cx=left+sw*.5,cy=top+sh*.5;
 viewport.dataset.focus=cover?"cover":"still";
 const sheet=window.letterScene(p,w,h,gutter,g,t,sw,sh,cx,cy);
 paper.hidden=subject===0||exit>=1;print.hidden=sheet.opacity===0||clear>=1;
 if(!paper.hidden){
  paper.style.opacity=subject*(1-exit);
  guides.style.opacity=land*(1-clear);
  if(land>0&&clear<1)corners(prepare(guides,w,H),w,H,cx,cy+gutter,sw,sh,land,g.field)
 }
 if(!print.hidden){
  const k=101-116*clear,soft=4+11*sin(PI*clear);
  Object.assign(print.style,{left:px(left),top:px(top),width:px(sw),height:px(sh),
   transform:sheet.transform,opacity:sheet.opacity*(1-ramp(clear,g.calm?.05:.72,1)),
   maskImage:clear>0&&!g.calm?"linear-gradient(118deg,black "+k+"%,transparent "+(k+soft)+"%)":"none"});
 }
 if(p>1.15){
  const day=ramp(p,1.358,1.457)*(1-ramp(p,1.524,1.601));
  caption.style.opacity=day;caption.style.visibility=day>0?"visible":"hidden";
  caption.style.transform=g.calm?"none":"translateY("+px((1-day)*h*.037)+")";
  plane(p,w,H,left+sw*1876/1920,gutter+top+sh*885/911,sw,g)
 }else flight.hidden=true;
 return false
};
})();
;
// prelude.js
(()=>{
"use strict";
const $=s=>document.querySelector(s);
const root=$("#prelude"),veil=$(".veil"),screen=$("#viewport"),title=$("#opening h1");
const hint=root.querySelector(".scroll-hint");
const water=window.makeRain(root.querySelector(":scope>canvas")),motion=matchMedia("(prefers-reduced-motion: reduce)");
const {min,max}=Math;
const ease=(x,a,b)=>{const k=max(0,min(1,(x-a)/(b-a)));return k*k*(3-2*k)};
const mix=(a,b,k)=>a+(b-a)*k;
const lines=[...root.querySelectorAll("p")].map(el=>{
 const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),nodes=[];
 while(walker.nextNode())nodes.push(walker.currentNode);
 for(const node of nodes)node.replaceWith(...[...node.data].map(ch=>{
  const s=document.createElement("span");s.textContent=ch;return s
 }));
 return [el,[...el.querySelectorAll("span")]]
});
const words=[...title.children].map((item,i)=>{
 const clone=item.cloneNode(true);clone.className="word"+(i===1?" blue":"");
 root.append(clone);clone.style.opacity=0;return {item,clone}
});
const stencil=document.createElement("canvas"),paper=stencil.getContext("2d");
stencil.setAttribute("aria-hidden","true");veil.append(stencil);
const cover=$("#opening"),header=$("#viewport header"),badge=$("#mascot");
const duration=19.6,themeTime=13.92;
function reset(){
 window.prologue.push=0;cover.style.removeProperty("--appearing");
 header.style.opacity="";badge.style.removeProperty("--appearing")
}
// The white paper opens directly onto the moving river view.
function throughPast(w,h,x,mid,em,light){
 const d=min(2,max(1,devicePixelRatio),Math.sqrt(3500000/(w*h)));
 if(stencil.width!==Math.round(w*d)||stencil.height!==Math.round(h*d)){
  stencil.width=Math.round(w*d);stencil.height=Math.round(h*d)
 }
 paper.setTransform(stencil.width/w,0,0,stencil.height/h,0,0);
 paper.fillStyle="white";paper.fillRect(0,0,w,h);
 paper.save();
 paper.translate(x,mid);paper.scale(em/256,em/256);
 paper.font='820 256px "text",serif';
 const m=paper.measureText("过"),baseline=(m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)*.5;
 paper.globalCompositeOperation="destination-out";
 paper.fillText("过",0,baseline);paper.fillText("去",259.84,baseline);
 paper.restore();
 veil.style.backgroundColor="rgba(25,25,26,"+(1-light)+")"
}
function render(progress){
 const w=innerWidth,h=innerHeight,still=motion.matches;
 const seconds=duration*progress;
 const t=seconds-3;
 water(w,h,still?0:seconds,still?1-ease(seconds,1.2,3.8):1-ease(seconds,12.68,14.4));
 const cues=[[1.12,.096,4.32,5.21],[4.55,.055,8.50,9.33],[8.93,.125,10.93,11.67]];
 lines.forEach(([el,chars],i)=>{
  const [a,dt,b,end]=cues[i];
  el.style.opacity=ease(t,a,a+.47)*(1-ease(t,b,end));
  chars.forEach((s,j)=>{
   const u=still?1:ease(t,a+j*dt+(i===1&&j>=13?.22:0),a+j*dt+1.02+(i===1&&j>=13?.22:0));
   s.style.opacity=u;
   s.style.transform=still?"none":"translateY("+(.38*(1-u)-.17*ease(t,b,end))+"em)";
   s.style.filter=u===1||!u?"none":"blur("+(6*(1-u))+"px)"
  })
 });
 const sz=min(w*.107,h*.127),s=seconds;
 const lock=still?0:ease(s,14.32,15.88);
 const zoom=still?0:ease(s,15.68,18.25);
 const entry=still?0:ease(s,14.32,15.44);
 const reveal=ease(s,15.18,16.68);
 const open=still?ease(s,15.36,17.68):ease(s,17.17,17.94);
 const returnToCover=still?1:ease(s,16.98,19.56);
 const peak=min(w*.376,h*.60);
 const em=mix(sz,peak,lock)*Math.pow(w*6.4/peak,zoom);
 const focus=mix(1.065,1.523,ease(s,15.84,17.46));
 const x=mix(w*.5-sz*4,w*.5-focus*em,lock);
 const mid=mix(h*.498,h*.5,lock)+em*.16*ease(s,16.14,17.64);
 words[0].clone.lastElementChild.style.opacity=still?1:1-ease(s,14.08,14.32);
 const mask=!still&&s>=14.32&&open<1;
 stencil.hidden=!mask;
 if(mask)throughPast(w,h,x,mid,em,reveal);
 else veil.style.backgroundColor="white";
 veil.style.opacity=1-open;
 veil.style.filter=mask&&open>0?"blur("+(open*min(w,h)*.048)+"px)":"none";
 words.forEach(({clone},i)=>{
  const u=ease(t,9.28+i*.33,10.14+i*.33);
  const size=i?sz:em;
  const X=i?x+em*2.78*i:x;
  if(i&&s>=15.28&&!still){clone.style.opacity=0;return}
  clone.style.transform="translate("+X+"px,"+(mid-size*.565+(still?0:(1-u)*size*.32))+"px) scale("+size/80+")";
  clone.style.opacity=u*(1-(still?open:i?ease(s,14.35,15.28):mask||open?1:0));
  const blur=still?0:9*(1-u)+(i?9*entry:0);
  clone.style.filter=blur<.01||!u?"none":"blur("+blur+"px)"
 });
 window.prologue.push=1-returnToCover;
 const text=still?1:ease(s,18.49,19.52);
 cover.style.setProperty("--appearing",text);
 badge.style.setProperty("--appearing",still?1:ease(s,18.92,19.49));
 header.style.opacity=text;
 const canScroll=s>=themeTime-.001;
 hint.hidden=!canScroll;
 hint.style.opacity=canScroll?1-ease(s,14.41,15.57):0
}
window.prologue={push:0,theme:themeTime/duration-1,autoSeconds:themeTime,
 stops:[themeTime,15.99,17.55,duration].map(t=>t/duration-1),show(p){
 const done=p>=1;
 if(root.hidden!==done){
  root.hidden=done;screen.inert=!done;
  if(done)reset()
 }
 if(!done)render(max(0,p))
}};
screen.inert=true;
document.fonts.ready.then(()=>{if(!root.hidden)render((window.issue?.cursor??-1)+1)});
})();
;
// answer.js
// No answer leaves the page. Only the completion signal goes to the post.
(()=>{
"use strict";
const get=id=>document.getElementById(id);
const embedded=window.parent!==window && location.protocol!=="file:";
window.signalOpening=type=>{
 if(embedded)parent.postMessage("december:"+type,location.origin)
};
const years=get("years"),form=get("writing"),question=get("question"),reply=get("reply"),answer=get("answer");
const prompt=question.textContent;
const view=get("viewport");
function read(){
 const article=get("feature-article");
 if(embedded){window.signalOpening("article");return}
 if(!article){location.replace("/posts/monthly-2026-12/#post-container");return}
 get("track").hidden=true;
 document.documentElement.classList.add("reading-issue");
 for(const img of article.querySelectorAll("img[data-slot]"))img.src=window.albumArt[Number(img.dataset.slot)];
 article.hidden=false;window.scrollTo({top:0,behavior:"instant"});
 article.focus({preventScroll:true});
 const hide=()=>{view.hidden=true;view.inert=true};
 if(matchMedia("(prefers-reduced-motion:reduce)").matches||!view.animate){hide();return}
 view.animate([{opacity:1},{opacity:0}],{duration:690,easing:"ease-in-out",fill:"forwards"}).finished.then(hide,hide)
}
window.bindAnswer=complete=>{
 let sent=false;
 // Some keyboards resize the iframe, others only shrink the visible page.
 // Measure the unshifted form so repeated resizes don't compound the offset.
 const keyboard=embedded?parent.visualViewport:window.visualViewport;
 const stage=get("stage"),lastword=get("lastword"),strip=get("contact");
 function keepVisible(){
  if(form.inert)return;
  const bottom=lastword.offsetTop+lastword.offsetHeight+10;
  const visible=keyboard?.scale===1?keyboard.height-stage.offsetTop:stage.clientHeight;
  const limit=Math.min(stage.clientHeight,visible);
  strip.classList.toggle("crowded",bottom>strip.offsetTop);
  view.style.setProperty("--keyboard-y",Math.min(0,limit-bottom)+"px")
 }
 const sizes=new ResizeObserver(keepVisible);
 sizes.observe(stage);sizes.observe(lastword);
 keyboard?.addEventListener("resize",keepVisible);
 window.addEventListener("pagehide",()=>{sizes.disconnect();keyboard?.removeEventListener("resize",keepVisible)},{once:true});
 years.addEventListener("input",()=>{
  if(sent)return;
  question.textContent=prompt;
  years.removeAttribute("aria-invalid");
  years.style.fontSize=years.value.length>4?Math.max(.46,3.35/years.value.length)+"em":"";
 });
 form.addEventListener("submit",e=>{
  e.preventDefault();
  if(sent||form.inert)return;
  const value=years.value.normalize("NFKC").trim().replace("。",".").replace(",",".");
  if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)){
   years.setAttribute("aria-invalid","true");
   question.textContent=value?"填一个不小于 0 的数字吧，小数也可以。":"还没填呢，在上面的空格里写个数字吧。";
   years.focus({preventScroll:true});years.select();return
  }
  sent=true;
  const n=Number(value);
  years.value=value;
  years.blur();years.readOnly=true;
  keyboard?.removeEventListener("resize",keepVisible);
  complete();
  get("hint-row").hidden=true;
  reply.textContent=n<=1?"明年的今天，再见。":"等你再来，故事一定更长了。";
  view.dataset.sent=n<=1?"agree":"tease";
  window.setTimeout(read,2360)
 });
 return {keepVisible,readArticle(){if(!sent){sent=true;complete();read()}}}
}
})();
;
// camera.js
(()=>{
"use strict";
let finished=false;
const one=id=>document.getElementById(id);
const make=(tag,klass,el,html="")=>{const x=document.createElement(tag);x.className=klass;x.innerHTML=html;el.append(x);return x};
const num=i=>String(i+6).padStart(2,"0"),months=["JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
const stories=window.voice;
const copyBox=document.querySelector("#chapter .copy"),copy=copyBox.children;
const passages=window.albumNotes.slice(1).map(note=>[note.date,note.line]);
const accents=["#1747c1","#0a4897","#f35121","#9c5d19","#19355b","#b52757","#ff4a1d","#b1482d","#1f6096"];
const notes=window.albumNotes,stage=one('stage'),chapter=one("chapter"),opening=one('opening'),air=one('air'),contact=one('contact'),paper=one('print'),intertitle=one('intertitle');
const rail=one('progress').querySelector('input'),next=one('next'),previous=one('previous'),menu=one('catalog'),book=one('book'),prevStory=one('prevStory'),nextStory=one('nextStory');
const mascot=one('mascot'),transport=document.querySelector("footer");
mascot.querySelector("img").src=window.albumArt[10];
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b)),mix=(x,y,q)=>x+(y-x)*q;
const ease=(t,a=0,b=1)=>{const q=clamp((t-a)/(b-a));return q*q*(3-2*q)};
const px=n=>Math.round(n*100)/100+'px';
const place=(el,x,y,w,h)=>{el.style.left=px(x);el.style.top=px(y);el.style.width=px(w);el.style.height=px(h)};
const opacity=(el,n)=>{el.style.opacity=clamp(n).toFixed(4);el.style.visibility=n>.001?"visible":"hidden"};
const souvenirs=[1,2,3,5].map(i=>{const shot=make("img","",one("keepsakes"));shot.alt="";shot.draggable=false;return shot});
const route=one('progress'),plane=route.querySelector('.paper-flight');
const marks=["序章",...months.map((_,i)=>num(i)),"最近","未来","寄信"].map((label,i)=>{
 const mark=make("span",i>0&&i<8?"month":"",one("marks"));
 mark.style.left=i*10+"%";
 if(mark.className)mark.textContent=label;
 else mark.innerHTML="<b>"+label+"</b><small>"+({0:"序",8:"今",9:"明",10:"信"})[i]+"</small>";
 return mark
});
const tooltip=make('output','',one('progress'));
let W,H,u,compact,readingZone=0,scrollStep,leadPixels,requested=0,lastFrame=0,ownY=-5;
let position=0,cursor=-1,dest=-1,plan=null,active=0,reading=0,running=false,resizeID=0;
let manualTime=null,loaded=false;
const {theme,autoSeconds}=window.prologue;
let welcoming=true,elapsed=0,lastWelcome=0;
document.documentElement.dataset.welcoming="";
let project,dropTime=-10,mouseX=.52,mouseY=.46,aimX=.52,aimY=.46,activePrint=-1,idleFrame=0,lastPaint=-1,lastEffect=-1;
const mx=Math.max,pi=Math.PI,abs=Math.abs,sin=Math.sin,cos=Math.cos;
const titleOf=k=>k===0?"过去、最近、未来":k===10?"写给 2036 年的我":k>7?stories[k-1].title:num(k-1)+' 月 · '+stories[k-1].title;
// Time is spent in the story, with a faster sweep only between the months.
function spool(v){
 if(v<.5||v>7.5)return v;
 const k=Math.round(v),a=v-k,b=Math.abs(a);
 const z=b<.16?b*.09:.0144+(b-.16)*(.09+3.936*(b-.16));
 return k+Math.sign(a)*(b>.485?mix(z,b,ease(b,.485,.5)):z)
}
function geometry(t){
 const p=spool(position),c=clamp(p-1,0,6),frame=Math.min(5,Math.floor(c)),turn=c-frame;
 const strength=reduce.matches?0:sin(turn*pi)**2;
 const start=ease(p,0,.982),end=ease(p,7,7.585),rip=ease(p,7.001,7.21);
 const pause=clamp(1-ease(abs(position-clamp(Math.round(position),1,7)),.152,.34));
 const field=Math.min(H*.595,Math.max(H*.225,H-readingZone-(compact?8:13)));
 const ar=mix(compact?1.32:1.722,compact?1.56:1.77,pause);
 const atRest=Math.min(field*ar*.943,W*(compact?.944:.762));
 const sw=mix(compact?Math.min(W*.886,H*.89):Math.min(H*1.188,W*.668),atRest,pause);
 const centerY=mix(H*(compact?.434:.448),field*.495,pause);
 const fw=sw*(1+strength*[.135,.204,.042,.21,.096,.18][frame]);
 const fh=fw/ar;
 const time=reduce.matches?0:t;
 const rot=.028*sin(c*1.4+.3)-.044+.023*c/6+.016*sin(time*.74)+.164*strength*sin(c*1.44+2.178);
 const driftX=reduce.matches?0:(mouseX-.5)*sw*.028;
 const driftY=reduce.matches?0:(mouseY-.5)*H*.039+.0035*H*sin(time*1.37);
 const leadW=compact?Math.min(W*1.22,H*1.27):Math.min(W*.727,1.565*H);
 const leadH=compact?Math.min(.678*H,leadW*.81,H-opening.offsetHeight-H*.06):leadW*.591;
 const leadX=compact?.526*W:W*.674;
 const leadY=compact?Math.min(H*.309,(H-opening.offsetHeight-H*.087)*.51):H*.497;
 const finale=ease(position,9.16,9.78);
 const horizon=sin(pi*ease(position,8.17,8.87))**2;
 const calmWidth=Math.min(W*(compact?.875:.67),field*1.64);
 const distantWidth=Math.min(H*.89,W*.885);
 const arrival=ease(position,7.46,7.85);
 const printW=mix(mix(distantWidth,calmWidth,arrival),distantWidth,finale)+horizon*(Math.min(W*1.12,H*1.98)-calmWidth);
 const printH=(.596+.141*(1-arrival+finale))*printW;
 const px0=(W-printW)*.5;
 const dial=mix(mix(.44*H,field*.50,arrival),H*(compact?.414:.388),finale);
 const py0=mix(dial,.50*H,horizon)-printH*.5;
 const border=.027*printW;
 const freq=.116*sin(1.7*c)+.042*cos(.59*t);
 function locate(j,a,b){
  const d=(j-c)+(a-.5),s=d<0?-1:1,m=abs(d);
  const over=mx(0,m-.36),curve=ease(m,.33,1.17);
  const tilt=s*curve*(.78+.35*sin(c*1.64+1.5*s+time*.58))+.093*sin(c*3.6)*m;
  const v=b-.5;
  let local=d*fw+s*curve*fw*.036+v*fh*.09*sin(tilt);
  const flex=(.206*sin(c*1.62+1.15*s+time*.25)-.044)*curve;
  const py=local*rot+v*fh*cos(tilt)+H*(flex+freq*.27*sin(d*2.72))+H*.017*cos(d*6.4+c*1.3);
  const z=fw*(-over*.266-.116*curve)+v*fh*sin(tilt);
  const perspective=1/(1-z/(sw*1.326));
  let x=W*.5+local*perspective+driftX;
  let y=centerY+mix(py,v*fh+(py-v*fh)*.57,pause)*perspective+driftY*(1-.65*pause);
  if(j===0&&start<1){
    const u=a-.5,L=start;
    const lx=leadX+u*leadW+leadW*(.009*v)+driftX;
    const ly=leadY+v*leadH-.041*leadW*u+driftY;
    const spin=sin(start*pi);
    x=mix(lx,x,L)+spin*H*(.09*v+.12*u);
    y=mix(ly,y,L)+spin*H*(.196*u-.116*cos(pi*a));
  }else if(p<1){
    x+=W*.85*(1-start);y+=H*.52*(1-start)
  }
  if(p>7){
   if(j===6){
    x=mix(x,px0+border+a*(printW-2*border),end)-.145*printW*(b-.5)*sin(end*pi);
    y=mix(y,py0+border+b*(printW-2*border)*.5625,end)+(.146*(a-.5)-.034)*printW*sin(end*pi);
   }else{x-=W*.294*rip;y+=(H*1.12*(1.4-a))*ease(p,7,7.521)}
  }
  return [x,y]
 }
 const ratio=j=>j===0?mix(leadW/leadH,ar*1.177,start):j===6?mix(ar*1.177,16/9,end):ar*1.177;
 const age=time-dropTime,water=(reduce.matches||p>7.04)?0:(1-ease(age,.6,1.67))*(1-strength);
 return {lead:{w:leadW,h:leadH,x:leadX+driftX,y:leadY+driftY},tape:p,field,pause,locate,c,strength,frame,turn,start,end,printW,printH,px0,py0,border,ratio,mx:.5+(mouseX-.674)*W/leadW,my:mouseY,calm:reduce.matches,px:mouseX,py:mouseY,water}
}
function measure(){
 if(finished)return;
 W=stage.clientWidth;H=stage.clientHeight;compact=innerWidth/innerHeight<=1.19;u=compact?W:H;
 const distance=clamp(innerHeight*(compact?1.62:2.16),1080,2440);
 // The first scroll pixel is the fully formed theme. The welcome has no scroll range.
 leadPixels=Math.round(-theme*clamp(innerHeight*(compact?2.9:3.99),compact?2100:3100,4440));
 one('track').style.height=px(innerHeight+leadPixels+distance*10);
 scrollStep=(document.documentElement.scrollHeight-innerHeight-leadPixels)/10;
 activePrint=-1;align();draw()
}
function paint(time){
 if(!project)return;
 const t=reduce.matches?0:(manualTime??time);
 const g=geometry(t);
 const summerReel=window.summer.update(position,W,H,t,g);
 const lateReel=window.afterSummer(position,W,H,t,g,summerReel);
 const showReel=window.juneFrame(position,W,H,t,g,lateReel);
 if(showReel)project(W,H,g.tape,t,g.locate,g);
 air.hidden=reduce.matches||(!showReel&&g.airTime==null);
 if(!air.hidden)window.paintAir(air,W,H,g.airTime??g.tape,t,g.locate);
 lastPaint=performance.now();
}
function draw(){
 if(finished)return;
 position=mx(0,cursor);
 window.prologue.show(cursor+1);
 const p=spool(position),entry=ease(p,.023,.269);
 const midx=clamp(Math.round(p)-1,0,8);
 const newActive=p<.5?0:position>=9.94?10:midx+1;
 if(midx!==activePrint){
  activePrint=midx;
  chapter.dataset.month=String(midx+6);
  stage.style.setProperty('--accent',accents[midx]);
  const story=stories[midx];
  chapter.querySelector(".dateline span").textContent=midx<7?notes[midx].date:midx===7?"写在十二月":"写给明天";
  chapter.querySelector(".dateline b").textContent=midx<6?"过去":midx<8?"最近":"未来";
  one("story").hidden=midx>6;
  chapter.querySelector("h2").textContent=story.title;
  copyBox.replaceChildren(...story.lines.map(line=>{
   const paragraph=document.createElement("p");
   paragraph.textContent=line;
   return paragraph;
  }));
  chapter.classList.remove("tight");
  if(chapter.offsetHeight>H*(compact?.637:.515))chapter.classList.add("tight");
  readingZone=chapter.offsetHeight;
 }
 const g=geometry(manualTime??performance.now()*.001);
 const {c,turn,frame,strength,printW,printH,px0,py0}=g;
 if(lastEffect!==frame){
  lastEffect=frame;intertitle.dataset.kind=frame;
  intertitle.firstElementChild.textContent=passages[frame][0];intertitle.lastElementChild.textContent=passages[frame][1];
  intertitle.style.color=["#233fa3","#ff561d","#915b1d","#282627","#1950ac","#e74619"][frame]
 }
 if(newActive!==active||!running){
  active=newActive;
  document.querySelectorAll("#chapters button").forEach((el,i)=>el.setAttribute("aria-current",active===i+1?"step":"false"));
  rail.setAttribute('aria-valuetext',titleOf(active));
  next.classList.toggle("at-end",active===10);
  next.setAttribute("aria-label",active===10?"读正文":active===9?"洗出相片":"下一章");
 }
 opacity(opening,1-entry);opening.inert=entry>.8;
 const homecoming=ease(position,9.31,9.88);
 const badgeLift=ease(position,.008,compact?.29:.342);
 const radius=Math.max(28,Math.min(43,(innerHeight-H)*.341));
 const captionH=printH-g.border-(printW-2*g.border)*.5625;
 const menuX=one('menu').offsetLeft+one('menu').offsetParent.offsetLeft-radius*.76;
 let badgeX=menuX,badgeY=stage.offsetTop*.5,badgeSize=radius;
 if(badgeLift<1){
  const frame=window.letterBounds(W,H,stage.offsetTop);
  const reach=compact?Math.min(W*.165,frame.height*.229):Math.min(frame.width*.126,H*.182);
  const anchorX=Math.min(W-reach*.83,frame.left+frame.width*.85);
  badgeX=mix(anchorX,menuX,badgeLift)+Math.sin(pi*badgeLift)*(compact?-1:1)*W*.029;
  badgeY=mix(frame.top+frame.height*.925,badgeY,badgeLift);
  badgeSize=mix(reach,radius,badgeLift)
 }
 const side=mix(badgeSize,captionH*.62,homecoming);
 const rx=mix(badgeX,px0+g.border+captionH*.5,homecoming);
 const ry=mix(badgeY,stage.offsetTop+py0+printH-captionH*.5,homecoming);
 place(mascot,rx-side/2,ry-side/2,side,side);
 mascot.style.rotate=(10-14*badgeLift-12*homecoming+sin(pi*badgeLift)*14)+'deg';
 mascot.classList.toggle('on-print',homecoming>.5);
 opacity(mascot,loaded?1:0);
 const showPanel=p>.20;
 transport.inert=!showPanel;transport.classList.toggle('present',showPanel);
 opening.style.translate=px(-entry*.224*W)+" "+px(entry*.051*H);
 const dif=position-(midx+1),dist=abs(dif)*(midx===0&&dif<0?.68:1);
 const textOpacity=1-ease(dist,.175,.302);
 opacity(chapter,textOpacity);
 chapter.inert=dist>.22;
 chapter.style.top=px(g.field+(H-g.field-readingZone)*.48);
 const lift=midx===0?(dif>0?0:.036):midx<=6?.038:(dif>0?-.082:.082);
 chapter.style.translate="-50% "+px(lift*(1-textOpacity)*H);
 for(let i=0;i<copy.length;i++){
  const show=1-ease(dist,.151+.012*(2-i),.277+.007*(2-i));
  copy[i].style.opacity=show;
  copy[i].style.translate="0 "+px((dif>0?-1:1)*(1-show)*(18+7*i));
 }
 const pop=ease(turn,.285,.466)*(1-ease(turn,.547,.711));
 opacity(intertitle,frame===1||frame===4||(frame===5&&!reduce.matches)?0:pop);
 intertitle.style.transform='scale('+(.43+.58*pop)+') rotate('+(-11*(1-pop))+'deg)';
 intertitle.style.zIndex=(frame===0||frame===2||frame===4||reduce.matches)?"5":"1";
 if(p>=7){
  place(paper,px0,py0,printW,printH);paper.style.transform='rotate('+(sin(g.end*pi)*7)+'deg) translateY('+px(-sin(g.end*pi)*.04*printW)+')';
  const st=ease(position,9.56,9.96);
  one('writing').style.clipPath='inset(0 '+100*(1-st)+'% 0 0)';
  opacity(one('credit'),ease(position,9.74,9.98));
  for(const [i,img] of souvenirs.entries()){
    const spread=ease(position,7.52+i*.04,7.91+i*.018)*(1-ease(position,8.18,8.46));
    const dir=i<2?-1:1,k=i===0||i===3?1:.61;
    const width=printW*(compact?.52:.585);
    place(img,W*.5-width*.5+dir*k*spread*printW*.823,py0+printH*(i%2?.195:.248),width,width*.602);
    img.style.rotate=(dir*(i%2?8:16)*spread)+"deg";
    opacity(img,spread);
  }
 }
 opacity(one('keepsakes'),ease(position,7.52,7.86)*(1-ease(position,8.18,8.46)));
 const endActive=position>=9.92;
 const entering=endActive&&one("writing").inert;
 one("writing").inert=one("lastword").inert=!endActive;
 if(!endActive&&document.activeElement===one("years"))one("years").blur();
 opacity(one('lastword'),ease(position,9.64,9.95));
 one('lastword').style.top=px(py0+printH+H*(compact?.047:.032));
 if(entering)keepVisible();
 opacity(paper,ease(p,7.251,7.557));opacity(contact,ease(position,9.72,9.975));
 contact.style.transform='translateY('+px(H*.058*(1-ease(position,9.72,9.98)))+')';
 const nearest=Math.round(position);
 if(!marks[nearest].classList.contains("current")){
  route.querySelector(".current")?.classList.remove("current");
  marks[nearest].classList.add("current")
 }
 route.style.setProperty('--pct',(position*10)+'%');
 plane.style.setProperty('--tail',String(.9*ease(position,.07,compact?2.05:1.18)));
 if(!reduce.matches){
  plane.style.rotate=(-12*sin(position*2*pi))+'deg';
  plane.style.marginTop=px(-1.9*sin(position*pi)**2)
 }
 rail.value=Math.round(position*1000);
 if(cursor>=-.248||lastPaint<0)paint(performance.now()*.001)
}
function live(t){
 if(finished)return;
 if(document.hidden||reduce.matches){idleFrame=0;return}
 idleFrame=requestAnimationFrame(live);
 if(cursor<-.248||manualTime!==null||menu.open||book.open||t-lastPaint<27||position>=9.99)return;
 mouseX+=(aimX-mouseX)*.365;mouseY+=(aimY-mouseY)*.365;
 paint(t*.001)
}
function wake(){if(!idleFrame)idleFrame=requestAnimationFrame(live)}
document.addEventListener("visibilitychange",wake);reduce.addEventListener("change",()=>{wake();draw()});
stage.addEventListener("pointermove",e=>{if(e.pointerType!=="touch"){aimX=e.clientX/W;aimY=(e.clientY-stage.offsetTop)/H;dropTime=performance.now()*.001}});
stage.addEventListener("pointerleave",()=>{aimX=.53;aimY=.46});
one('story').onclick=()=>openNote(activePrint);
const frames=[];
for(let i=0;i<7;i++){
 const button=make("button","",contact,'<img alt="">');
 button.dataset.label=num(i);button.setAttribute("aria-label","打开"+num(i)+"月手记");
 frames.push(button.firstChild);button.onclick=()=>openNote(i)
}
function align(){
 ownY=Math.max(0,Math.round(leadPixels+cursor*(cursor<0?leadPixels/-theme:scrollStep)));
 if(Math.abs(scrollY-ownY)>.49)window.scrollTo({top:ownY,behavior:"instant"})
}
function queue(){if(!requested)requested=requestAnimationFrame(step)}
function stop(){plan=null;dest=cursor}
function unlockWelcome(){
 welcoming=false;delete document.documentElement.dataset.welcoming;
}
function welcomeFrame(now){
 if(!welcoming||finished)return;
 if(!document.hidden&&lastWelcome)elapsed+=Math.min(.1,(now-lastWelcome)/1000);
 lastWelcome=now;
 if(elapsed<autoSeconds){
  cursor=dest=mix(-1,theme,elapsed/autoSeconds);
  window.prologue.show(cursor+1);
  requestAnimationFrame(welcomeFrame);return
 }
 unlockWelcome();jump(theme)
}
function jump(v){
 if(finished)return;
 if(welcoming)unlockWelcome();
 stop();cursor=dest=clamp(v,-1,10);align();draw()
}
function step(now){
 requested=0;
 const dt=lastFrame?Math.min(64,now-lastFrame)/1000:.016;lastFrame=now;
 if(plan){
  const t=clamp((now-plan.beg)/plan.ms);
  if(plan.tea){
   // Slow to a stop at the exchange. Let the live rain and the pendant keep moving.
   cursor=dest=t<.434?mix(plan.from,5.5,ease(t,0,.434)):mix(5.5,plan.to,ease(t,.566,1));
  }else if(plan.ledger){
   const v=plan.to>plan.from?t:1-t;
   // Give the red pencil time to pick up the last glowing edge.
   const q=v+.082*sin(2*pi*v);
   cursor=dest=mix(Math.min(plan.from,plan.to),Math.max(plan.from,plan.to),ease(q));
  }else if(plan.focus){
   const v=plan.to>plan.from?t:1-t;
   const s=v-.117*sin(pi*v)+.042*sin(2*pi*v);
   cursor=dest=mix(Math.min(plan.from,plan.to),Math.max(plan.from,plan.to),ease(s));
  }else if(plan.mail){
   // Give the date a moment to register on a single arrow-key step in either direction.
   const q=t+.063*sin(2*pi*t);
   cursor=dest=mix(plan.from,plan.to,ease(q));
  }else cursor=dest=mix(plan.from,plan.to,ease(t));
  align();
  if(t>=1)plan=null;
 }else{
  const delta=(dest-cursor)*(1-Math.exp(-dt*(cursor<0?9.5:12)));
  cursor+=cursor<0?clamp(delta,-dt*.50,dt*.50):delta;
  if(reduce.matches||Math.abs(dest-cursor)<.00008)cursor=dest
 }
 draw();
 if(plan||cursor!==dest)queue();else lastFrame=0
}
function go(where,instant=false){
 if(finished)return;
 if(welcoming)unlockWelcome();
 if(menu.open)menu.close();if(book.open)book.close();
 const to=clamp(where,-1,10),dist=Math.abs(cursor-to);
 if(instant||dist<.02||reduce.matches){jump(to);return}
 const tea=(to===6&&abs(position-5)<.16)||(to===5&&abs(position-6)<.16);
 const mail=(to===2&&abs(position-1)<.12)||(to===1&&abs(position-2)<.12);
 const focus=(to===1&&position<.12)||(to===0&&abs(position-1)<.12);
 const ledger=(to===7&&abs(position-6)<.16)||(to===6&&abs(position-7)<.16);
 stop();plan={from:cursor,to,tea,mail,ledger,focus,beg:performance.now(),ms:tea?4180:ledger?4350:mail?2360:focus?3210:clamp(1410*Math.pow(dist,.58),360,3170)};queue();
}
const advance=d=>{
 const v=plan?plan.to:cursor;
 if(v<0||(v===0&&d<0)){
  const stops=window.prologue.stops;
  go((d>0?stops:stops.slice().reverse()).find(p=>(p-v)*d>.003)??(d>0?0:theme));return
 }
 if(active===10&&d>0){readArticle();return}
 go(d>0?Math.min(10,Math.floor(v+.025)+1):Math.max(0,Math.ceil(v-.025)-1));
};
function interrupt(){if(plan){stop();align()}}
const flip=one("flip"),turnCard=one("turnCard");
const originals=[8,9,11,12,13,14,15];
const prints=months.map((month, i)=>month+(i===0?" · 旅途起点":" · 明信片背面"));
function face(back){
 flip.setAttribute("aria-pressed",String(back));
 flip.setAttribute("aria-label",back?"翻回月刊插画":"翻看"+prints[reading]);
 turnCard.querySelector("b").textContent=back?"翻回插画":"翻到背面";
 book.querySelector("figcaption span").textContent=back?prints[reading]:months[reading]+"　/　2026";
}
turnCard.onclick=flip.onclick=()=>face(flip.getAttribute("aria-pressed")!=="true");
function openNote(i){
 if(i<0||i>6)return;
 if(menu.open)menu.close();stop();
 reading=i;
 const note=notes[i],get=s=>book.querySelector(s);
 get("figure img").src=window.albumArt[i];
 get("figure img").alt=note.title;
 get("#flip .back").src=window.albumArt[originals[i]];
 get("#flip .back").alt=prints[i];
 flip.classList.add("reset");face(false);void flip.offsetWidth;flip.classList.remove("reset");
 flip.disabled=i===0;turnCard.hidden=i===0;
 if(i===0){
  flip.setAttribute("aria-label",prints[0]);
  flip.removeAttribute("aria-pressed");
  get("figcaption span").textContent=prints[0];
 }
 get(".eyebrow").textContent=note.date+"　"+note.kind;
 get("h2").textContent=stories[i].title;
 get(".paragraphs").replaceChildren();get(".links").replaceChildren();
 for(const p of note.paragraphs)make("p","",get(".paragraphs"),p);
 for(const [label,url] of note.links){
  const a=make("a","",get(".links"),"<span>"+label+'</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 20 20 4M6 4H20V18"/></svg>');a.href=url;a.target="_blank";a.rel="noopener noreferrer"
 }
 get(".paging span").textContent=notes[i].date;
 prevStory.disabled=!i;nextStory.disabled=i===6;
 if(!book.open)book.showModal();book.scrollTop=0
}
function contents(){stop();menu.showModal();menu.scrollTop=0}
for(const dialog of [book,menu]){
 dialog.querySelector('.x').onclick=()=>dialog.close();
 dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close()});
}
prevStory.onclick=()=>openNote(reading-1);nextStory.onclick=()=>openNote(reading+1);
notes.forEach((note,i)=>{
 const b=make('button','',one('chapters'),'<i>'+num(i)+'</i>'+stories[i].title+'<b>'+months[i]+'</b>');b.onclick=()=>go(i+1)
});
for(const i of [7,8]){
 const item=make("button","",one("chapters"),'<i>'+(i===7?'今':'明')+'</i>'+stories[i].title+'<b>'+(i===7?'最近':'未来')+'</b>');
 item.onclick=()=>go(i+1)
}
one('readAll').onclick=()=>go(1);
mascot.onclick=one('menu').onclick=contents;
next.onclick=()=>advance(1);previous.onclick=()=>advance(-1);
// Clicking a stop runs its transition. Dragging allows frame-by-frame seeking.
let scrub=null,preview=null;
function hoverRail(p){
 const index=Math.round(p);
 if(preview!==marks[index]){
  preview?.classList.remove("preview");
  preview=marks[index];preview.classList.add("preview");
  tooltip.textContent=titleOf(index)
 }
 tooltip.style.left=(clamp(index/10,.27,.73)*100)+"%"
}
function leaveRail(){preview?.classList.remove("preview");preview=null}
function atPointer(e){
 const b=route.getBoundingClientRect();
 return 10*clamp((e.clientX-b.left)/b.width)
}
rail.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return;
 e.preventDefault();rail.setPointerCapture(e.pointerId);
 scrub={id:e.pointerId,x:e.clientX,moved:false};leaveRail()
};
rail.onpointermove=e=>{
 if(!scrub){if(e.pointerType==="mouse")hoverRail(atPointer(e));return}
 if(e.pointerId!==scrub.id)return;
 if(!scrub.moved&&Math.abs(e.clientX-scrub.x)<4)return;
 scrub.moved=true;jump(atPointer(e))
};
rail.onpointerup=e=>{
 if(e.pointerId!==scrub?.id)return;
 const to=Math.round(atPointer(e));
 scrub=null;leaveRail();go(to)
};
rail.onlostpointercapture=rail.onpointercancel=()=>{scrub=null;leaveRail()};
rail.onpointerleave=rail.onblur=leaveRail;
rail.onfocus=()=>hoverRail(position);
rail.oninput=()=>{if(!scrub){jump(+rail.value/1000);hoverRail(position)}};
rail.onkeydown=e=>{
 if(e.altKey||e.ctrlKey||e.metaKey)return;
 const dir={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-1,PageUp:1}[e.key];
 const to=e.key==="Home"?0:e.key==="End"?10:dir?clamp(Math.round(plan?.to??position)+dir,0,10):null;
 if(to===null)return;
 e.preventDefault();
 if(active===10&&dir===1){readArticle();return}
 go(to);hoverRail(to)
};
addEventListener("keydown",e=>{
 if(finished||e.isComposing||e.target===one("years")||e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented||menu.open)return;
 // Escape inside the frame doesn't reliably reach the parent dialog.
 if(e.key==="Escape"&&!book.open){e.preventDefault();readArticle();return}
 if(welcoming&&[" ","ArrowDown","ArrowRight","PageDown","Home","End"].includes(e.key)){
  e.preventDefault();jump(e.key==="End"?10:theme);return
 }
 if(book.open){
  if(e.key==="ArrowRight"&&reading<6)openNote(reading+1);
  if(e.key==="ArrowLeft"&&reading>0)openNote(reading-1);
  return
 }
 if(e.target===rail||e.key===" "&&e.target.closest("button,a"))return;
 if(e.key===" ")advance(e.shiftKey?-1:1);
 else if(e.key==="ArrowRight"||e.key==="PageDown"||e.key==="ArrowDown")advance(1);
 else if(e.key==="ArrowLeft"||e.key==="PageUp"||e.key==="ArrowUp")advance(-1);
 else if(e.key==="Home")go(theme);
 else if(e.key==="End")go(10);
 else if(cursor>=0&&e.key.toLowerCase()==="m")contents();
 else return;
 e.preventDefault()
});
// Only a new gesture at the last page should leave the album. Momentum from
// arriving there must not dismiss the question or steal focus from its input.
const atLetter=()=>active===10&&!plan&&!finished&&!menu.open&&!book.open&&document.activeElement!==one("years");
let lastWheel=0;
addEventListener("wheel",e=>{
 if(finished||e.ctrlKey||book.open||menu.open)return;
 const now=performance.now(),fresh=now-lastWheel>450;
 lastWheel=now;
 if(welcoming){e.preventDefault();if(e.deltaY>0||e.deltaX>0)jump(theme);return}
 if(fresh&&atLetter()&&e.deltaY>0&&e.deltaY>Math.abs(e.deltaX)){
  e.preventDefault();readArticle();return
 }
 interrupt();
 if(Math.abs(e.deltaX)>Math.abs(e.deltaY)){e.preventDefault();window.scrollBy(0,e.deltaX)}
},{passive:false});
addEventListener('pointerdown',interrupt,{passive:true});
addEventListener('scroll',()=>{
 if(finished||!running||Math.abs(ownY-scrollY)<1.1)return;
 if(welcoming){align();return}
 if(book.open||menu.open){align();return}
 // An earlier swipe or wheel can deliver a late scroll after a key or button
 // starts a chapter change. Only fresh input (interrupt) cancels that change.
 if(plan)return;
 ownY=-9;
 dest=clamp((scrollY-leadPixels)/(scrollY<leadPixels?leadPixels/-theme:scrollStep),theme,10);queue()
},{passive:true});
let swipeStart=null;
addEventListener("touchstart",e=>{
 swipeStart=e.touches.length===1&&(welcoming||atLetter())&&!e.target.closest("button,input,label,form,dialog,#lastword")
  ?{x:e.touches[0].clientX,y:e.touches[0].clientY,welcome:welcoming}:null
},{passive:true});
addEventListener("touchcancel",()=>{swipeStart=null},{passive:true});
addEventListener("touchend",e=>{
 const start=swipeStart;swipeStart=null;
 if(!start||e.touches.length)return;
 const {clientX,clientY}=e.changedTouches[0];
 if(start.y-clientY<Math.max(55,Math.abs(start.x-clientX)*1.5))return;
 if(start.welcome){if(welcoming)jump(theme)}
 else if(atLetter())readArticle()
},{passive:true});
let drag=null,swiped=false;
stage.addEventListener('pointerdown',e=>{swiped=false;if(finished||!e.isPrimary||e.button!==0||e.target.closest("#contact,#story,#handheld button,#writing,#lastword"))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,p:position}});
stage.addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const s=drag.x-e.clientX;
 if(!swiped&&(Math.abs(s)<9||Math.abs(s)<Math.abs(drag.y-e.clientY)))return;
 if(!swiped)stage.setPointerCapture(e.pointerId);swiped=true;
 jump(drag.p+s/(u*1.12));
});
stage.addEventListener('click',e=>{if(swiped&&e.detail){e.stopPropagation();e.preventDefault();swiped=false}},true);
for(const event of ['pointerup','pointercancel','blur'])addEventListener(event,()=>drag=null);
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()});
if(history.scrollRestoration)history.scrollRestoration='manual';
window.album={open:openNote};
window.issue={go,frame(p,t){manualTime=t;dropTime=-10;mouseX=.52;mouseY=.46;jump(p)},get cursor(){return cursor},get active(){return active},get position(){return position}};
addEventListener("resize",()=>{cancelAnimationFrame(resizeID);resizeID=requestAnimationFrame(measure)});
const {readArticle,keepVisible}=window.bindAnswer(()=>{
 finished=true;running=false;stop();
 cancelAnimationFrame(idleFrame);cancelAnimationFrame(requested);
 for(const el of [one("mascot"),one("contact"),one("menu"),one("writing"),transport])el.inert=true;
});
measure();running=true;
requestAnimationFrame(welcomeFrame);
document.fonts.ready.then(()=>{measure()});
Promise.resolve().then(()=>{
 frames.forEach((img,i)=>img.src=window.albumArt[i]);
 souvenirs.forEach((img,i)=>img.src=window.albumArt[[1,2,3,5][i]]);
 return window.makeProjector()
}).then(fn=>{project=fn;loaded=true;draw();stage.setAttribute("aria-busy","false");window.signalOpening("ready");wake()}).catch(err=>{one("load").textContent="画面加载失败，刷新后再试";console.error(err);window.signalOpening('error')})
})();
