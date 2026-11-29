// PDF Atölyem — e-kitap dönüştürmeleri: PDF → EPUB, EPUB → PDF, Manga (CBZ) → PDF
'use strict';
IC.book='<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>';
IC.manga='<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 11h9M12 3v18M12 15h9"/>';
T.push(
  {id:'epub2pdf',cat:'to',name:'EPUB → PDF',icon:'book',col:'#c2410c',d:'E-kitabı sayfalı PDF yap; yazdırmak ve not almak için.'},
  {id:'cbz2pdf',cat:'to',name:'Manga / Çizgi roman → PDF',icon:'manga',col:'#be185d',d:'CBZ arşivindeki sayfaları tek PDF yap.'},
  {id:'pdf2epub',cat:'from',name:'PDF → EPUB',icon:'book',col:'#c2410c',d:'iPad\'de rahat okunan, yazı boyutu ayarlanan e-kitaba çevir.'});

/* ---------- ortak: zip içinden dosya bulma ---------- */
const EK={
  norm(p){const out=[];for(const s of p.split('/')){if(s==='..')out.pop();else if(s&&s!=='.')out.push(s)}return out.join('/')},
  join(dir,rel){if(/^[a-z]+:/i.test(rel))return rel;return EK.norm(dir+rel.split('#')[0])},
  get(z,p){if(z[p])return z[p];try{const d=decodeURIComponent(p);if(z[d])return z[d]}catch(e){}const l=p.toLowerCase();const k=Object.keys(z).find(k=>k.toLowerCase()===l);return k?z[k]:null},
  mime:n=>/\.png$/i.test(n)?'image/png':/\.jpe?g$/i.test(n)?'image/jpeg':/\.gif$/i.test(n)?'image/gif':/\.webp$/i.test(n)?'image/webp':/\.svg$/i.test(n)?'image/svg+xml':'application/octet-stream',
  dataUrl(bytes,mime){let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return'data:'+mime+';base64,'+btoa(s)},
  esc:s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'')
};

/* ===================== EPUB → PDF ===================== */
async function epubToPdf(bytes,{onProg}={}){const F=await libFflate();const z=F.unzipSync(bytes);const td=new TextDecoder();
  const cont=EK.get(z,'META-INF/container.xml');if(!cont)throw new Error('Bu dosya geçerli bir EPUB değil (container.xml yok).');
  const opfPath=(td.decode(cont).match(/full-path\s*=\s*"([^"]+)"/)||[])[1];const opfB=opfPath&&EK.get(z,opfPath);if(!opfB)throw new Error('EPUB içindeki kitap bilgisi (OPF) bulunamadı.');
  const opf=new DOMParser().parseFromString(td.decode(opfB),'application/xml');const base=opfPath.replace(/[^/]*$/,'');
  const man={};for(const it of opf.getElementsByTagNameNS('*','item'))man[it.getAttribute('id')]={href:it.getAttribute('href'),type:it.getAttribute('media-type')||''};
  const spine=[...opf.getElementsByTagNameNS('*','itemref')].map(r=>man[r.getAttribute('idref')]).filter(m=>m&&/html|xml/i.test(m.type));
  const tEl=opf.getElementsByTagNameNS('*','title')[0];const title=tEl?tEl.textContent.trim():'';
  if(!spine.length)throw new Error('EPUB\'da okunacak bölüm bulunamadı.');
  {const enc=EK.get(z,'META-INF/encryption.xml');const drm=(enc&&/URI="[^"]+\.(x?html?|xml)"/i.test(td.decode(enc)))||EK.get(z,'META-INF/sinf.xml')||EK.get(z,'META-INF/rights.xml');
    if(drm)throw new Error('Bu EPUB kopya korumalı (DRM). Korumalı kitaplar dönüştürülemez.')}
  let html='';const parts=[];
  for(let i=0;i<spine.length;i++){onProg&&onProg(i,spine.length);const path=EK.join(base,spine[i].href);const b=EK.get(z,path);if(!b)continue;const dir=path.replace(/[^/]*$/,'');
    let src=td.decode(b);let d=new DOMParser().parseFromString(src,'application/xhtml+xml');if(d.querySelector('parsererror')||!d.body)d=new DOMParser().parseFromString(src,'text/html');
    const body=d.body||d.documentElement;if(!body)continue;
    body.querySelectorAll('script,style,link,noscript').forEach(e=>e.remove());
    // SVG içindeki kapak görselleri → <img>
    body.querySelectorAll('svg').forEach(s=>{const im=s.querySelector('image');if(im){const h=im.getAttribute('xlink:href')||im.getAttributeNS('http://www.w3.org/1999/xlink','href')||im.getAttribute('href');if(h){const n=d.createElement('img');n.setAttribute('src',h);s.replaceWith(n);return}}s.remove()});
    body.querySelectorAll('img').forEach(im=>{const s=im.getAttribute('src')||'';if(!s||/^data:/i.test(s))return;const p=EK.join(dir,s);const ib=EK.get(z,p);if(!ib){im.remove();return}const m=EK.mime(p);if(m==='image/svg+xml'){im.remove();return}im.setAttribute('src',EK.dataUrl(ib,m))});
    body.querySelectorAll('a').forEach(a=>a.removeAttribute('href'));
    const inner=body.innerHTML.trim();if(inner)parts.push(inner);if(i%5===4)await sleep(0)}
  html=parts.join('<div style="page-break-before:always"></div>');
  onProg&&onProg(spine.length,spine.length,'pdf');
  return{pdf:await htmlToPdf(`<html><head><title>${EK.esc(title)}</title></head><body>${html}</body></html>`,{title}),title}}

