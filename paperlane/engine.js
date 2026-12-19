// All geometry uses page-relative coordinates. Canvas pixels are only for rendering.
export const clamp=(v,min=0,max=1)=>Math.min(max,Math.max(min,v));
export const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
export function surface(w,h,opaque=false){
  const c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(w)); c.height=Math.max(1,Math.round(h));
  if(opaque){const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)}
  return c;
}
export const release=c=>{c.width=c.height=1};
export function encode(c,type='image/png',quality=0.92){
  return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('设备内存不足，请减小尺寸后重试')),type,quality));
}
export async function decode(blob){
  const img=new Image(), url=typeof blob==='string'?blob:URL.createObjectURL(blob);
  try{
    img.src=url;await img.decode();
    if(!img.naturalWidth)throw Error();
    return img;
  }catch{throw Error('图片无法解码，请尝试 JPG 或 PNG')}
  finally{if(typeof blob!=='string')URL.revokeObjectURL(url)}
}
export function resize(img,limit,turn=0){
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height,k=Math.min(1,limit/Math.max(w,h));
  const c=surface((turn%2?h:w)*k,(turn%2?w:h)*k,true),ctx=c.getContext('2d');
  ctx.save();ctx.translate(c.width/2,c.height/2);ctx.rotate(turn*Math.PI/2);
  ctx.imageSmoothingQuality='high';ctx.drawImage(img,-w*k/2,-h*k/2,w*k,h*k);ctx.restore();
  return c;
}
export const corners=()=>[[0,0],[1,0],[1,1],[0,1]];
export function validQuad(q){
  return q.every(([x,y],i)=>{
    const [a,b]=q[(i+1)%4], [u,v]=q[(i+2)%4];
    return (a-x)*(v-b)-(b-y)*(u-a)>.004;
  });
}
// Estimate the page silhouette against its surround. Refuse a weak detection.
export function detect(c){
  const small=resize(c,320),{width:w,height:h}=small,ctx=small.getContext('2d');
  const p=ctx.getImageData(0,0,w,h).data,y=new Uint8Array(w*h),hist=new Uint32Array(256);
  release(small);
  let total=0;
  for(let i=0;i<y.length;i++){
    y[i]=(p[4*i]*77+p[4*i+1]*150+p[4*i+2]*29)>>8;
    total+=y[i];hist[y[i]]++;
  }
  let sum=0,n=0,best=0,t=0;
  for(let i=0;i<255;i++){
    n+=hist[i];sum+=hist[i]*i;
    if(!n||n===y.length)continue;
    const variance=n*(y.length-n)*(sum/n-(total-sum)/(y.length-n))**2;
    if(variance>best){best=variance;t=i}
  }
  if(!best)return null;
  const q=corners(),score=[-Infinity,-Infinity,-Infinity,-Infinity];
  let count=0;
  for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
    const m=j*w+i;
    if(y[m]<=t||y[m-1]<=t||y[m+1]<=t||y[m-w]<=t||y[m+w]<=t)continue;
    count++;
    const a=i/w,b=j/h,dist=[-a-b,a-b,a+b,b-a];
    for(let k=0;k<4;k++)if(dist[k]>score[k]){score[k]=dist[k];q[k]=[a,b]}
  }
  const area=q.reduce((s,[x,y],i)=>s+x*q[(i+1)%4][1]-y*q[(i+1)%4][0],0)/2;
  if(count/(w*h)<.10||area>.95||area<.12||!validQuad(q))return null;
  return q.map(([x,y],i)=>[clamp(x+(i===0||i===3?-1:1)/w),clamp(y+(i<2?-1:1)/h)]);
}
// Project the unit square onto a convex quadrilateral, sampling bilinearly.
export function rectify(c,q){
  if(!validQuad(q))throw Error('请把四个圆点分别放在纸张四角');
  const w=c.width,h=c.height;
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q.map(([x,y])=>[x*(w-1),y*(h-1)]);
  const dx=x0-x1+x2-x3,dy=y0-y1+y2-y3;
  const det=(x1-x2)*(y3-y2)-(x3-x2)*(y1-y2);
  const g=(dx*(y3-y2)-dy*(x3-x2))/det,k=(dy*(x1-x2)-dx*(y1-y2))/det;
  const a=x1-x0+g*x1,b=x3-x0+k*x3,d=y1-y0+g*y1,e=y3-y0+k*y3;
  const dw=Math.max(Math.hypot(x1-x0,y1-y0),Math.hypot(x2-x3,y2-y3))+1;
  const dh=Math.max(Math.hypot(x3-x0,y3-y0),Math.hypot(x2-x1,y2-y1))+1;
  const scale=Math.min(1,2400/Math.max(dw,dh));
  const dest=surface(dw*scale,dh*scale),ctx=dest.getContext('2d');
  const source=c.getContext('2d').getImageData(0,0,w,h).data,out=ctx.createImageData(dest.width,dest.height);
  let r=0;
  for(let j=0;j<dest.height;j++){
    const v=j/Math.max(1,dest.height-1);
    for(let i=0;i<dest.width;i++){
      const u=i/Math.max(1,dest.width-1),z=1+g*u+k*v;
      const x=clamp((a*u+b*v+x0)/z,0,w-1.001),y=clamp((d*u+e*v+y0)/z,0,h-1.001);
      const ix=x|0,iy=y|0,fx=x-ix,fy=y-iy;
      let idx=(iy*w+ix)*4;
      for(let l=0;l<3;l++,idx++){
        out.data[r++]=(source[idx]*(1-fx)+source[idx+4]*fx)*(1-fy)+(source[idx+w*4]*(1-fx)+source[idx+w*4+4]*fx)*fy;
      }
      out.data[r++]=255;
    }
  }
  ctx.putImageData(out,0,0);
  return dest;
}
function applyTone(c,mode){
  if(!mode||mode==='normal')return;
  const ctx=c.getContext('2d'),buf=ctx.getImageData(0,0,c.width,c.height),p=buf.data;
  for(let i=0;i<p.length;i+=4){
    if(mode==='clear'){
      for(let j=i;j<i+3;j++)p[j]=(p[j]-110)*1.35+120;
    }else{
      const l=p[i]*.299+p[i+1]*.587+p[i+2]*.114;
      p[i]=p[i+1]=p[i+2]=mode==='bw'?(l<155?0:255):l;
    }
  }
  ctx.putImageData(buf,0,0);
}
export async function render(page,max=2400,watermark=null){
  const img=await decode(page.blob),c=resize(img,max),{width:w,height:h}=c,ctx=c.getContext('2d');
  applyTone(c,page.tone);
  for(const m of page.marks){
    if(m.kind==='ink')ctx.drawImage(await decode(m.src),m.x*w,m.y*h,m.w*w,m.h*h);
    if(m.kind==='type'){
      ctx.fillStyle=m.color;ctx.textBaseline='middle';ctx.font='500 '+m.h*h*.8+'px sans-serif';
      ctx.fillText(m.text,m.x*w,(m.y+m.h/2)*h,m.w*w);
    }
  }
  if(watermark?.text){
    ctx.save();ctx.fillStyle='#223348';ctx.globalAlpha=watermark.opacity;
    const unit=Math.min(w,h);
    ctx.font='600 '+unit*.048+'px sans-serif';ctx.textAlign='center';
    ctx.translate(w/2,h/2);ctx.rotate(-Math.PI/7);
    const spacing=unit*.39;
    for(let j=-Math.ceil(h/spacing);j<=Math.ceil(h/spacing);j++)
      for(let i=-Math.ceil(w/unit);i<=Math.ceil(w/unit);i++)
        ctx.fillText(watermark.text,(i+(j%2)*.5)*unit*.86,j*spacing,unit*.7);
    ctx.restore();
  }
  // Opaque, outward-rounded rectangles are baked into the final image, including OCR input.
  for(const m of page.marks)if(m.kind==='mask'){
    ctx.fillStyle='#101113';
    ctx.fillRect(Math.floor(m.x*w),Math.floor(m.y*h),Math.ceil(m.w*w)+1,Math.ceil(m.h*h)+1);
  }
  return c;
}
export async function makePage(c){
  if(c.width<8||c.height<8)throw Error('图片太小，请换一张');
  const thumb=resize(c,224);
  const page={id:crypto.randomUUID(),w:c.width,h:c.height,thumb:thumb.toDataURL('image/jpeg',.78),
    blob:await encode(c,'image/jpeg',.967),marks:[],tone:'normal'};
  release(thumb);return page;
}
let pdfModule;
export async function importFiles(files,remaining,report){
  const result=[];
  if(files.length>remaining)throw Error('每份文稿最多 24 页，请分批处理');
  for(const file of files){
    if(file.size>55*1024*1024)throw Error('单个文件请控制在 55 MB 以内');
    report('正在读取第 '+(result.length+1)+' 页');await tick();
    if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
      pdfModule??=await import('./vendor/pdf.min.mjs');
      pdfModule.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
      const task=pdfModule.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,
        useSystemFonts:true,useWasm:false,enableXfa:false,maxImageSize:25000000});
      try{
        const pdf=await task.promise;
        if(result.length+pdf.numPages>remaining)throw Error('每份文稿最多 24 页，请分批处理');
        for(let i=1;i<=pdf.numPages;i++){
          const page=await pdf.getPage(i),base=page.getViewport({scale:1});
          const viewport=page.getViewport({scale:Math.min(3.5,2300/Math.max(base.width,base.height))});
          report('正在打开 PDF · '+i+' / '+pdf.numPages);
          const c=surface(viewport.width,viewport.height,true);
          await page.render({canvasContext:c.getContext('2d'),viewport,annotationMode:pdfModule.AnnotationMode.ENABLE}).promise;
          result.push(await makePage(c));release(c);page.cleanup();
        }
      }catch(e){
        if(e.name==='PasswordException')throw Error('请先解除 PDF 的密码保护，再导入');
        if(e.message?.includes('24 页'))throw e;
        throw Error('无法打开此 PDF，请检查文件或换一个版本');
      }finally{await task.destroy()}
    }else{
      if(/svg/i.test(file.type)||/\.svg$/i.test(file.name))throw Error('请使用照片、PNG、WebP 或 PDF');
      const img=await decode(file),c=resize(img,2400);
      result.push(await makePage(c));release(c);
    }
  }
  return result;
}
// Write an image-only PDF. No source PDF objects, annotations, EXIF or hidden text survive.
export function packPdf(images,a4=false){
  const chunks=[],offsets=[0];let pos=0;
  function append(part){chunks.push(part);pos+=typeof part==='string'?part.length:part.size}
  function obj(id,value){offsets[id]=pos;append(id+' 0 obj\n'+value+'\nendobj\n')}
  append('%PDF-1.4\n%Paperlane\n');
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(i*3+3)+' 0 R').join(' ')+'] >>');
  const num=n=>Number(n.toFixed(3));
  images.forEach(({width:w,height:h,blob},i)=>{
    const id=i*3+3;
    let W=w*.5,H=h*.5;
    if(a4)[W,H]=w>h?[841.89,595.28]:[595.28,841.89];
    const k=Math.min(W/w,H/h),sw=w*k,sh=h*k;
    const draw='q\n'+[sw,0,0,sh,(W-sw)/2,(H-sh)/2].map(num).join(' ')+' cm\n/Im0 Do\nQ\n';
    obj(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+num(W)+' '+num(H)+'] /Resources << /XObject << /Im0 '+(id+2)+' 0 R >> >> /Contents '+(id+1)+' 0 R >>');
    obj(id+1,'<< /Length '+draw.length+' >>\nstream\n'+draw+'endstream');
    offsets[id+2]=pos;
    append((id+2)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+blob.size+' >>\nstream\n');
    append(blob);append('\nendstream\nendobj\n');
  });
  const xref=pos;
  append('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for(const offset of offsets.slice(1))append(String(offset).padStart(10,'0')+' 00000 n \n');
  append('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'});
}
export async function output(doc,kind,size,quality,a4,report,trim=false){
  const all=doc.pages,items=kind==='jpg'||kind==='png'?[all[doc.index]]:all;
  if(kind==='long'){
    const cuts=trim?await strips(items,report):items.map(()=>0);
    const ratios=items.reduce((sum,p,i)=>sum+(1-cuts[i])*p.h/p.w,0);
    const w=Math.floor(Math.min(size,Math.max(...items.map(p=>p.w)),Math.sqrt(12500000/ratios),15500/ratios));
    if(w<128)throw Error('拼接后过长，请减少页数');
    const heights=items.map((p,i)=>Math.max(1,Math.round(w*p.h/p.w*(1-cuts[i]))));
    const out=surface(w,heights.reduce((a,b)=>a+b,0),true),ctx=out.getContext('2d');
    let y=0;
    for(const [i,page] of items.entries()){
      report('拼接第 '+(i+1)+' 页');
      const c=await render(page,2400,doc.watermark);
      const start=Math.floor(c.height*cuts[i]);ctx.drawImage(c,0,start,c.width,c.height-start,0,y,w,heights[i]);release(c);y+=heights[i];
    }
    const jpg=await encode(out,'image/jpeg',quality);release(out);return jpg;
  }
  const images=[];
  for(const [i,page] of items.entries()){
    report('生成第 '+(i+1)+' / '+items.length+' 页');await tick();
    const c=await render(page,size,doc.watermark);
    const blob=await encode(c,kind==='png'?'image/png':'image/jpeg',quality);
    images.push({width:c.width,height:c.height,blob});release(c);
  }
  return kind==='pdf'?packPdf(images,a4):images[0].blob;
}

