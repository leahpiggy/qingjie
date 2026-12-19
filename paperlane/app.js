import {icon,hydrate} from './icons.js';
import {sample,library,recognize} from './library.js';
import {clamp,tick,surface,resize,release,detect,corners,validQuad,rectify,render,makePage,importFiles,output,tidyOcr} from './engine.js';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(key,label,glyph='',cls='secondary',disabled=false)=>'<button data-do="'+key+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+(glyph?icon(glyph):'')+label+'</button>';
const field=(label,input)=>'<label class="field">'+label+input+'</label>';
const input=(id,placeholder,value='',max=60)=>'<input id="'+id+'" maxlength="'+max+'" placeholder="'+esc(placeholder)+'" value="'+esc(value)+'">';
const hint=str=>'<p class="hint">'+str+'</p>';
const dlg=$('#dialog'), overlay=$('#overlay'), canvas=$('#preview'), sheet=$('#sheet');
const commands={};
let doc=null, dirty=false, sourceView='home', currentView='home', tool='page', zoom=1, selected=-1, quad, drag, pending=null;
let past=[],future=[],renderId=0,timer,dropDepth=0,prepared=null,format='pdf',preferredSize=2400,dlgEnd=null;
const page=()=>doc.pages[doc.index];
const currentMark=()=>page().marks[selected];
const busy=()=>!$('#busy').hidden;
const report=msg=>$('#busy p').textContent=msg;
function toast(msg){
  const el=$('#notice');clearTimeout(timer);
  if(dlg.open)dlg.append(el);else document.body.append(el);
  el.hidden=false;el.textContent=msg;
  timer=setTimeout(()=>el.hidden=true,3200);
}
function modal(title,html,actions='',end=null){
  closeModal();dlgEnd=end;
  dlg.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+title+'</h2><button class="icon" data-do="close" aria-label="关闭">'+icon('close')+'</button></div>'+html+(actions?'<div class="dialog-actions">'+actions+'</div>':'');
  dlg.showModal();
}
function closeModal(){
  if(dlg.contains($('#notice')))document.body.append($('#notice'));
  if(dlg.open)dlg.close();dlgEnd?.();dlgEnd=null;
  dlg.replaceChildren();
}
dlg.addEventListener('cancel',e=>{e.preventDefault();closeModal()});
dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal()}});
commands.close=closeModal;
function confirmAction(title,desc,label,yes){
  modal(title,hint(desc),btn('close','取消')+btn('confirm',label,'','danger'));
  commands.confirm=()=>{closeModal();return yes()};
}
async function run(work){
  if(busy())return;
  closeModal();report('正在处理…');$('#busy').hidden=false;
  try{await tick();return await work()}
  catch(e){toast(e.message||'处理失败，请换一个文件试试')}
  finally{$('#busy').hidden=true}
}
const catalog=[
  ['merge','合并 PDF','把图片和 PDF 排成一份文档','#de4928','#ffebe3',0],
  ['ink','手写签名','在指定位置签名，可缩放','#3967bc','#e7efff',1],
  ['mask','隐私涂黑','框选并遮住敏感内容','#7957b9','#f0eafa',1],
  ['ocr','提取文字','识别图片或 PDF 中的中英文','#237d62','#ddf4eb',2],
  ['long','长图拼接','多页按顺序拼成一张图','#b37715','#fff1ce',2],
  ['compress','图片压缩','调整长边尺寸与 JPG 画质','#ab4b74','#fbe6ef',2],
  ['crop','扫描裁边','找出纸张四角，拉正透视','#286998','#e1f2fb',0],
  ['tone','文档增强','让字迹更清楚，转成黑白','#955b2b','#fbeedb',0],
  ['page','整理页面','旋转、重排、复制或删页','#445fae','#e7efff',0],
  ['type','填写文字','添加日期和文字到表单','#2a8064','#e3f2e8',1],
  ['water','用途水印','在所有页面印上用途','#b4592b','#ffebdf',1],
  ['export','PDF 转图片','将指定页存为 PNG 或 JPG','#6352a5','#ece8fc',2]
];
function tile([key,title,sub,color,tint],quick){
  return '<button class="tile" data-tool="'+key+'"><i style="--color:'+color+';--tint:'+tint+'">'+icon(key)+'</i><span><b>'+title+'</b>'+(quick?'':'<small>'+sub+'</small>')+'</span></button>';
}
function listTools(){
  const term=$('#find').value.trim().toLowerCase();
  const html=['扫描与整理','签署与保护','识别与转换'].map((title,i)=>{
    const tools=catalog.filter(x=>x[5]===i&&([title,...x.slice(0,3)].join(' ').toLowerCase().includes(term)));
    return tools.length?'<div class="section-title"><h2>'+title+'</h2></div><div class="tools">'+tools.map(t=>tile(t,false)).join('')+'</div>':'';
  }).join('');
  $('#catalog').innerHTML=html||'<div class="empty">没有匹配的工具</div>';
}
function docRow(item){
  const sample=!item;
  const desc=sample?'2 页 · 试试签名和涂黑':item.count+' 页 · '+new Date(item.time).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  return '<div class="doc"><button class="doc-open" data-open="'+(sample?'sample':esc(item.id))+'">'+
    (sample?'<span class="sample"><strong>PDF</strong></span>':'<img alt="" src="'+esc(item.thumb)+'">')+
    '<span class="info"><span class="name"><b>'+esc(item?.name||'设计委托确认书')+'</b>'+(sample?'<em>示例</em>':'')+'</span><small>'+desc+'</small></span>'+
    '<span class="link">'+(sample?'<span class="wide">打开示例</span>'+icon('arrow'):icon('next'))+'</span></button>'+
    (sample?'':'<button class="icon delete" data-delete="'+esc(item.id)+'" aria-label="删除草稿">'+icon('trash')+'</button>')+'</div>';
}
async function refresh(){
  let drafts=[],message='还没有保存的草稿';
  try{drafts=await library('list')}catch{message='本机存储不可用'}
  $('#recent').innerHTML=drafts.slice(0,3).map(docRow).join('')+docRow();
  $('#saved').innerHTML=drafts.map(docRow).join('')||'<div class="empty">'+icon('folder')+'<h3>'+message+'</h3><p class="muted">编辑时点「存草稿」，之后就能在这里继续。</p>'+btn('example','打开示例','page')+'</div>';
}
function show(name){
  currentView=name;
  for(const id of ['home','tools','drafts'])$('#'+id).hidden=id!==name;
  $$('#nav button').forEach(b=>{b.classList.toggle('active',b.dataset.view===name);b.setAttribute('aria-current',b.dataset.view===name?'page':'false')});
  if(name==='tools'){$('#find').value='';listTools()}
  else refresh();
  scrollTo(0,0);
}
function theme(mode){
  document.documentElement.classList.toggle('dark',mode);
  $('[data-do="theme"]').innerHTML=icon(mode?'sun':'moon');
  $('meta[name="theme-color"]').content=mode?'#181918':'#f8f8f5';
}
commands.theme=()=>{
  const dark=!document.documentElement.classList.contains('dark');
  theme(dark);
  try{localStorage.setItem('paperlane-theme',dark?'dark':'light')}catch{}
};
commands.about=()=>modal('关于纸序','<div class="dialog-copy"><p>选择多份 PDF 或照片，拖动缩略图排序，在要签名的那一页落笔。手机可用「前移」「后移」调顺序。</p><p>文件在浏览器中处理。只在点「存草稿」后保存在这台设备，包括涂黑前的页面。请分享导出的成品。</p><p>单个文件不超过 55 MB，每份最多 24 页。PDF 会转为图片编辑，请核对特殊字体、表单和签章。</p><p>首次识别文字需要联网下载语言包。可从浏览器分享菜单添加到主屏幕。</p></div>',btn('example','打开示例','page','primary'));
function pick(key='page',camera=false){
  pending={key,camera};
  const el=$(camera?'#camera':'#files');el.value='';el.click();
}
commands.pick=()=>pick();commands.camera=()=>pick('crop',true);
commands.append=()=>modal('添加页面','<div class="choices">'+btn('addFiles','选择 PDF 或图片','folder')+btn('addCamera','继续拍照','camera')+'</div>');
commands.addFiles=()=>{closeModal();pick()};
commands.addCamera=()=>{closeModal();pick('crop',true)};
async function accept(files,request={}){
  if(!files.length)return;
  await run(async()=>{
    const pages=await importFiles(files,24-(doc?.pages.length||0),report);
    if(!pages.length)throw Error('没有可用页面');
    const key=request.key||'page';
    if(!doc){
      const title=files[0].name.replace(/\.[^.]+$/,'').slice(0,60).trim();
      start({id:crypto.randomUUID(),name:request.camera?'扫描文稿':title||'未命名文稿',index:0,pages},key,true);
    }else{
      remember();doc.index=doc.pages.length;doc.pages.push(...pages);selectTool(key,true);
    }
  });
}
function openItem(id){
  return run(async()=>{
    if(id==='sample'){
      report('正在准备示例…');
      start({id:crypto.randomUUID(),name:'设计委托确认书',pages:await sample(),index:0},'page',false);
    }else{
      const saved=await library('get',id);if(!saved)throw Error('草稿已被移除');
      start(saved,'page',false);
    }
  });
}
commands.example=()=>openItem('sample');
function start(data,key,modified){
  sourceView=currentView;doc=data;dirty=modified;past=[];future=[];
  $('#lobby').hidden=true;$('#studio').hidden=false;document.body.classList.add('editing');
  history.pushState({paperlane:true},'','#edit');
  format=key==='long'?'long':key==='export'?'png':key==='compress'?'jpg':'pdf';
  preferredSize=key==='compress'?1280:2400;
  selectTool(['long','compress','merge','export'].includes(key)?'page':key,true);
  if(['compress','export'].includes(key))commands.export();
  if(key==='long')toast('已选长图导出，可先调整页面顺序');
  if(key==='merge')toast('可继续添加页面，导出时会合并为 PDF');
}
function leave(){
  doc=null;past=[];future=[];dirty=false;drag=null;renderId++;
  $('#studio').hidden=true;$('#lobby').hidden=false;document.body.classList.remove('editing');
  $('#pages').replaceChildren();overlay.replaceChildren();$('#panel').replaceChildren();release(canvas);
  show(sourceView);
  if(history.state?.paperlane)history.back();
}
commands.back=()=>{
  if(!dirty)return leave();
  modal('离开编辑器？',hint('本次改动还没存草稿，离开后不能继续编辑。'),btn('discard','放弃改动','','danger')+btn('saveExit','保存并离开','save','primary'));
};
commands.discard=()=>{closeModal();leave()};
commands.saveExit=async()=>{closeModal();if(await commands.save())leave()};
commands.save=()=>run(async()=>{
  report('正在保存到本机…');doc.time=Date.now();
  await library('put',doc.id,doc);dirty=false;sync();toast('草稿已保存在本机');return true;
});
commands.rename=()=>{
  modal('文稿名称',field('名称',input('newname','未命名文稿',doc.name)),btn('close','取消')+btn('renameOk','确定','','primary'));
  $('#newname').select();$('#newname').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)commands.renameOk()};
};
commands.renameOk=()=>{const name=$('#newname').value.trim();if(!name)return toast('请输入名称');remember();doc.name=name;closeModal();sync()};
function remember(){
  past.push(structuredClone(doc));if(past.length>20)past.shift();
  future=[];dirty=true;
}
function restore(from,to){
  if(!from.length)return;
  to.push(doc);doc=from.pop();dirty=true;selectTool(tool,false);
}
commands.undo=()=>restore(past,future);
commands.redo=()=>restore(future,past);
function sync(){
  $('#docname').textContent=doc.name;
  $('[data-do="undo"]').disabled=!past.length;$('[data-do="redo"]').disabled=!future.length;
  $('[data-do="save"]').classList.toggle('changed',dirty);
}