/* ===================== PDF → EPUB ===================== */
function epubBuild({title,author,chapters,cover,images=[]},F){const enc=new TextEncoder();const uid='urn:uuid:'+(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36));
  const now=new Date().toISOString().replace(/\.\d+Z$/,'Z');const E=EK.esc;
  const css='body{font-family:Georgia,serif;line-height:1.55;margin:0 4%}p{margin:0 0 .6em;text-indent:1.2em;text-align:justify}p.c{text-align:center;text-indent:0}p.n{text-indent:0}h1,h2,h3{font-family:Helvetica,Arial,sans-serif;line-height:1.25;margin:1.2em 0 .6em;text-indent:0}h1{font-size:1.6em}h2{font-size:1.3em}h3{font-size:1.1em}img.pg{display:block;width:100%;height:auto;margin:0 auto}.cov{text-align:center;margin:0;padding:0}.cov img{max-width:100%;max-height:100vh}';
  const xhtml=(t,body)=>`<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="tr" lang="tr"><head><meta charset="utf-8"/><title>${E(t)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>${body}</body></html>`;
  const files={mimetype:[enc.encode('application/epub+zip'),{level:0}],
    'META-INF/container.xml':enc.encode('<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    'OEBPS/style.css':enc.encode(css)};
  const man=['<item id="css" href="style.css" media-type="text/css"/>','<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>','<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>'];const spine=[];
  if(cover){files['OEBPS/cover.jpg']=cover;man.push('<item id="cover-image" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>');
    files['OEBPS/cover.xhtml']=enc.encode(xhtml('Kapak','<div class="cov"><img src="cover.jpg" alt="Kapak"/></div>'));man.push('<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>');spine.push('<itemref idref="cover" linear="yes"/>')}
  images.forEach((im,k)=>{files['OEBPS/'+im.name]=im.bytes;man.push(`<item id="im${k}" href="${im.name}" media-type="image/jpeg"/>`)});
  chapters.forEach((c,k)=>{const n=`c${String(k+1).padStart(3,'0')}.xhtml`;c.file=n;files['OEBPS/'+n]=enc.encode(xhtml(c.title,c.html));man.push(`<item id="c${k}" href="${n}" media-type="application/xhtml+xml"/>`);spine.push(`<itemref idref="c${k}"/>`)});
  files['OEBPS/nav.xhtml']=enc.encode(xhtml('İçindekiler',`<nav epub:type="toc" id="toc"><h1>İçindekiler</h1><ol>${chapters.map(c=>`<li><a href="${c.file}">${E(c.title)}</a></li>`).join('')}</ol></nav>`));
  files['OEBPS/toc.ncx']=enc.encode(`<?xml version="1.0" encoding="UTF-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${uid}"/></head><docTitle><text>${E(title)}</text></docTitle><navMap>${chapters.map((c,k)=>`<navPoint id="n${k}" playOrder="${k+1}"><navLabel><text>${E(c.title)}</text></navLabel><content src="${c.file}"/></navPoint>`).join('')}</navMap></ncx>`);
  files['OEBPS/content.opf']=enc.encode(`<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="tr"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${uid}</dc:identifier><dc:title>${E(title)}</dc:title>${author?`<dc:creator>${E(author)}</dc:creator>`:''}<dc:language>tr</dc:language><meta property="dcterms:modified">${now}</meta>${cover?'<meta name="cover" content="cover-image"/>':''}</metadata><manifest>${man.join('')}</manifest><spine toc="ncx">${spine.join('')}</spine></package>`);
  return F.zipSync(files,{level:6})}

async function pageJpeg(pdf,i,width){const pg=await pdf.getPage(i+1);const v1=pg.getViewport({scale:1});const vp=pg.getViewport({scale:width/v1.width});
  const c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  await pg.render({canvasContext:x,viewport:vp}).promise;const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));c.width=c.height=0;pg.cleanup();return new Uint8Array(await b.arrayBuffer())}

