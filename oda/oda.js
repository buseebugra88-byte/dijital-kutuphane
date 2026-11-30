// Dijital Kütüphanem — 3D Oda
// Kitapların, türlerine göre ahşap dolaplara dizilmiş olarak bir odada durur. Sürükle: etrafına bak,
// iki parmak / tekerlek / W-S: yürü, ◀ ▶: sonraki dolap, kitaba dokun: raftan çek.
import * as THREE from './lib/three.module.min.js';

const PAL=['#5b1f24','#1f3b2d','#1c2a44','#7a5a1e','#3e2a47','#2f4f4f','#6b3a2a','#273a52','#4a3b2a','#5a2f45','#2d4a3a','#8a6d3b','#3a1f1f','#22303f','#5c4a32','#41345a'];
const INK='#f1e6cc',GOLD='#d9b56a';
const ROW_H=0.36,ROWS=9,UNIT_W=1.15,UNIT_D=0.34,UNIT_H=ROW_H*ROWS+0.22,EYE=1.62;
const SLOT_W=64,SLOT_H=512,ATLAS=2048,PER_ROW=ATLAS/SLOT_W,PER_ATLAS=PER_ROW*(ATLAS/SLOT_H)-1; // son slot: sayfa (krem) rengi
const TR='tr';
const hash=s=>{let h=2166136261;for(const c of String(s||''))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
const low=s=>String(s||'').normalize('NFC').toLocaleLowerCase(TR);

export async function odaAc(host,api){
  host.innerHTML='';host.classList.add('oda');
  const ui=document.createElement('div');ui.className='oda-ui';
  ui.innerHTML=`<div class="oda-top"><button type="button" class="oda-b" data-o="kapat" aria-label="Kütüphaneme dön">←</button><b class="oda-baslik">3D Oda</b>
    <input type="search" class="oda-ara" placeholder="Kitap ara…" aria-label="Odada kitap ara"><select class="oda-saat" aria-label="Işık"><option value="aksam">🌇 Akşam</option><option value="gece">🌙 Gece</option><option value="gunduz">☀️ Gündüz</option></select></div>
    <div class="oda-sonuc" hidden></div>
    <div class="oda-alt"><button type="button" class="oda-b" data-o="onceki" aria-label="Önceki dolap">◀</button><span class="oda-dolap"></span><button type="button" class="oda-b" data-o="sonraki" aria-label="Sonraki dolap">▶</button></div>
    <div class="oda-kart" hidden></div><div class="oda-ipucu">Sürükle: etrafına bak · İki parmak / tekerlek: yürü · Kitaba dokun</div><div class="oda-yuk">Oda hazırlanıyor…</div>`;
  const cv=document.createElement('canvas');cv.className='oda-cv';host.append(cv,ui);
  const $=s=>ui.querySelector(s);
  // kütüphanenin genel form stilleri odanın koyu denetimlerini ezmesin
  for(const el of ui.querySelectorAll('.oda-ara,.oda-saat')){const st=el.style;for(const [k,v] of [['background','rgba(20,13,8,.78)'],['color','#f1e6cc'],['border','1px solid rgba(217,181,106,.45)'],['border-radius','999px'],['box-shadow','none'],['height','40px'],['font','15px Georgia, serif'],['padding','0 14px'],['color-scheme','dark']])st.setProperty(k,v,'important')}
  let closed=false,dirty=true,raf=0,last=performance.now();

  // ---------- kitapları raflara kesintisiz diz: türler arka arkaya, aralarda süs eşyaları ----------
  const books=api.books().filter(b=>b&&!b.deleted);
  const byShelf=new Map();for(const b of books){const s=(b.shelf||'').trim()||'Rafsız';if(!byShelf.has(s))byShelf.set(s,[]);byShelf.get(s).push(b)}
  const sortKey=b=>[low(b.series?b.series:(b.author||'~')),b.series?String(+b.seriesNo||0).padStart(4,'0'):'',low(b.author),low(b.title)].join('|');
  function thick(b){const p=+b.pages||0;return Math.min(0.07,Math.max(0.026,0.024+p*0.00005))}
  function tall(b){return 0.25+((hash(b.id)%8)/100)}
  const DECO=['yigin','mum','kure','yigin','kum','cerceve'];
  const decoW={sira:.34,mum:.08,yigin:.22,kure:.18,cerceve:.17,kum:.09,destek:.03};
  const seq=[];let dk=0;
  const sections=[];
  for(const [name,L] of [...byShelf.entries()].sort((a,b)=>b[1].length-a[1].length)){
    L.sort((a,b)=>sortKey(a).localeCompare(sortKey(b),TR));const sec={name,count:L.length};sections.push(sec);
    seq.push({k:'etiket',sec,w:.03});let next=30+hash(name)%15;
    L.forEach((b,i)=>{seq.push({k:'kitap',b,w:thick(b)+.002});
      if(i+1===next&&i<L.length-3){seq.push({k:'deco',t:DECO[dk++%DECO.length],w:0});next+=30+hash(b.id)%16}})}
  seq.forEach(it=>{if(it.k==='deco')it.w=decoW[it.t]+.02});
  const ROWW=UNIT_W-.08,units=[];let u=null,row=null,w=0;
  const newRow=()=>{if(!u||u.rows.length>=ROWS){u={rows:[],secs:[]};units.push(u)}row=[];u.rows.push(row);w=0};newRow();
  for(const it of seq){const need=it.k==='etiket'?it.w+.35:it.w;if(w+need>ROWW&&row.length)newRow();row.push(it);w+=it.w;if(it.k==='etiket')u.secs.push(it.sec);it.unit=u}
  // son dolabın boş kalan yeri süs eşyası ve yatay yığınlarla dolsun
  {let guard=0,q=0;while(w<ROWW-.3&&guard++<20){const t=q++%3===2?'yigin':'sira';if(w+decoW[t]+.04>ROWW)break;row.push({k:'deco',t,w:decoW[t]+.04,unit:u});w+=decoW[t]+.04}
   while(u.rows.length<ROWS){newRow();const pat=['sira','sira','yigin','sira','kure','sira','sira','mum','sira','kum','sira','yigin'];let x=0,j=dk;while(x<ROWW-.25){const t=pat[j++%pat.length];if(x+decoW[t]+.06>ROWW)break;row.push({k:'deco',t,w:decoW[t]+.06,unit:u});x+=decoW[t]+.06}}}
  const nReal=units.length,backN=Math.max(3,Math.ceil(nReal/3)),sideN=Math.max(3,Math.ceil((nReal-backN)/2));
  while(units.length<backN+2*sideN){const fu={rows:[],secs:[],filler:true};units.push(fu);for(let r=0;r<ROWS;r++){const rw=[];fu.rows.push(rw);let x=0,j=hash(String(units.length)+r);
    while(x<ROWW-.2){const t=(j++%7===3)?'yigin':(j%11===5?'kure':(j%13===7?'kum':'sira'));if(x+decoW[t]+.01>ROWW)break;rw.push({k:'deco',t,w:decoW[t]+.01,unit:fu});x+=decoW[t]+.01}}}
  units.forEach((uu,i)=>{uu.label=uu.secs[0]?uu.secs[0].name:(units[i-1]&&units[i-1].label)||'Kitaplık'});

  // ---------- oda ölçüleri: dolaplar önce arka duvara, sonra yanlara ----------
  const n=units.length,GAP=.08,SLOT=UNIT_W+GAP;
  const RW=Math.max(4.8,backN*SLOT+1.6),RD=Math.max(6.6,sideN*SLOT+3.4),RH=UNIT_H+.6;
  units.forEach((uu,i)=>{let x,z,ry;
    if(i<backN){x=-(backN*SLOT-GAP)/2+i*SLOT+UNIT_W/2;z=-RD/2+UNIT_D/2+.02;ry=0}
    else{const k=i-backN,left=k%2===0,j=Math.floor(k/2);x=left?-RW/2+UNIT_D/2+.02:RW/2-UNIT_D/2-.02;z=-RD/2+.9+j*SLOT+UNIT_W/2;ry=left?Math.PI/2:-Math.PI/2}
    uu.x=x;uu.z=z;uu.ry=ry;uu.dir=new THREE.Vector3(Math.sin(ry),0,Math.cos(ry));uu.view=new THREE.Vector3(x,0,z).addScaledVector(uu.dir,2.2)});

  // ---------- sahne ----------
  const R=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
  R.setPixelRatio(Math.min(devicePixelRatio||1,2));R.outputColorSpace=THREE.SRGBColorSpace;R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.05;
  R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
  const S=new THREE.Scene();S.fog=new THREE.Fog(0x1a120c,9,RD+RW);
  const C=new THREE.PerspectiveCamera(62,1,0.05,80);
  const disp=[];const keep=o=>{disp.push(o);return o};

  // dokular (tuvalle çizilir, dosya indirilmez)
  const tex=(w,h,draw,rep)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=keep(new THREE.CanvasTexture(c));t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=R.capabilities.getMaxAnisotropy();if(rep){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep[0],rep[1])}return t};
  const plank=tex(512,512,(g,w,h)=>{for(let i=0;i<8;i++){const y=i*h/8;g.fillStyle=`hsl(24,${38+i%3*4}%,${18+(hash('p'+i)%7)}%)`;g.fillRect(0,y,w,h/8);g.strokeStyle='rgba(0,0,0,.45)';g.lineWidth=3;g.strokeRect(0,y,w,h/8);
    g.globalAlpha=.12;for(let k=0;k<40;k++){g.strokeStyle=k%2?'#000':'#e0b080';g.beginPath();const yy=y+Math.random()*h/8;g.moveTo(0,yy);g.bezierCurveTo(w/3,yy+6,w*2/3,yy-6,w,yy+2);g.stroke()}g.globalAlpha=1}},[RW/2.2,RD/2.2]);
  const wood=tex(256,256,(g,w,h)=>{g.fillStyle='#3a2416';g.fillRect(0,0,w,h);g.globalAlpha=.18;for(let k=0;k<60;k++){g.strokeStyle=k%3?'#1a0f08':'#7a5236';g.beginPath();const x=Math.random()*w;g.moveTo(x,0);g.bezierCurveTo(x+8,h/3,x-8,h*2/3,x+3,h);g.stroke()}g.globalAlpha=1},[1,1]);
  const panel=tex(512,512,(g,w,h)=>{g.fillStyle='#4a2f1e';g.fillRect(0,0,w,h);g.strokeStyle='rgba(255,220,170,.12)';g.lineWidth=6;for(let x=20;x<w;x+=128)for(let y=20;y<h;y+=170)g.strokeRect(x,y,96,140);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(0,h*0.62,w,6)},[RW/1.5,1.6]);
  const rug=tex(512,768,(g,w,h)=>{g.fillStyle='#5a1c1f';g.fillRect(0,0,w,h);g.strokeStyle='#c9a35b';g.lineWidth=10;g.strokeRect(24,24,w-48,h-48);g.lineWidth=3;g.strokeRect(48,48,w-96,h-96);
    g.strokeStyle='#1f3b2d';g.lineWidth=8;g.beginPath();g.ellipse(w/2,h/2,w/4,h/4,0,0,7);g.stroke();g.fillStyle='rgba(201,163,91,.5)';for(let i=0;i<12;i++){const a=i/12*Math.PI*2;g.beginPath();g.arc(w/2+Math.cos(a)*w/6,h/2+Math.sin(a)*h/6,10,0,7);g.fill()}});

  const M={
    floor:keep(new THREE.MeshStandardMaterial({map:plank,roughness:.62,metalness:.05})),
    wall:keep(new THREE.MeshStandardMaterial({map:panel,roughness:.9})),
    ceil:keep(new THREE.MeshStandardMaterial({color:0x140d08,roughness:1})),
    wood:keep(new THREE.MeshStandardMaterial({map:wood,color:0xb98a66,roughness:.55,metalness:.05})),
    woodDark:keep(new THREE.MeshStandardMaterial({color:0x1b100a,roughness:.9})),
    brass:keep(new THREE.MeshStandardMaterial({color:0xc9a35b,roughness:.32,metalness:.9})),
    green:keep(new THREE.MeshStandardMaterial({color:0x0f5a3a,roughness:.25,metalness:.1,emissive:0x0b3a26,emissiveIntensity:.4,side:THREE.DoubleSide})),
    rug:keep(new THREE.MeshStandardMaterial({map:rug,roughness:1})),
  };
  const box=(w,h,d,m,x,y,z,parent=S,cast=true)=>{const g=keep(new THREE.BoxGeometry(w,h,d));const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=cast;o.receiveShadow=true;parent.add(o);return o};

  // zemin, duvarlar, tavan
  const fl=new THREE.Mesh(keep(new THREE.PlaneGeometry(RW,RD)),M.floor);fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;fl.name='zemin';S.add(fl);
  const cl=new THREE.Mesh(keep(new THREE.PlaneGeometry(RW,RD)),M.ceil);cl.rotation.x=Math.PI/2;cl.position.y=RH;S.add(cl);
  const wallM=(w,x,z,ry)=>{const o=new THREE.Mesh(keep(new THREE.PlaneGeometry(w,RH)),M.wall);o.position.set(x,RH/2,z);o.rotation.y=ry;o.receiveShadow=true;S.add(o)};
  wallM(RW,0,-RD/2,0);wallM(RW,0,RD/2,Math.PI);wallM(RD,-RW/2,0,Math.PI/2);wallM(RD,RW/2,0,-Math.PI/2);
  // süpürgelik ve tavan pervazı
  for(const [w,x,z,ry] of [[RW,0,-RD/2+.02,0],[RW,0,RD/2-.02,Math.PI],[RD,-RW/2+.02,0,Math.PI/2],[RD,RW/2-.02,0,-Math.PI/2]]){
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;S.add(g);box(w,.16,.03,M.woodDark,0,.08,0,g,false);box(w,.1,.05,M.wood,0,RH-.05,0,g,false)}
  const rugM=new THREE.Mesh(keep(new THREE.PlaneGeometry(2.6,3.6)),M.rug);rugM.rotation.x=-Math.PI/2;rugM.position.set(0,.004,0.4);rugM.receiveShadow=true;S.add(rugM);

  // okuma masası + yeşil abajurlu lambalar
  const lampLights=[];
  {const t=new THREE.Group();t.position.set(0,0,0.4);S.add(t);box(1.9,.06,.95,M.wood,0,.76,0,t);for(const [x,z] of [[-.85,-.4],[.85,-.4],[-.85,.4],[.85,.4]])box(.07,.73,.07,M.woodDark,x,.365,z,t);
    for(const sx of [-.5,.5]){const l=new THREE.Group();l.position.set(sx,.79,-.12);t.add(l);
      box(.22,.025,.12,M.brass,0,.012,0,l);box(.018,.34,.018,M.brass,0,.18,0,l);
      const shade=new THREE.Mesh(keep(new THREE.CylinderGeometry(.06,.16,.11,24,1,true,0,Math.PI)),M.green);shade.rotation.z=Math.PI/2;shade.rotation.y=Math.PI/2;shade.position.set(0,.37,.02);shade.castShadow=true;l.add(shade);
      const bulb=new THREE.Mesh(keep(new THREE.SphereGeometry(.03,12,8)),keep(new THREE.MeshBasicMaterial({color:0xfff1c4})));bulb.position.set(0,.34,.02);l.add(bulb);
      const pl=new THREE.PointLight(0xffc77a,2.2,6,1.6);pl.position.set(0,.3,.05);pl.castShadow=sx<0;if(pl.castShadow){pl.shadow.mapSize.set(1024,1024);pl.shadow.bias=-0.002}l.add(pl);lampLights.push(pl)}
    // masada açık bir kitap
    const pg=keep(new THREE.MeshStandardMaterial({color:0xf3e8d0,roughness:.9}));for(const s of [-1,1]){const p=box(.2,.012,.27,pg,s*.1,.8,.15,t);p.rotation.z=s*-.08}}

  // ---------- kitap sırtları: atlas dokuları ----------
  const atlases=[];const slotOf=new Map();
  const nAt=Math.ceil(books.length/PER_ATLAS)||1;
  for(let a=0;a<nAt;a++){const c=document.createElement('canvas');c.width=c.height=ATLAS;const g=c.getContext('2d');g.fillStyle='#efe2c4';g.fillRect(ATLAS-SLOT_W,ATLAS-SLOT_H,SLOT_W,SLOT_H);
    for(let k=0;k<400;k++){g.fillStyle=k%2?'rgba(120,90,50,.08)':'rgba(255,255,255,.08)';g.fillRect(ATLAS-SLOT_W,ATLAS-SLOT_H+Math.random()*SLOT_H,SLOT_W,1)}
    const t=keep(new THREE.CanvasTexture(c));t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=R.capabilities.getMaxAnisotropy();t.generateMipmaps=true;
    atlases.push({c,g,t,m:keep(new THREE.MeshStandardMaterial({map:t,roughness:.72,metalness:.02}))})}
  const colorOf=b=>PAL[hash(b.series||b.author||b.title)%PAL.length];
  function drawSpine(b,i,col){const a=atlases[Math.floor(i/PER_ATLAS)],k=i%PER_ATLAS,x=(k%PER_ROW)*SLOT_W,y=Math.floor(k/PER_ROW)*SLOT_H,g=a.g;
    g.save();g.beginPath();g.rect(x,y,SLOT_W,SLOT_H);g.clip();
    const grd=g.createLinearGradient(x,0,x+SLOT_W,0);grd.addColorStop(0,shade(col,-.35));grd.addColorStop(.25,col);grd.addColorStop(.7,shade(col,.08));grd.addColorStop(1,shade(col,-.4));g.fillStyle=grd;g.fillRect(x,y,SLOT_W,SLOT_H);
    g.globalAlpha=.07;for(let j=0;j<70;j++){g.fillStyle=j%2?'#000':'#fff';g.fillRect(x+Math.random()*SLOT_W,y,1,SLOT_H)}g.globalAlpha=1;
    const gold=b.status==='okundu'?GOLD:'#c8b48a';g.fillStyle=gold;for(const yy of [22,30,SLOT_H-34,SLOT_H-26])g.fillRect(x+4,y+yy,SLOT_W-8,yy===30||yy===SLOT_H-26?2:4);
    g.translate(x+SLOT_W/2,y+SLOT_H-52);g.rotate(-Math.PI/2);g.fillStyle=INK;g.textBaseline='middle';
    let fs=26;const title=String(b.title||'Adsız');g.font=`600 ${fs}px Georgia, 'Times New Roman', serif`;while(g.measureText(title).width>SLOT_H-110&&fs>13){fs--;g.font=`600 ${fs}px Georgia, serif`}
    let tt=title;while(g.measureText(tt).width>SLOT_H-110&&tt.length>3)tt=tt.slice(0,-2);if(tt!==title)tt=tt.trimEnd()+'…';
    g.fillText(tt,0,b.author?-7:0);if(b.author){g.font=`italic 13px Georgia, serif`;g.fillStyle='rgba(241,230,204,.75)';let au=String(b.author);while(g.measureText(au).width>SLOT_H-110&&au.length>3)au=au.slice(0,-2);g.fillText(au,0,16)}
    g.setTransform(1,0,0,1,0,0);
    if(b.series){g.fillStyle=gold;g.font='bold 15px Georgia, serif';g.textAlign='center';g.fillText(String(+b.seriesNo||''),x+SLOT_W/2,y+SLOT_H-12);g.textAlign='left'}
    g.restore();a.t.needsUpdate=true}
  function shade(hex,p){const c=new THREE.Color(hex);const h={};c.getHSL(h);c.setHSL(h.h,h.s,Math.max(0,Math.min(1,h.l+p*h.l)));return '#'+c.getHexString()}

  // ---------- dolaplar, kitaplar, etiketler ve süs eşyaları ----------
  const bookMeshes=[];let bi=0;
  const brassTex=(txt,sub,w0=512,h0=128)=>tex(w0,h0,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#e3c27a');gr.addColorStop(.5,'#b48a3c');gr.addColorStop(1,'#8a6526');g.fillStyle=gr;g.fillRect(0,0,w,h);g.strokeStyle='#5a4016';g.lineWidth=Math.max(3,h/22);g.strokeRect(6,6,w-12,h-12);
    g.fillStyle='#2a1c08';g.textAlign='center';g.textBaseline='middle';let fs=Math.round(h*(sub?.42:.5));g.font=`600 ${fs}px Georgia, serif`;while(g.measureText(txt).width>w-40&&fs>14){fs--;g.font=`600 ${fs}px Georgia, serif`}g.fillText(txt,w/2,sub?h*.42:h/2);if(sub){g.font=`italic ${Math.round(h*.2)}px Georgia, serif`;g.fillText(sub,w/2,h*.78)}});
  const decoMat={
    pot:keep(new THREE.MeshStandardMaterial({color:0x9c4f2e,roughness:.85})),leaf:keep(new THREE.MeshStandardMaterial({color:0x3f6b35,roughness:.7})),leaf2:keep(new THREE.MeshStandardMaterial({color:0x56803f,roughness:.7})),
    wax:keep(new THREE.MeshStandardMaterial({color:0xf3e6c8,roughness:.6})),flame:keep(new THREE.MeshBasicMaterial({color:0xffd27a})),
    globe:keep(new THREE.MeshStandardMaterial({map:tex(256,128,(g,w,h)=>{g.fillStyle='#c7b98d';g.fillRect(0,0,w,h);g.fillStyle='#6f7e55';for(let i=0;i<14;i++){g.beginPath();g.ellipse(Math.random()*w,h*.2+Math.random()*h*.6,12+Math.random()*26,6+Math.random()*16,Math.random()*3,0,7);g.fill()}g.strokeStyle='rgba(60,40,20,.35)';for(let x=0;x<w;x+=32){g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke()}}),roughness:.5})),
    art:keep(new THREE.MeshStandardMaterial({map:tex(128,160,(g,w,h)=>{g.fillStyle='#e9dcc0';g.fillRect(0,0,w,h);const c=['#5b1f24','#1f3b2d','#c9a35b','#1c2a44'];for(let i=0;i<5;i++){g.fillStyle=c[i%4];g.globalAlpha=.75;g.beginPath();g.arc(20+Math.random()*90,20+Math.random()*120,14+Math.random()*26,0,7);g.fill()}g.globalAlpha=1}),roughness:.8})),
    sand:keep(new THREE.MeshStandardMaterial({color:0xd8c39a,roughness:1})),glass:keep(new THREE.MeshStandardMaterial({color:0xcfe3e0,roughness:.05,metalness:.1,transparent:true,opacity:.35})),
  };
  const fakeBook=PAL.map(c=>keep(new THREE.MeshStandardMaterial({color:new THREE.Color(c),roughness:.75})));
  function deco(t,G,x,y,z){const g=new THREE.Group();g.position.set(x,y,z);G.add(g);const cyl=(rt,rb,h,m,yy)=>{const o=new THREE.Mesh(keep(new THREE.CylinderGeometry(rt,rb,h,18)),m);o.position.y=yy;o.castShadow=true;g.add(o);return o};
    if(t==='sira'){let xx=-.16;for(let i=0;xx<.15;i++){const tt=.026+(hash(String(x)+'s'+i)%4)*.008,hh=.24+(hash(String(y)+'h'+i)%7)/100;const bk=box(tt,hh,UNIT_D-.09,fakeBook[hash(String(x)+i)%fakeBook.length],xx+tt/2,hh/2,0,g);xx+=tt+.002}}
    else if(t==='mum'){cyl(.035,.04,.012,M.brass,.006);cyl(.018,.018,.13,decoMat.wax,.077);const f=new THREE.Mesh(keep(new THREE.SphereGeometry(.009,8,6)),decoMat.flame);f.scale.y=1.8;f.position.y=.155;g.add(f)}
    else if(t==='yigin'){for(let i=0;i<4;i++){const h=.026+.008*(i%2),b=box(.2-.012*i,h,.16-.01*(i%2),fakeBook[(hash(String(x)+i))%fakeBook.length],(i%2?.006:-.004),0,0,g);b.position.y=(i*.032)+h/2;b.rotation.y=(i%2?.05:-.04)}
      if(hash(String(y))%2){const o=cyl(.025,.025,.02,M.brass,.15)}}
    else if(t==='kure'){cyl(.03,.045,.015,M.woodDark,.008);cyl(.006,.006,.05,M.brass,.04);const s=new THREE.Mesh(keep(new THREE.SphereGeometry(.07,24,16)),decoMat.globe);s.position.y=.12;s.rotation.z=.4;s.castShadow=true;g.add(s);const r=new THREE.Mesh(keep(new THREE.TorusGeometry(.078,.004,6,32,Math.PI)),M.brass);r.position.y=.12;r.rotation.z=.4+Math.PI/2;g.add(r)}
    else if(t==='cerceve'){const f=box(.15,.19,.015,M.brass,0,.095,-.02,g);f.rotation.x=-.12;const p=new THREE.Mesh(keep(new THREE.PlaneGeometry(.12,.16)),decoMat.art);p.position.set(0,.097,-.011);p.rotation.x=-.12;g.add(p)}
    else if(t==='kum'){cyl(.03,.03,.01,M.wood,.005);cyl(.03,.03,.01,M.wood,.155);cyl(.022,.022,.14,decoMat.glass,.08);cyl(.016,.004,.05,decoMat.sand,.035)}
    return g}
  function bookend(G,x,y){const g=new THREE.Group();g.position.set(x,y,0);G.add(g);box(.01,.17,.17,M.brass,0,.085,0,g);box(.08,.008,.17,M.brass,-.04,.004,0,g)}
  for(const u of units){const G=new THREE.Group();G.position.set(u.x,0,u.z);G.rotation.y=u.ry;S.add(G);u.group=G;
    const W=UNIT_W,D=UNIT_D;
    box(W,UNIT_H,.02,M.woodDark,0,UNIT_H/2,-D/2+.01,G,false);
    for(const s of [-1,1])box(.05,UNIT_H+.06,D,M.wood,s*(W/2+.025),(UNIT_H+.06)/2,0,G);
    box(W+.16,.08,D+.06,M.wood,0,UNIT_H+.1,.01,G);box(W+.1,.1,D,M.wood,0,.05,0,G);
    for(let r=0;r<=ROWS;r++)box(W,.022,D,M.wood,0,.11+r*ROW_H,0,G);
    u.rows.forEach((row,ri)=>{let x=-W/2+.04;const yb=.11+(ROWS-1-ri)*ROW_H,y0=yb+.011;
      for(const it of row){
        if(it.k==='etiket'){bookend(G,x+.02,y0);const lb=new THREE.Mesh(keep(new THREE.PlaneGeometry(.3,.05)),keep(new THREE.MeshStandardMaterial({map:brassTex(it.sec.name,'',384,64),roughness:.35,metalness:.6})));lb.position.set(x+.17,yb,D/2+.002);G.add(lb);
          it.sec.unit=u;it.sec.local=new THREE.Vector3(x+.3,y0+.15,0);x+=it.w;continue}
        if(it.k==='deco'){deco(it.t,G,x+it.w/2,y0,.02);x+=it.w;continue}
        const b=it.b,t=thick(b),h=tall(b),i=bi++;slotOf.set(b.id,i);drawSpine(b,i,colorOf(b));
        const g=keep(new THREE.BoxGeometry(t,h,D-.08));uvBook(g,i);const a=atlases[Math.floor(i/PER_ATLAS)];
        const m=new THREE.Mesh(g,a.m);m.position.set(x+t/2,y0+h/2,.025);m.castShadow=true;m.receiveShadow=true;m.userData={b,unit:u,home:m.position.clone()};G.add(m);bookMeshes.push(m);x+=it.w}});
    // tepede pirinç levha: bu dolaptaki türler
    const names=[...new Set(u.rows.flat().filter(i=>i.k==='kitap').map(i=>(i.b.shelf||'').trim()||'Rafsız'))];
    const pq=new THREE.Mesh(keep(new THREE.PlaneGeometry(.7,.16)),keep(new THREE.MeshStandardMaterial({map:brassTex(names.slice(0,2).join(' · ')||'Eski Ciltler',names.length>2?`ve ${names.length-2} tür daha`:'',512,128),roughness:.35,metalness:.7})));pq.position.set(0,UNIT_H+.1,D/2+.045);G.add(pq)}
  // dolap olmayan duvarlara pencere ve tablo
  {const winTex=tex(256,384,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#2b3d63');gr.addColorStop(1,'#d9a36a');g.fillStyle=gr;g.fillRect(0,0,w,h);g.fillStyle='rgba(255,255,255,.7)';for(let i=0;i<30;i++)g.fillRect(Math.random()*w,Math.random()*h*.5,2,2);g.strokeStyle='#2a1a10';g.lineWidth=14;g.strokeRect(0,0,w,h);g.beginPath();g.moveTo(w/2,0);g.lineTo(w/2,h);g.moveTo(0,h/2);g.lineTo(w,h/2);g.stroke()});
    const winM=keep(new THREE.MeshBasicMaterial({map:winTex}));const artM=keep(new THREE.MeshStandardMaterial({map:tex(256,192,(g,w,h)=>{const gr=g.createLinearGradient(0,0,w,h);gr.addColorStop(0,'#3b4a3a');gr.addColorStop(1,'#a37b45');g.fillStyle=gr;g.fillRect(0,0,w,h);g.fillStyle='rgba(20,20,15,.55)';g.beginPath();g.moveTo(0,h*.7);g.bezierCurveTo(w*.3,h*.5,w*.6,h*.8,w,h*.6);g.lineTo(w,h);g.lineTo(0,h);g.fill();g.fillStyle='#f0d9a0';g.beginPath();g.arc(w*.75,h*.3,14,0,7);g.fill()}),roughness:.7}));
    const sideFree=(left)=>{const used=units.filter(uu=>uu.ry===(left?Math.PI/2:-Math.PI/2)).length;return -RD/2+.9+used*SLOT+.4};
    for(const left of [true,false]){const z0=sideFree(left),room=RD/2-.6-z0;if(room<1.2)continue;const x=left?-RW/2+.012:RW/2-.012,ry=left?Math.PI/2:-Math.PI/2,zc=z0+room/2;
      const w1=new THREE.Mesh(keep(new THREE.PlaneGeometry(.95,1.45)),left?winM:artM);if(!left){w1.geometry.dispose();w1.geometry=keep(new THREE.PlaneGeometry(1.1,.82))}w1.position.set(x,left?1.75:1.65,zc);w1.rotation.y=ry;S.add(w1);
      const fr=box(left?.06:.05,left?1.55:.92,left?1.05:1.2,M.wood,x+(left?-.02:.02),left?1.75:1.65,zc);fr.material=M.wood;fr.position.x=x+(left?-.03:.03)}}
  // sürgülü kütüphane merdiveni (arka duvardaki ilk dolapta), şömine ve deri koltuklar (ön duvarda)
  {const u0=units[Math.min(1,units.length-1)];if(u0){const L=new THREE.Group();u0.group.add(L);L.position.set(UNIT_W*.3,0,UNIT_D/2+.42);L.rotation.x=-.12;
    const lh=UNIT_H+.15;for(const s of [-1,1]){const r=box(.04,lh,.05,M.wood,s*.2,lh/2,0,L)}for(let y=.3;y<lh-.1;y+=.32)box(.4,.03,.04,M.wood,0,y,0,L);
    const rail=box(UNIT_W*backN+.2,.025,.025,M.brass,0,0,0,S,false);const wp=new THREE.Vector3(0,UNIT_H-.15,UNIT_D/2+.05);u0.group.localToWorld(wp);rail.position.copy(wp);rail.rotation.y=u0.ry;rail.position.x=0}}
  let fireLight=null;
  {const F=new THREE.Group();F.position.set(0,0,RD/2-.28);F.rotation.y=Math.PI;S.add(F);
    const stone=keep(new THREE.MeshStandardMaterial({color:0x3b302a,roughness:.95})),soot=keep(new THREE.MeshBasicMaterial({color:0x080503}));
    box(1.7,1.15,.5,stone,0,.575,0,F);box(1.95,.1,.62,M.wood,0,1.2,.04,F);box(.95,.72,.06,soot,0,.42,.23,F,false);{const fr=box(1.25,.9,.06,M.brass,0,1.95,-.2,F,false);const art=new THREE.Mesh(keep(new THREE.PlaneGeometry(1.12,.78)),keep(new THREE.MeshStandardMaterial({map:tex(320,224,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#2a3550');gr.addColorStop(.6,'#a7774a');gr.addColorStop(1,'#3a2a1a');g.fillStyle=gr;g.fillRect(0,0,w,h);g.fillStyle='rgba(15,12,10,.75)';g.beginPath();g.moveTo(0,h*.75);g.bezierCurveTo(w*.25,h*.55,w*.5,h*.85,w*.75,h*.62);g.lineTo(w,h*.7);g.lineTo(w,h);g.lineTo(0,h);g.fill();g.fillStyle='#f3dca0';g.beginPath();g.arc(w*.7,h*.28,13,0,7);g.fill()}),roughness:.7})));art.position.set(0,1.95,-.165);F.add(art)}
    const fireTex=tex(128,128,(g,w,h)=>{const gr=g.createRadialGradient(w/2,h*.95,4,w/2,h*.8,h*.8);gr.addColorStop(0,'#fff3b0');gr.addColorStop(.25,'#ffb347');gr.addColorStop(.55,'#e0521a');gr.addColorStop(1,'rgba(80,10,0,0)');g.fillStyle=gr;g.fillRect(0,0,w,h)});
    const flame=keep(new THREE.MeshBasicMaterial({map:fireTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
    for(const [x,s] of [[-.17,.55],[.15,.62],[0,.8],[.05,.5]]){const p=new THREE.Mesh(keep(new THREE.PlaneGeometry(s,s*.9)),flame);p.position.set(x,.08+s*.42,.3+x*.02);p.renderOrder=2;F.add(p)}
    for(const x of [-.2,.05,.22]){const lg=new THREE.Mesh(keep(new THREE.CylinderGeometry(.05,.05,.5,10)),M.woodDark);lg.rotation.z=Math.PI/2;lg.rotation.y=x*2;lg.position.set(x*.6,.08,.32);F.add(lg)}
    fireLight=new THREE.PointLight(0xff8a3c,2.2,7,1.5);fireLight.position.set(0,.45,.6);F.add(fireLight);
    // şöminenin üstünde birkaç kitap ve mum
    deco('yigin',F,-.6,1.25,.05);deco('mum',F,.55,1.25,.05);deco('kum',F,.35,1.25,.05);
    const leather=keep(new THREE.MeshStandardMaterial({color:0x5a2318,roughness:.45,metalness:.05}));
    for(const s of [-1,1]){const A=new THREE.Group();A.position.set(s*1.05,0,RD/2-1.25);A.rotation.y=-s*.55;S.add(A);
      box(.78,.22,.72,leather,0,.32,0,A);box(.78,.6,.16,leather,0,.68,-.3,A);for(const t of [-1,1])box(.14,.42,.72,leather,t*.39,.43,0,A);
      for(const [x,z] of [[-.32,-.3],[.32,-.3],[-.32,.3],[.32,.3]])box(.05,.2,.05,M.woodDark,x,.1,z,A)}}
  // BoxGeometry yüzleri: 0 +x,1 -x,2 +y,3 -y,4 +z (sırt, odaya bakar),5 -z
  function uvBook(g,i){const k=i%PER_ATLAS,u0=(k%PER_ROW)*SLOT_W/ATLAS,v1=1-Math.floor(k/PER_ROW)*SLOT_H/ATLAS,du=SLOT_W/ATLAS,dv=SLOT_H/ATLAS;
    const pu0=(ATLAS-SLOT_W)/ATLAS,pv0=0;const uv=g.attributes.uv;
    for(let f=0;f<6;f++)for(let j=0;j<4;j++){const ix=f*4+j;let U=uv.getX(ix),V=uv.getY(ix);
      if(f===4){uv.setXY(ix,u0+U*du,v1-dv+V*dv)}
      else if(f===2||f===3){uv.setXY(ix,pu0+U*du,pv0+V*dv)}           // üst/alt: sayfa kenarı
      else{uv.setXY(ix,u0+du*(.3+.4*U),v1-dv+(.15+.7*V)*dv)}}          // yan kapaklar: sırt rengi
    uv.needsUpdate=true}

  // kapaklardan gerçek renk (yavaş yavaş)
  (async()=>{const L=books.filter(b=>api.cover(b));let i=0;const c=document.createElement('canvas');c.width=c.height=8;const g=c.getContext('2d',{willReadFrequently:true});
    const one=async()=>{while(i<L.length&&!closed){const b=L[i++];const src=api.cover(b);try{const im=new Image();im.decoding='async';im.src=src;await im.decode();g.drawImage(im,0,0,8,8);const d=g.getImageData(0,0,8,8).data;let r=0,gg=0,bb=0;for(let k=0;k<d.length;k+=4){r+=d[k];gg+=d[k+1];bb+=d[k+2]}const N=d.length/4;
        const col=new THREE.Color(r/N/255,gg/N/255,bb/N/255);const h={};col.getHSL(h);col.setHSL(h.h,Math.min(.65,h.s*1.1),Math.min(.36,Math.max(.12,h.l*.7)));drawSpine(b,slotOf.get(b.id),'#'+col.getHexString());need()}catch(e){}}};
    await Promise.all([one(),one(),one()])})();

  // ---------- ışık ve saat ----------
  const hemi=new THREE.HemisphereLight(0xffe6c2,0x2a1a10,.35);S.add(hemi);
  const amb=new THREE.AmbientLight(0xffd9a8,.12);S.add(amb);
  const win=new THREE.DirectionalLight(0xbcd2ff,.0);win.position.set(-RW,RH*1.5,RD);S.add(win);
  const sconces=[];for(const u of units){const pl=new THREE.PointLight(0xffb866,1.6,5,1.6);pl.position.copy(new THREE.Vector3(u.x,UNIT_H+.35,u.z).addScaledVector(u.dir,.55));S.add(pl);sconces.push(pl);
    const lamp=new THREE.Mesh(keep(new THREE.CylinderGeometry(.03,.03,.5,10)),M.brass);lamp.rotation.z=Math.PI/2;lamp.rotation.y=u.ry;lamp.position.copy(new THREE.Vector3(u.x,UNIT_H+.32,u.z).addScaledVector(u.dir,.26));S.add(lamp)}
  const SAAT={aksam:{h:.75,a:.28,w:0,lamp:2.6,sc:1.6,exp:1.3,fog:0x24180f},gece:{h:.3,a:.12,w:.25,lamp:3,sc:1,exp:1.1,fog:0x0c0a10},gunduz:{h:1.6,a:.6,w:1.4,lamp:.8,sc:.5,exp:1.25,fog:0x4a3826}};
  function saat(k){const s=SAAT[k]||SAAT.aksam;hemi.intensity=s.h;amb.intensity=s.a;win.intensity=s.w;win.color.set(k==='gece'?0x8aa0ff:0xfff3dd);lampLights.forEach(l=>l.intensity=s.lamp);if(fireLight)fireLight.intensity=k==='gunduz'?.8:k==='gece'?3:2.4;sconces.forEach(l=>l.intensity=s.sc);R.toneMappingExposure=s.exp;S.fog.color.set(s.fog);R.setClearColor(s.fog);try{localStorage.setItem('dk-oda-saat',k)}catch(e){}need()}
  const sk=(()=>{try{return localStorage.getItem('dk-oda-saat')}catch(e){return null}})()||'aksam';$('.oda-saat').value=sk;saat(sk);

  // ---------- kamera ve gezinme ----------
  let yaw=Math.PI,pitch=-.04;const pos=new THREE.Vector3(0,EYE,RD/2-1.2);let target=null,cur=-1;
  const lim=v=>{v.x=Math.max(-RW/2+.6,Math.min(RW/2-.6,v.x));v.z=Math.max(-RD/2+.7,Math.min(RD/2-.5,v.z));return v};
  const applyCam=()=>{C.position.copy(pos);C.rotation.set(0,0,0,'YXZ');C.rotation.order='YXZ';C.rotation.y=yaw;C.rotation.x=pitch};
  const fwd=()=>new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
  function goUnit(i){if(!sections.length)return;cur=(i+sections.length)%sections.length;const sc=sections[cur],u=sc.unit;const wp=sc.local.clone();u.group.localToWorld(wp);
    const p=wp.clone().addScaledVector(u.dir,1.9);p.y=EYE;lim(p);target={pos:p,yaw:Math.atan2(-(wp.x-p.x),-(wp.z-p.z)),pitch:Math.atan2(wp.y-EYE,1.9)*.8,t:0,from:{pos:pos.clone(),yaw,pitch}};$('.oda-dolap').textContent=`${sc.name} · ${sc.count}`;need()}
  function walk(d){pos.addScaledVector(fwd(),d);lim(pos);need()}
  // işaretçi
  const pts=new Map();let drag=null,moved=0,pinch=0;
  cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=0;if(pts.size===1)drag={x:e.clientX,y:e.clientY};if(pts.size===2){const [a,b]=[...pts.values()];pinch=Math.hypot(a.x-b.x,a.y-b.y)}target=null});
  cv.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size===2){const [a,b]=[...pts.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);walk((d-pinch)*.012);pinch=d;moved+=10;return}
    if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;moved+=Math.abs(dx)+Math.abs(dy);yaw+=dx*.0045;pitch=Math.max(-1.1,Math.min(.9,pitch+dy*.0035));drag={x:e.clientX,y:e.clientY};need()}});
  const up=e=>{const was=pts.size;pts.delete(e.pointerId);if(was===1&&moved<8)tap(e);if(!pts.size)drag=null};
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',e=>{pts.delete(e.pointerId);drag=null});
  cv.addEventListener('wheel',e=>{e.preventDefault();walk(-e.deltaY*.004)},{passive:false});
  const keys=new Set();const kd=e=>{if(e.target.tagName==='INPUT')return;keys.add(e.key.toLowerCase());if(e.key==='Escape')kapat();need()};const ku=e=>keys.delete(e.key.toLowerCase());
  addEventListener('keydown',kd);addEventListener('keyup',ku);

  // seçme: kitabı raftan çek
  const ray=new THREE.Raycaster();let pulled=null;
  function tap(e){const r=cv.getBoundingClientRect();const v=new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(v,C);
    const hit=ray.intersectObjects([...bookMeshes,fl],false)[0];if(!hit)return;
    if(hit.object===fl){const p=hit.point.clone();p.y=EYE;target={pos:lim(p),yaw,pitch,t:0,from:{pos:pos.clone(),yaw,pitch}};need();return}
    pull(hit.object)}
  function pull(m){if(pulled&&pulled!==m)pushBack(pulled);pulled=m;m.userData.anim={to:m.userData.home.clone().add(new THREE.Vector3(0,.02,.16)),rz:0,t:0};kart(m.userData.b);need()}
  function pushBack(m){m.userData.anim={to:m.userData.home.clone(),rz:0,t:0};if(pulled===m){pulled=null;$('.oda-kart').hidden=true}need()}
  function kart(b){const k=$('.oda-kart'),src=api.cover(b);const st={okundu:'Okundu',okunuyor:'Okunuyor',okunacak:'Okunacak'}[b.status]||'';
    k.innerHTML=`${src?`<img src="${src}" alt="">`:''}<div><b>${esc(b.title)}</b>${b.author?`<i>${esc(b.author)}</i>`:''}${b.series?`<span>${esc(b.series)}${b.seriesNo?' · '+(+b.seriesNo)+'. kitap':''}</span>`:''}<span>${esc(b.shelf||'Rafsız')}${st?' · '+st:''}${b.rating?' · '+'★'.repeat(+b.rating):''}</span>
      <div class="oda-kb"><button type="button" class="oda-b on" data-o="ac">📖 Aç</button><button type="button" class="oda-b" data-o="koy">↩︎ Rafa koy</button></div></div>`;k.hidden=false}
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // arama: kitabın dolabına git ve çek
  const ara=$('.oda-ara'),son=$('.oda-sonuc');
  ara.addEventListener('input',()=>{const q=low(ara.value.trim());if(q.length<2){son.hidden=true;return}
    const L=bookMeshes.filter(m=>low(m.userData.b.title+' '+(m.userData.b.author||'')+' '+(m.userData.b.series||'')).includes(q)).slice(0,8);
    son.innerHTML=L.length?L.map(m=>`<button type="button" data-o="bul" data-id="${esc(m.userData.b.id)}">${esc(m.userData.b.title)}<small>${esc(m.userData.b.author||'')} · ${esc((m.userData.b.shelf||'').trim()||'Rafsız')}</small></button>`).join(''):'<p>Bulunamadı</p>';son.hidden=false});
  function bul(id){const m=bookMeshes.find(x=>x.userData.b.id===id);if(!m)return;son.hidden=true;ara.value='';ara.blur();
    const u=m.userData.unit,wp=new THREE.Vector3();m.getWorldPosition(wp);const p=wp.clone().addScaledVector(u.dir,1.5);p.y=EYE;
    target={pos:lim(p),yaw:Math.atan2(-(wp.x-p.x),-(wp.z-p.z)),pitch:Math.atan2(wp.y-EYE,1.5)*.9,t:0,from:{pos:pos.clone(),yaw,pitch},then:()=>pull(m)};{const nm=(m.userData.b.shelf||'').trim()||'Rafsız';const k=sections.findIndex(x=>x.name===nm);if(k>=0){cur=k;$('.oda-dolap').textContent=`${nm} · ${sections[k].count}`}}need()}

  ui.addEventListener('click',e=>{const b=e.target.closest('[data-o]');if(!b)return;const o=b.dataset.o;
    if(o==='kapat')kapat();else if(o==='onceki')goUnit(cur-1);else if(o==='sonraki')goUnit(cur+1);
    else if(o==='koy'&&pulled)pushBack(pulled);else if(o==='ac'&&pulled){const id=pulled.userData.b.id;kapat();api.open(id)}else if(o==='bul')bul(b.dataset.id)});
  $('.oda-saat').addEventListener('change',e=>saat(e.target.value));

  // ---------- döngü (yalnızca bir şey değişince çizer) ----------
  function need(){dirty=true;if(!raf&&!closed)raf=requestAnimationFrame(loop)}
  const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
  function loop(now){raf=0;const dt=Math.min(.05,(now-last)/1000);last=now;let busy=false;
    if(keys.size){const sp=(keys.has('shift')?3.2:1.8)*dt;if(keys.has('w')||keys.has('arrowup'))walk(sp);if(keys.has('s')||keys.has('arrowdown'))walk(-sp);if(keys.has('a')||keys.has('arrowleft'))yaw+=1.6*dt;if(keys.has('d')||keys.has('arrowright'))yaw-=1.6*dt;busy=true}
    if(target){target.t=Math.min(1,target.t+dt/1.1);const k=ease(target.t);pos.lerpVectors(target.from.pos,target.pos,k);let dy=target.yaw-target.from.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));yaw=target.from.yaw+dy*k;pitch=target.from.pitch+(target.pitch-target.from.pitch)*k;
      if(target.t>=1){const th=target.then;target=null;th&&th()}busy=true}
    for(const m of bookMeshes){const a=m.userData.anim;if(!a)continue;a.t=Math.min(1,a.t+dt/.35);m.position.lerp(a.to,ease(a.t));if(a.t>=1)m.userData.anim=null;busy=true}
    if(dirty||busy){applyCam();R.render(S,C);dirty=false}
    if(busy||keys.size)raf=requestAnimationFrame(loop)}
  function size(){const w=host.clientWidth,h=host.clientHeight;R.setSize(w,h,false);C.aspect=w/h;C.fov=w<h?72:60;C.updateProjectionMatrix();need()}
  const ro=new ResizeObserver(size);ro.observe(host);size();
  pos.set(0,EYE,RD/2-1.0);yaw=0;applyCam();goUnit(0);
  $('.oda-yuk').remove();setTimeout(()=>{const h=$('.oda-ipucu');if(h)h.classList.add('git')},4500);

  function kapat(){if(closed)return;closed=true;cancelAnimationFrame(raf);ro.disconnect();removeEventListener('keydown',kd);removeEventListener('keyup',ku);
    for(const o of disp)try{o.dispose()}catch(e){}atlases.forEach(a=>{a.c.width=a.c.height=0});R.dispose();try{R.forceContextLoss()}catch(e){}host.remove();api.kapandi&&api.kapandi()}
  return {kapat,_test:{kamera:(x,z,yw,pt)=>{target=null;pos.set(x,EYE,z);lim(pos);yaw=yw;pitch=pt;need()},oda:{RW,RD,RH},units,sections,bookMeshes,bul,goUnit,pull:id=>{const m=bookMeshes.find(x=>x.userData.b.id===id);m&&pull(m)}}};
}