const modes={page:'页面',crop:'裁边',tone:'增强',ink:'签名',mask:'涂黑',type:'文字',water:'水印',ocr:'识别'};
const tones={normal:'原图',clear:'清晰',gray:'灰度',bw:'黑白'};
function selectTool(key,reset=false){
  tool=key in modes?key:'page';selected=-1;drag=null;quad=corners();
  if(reset){zoom=1;$('#viewport').scrollTo(0,0)}
  sync();rail();panel();draw(tool==='crop');
  $$('#toolbar button').forEach(b=>{
    b.classList.toggle('active',b.dataset.mode===tool);
    b.setAttribute('aria-pressed',String(b.dataset.mode===tool));
    if(b.dataset.mode===tool)b.scrollIntoView({block:'nearest',inline:'nearest'});
  });
}
function rail(){
  $('#count').textContent=doc.pages.length+' 页';
  $('#pages').innerHTML=doc.pages.map((p,i)=>'<button data-index="'+i+'" draggable="true" class="thumb '+(i===doc.index?'active':'')+'" aria-label="第 '+(i+1)+' 页"><img alt="" draggable="false" src="'+p.thumb+'"><span>'+(i+1)+'</span></button>').join('');
  $('#pages .active')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function panel(){
  const box=$('#panel'),m=currentMark(),p=page();
  let body='';
  if(tool==='page'){
    body='<div class="layers">'+btn('prev','前移','back','',doc.index===0)+btn('next','后移','next','',doc.index===doc.pages.length-1)+btn('rotate','旋转','rotate','')+btn('copyPage','复制','copy','',doc.pages.length>=24)+btn('removePage','删页','trash','delete',doc.pages.length<2)+'</div>'+hint('可拖动缩略图排序，导出时按顺序合并。');
  }
  if(tool==='crop'){
    body=hint('拖动四角拉正纸张，应用后会合并本页的标记。')+'<div class="row">'+btn('auto','自动找边')+btn('resetCrop','重置')+btn('apply','应用','check','primary')+'</div>';
  }
  if(tool==='tone'){
    body='<div class="layers">'+Object.entries(tones).map(([v,t])=>'<button data-tone="'+v+'" class="'+(p.tone===v?'chosen':'')+'">'+t+'</button>').join('')+'</div>'+btn('allTone','应用到全部页面');
  }
  if(['type','ink','mask'].includes(tool)){
    const marks=p.marks.filter(mark=>mark.kind===tool).length;
    const tip=tool==='mask'?'在页面上拖出黑框，完全盖住要隐藏的信息。':tool==='ink'?'仅签在当前页，按住签名拖动，拉右下角缩放。':'添加文字后可拖动位置，拉右下角缩放。';
    body=hint(tip)+'<div class="row">';
    if(tool!=='mask')body+=btn(tool==='ink'?'sign':'write',tool==='ink'?'手写签名':'添加文字','plus','primary');
    if(m)body+=btn('removeMark','移除','trash','secondary delete');
    else if(marks)body+=btn('selectLast','选中最后一个');
    if(m)body+=btn('deselect','完成','check');
    body+='</div>';
  }
  if(tool==='water'){
    body=hint('用途水印将覆盖所有页面。')+input('wm','如：仅用于办理宽带',doc.watermark?.text||'',30)+
      '<label class="range">深浅<input type="range" id="opacity" min="6" max="55" value="'+Math.round(100*(doc.watermark?.opacity||.2))+'"></label>'+
      '<div class="row">'+btn('clearWater','清除','','secondary',!doc.watermark)+btn('waterOk','应用到全部','check','primary')+'</div>';
  }
  if(tool==='ocr'){
    body=hint('识别当前页可见文字。首次会下载相应语言包。')+'<div class="row"><select id="lang" aria-label="语言"><option value="chi_sim+eng">中英混合</option><option value="chi_sim">简体中文</option><option value="eng">英文</option></select>'+btn('recognize','开始识别','ocr','primary')+'</div>';
  }
  box.innerHTML='<div class="panel-title"><h3>'+modes[tool]+'</h3><span>第 '+(doc.index+1)+' / '+doc.pages.length+' 页</span></div>'+body;
}
function fit(){
  if(!doc)return;
  const viewport=$('#viewport'),p=page();
  const pad=matchMedia('(max-width: 800px)').matches?38:64;
  const k=Math.max(.02,Math.min((viewport.clientWidth-pad)/p.w,(viewport.clientHeight-pad)/p.h))*zoom;
  sheet.style.width=Math.round(k*p.w)+'px';sheet.style.height=Math.round(k*p.h)+'px';
  $('[data-do="fit"]').textContent=zoom===1?'适应':Math.round(zoom*100)+'%';
}
commands.out=()=>{zoom=clamp(zoom-.25,.5,4);fit()};
commands.in=()=>{zoom=clamp(zoom+.25,.5,4);fit()};
commands.fit=()=>{zoom=1;fit()};
new ResizeObserver(fit).observe($('#viewport'));
async function draw(auto=false){
  const id=++renderId,pg=page(),wm=doc.watermark;
  fit();overlay.replaceChildren();sheet.classList.add('loading');
  try{
    const preview=await render(pg,1800,wm);
    if(id!==renderId){release(preview);return}
    canvas.width=preview.width;canvas.height=preview.height;
    canvas.getContext('2d').drawImage(preview,0,0);release(preview);
    if(auto)quad=detect(canvas)||corners();
    showMarks();
    const thumb=resize(canvas,224),data=thumb.toDataURL('image/jpeg',.8);release(thumb);
    pg.thumb=data;const slot=$('#pages .active img');if(slot)slot.src=data;
  }catch(e){if(id===renderId)toast(e.message)}
  finally{if(id===renderId)sheet.classList.remove('loading')}
}
const rectStyle=m=>'left:'+100*m.x+'%;top:'+100*m.y+'%;width:'+100*m.w+'%;height:'+100*m.h+'%';
function showMarks(){
  overlay.className=tool;
  if(tool==='crop'){
    const points=quad.map(p=>p.map(n=>n*100).join(',')).join(' ');
    overlay.innerHTML='<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="'+points+'" vector-effect="non-scaling-stroke"/></svg>'+
      quad.map(([x,y],i)=>'<span data-corner="'+i+'" style="left:'+x*100+'%;top:'+y*100+'%"></span>').join('');
    return;
  }
  overlay.innerHTML=page().marks.map((m,i)=>m.kind!==tool?'':'<div data-mark="'+i+'" class="mark '+(i===selected?'focus':'')+'" style="'+rectStyle(m)+'">'+(i===selected?'<div data-size></div>':'')+'</div>').join('');
}
function pos(e){
  const b=sheet.getBoundingClientRect();
  return {x:clamp((e.clientX-b.left)/b.width),y:clamp((e.clientY-b.top)/b.height)};
}
overlay.onpointerdown=e=>{
  if(drag||e.button!==0||sheet.classList.contains('loading'))return;
  const pt=pos(e),mark=e.target.closest('[data-mark]'),corner=e.target.dataset.corner;
  if(corner!==undefined){
    drag={kind:'corner',corner:+corner,last:quad};
  }else if(mark){
    selected=+mark.dataset.mark;
    drag={kind:e.target.hasAttribute('data-size')?'size':'move',orig:{...currentMark()},pt};
    panel();showMarks();
  }else if(tool==='mask'){
    selected=-1;drag={kind:'new',pt};showMarks();
  }else{selected=-1;panel();showMarks();return}
  drag.pointer=e.pointerId;overlay.setPointerCapture(e.pointerId);e.preventDefault();
};
overlay.onpointermove=e=>{
  if(!drag||drag.pointer!==e.pointerId)return;
  const {x,y}=pos(e),{kind,pt,orig:m}=drag;
  if(kind==='corner'){
    const q=quad.slice();q[drag.corner]=[x,y];
    if(validQuad(q)){quad=q;showMarks()}return;
  }
  const dx=x-pt.x,dy=y-pt.y;
  if(kind==='new'){
    drag.next={kind:'mask',x:Math.min(x,pt.x),y:Math.min(y,pt.y),w:Math.abs(dx),h:Math.abs(dy)};
  }else if(kind==='move'){
    drag.next={...m,x:clamp(m.x+dx,0,1-m.w),y:clamp(m.y+dy,0,1-m.h)};
  }else{
    const k=clamp(1+dx/m.w,.03/m.w,Math.min((1-m.x)/m.w,(1-m.y)/m.h));
    drag.next=m.kind==='mask'?{...m,w:clamp(m.w+dx,.01,1-m.x),h:clamp(m.h+dy,.005,1-m.y)}:{...m,w:m.w*k,h:m.h*k};
  }
  const n=drag.next;
  const el=$('.mark.focus')||$('.moving')||overlay.appendChild(document.createElement('div'));
  el.className='mark moving';el.style.cssText=rectStyle(n);
  if(n.kind==='ink')el.style.backgroundImage='url('+n.src+')';
  else if(n.kind==='type'){el.textContent=n.text;el.style.color=n.color;el.style.fontSize=(n.h*sheet.clientHeight*.8)+'px'}
};
function dropMark(e){
  if(!drag||e.pointerId!==drag.pointer)return;
  const {kind,next,last}=drag;drag=null;
  if(e.type==='pointercancel'&&last)quad=last;
  if(e.type==='pointerup'&&next&&next.w>=.006&&next.h>=.003){
    remember();
    if(kind==='new')selected=page().marks.push(next)-1;
    else page().marks[selected]=next;
    sync();draw();
  }else showMarks();
  panel();
}
overlay.onpointerup=overlay.onpointercancel=dropMark;
commands.deselect=()=>{selected=-1;panel();showMarks()};
commands.selectLast=()=>{selected=page().marks.map(m=>m.kind).lastIndexOf(tool);panel();showMarks()};
commands.removeMark=()=>{if(!currentMark())return;remember();page().marks.splice(selected,1);selected=-1;sync();panel();draw()};
commands.auto=()=>{const q=detect(canvas);if(q)quad=q;else toast('边缘不明显，请手动拖动四角');showMarks()};
commands.resetCrop=()=>{quad=corners();showMarks()};
async function transform(turn){
  await run(async()=>{
    report(turn?'正在旋转…':'正在拉正纸张…');
    const base=await render(page());
    const out=turn?resize(base,2400,1):rectify(base,quad);
    release(base);const next=await makePage(out);release(out);
    remember();doc.pages[doc.index]=next;selectTool('page',true);
  });
}
commands.rotate=()=>transform(true);
commands.apply=()=>transform(false);
commands.clearWater=()=>{remember();doc.watermark=null;sync();panel();draw()};
commands.waterOk=()=>{
  const text=$('#wm').value.trim();if(!text)return toast('请输入水印文字');
  remember();doc.watermark={text,opacity:Number($('#opacity').value)/100};sync();panel();draw();toast('水印已应用到全部页面');
};
commands.allTone=()=>{remember();doc.pages.forEach(p=>p.tone=page().tone);sync();draw();toast('全部页面已使用此效果')};
function movePage(from,to){
  if(from===to||to<0||from<0||from>=doc.pages.length||to>=doc.pages.length)return;
  remember();const [m]=doc.pages.splice(from,1);doc.pages.splice(to,0,m);doc.index=to;selectTool('page');
}
commands.prev=()=>movePage(doc.index,doc.index-1);
commands.next=()=>movePage(doc.index,doc.index+1);
commands.copyPage=()=>{
  if(doc.pages.length>=24)return;
  remember();const copy=structuredClone(page());copy.id=crypto.randomUUID();
  doc.pages.splice(++doc.index,0,copy);selectTool('page');
};
commands.removePage=()=>{
  if(doc.pages.length<=1)return;
  remember();doc.pages.splice(doc.index,1);doc.index=Math.min(doc.index,doc.pages.length-1);selectTool('page',true);
};
$('#pages').ondragstart=e=>{
  const item=e.target.closest('[data-index]');
  if(item)e.dataTransfer.setData('application/x-paperlane',item.dataset.index);
};
$('#pages').ondragover=e=>e.preventDefault();
$('#pages').ondrop=e=>{
  const target=e.target.closest('[data-index]'),index=e.dataTransfer.getData('application/x-paperlane');
  if(target&&index!==''){e.preventDefault();movePage(+index,+target.dataset.index)}
};

function place(mark){
  remember();selected=page().marks.push({...mark,x:(1-mark.w)/2,y:Math.min(1-mark.h,.70)})-1;
  closeModal();sync();panel();draw();toast('拖到需要的位置，拉右下角可缩放');
}
commands.sign=()=>{
  modal('手写签名','<canvas id="pad" width="1000" height="430" aria-label="签名区域"></canvas><div class="row"><div class="inks">'+['#15202c','#164cb3','#bc3127'].map((color,i)=>'<button aria-label="'+['黑色','蓝色','红色'][i]+'" data-color="'+color+'" style="background:'+color+'">'+(!i?icon('check'):'')+'</button>').join('')+'</div>'+btn('clearPad','清空','','link')+'</div>'+hint('在白色区域书写，只添加到当前页。'),btn('close','取消')+btn('placeSign','放到页面','check','primary'));
  const pad=$('#pad'),ctx=pad.getContext('2d');
  let pen='#15202c',pointer=null,bounds=null;
  ctx.lineWidth=7;ctx.lineCap=ctx.lineJoin='round';
  $$('.inks button').forEach(b=>b.onclick=()=>{
    pen=b.dataset.color;$$('.inks button').forEach(x=>x.innerHTML=b===x?icon('check'):'');
  });
  const point=e=>{
    const r=pad.getBoundingClientRect(),x=clamp((e.clientX-r.left)/r.width)*pad.width,y=clamp((e.clientY-r.top)/r.height)*pad.height;
    if(!bounds)bounds=[x,y,x,y];
    bounds=[Math.min(bounds[0],x),Math.min(bounds[1],y),Math.max(bounds[2],x),Math.max(bounds[3],y)];
    return [x,y];
  };
  pad.onpointerdown=e=>{
    if(pointer!==null)return;pointer=e.pointerId;pad.setPointerCapture(pointer);
    const [x,y]=point(e);ctx.strokeStyle=pen;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+.1,y+.1);ctx.stroke();
  };
  pad.onpointermove=e=>{if(pointer===e.pointerId){ctx.lineTo(...point(e));ctx.stroke()}};
  pad.onpointerup=pad.onpointercancel=()=>pointer=null;
  commands.clearPad=()=>{bounds=null;ctx.clearRect(0,0,pad.width,pad.height)};
  commands.placeSign=()=>{
    if(!bounds||Math.max(bounds[2]-bounds[0],bounds[3]-bounds[1])<8)return toast('请先写下签名');
    const c=surface(bounds[2]-bounds[0]+20,bounds[3]-bounds[1]+20);
    c.getContext('2d').drawImage(pad,10-bounds[0],10-bounds[1]);
    const ratio=c.height/c.width*page().w/page().h,w=Math.min(.29,.22/ratio);
    place({kind:'ink',src:c.toDataURL('image/png'),w,h:w*ratio});release(c);
  };
};
commands.write=()=>{
  modal('添加文字',field('文字内容',input('typed','姓名、日期或其他文字','',48))+btn('today','填入今天日期','','link'),btn('close','取消')+btn('placeText','放到页面','check','primary'));
  $('#typed').focus();
};
commands.today=()=>$('#typed').value=new Date().toLocaleDateString('zh-CN');
commands.placeText=()=>{
  const text=$('#typed').value.trim();if(!text)return toast('请输入文字');
  const ctx=canvas.getContext('2d');ctx.font='500 80px sans-serif';
  const ratio=ctx.measureText(text).width/100*page().h/page().w;
  const h=Math.min(.04,.88/ratio);place({kind:'type',text,color:'#162533',w:ratio*h,h});
};
commands.recognize=()=>{
  const lang=$('#lang').value;
  return run(async()=>{
    const abort=new AbortController(),button=$('#cancelJob');
    let result,timeout;
    const cancel=new Promise((_,reject)=>{
      button.hidden=false;
      button.onclick=()=>{abort.abort();reject(Error('已停止识别'))};
      timeout=setTimeout(()=>{abort.abort();reject(Error('识别超时，请检查网络后再试'))},150000);
    });
    try{result=await Promise.race([recognize(page(),lang,report,abort.signal),cancel])}
    finally{clearTimeout(timeout);button.hidden=true;button.onclick=null}
    if(!result)throw Error('没有识别到文字，请试试先裁边、增强');
    const cleaned=tidyOcr(result);
    const original=cleaned===result?'':'<details class="ocr-original"><summary>查看清理空格前的原文</summary><pre>'+esc(result)+'</pre></details>';
    modal('识别结果',hint('请核对识别内容，可直接修改。')+'<textarea id="result" rows="10" aria-label="识别结果"></textarea>'+original,btn('textFile','保存 TXT','download')+btn('copyText','复制','copy','primary'));
    $('#result').value=cleaned;
  });
};
commands.copyText=async()=>{try{await navigator.clipboard.writeText($('#result').value);toast('已复制')}catch{$('#result').select();toast('已选中，请手动复制')}};
commands.textFile=()=>saveFile(new Blob([$('#result').value],{type:'text/plain;charset=utf-8'}),'txt');
const safeName=()=>doc.name.replace(/[\\/:*?"<>|]/g,'_').slice(0,65)||'纸序文稿';
function saveFile(blob,ext){
  const link=document.createElement('a'),url=URL.createObjectURL(blob);
  link.href=url;link.download=safeName()+'.'+ext;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function options(items,value){return items.map(([v,t])=>'<option value="'+v+'" '+(v===value?'selected':'')+'>'+t+'</option>').join('')}
commands.export=()=>{
  const n=doc.pages.length;
  modal('导出文稿',field('文件名',input('saveName','文稿名称',doc.name))+
    field('格式','<select id="kind">'+options([['pdf','PDF · 全部 '+n+' 页'],['jpg','JPG · 当前第 '+(doc.index+1)+' 页'],['png','PNG · 当前第 '+(doc.index+1)+' 页'],['long','JPG 长图 · 纵向拼接全部页面']],format)+'</select>')+
    '<div class="row">'+field('清晰度','<select id="px">'+options([[2400,'高清 · 2400 px'],[1800,'标准 · 1800 px'],[1280,'轻巧 · 1280 px'],[800,'小图 · 800 px']],preferredSize)+'</select>')+
    field('纸张','<select id="paper"><option value="auto">原比例</option><option value="a4">适应 A4</option></select>')+'</div>'+
    '<label class="range">画质<input type="range" id="quality" min="35" max="98" value="'+(preferredSize===1280?75:92)+'"><span id="qtext"></span></label>'+
    '<label class="range"><input id="trim" type="checkbox">尝试去掉截图重叠部分</label><p class="hint" id="exportHint"></p>',btn('close','取消')+btn('generate','生成文件','check','primary'));
  function update(){
    const kind=$('#kind').value;
    $('#quality').parentElement.hidden=kind==='png';$('#qtext').textContent=$('#quality').value+'%';
    $('#paper').parentElement.hidden=kind!=='pdf';$('#trim').parentElement.hidden=kind!=='long'||n<2;
    $('#exportHint').textContent=kind==='pdf'?'页面会转为图片，涂黑下的内容会移除，文字无法选中。请先检查每一页。':kind==='long'?'按页面顺序拼接，超长时自动缩小。去重适合同宽连续截图，保存前请检查接缝。':'将保存当前页，涂黑内容与图片合并。尺寸为最长边上限。';
  }
  $('#kind').onchange=$('#quality').oninput=update;update();
};
commands.generate=()=>{
  format=$('#kind').value;preferredSize=+$('#px').value;
  const trim=$('#trim').checked,quality=+$('#quality').value/100,a4=$('#paper').value==='a4';
  const name=($('#saveName').value.trim()||safeName()).replace(/[\\/:*?"<>|]/g,'_');
  return run(async()=>{
    const blob=await output(doc,format,preferredSize,quality,a4,report,trim);
    const ext=format==='long'?'jpg':format;
    prepared=new File([blob],name+'.'+ext,{type:blob.type});
    const share=navigator.canShare?.({files:[prepared]});
    const size=blob.size>1048576?(blob.size/1048576).toFixed(2)+' MB':Math.ceil(blob.size/1024)+' KB';
    const preview=format==='long'?URL.createObjectURL(prepared):'';
    modal('文件已生成',(preview?'<div class="long-preview"><img alt="检查长图接缝" src="'+preview+'"></div>':'')+'<div class="result">'+icon('check')+'<strong>'+esc(prepared.name)+'</strong><small>'+size+'</small></div>'+hint(share?'请下载或分享文件后再离开，草稿需另行保存。':'请下载文件后再离开，草稿需另行保存。'),
      (share?btn('share','分享','export'):'')+btn('download','下载文件','download','primary'),()=>{if(preview)URL.revokeObjectURL(preview);prepared=null});
  });
};
commands.share=async()=>{try{await navigator.share({files:[prepared]})}catch(e){if(e.name!=='AbortError')toast('请先下载文件再分享')}};
commands.download=()=>{
  const url=URL.createObjectURL(prepared),a=document.createElement('a');
  a.href=url;a.download=prepared.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
};
function bind(){
  hydrate();
  $('#quick').innerHTML=catalog.slice(0,6).map(t=>tile(t,true)).join('');
  $('#toolbar').innerHTML=Object.entries(modes).map(([v,t])=>'<button data-mode="'+v+'">'+icon(v)+t+'</button>').join('');
  $('#find').oninput=listTools;
  document.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b||busy()||b.disabled)return;
    const d=b.dataset;
    try{
      if(d.do)return await commands[d.do]?.();
      if(d.view)return show(d.view);
      if(d.tool)return pick(d.tool);
      if(d.mode)return selectTool(d.mode);
      if(d.open)return openItem(d.open);
      if(d.delete)return confirmAction('删除这份草稿？','仅删除浏览器里的这份草稿，无法撤销。','删除',async()=>{await library('delete',d.delete);refresh()});
      if(d.index!==undefined){doc.index=+d.index;return selectTool(tool,true)}
      if(d.tone&&page().tone!==d.tone){remember();page().tone=d.tone;sync();panel();draw()}
    }catch(err){toast(err.message||'操作失败，请重试')}
  });
  for(const el of [$('#files'),$('#camera')])el.onchange=()=>{const files=[...el.files];el.value='';accept(files,pending||{});pending=null};
  document.addEventListener('keydown',e=>{
    if(!doc||dlg.open||busy()||e.target.matches('input,textarea,select'))return;
    if((e.ctrlKey||e.metaKey)&&['s','z','y'].includes(e.key.toLowerCase())){
      e.preventDefault();const key=e.key.toLowerCase();commands[key==='s'?'save':key==='y'||e.shiftKey?'redo':'undo']();
    }else if(e.key==='Escape')commands.deselect();
    else if(['Backspace','Delete'].includes(e.key)&&currentMark()){e.preventDefault();commands.removeMark()}
  });
  document.addEventListener('paste',e=>{
    if(dlg.open||busy()||e.target.matches('input,textarea'))return;
    const files=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/')||f.type==='application/pdf');
    if(files.length){e.preventDefault();accept(files)}
  });
  for(const event of ['dragenter','dragover','dragleave','drop'])document.addEventListener(event,e=>{
    if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();
    if(busy()||dlg.open)return;
    if(event==='dragenter')dropDepth++;
    if(event==='dragleave')dropDepth=Math.max(0,dropDepth-1);
    if(event==='drop'){dropDepth=0;accept([...e.dataTransfer.files])}
    $('#drop').hidden=!dropDepth;
  });
  window.addEventListener('beforeunload',e=>{if(doc&&dirty){e.preventDefault();e.returnValue=''}});
  window.addEventListener('popstate',()=>{
    if(doc&&!history.state?.paperlane){
      history.pushState({paperlane:true},'','#edit');
      if(busy())return;if(dlg.open)closeModal();else commands.back();
    }
  });
  if(location.hash==='#edit')history.replaceState(null,'',location.pathname);
  let dark=matchMedia('(prefers-color-scheme: dark)').matches;
  try{dark=localStorage.getItem('paperlane-theme')?localStorage.getItem('paperlane-theme')==='dark':dark}catch{}
  theme(dark);show('home');
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
}
bind();