// Match the bottom of the previous screenshot against the top of the next.
// Keep ambiguous or low-detail regions intact rather than trimming them.
export function overlapRows(prev,next,width){
  const H=prev.length/width,h=next.length/width;
  const min=Math.max(14,Math.floor(Math.min(H,h)*.07));
  const max=Math.floor(Math.min(H,h)*.85);
  let best=Infinity,second=Infinity,rows=0;
  for(let n=min;n<=max;n++){
    let sum=0,detail=0,edges=0;
    const count=Math.min(n,48);
    for(let k=0;k<count;k++){
      const j=Math.floor(k*n/count),a=(H-n+j)*width,b=j*width;
      let delta=0;
      for(let x=1;x<width-1;x++){
        const v=prev[a+x],u=next[b+x];
        sum+=Math.abs(v-u);
        delta+=Math.abs(u-next[b+x-1]);
      }
      if(delta>width*3)detail++;
      edges+=delta;
    }
    const size=count*(width-2),score=sum/size;
    if(detail<Math.max(4,count*.18)||edges/size<2.5)continue;
    if(score<best){if(Math.abs(n-rows)>2)second=best;best=score;rows=n}
    else if(Math.abs(n-rows)>2)second=Math.min(second,score);
  }
  return best<6&&best<second*.65?rows:0;
}
async function strips(pages,report){
  const result=[0],width=160;
  let prev=null;
  for(const [i,page] of pages.entries()){
    report('比对截图 · '+(i+1)+' / '+pages.length);
    const h=Math.round(width*page.h/page.w);
    if(h<35||h>1600){if(i)result.push(0);prev=null;continue}
    const c=await render(page,1200);
    const tiny=surface(width,h),ctx=tiny.getContext('2d');
    ctx.drawImage(c,0,0,width,h);release(c);
    const rgba=ctx.getImageData(0,0,width,h).data;release(tiny);
    const gray=new Uint8Array(width*h);
    for(let j=0;j<gray.length;j++)gray[j]=(rgba[4*j]*3+rgba[4*j+1]*6+rgba[4*j+2])/10;
    if(i)result.push(prev?overlapRows(prev,gray,width)/h:0);
    prev=gray;
  }
  return result;
}

// Preserve line breaks, indentation, Latin words, numbers and tab-separated columns.
export function tidyOcr(text){
  return text
    .replace(/([\p{Script=Han}，。；：！？、（《「『]) +(?=[\p{Script=Han}，。；：！？、）》」』])/gu,'$1')
    .replace(/(\p{Script=Han}) +([,.!?;:])(?= *\p{Script=Han}) */gu,'$1$2');
}
