// Manga / çizgi roman arşivleri (CBZ) → PDF. Hem PDF Atölyem hem Kütüphanem kullanır.
// Gerekenler: fflate (unzipSync) ve pdf-lib (PDFLib). Manga.libs(kök) ikisini de yükler.
'use strict';
(function(){
  const IMG=/\.(jpe?g|png|webp|gif|bmp|avif)$/i;
  const SKIP=/(^|\/)(__MACOSX|\.)/;
  const nat=(a,b)=>a.localeCompare(b,'tr',{numeric:true,sensitivity:'base'});
  const loaded={};
  function load(src){return loaded[src]||(loaded[src]=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{delete loaded[src];no(new Error('Dosya yüklenemedi: '+src))};document.head.appendChild(s)}))}
  async function libs(root){root=root||'';if(!window.fflate)await load(root+'lib/conv/fflate.min.js');if(!window.PDFLib)await load(root+'lib/pdf-lib.min.js');return{fflate:window.fflate,PDFLib:window.PDFLib}}

  function kind(bytes){const b=bytes;if(!b||b.length<4)return'';
    if(b[0]===0x50&&b[1]===0x4b)return'zip';if(b[0]===0x52&&b[1]===0x61&&b[2]===0x72&&b[3]===0x21)return'rar';if(b[0]===0x37&&b[1]===0x7a&&b[2]===0xbc)return'7z';return''}
  const isComicName=n=>/\.(cbz|cbr|cb7)$/i.test(n||'');

  // Arşivde EPUB işareti yoksa ve görsel varsa çizgi romandır.
  function zipIsComic(fflate,bytes){try{let img=0,epub=false;const z=fflate.unzipSync(bytes,{filter:f=>{if(f.name==='mimetype'||/^META-INF\/container\.xml$/i.test(f.name))epub=true;if(IMG.test(f.name)&&!SKIP.test(f.name))img++;return false}});return!epub&&img>0}catch(e){return false}}

  async function toJpeg(bytes,mime){const bmp=await createImageBitmap(new Blob([bytes],{type:mime}));
    const c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(bmp,0,0);bmp.close&&bmp.close();
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.9));c.width=c.height=0;return new Uint8Array(await blob.arrayBuffer())}
  const mimeOf=n=>/\.png$/i.test(n)?'image/png':/\.jpe?g$/i.test(n)?'image/jpeg':/\.webp$/i.test(n)?'image/webp':/\.gif$/i.test(n)?'image/gif':/\.avif$/i.test(n)?'image/avif':'image/bmp';
  // Uzantı yanlış olabilir: içeriğe bak.
  const sniff=b=>b[0]===0xff&&b[1]===0xd8?'jpg':b[0]===0x89&&b[1]===0x50?'png':'';

  async function comicToPdf(bytes,{onProg,title}={}){
    const k=kind(bytes);
    if(k==='rar')throw new Error('Bu dosya CBR (RAR) biçiminde. Şimdilik sadece CBZ açılabiliyor; dosyayı bir arşiv uygulamasıyla açıp ZIP/CBZ olarak yeniden sıkıştırırsan çalışır.');
    if(k==='7z')throw new Error('Bu dosya CB7 (7-Zip) biçiminde. Şimdilik sadece CBZ açılabiliyor.');
    if(k!=='zip')throw new Error('Dosya bir CBZ arşivi gibi görünmüyor.');
    const{fflate,PDFLib}=await libs(Manga.root);
    const z=fflate.unzipSync(bytes,{filter:f=>IMG.test(f.name)&&!SKIP.test(f.name)});
    const names=Object.keys(z).sort(nat);if(!names.length)throw new Error('Arşivde sayfa görseli bulunamadı.');
    const doc=await PDFLib.PDFDocument.create();if(title)doc.setTitle(title);doc.setCreator('Dijital Kütüphanem');
    const W=595;
    for(let i=0;i<names.length;i++){onProg&&onProg(i,names.length);const n=names[i];let b=z[n];delete z[n];
      let im;const s=sniff(b);
      try{im=s==='jpg'?await doc.embedJpg(b):s==='png'?await doc.embedPng(b):await doc.embedJpg(await toJpeg(b,mimeOf(n)))}
      catch(e){try{im=await doc.embedJpg(await toJpeg(b,mimeOf(n)))}catch(e2){continue}}
      const h=W*im.height/im.width;const p=doc.addPage([W,h]);p.drawImage(im,{x:0,y:0,width:W,height:h});
      if(i%8===7)await new Promise(r=>setTimeout(r,0))}
    if(!doc.getPageCount())throw new Error('Sayfa görselleri okunamadı.');
    onProg&&onProg(names.length,names.length);
    return await doc.save({useObjectStreams:true})}

  window.Manga={root:'',libs,kind,isComicName,zipIsComic,comicToPdf};
})();