async function pdfToEpub(bytes,{mode='text',ocr=false,title,author,onProg}={}){const F=await libFflate();const pdf=await openPdf(bytes);const n=pdf.numPages;const E=EK.esc;
  let meta={};try{meta=(await pdf.getMetadata()).info||{}}catch(e){}
  title=title||meta.Title||'Kitap';author=author||meta.Author||'';
  const cover=await pageJpeg(pdf,0,900);
  if(mode==='image'){const images=[],chapters=[];
    for(let i=0;i<n;i++){onProg&&onProg(i,n,0);const nm=`p${String(i+1).padStart(4,'0')}.jpg`;images.push({name:nm,bytes:await pageJpeg(pdf,i,1100)});
      chapters.push({title:`Sayfa ${i+1}`,html:`<div class="cov"><img class="pg" src="${nm}" alt="Sayfa ${i+1}"/></div>`})}
    return{data:epubBuild({title,author,chapters,cover,images},F),pages:n}}
  // Metin: satırları paragraflara, büyük satırları başlıklara çevir; sayfa sonunda yarım kalan paragrafı birleştir.
  const paras=[];let ocrPages=0;
  for(let i=0;i<n;i++){onProg&&onProg(i,n,0);const S=await pdfStructure(pdf,i,{ocr,onProg:p=>onProg&&onProg(i,n,p)});if(S.ocrUsed)ocrPages++;
    const lines=S.lines.filter(l=>!/^\s*[-–—]?\s*\d{1,4}\s*[-–—]?\s*$/.test(l.text));if(!lines.length)continue;
    const sizes=lines.map(l=>l.size).sort((a,b)=>a-b);const bodySize=sizes[Math.floor(sizes.length/2)]||11;const left=Math.min(...lines.map(l=>l.x));
    let cur=null,first=true;
    for(const l of lines){const gap=cur?l.y-cur.lastY:0;const big=l.size>bodySize*1.18;const center=Math.abs((l.x+l.x2)/2-S.w/2)<S.w*.04&&l.x-left>S.w*.12;const indent=l.x-left>bodySize*.8&&!center;
      const joinable=cur&&!big&&!cur.big&&!indent&&gap<l.size*(S.ocrUsed?2.6:1.75)&&Math.abs(l.size-cur.size)<Math.max(1,cur.size*(S.ocrUsed?.42:.08))&&!cur.center&&!center&&!/^[•\-–·▪◦]\s/.test(l.text);
      if(joinable){cur.text=/-$/.test(cur.text)?cur.text.slice(0,-1)+l.text:cur.text+' '+l.text;cur.lastY=l.y}
      else{const prev=paras[paras.length-1];
        // önceki sayfadan devam eden paragraf
        if(first&&prev&&!prev.big&&!big&&!center&&!indent&&!/[.!?…:;"”»)]\s*$/.test(prev.text)&&Math.abs(prev.size-l.size)<Math.max(1,prev.size*.1)){cur=prev;cur.text=/-$/.test(cur.text)?cur.text.slice(0,-1)+l.text:cur.text+' '+l.text;cur.lastY=l.y}
        else{cur={text:l.text,size:l.size,big,head:big&&l.size>bodySize*1.35,center,bold:l.bold,italic:l.italic,lastY:l.y,page:i};paras.push(cur)}}
      first=false}
    if(i%4===3)pdf.getPage(i+1).then(p=>p.cleanup())}
  onProg&&onProg(n,n,0);
  if(!paras.length)throw new Error('PDF\'te okunabilir metin bulunamadı. Taranmış bir kitapsa "OCR" seçeneğini aç ya da "Sayfaları görsel olarak koy" düzenini seç.');
  // bölümlere ayır: büyük başlıklarda (ve en geç ~25 sayfada) yeni bölüm
  const chapters=[];let ch=null,chars=0;
  const open=t=>{ch={title:t,html:''};chapters.push(ch);chars=0};
  for(const p of paras){const t=p.text.replace(/\s+/g,' ').trim();if(!t)continue;
    if(p.head&&(!ch||chars>1500))open(t.slice(0,80));else if(!ch)open(title);else if(ch.startPage!=null&&p.page-ch.startPage>25&&!p.big&&chars>20000)open(`${title} · ${chapters.length+1}`);
    if(ch.startPage==null)ch.startPage=p.page;
    let inner=E(t);if(p.bold&&!p.big)inner=`<b>${inner}</b>`;if(p.italic)inner=`<i>${inner}</i>`;
    ch.html+=p.big?`<${p.head?'h2':'h3'}>${E(t)}</${p.head?'h2':'h3'}>`:`<p${p.center?' class="c"':''}>${inner}</p>`;chars+=t.length}
  return{data:epubBuild({title,author,chapters,cover},F),pages:n,chapters:chapters.length,ocrPages}}

/* ===================== Araç ekranları ===================== */
async function toolPdf2epub(t){const body=toolShell(t);
  const run=async list=>{const f=list[0];let m={};try{const p=await openPdf(f.bytes);m=(await p.getMetadata()).info||{}}catch(e){}
    body.innerHTML=`<div class="card"><b>${esc(f.name)}</b><p style="color:var(--tx2);margin:6px 0 12px">Metin ağırlıklı kitaplarda en iyi sonucu verir: paragraflar akar, yazı boyutunu okurken değiştirebilirsin. İki sütunlu sayfalar, tablolar ve görseller sadeleşir. Çizgi roman, dergi ya da taranmış kitaplar için "Sayfaları görsel olarak koy" daha iyidir.</p>
      <div class="opts"><label class="fld">Kitap adı<input id="eT" value="${esc(m.Title||baseName(f.name))}"></label><label class="fld">Yazar<input id="eA" value="${esc(m.Author||'')}"></label>
      <label class="fld">Düzen<select id="eM"><option value="text">Akan metin (önerilen)</option><option value="image">Sayfaları görsel olarak koy</option></select></label></div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="eO"> Taranmış sayfalarda OCR ile metni tanı (yavaş)</label></div>`;
    bar('',`<button class="btn pri" id="eGo">${ic('book')} EPUB'a çevir</button>`);
    $('#eGo').onclick=async()=>{const opt={mode:$('#eM').value,ocr:$('#eO').checked,title:$('#eT').value.trim(),author:$('#eA').value.trim(),onProg:progMsg};clearBar();Busy.show('Hazırlanıyor…');let r;
      try{r=await pdfToEpub(f.bytes,opt)}catch(e){Busy.hide();alertBox('Çevrilemedi',esc(errText(e)));return run(list)}Busy.hide();
      resultStage(body,[{name:(opt.title||baseName(f.name)).replace(/[\\/:*?"<>|]/g,'').slice(0,90)+'.epub',data:r.data}],{msg:'EPUB hazır'+(r.chapters?` · ${r.chapters} bölüm`:` · ${r.pages} sayfa`)+(r.ocrPages?` · ${r.ocrPages} sayfada OCR`:''),again:start})}};
  const start=()=>{clearBar();pickStage(body,{},run)};const q=await fromQueryDoc();q?run([q]):start()}

async function toolEpub2pdf(t){const body=toolShell(t);const start=()=>{clearBar();officeStage(body,{accept:'.epub,application/epub+zip',exts:/\.epub$/i,title:'EPUB e-kitabı seç',hint:'Metin, başlıklar, kalın/italik ve görseller aktarılır; her bölüm yeni sayfadan başlar. Kopya korumalı (DRM) kitaplar dönüştürülemez.'},async f=>{
    Busy.show('Hazırlanıyor…');let r;try{r=await epubToPdf(f.bytes,{onProg:(i,n,s)=>{Busy.msg(s?'PDF sayfaları diziliyor…':`Bölüm ${Math.min(i+1,n)} / ${n} okunuyor…`);Busy.prog(i/n)}})}catch(e){Busy.hide();alertBox('Çevrilemedi',esc(errText(e)));return start()}Busy.hide();
    resultStage(body,[{name:(r.title||f.name.replace(/\.epub$/i,'')).replace(/[\\/:*?"<>|]/g,'').slice(0,90)+'.pdf',data:r.pdf}],{msg:'E-kitap PDF oldu',again:start})})};start()}

async function toolCbz2pdf(t){const body=toolShell(t);const start=()=>{clearBar();officeStage(body,{accept:'.cbz,.cbr,.zip,application/vnd.comicbook+zip,application/zip',exts:/\.(cbz|cbr|cb7|zip)$/i,title:'Manga / çizgi roman dosyasını seç',hint:'CBZ (ya da içinde sayfa görselleri olan ZIP) dosyalarını destekler. Sayfalar dosya adı sırasıyla dizilir. CBR (RAR) şimdilik desteklenmiyor.'},async f=>{
    Busy.show('Sayfalar okunuyor…');let pdf;const nm=f.name.replace(/\.(cbz|cbr|cb7|zip)$/i,'');
    try{pdf=await Manga.comicToPdf(f.bytes,{title:nm,onProg:(i,n)=>{Busy.msg(`Sayfa ${Math.min(i+1,n)} / ${n}`);Busy.prog(i/n)}})}catch(e){Busy.hide();alertBox('Çevrilemedi',esc(errText(e)));return start()}Busy.hide();
    resultStage(body,[{name:nm+'.pdf',data:pdf}],{msg:'Manga PDF oldu',again:start})})};start()}

Object.assign(RUN,{pdf2epub:toolPdf2epub,epub2pdf:toolEpub2pdf,cbz2pdf:toolCbz2pdf});
