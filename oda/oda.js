// Dijital Kütüphanem — 3D Oda
// Kitapların, türlerine göre ahşap dolaplara dizilmiş olarak bir odada durur. Sürükle: etrafına bak,
// iki parmak / tekerlek / W-S: yürü, ◀ ▶: sonraki dolap, kitaba dokun: raftan çek.
import * as THREE from './lib/three.module.min.js';

const PAL=['#5b1f24','#1f3b2d','#1c2a44','#7a5a1e','#3e2a47','#2f4f4f','#6b3a2a','#273a52','#4a3b2a','#5a2f45','#2d4a3a','#8a6d3b','#3a1f1f','#22303f','#5c4a32','#41345a'];
const INK='#f1e6cc',GOLD='#d9b56a';
const ROW_H=0.42,ROWS=6,UNIT_W=2.3,UNIT_D=0.36,UNIT_H=ROW_H*ROWS+0.22,EYE=1.62;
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

  // ---------- kitapları dolaplara yerleştir ----------
  const books=api.books().filter(b=>b&&!b.deleted);
  const byShelf=new Map();for(const b of books){const s=(b.shelf||'').trim()||'Rafsız';if(!byShelf.has(s))byShelf.set(s,[]);byShelf.get(s).push(b)}
  const sortKey=b=>[low(b.series?b.series:(b.author||'~')),b.series?String(+b.seriesNo||0).padStart(4,'0'):'',low(b.author),low(b.title)].join('|');
  const units=[];
  for(const [name,L] of [...byShelf.entries()].sort((a,b)=>b[1].length-a[1].length)){
    L.sort((a,b)=>sortKey(a).localeCompare(sortKey(b),TR));
    let rows=[[]],w=0;const parts=[];let cur={name,books:[],rows:[[]]};
    for(const b of L){const t=thick(b);if(w+t>UNIT_W-0.12){cur.rows.push([]);w=0;if(cur.rows.length>ROWS){cur.rows.pop();parts.push(cur);cur={name,books:[],rows:[[]]}}}cur.rows[cur.rows.length-1].push(b);cur.books.push(b);w+=t}
    parts.push(cur);parts.forEach((p,i)=>{p.label=parts.length>1?`${name} ${i+1}`:name;p.total=L.length;units.push(p)})}
  function thick(b){const p=+b.pages||0;return Math.min(0.075,Math.max(0.028,0.026+p*0.000055))}
  function tall(b){return 0.27+((hash(b.id)%9)/100)}

  // ---------- oda ölçüleri: dolaplar sol, arka ve sağ duvara ----------
  const n=units.length,perSide=Math.max(1,Math.ceil(n/3)),GAP=0.25;
  const side=perSide*(UNIT_W+GAP)+1.2,backN=Math.max(1,n-2*perSide),back=Math.max(5.2,backN*(UNIT_W+GAP)+1.2);
  const RW=back,RD=side+2.2,RH=3.3;
  const spots=[];// her dolap: konum + bakış yönü
  units.forEach((u,i)=>{let x,z,ry;
    if(i<perSide){x=-RW/2+UNIT_D/2+0.02;z=-RD/2+1.4+i*(UNIT_W+GAP)+UNIT_W/2;ry=Math.PI/2}
    else if(i<perSide+backN){const k=i-perSide,tot=Math.min(backN,n-perSide);x=-(tot*(UNIT_W+GAP)-GAP)/2+k*(UNIT_W+GAP)+UNIT_W/2;z=-RD/2+UNIT_D/2+0.02;ry=0}
    else{const k=i-perSide-backN;x=RW/2-UNIT_D/2-0.02;z=-RD/2+1.4+k*(UNIT_W+GAP)+UNIT_W/2;ry=-Math.PI/2}
    u.x=x;u.z=z;u.ry=ry;const dir=new THREE.Vector3(Math.sin(ry),0,Math.cos(ry));u.view=new THREE.Vector3(x,0,z).addScaledVector(dir,2.3);u.dir=dir});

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

  // ---------- dolaplar ve kitaplar ----------
  const bookMeshes=[];let bi=0;
  const plaqueTex=(txt,cnt)=>tex(512,128,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#e3c27a');gr.addColorStop(.5,'#b48a3c');gr.addColorStop(1,'#8a6526');g.fillStyle=gr;g.fillRect(0,0,w,h);g.strokeStyle='#5a4016';g.lineWidth=6;g.strokeRect(8,8,w-16,h-16);
    g.fillStyle='#2a1c08';g.textAlign='center';g.textBaseline='middle';let fs=56;g.font=`600 ${fs}px Georgia, serif`;while(g.measureText(txt).width>w-60&&fs>24){fs--;g.font=`600 ${fs}px Georgia, serif`}g.fillText(txt,w/2,h/2-6);g.font='italic 22px Georgia, serif';g.fillText(cnt+' kitap',w/2,h-24)});
  for(const u of units){const G=new THREE.Group();G.position.set(u.x,0,u.z);G.rotation.y=u.ry;S.add(G);u.group=G;
    const W=UNIT_W,D=UNIT_D;
    box(W,UNIT_H,.02,M.woodDark,0,UNIT_H/2,-D/2+.01,G,false);               // arka
    for(const s of [-1,1])box(.06,UNIT_H+.06,D,M.wood,s*(W/2+.03),(UNIT_H+.06)/2,0,G); // yanlar
    box(W+.2,.08,D+.06,M.wood,0,UNIT_H+.1,.01,G);box(W+.12,.1,D,M.wood,0,.05,0,G);    // taç ve kaide
    for(let r=0;r<=ROWS;r++)box(W,.025,D,M.wood,0,.11+r*ROW_H,0,G);
    const pq=new THREE.Mesh(keep(new THREE.PlaneGeometry(.78,.195)),keep(new THREE.MeshStandardMaterial({map:plaqueTex(u.label,u.total),roughness:.35,metalness:.7})));pq.position.set(0,UNIT_H+.1,D/2+.045);G.add(pq);
    // kitaplar (üst raftan başlar)
    u.rows.forEach((row,ri)=>{let x=-W/2+.05;const y0=.11+(ROWS-1-ri)*ROW_H+.0125;
      for(const b of row){const t=thick(b),h=tall(b),i=bi++;slotOf.set(b.id,i);drawSpine(b,i,colorOf(b));
        const g=keep(new THREE.BoxGeometry(t,h,D-.07));uvBook(g,i);const a=atlases[Math.floor(i/PER_ATLAS)];
        const m=new THREE.Mesh(g,a.m);m.position.set(x+t/2,y0+h/2,.02);m.castShadow=true;m.receiveShadow=true;m.userData={b,unit:u,home:m.position.clone()};
        if(hash(b.id)%23===0&&x+t+.05<W/2){m.rotation.z=-0.06}G.add(m);bookMeshes.push(m);x+=t+.002}});
    }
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
  function saat(k){const s=SAAT[k]||SAAT.aksam;hemi.intensity=s.h;amb.intensity=s.a;win.intensity=s.w;win.color.set(k==='gece'?0x8aa0ff:0xfff3dd);lampLights.forEach(l=>l.intensity=s.lamp);sconces.forEach(l=>l.intensity=s.sc);R.toneMappingExposure=s.exp;S.fog.color.set(s.fog);R.setClearColor(s.fog);try{localStorage.setItem('dk-oda-saat',k)}catch(e){}need()}
  const sk=(()=>{try{return localStorage.getItem('dk-oda-saat')}catch(e){return null}})()||'aksam';$('.oda-saat').value=sk;saat(sk);

  // ---------- kamera ve gezinme ----------
  let yaw=Math.PI,pitch=-.04;const pos=new THREE.Vector3(0,EYE,RD/2-1.2);let target=null,cur=-1;
  const lim=v=>{v.x=Math.max(-RW/2+.6,Math.min(RW/2-.6,v.x));v.z=Math.max(-RD/2+.7,Math.min(RD/2-.5,v.z));return v};
  const applyCam=()=>{C.position.copy(pos);C.rotation.set(0,0,0,'YXZ');C.rotation.order='YXZ';C.rotation.y=yaw;C.rotation.x=pitch};
  const fwd=()=>new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
  function goUnit(i){if(!units.length)return;cur=(i+units.length)%units.length;const u=units[cur];const p=u.view.clone();p.y=EYE;
    const dx=u.x-p.x,dz=u.z-p.z;target={pos:lim(p),yaw:Math.atan2(-dx,-dz),pitch:-.08,t:0,from:{pos:pos.clone(),yaw,pitch}};$('.oda-dolap').textContent=`${u.label} · ${u.books.length}`;need()}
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
    son.innerHTML=L.length?L.map(m=>`<button type="button" data-o="bul" data-id="${esc(m.userData.b.id)}">${esc(m.userData.b.title)}<small>${esc(m.userData.b.author||'')} · ${esc(m.userData.unit.label)}</small></button>`).join(''):'<p>Bulunamadı</p>';son.hidden=false});
  function bul(id){const m=bookMeshes.find(x=>x.userData.b.id===id);if(!m)return;son.hidden=true;ara.value='';ara.blur();
    const u=m.userData.unit,wp=new THREE.Vector3();m.getWorldPosition(wp);const p=wp.clone().addScaledVector(u.dir,1.5);p.y=EYE;
    target={pos:lim(p),yaw:Math.atan2(-(wp.x-p.x),-(wp.z-p.z)),pitch:Math.atan2(wp.y-EYE,1.5)*.9,t:0,from:{pos:pos.clone(),yaw,pitch},then:()=>pull(m)};cur=units.indexOf(u);$('.oda-dolap').textContent=`${u.label} · ${u.books.length}`;need()}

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
  return {kapat,_test:{units,bookMeshes,bul,goUnit,pull:id=>{const m=bookMeshes.find(x=>x.userData.b.id===id);m&&pull(m)}}};
}
