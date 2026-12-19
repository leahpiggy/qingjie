import {surface,makePage,render,release} from './engine.js';

let db;
export function library(mode,id,value){
  return new Promise((resolve,reject)=>{
    const run=()=>{
      const tx=db.transaction('docs',mode==='get'||mode==='list'?'readonly':'readwrite'),docs=tx.objectStore('docs');
      const result=mode==='get'?docs.get(id):mode==='put'?docs.put(value):mode==='delete'?docs.delete(id):docs.openCursor();
      const list=[];
      if(mode==='list')result.onsuccess=()=>{
        const cur=result.result;
        if(cur){
          const {id,name,pages,time}=cur.value;
          list.push({id,name,count:pages.length,time,thumb:pages[0].thumb});cur.continue();
        }
      };
      tx.oncomplete=()=>resolve(mode==='list'?list.sort((a,b)=>b.time-a.time):result.result);
      tx.onabort=tx.onerror=()=>reject(Error('无法读写草稿，请检查可用空间和浏览器权限'));
    };
    if(db)return run();
    const request=indexedDB.open('paperlane-v1',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('docs',{keyPath:'id'});
    request.onerror=()=>reject(Error('浏览器未开放本机存储，仍可直接导出'));
    request.onsuccess=()=>{db=request.result;run()};
  });
}

export async function sample(){
  const pages=[];
  for(let i=0;i<2;i++){
    const c=surface(1240,1754,true),ctx=c.getContext('2d');
    const text=(str,x,y,size=32,color='#232929',weight=400)=>{
      ctx.fillStyle=color;ctx.font=weight+' '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';ctx.fillText(str,x,y);
    };
    const box=(x,y,w,h,fill='#e3e6e1')=>{ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)};
    const red='#eb542a',gray='#656c6a';
    box(100,100,54,54,red);box(111,113,29,29,'#fff');box(111,120,20,5,red);box(111,129,14,5,red);
    text('PAPERLANE',176,141,37,'#253132',750);text('示例文稿     /     0'+(i+1),898,138,28,gray);
    box(100,197,1040,3,'#293030');
    text(i?'设计交付清单':'设计委托确认书',100,345,76,'#202626',700);
    text(i?'DELIVERY   /   CHECKLIST':'STUDIO   /   PROJECT BRIEF',102,406,28,red,600);
    if(!i){
      box(100,470,1040,250,'#f5f4ef');
      text('项目名称',145,540,28,gray);text('山间书店 · 秋季视觉设计',366,540,32,'#212323',600);
      text('项目联系人',145,606,28,gray);text('林小满',366,606);
      text('联系邮箱',145,672,28,gray);text('hello@example.com',366,672);
      text('01    委托内容',100,871,41,'#253132',650);
      text('为书店设计一套秋季读书会视觉，包括主题海报、阅读书签与',100,953);
      text('活动邀请函。以暖橙色为主色，保留纸张质感和手写细节。',100,1010);
      text('02    交付与确认',100,1168,41,'#253132',650);
      text('双方按第二页清单核对交付内容。确认无误后，请在下方签名。',100,1250);
      text('委托方签名',100,1472,31,gray);box(292,1490,370,2,'#7a807e');
      text('日期',741,1472,31,gray);box(831,1490,309,2,'#7a807e');
    }else{
      box(100,488,1040,103,'#f5f4ef');
      for(const [j,row] of [['项目','规格','份数'],['主题海报','A3 · 全彩','2'],['阅读书签','50 × 150 mm','6'],['活动邀请函','A5 · 双面','1']].entries()){
        row.forEach((label,k)=>text(label,[130,580,991][k],553+132*j,33,j?'#212424':gray,j?500:650));
        if(j)box(100,594+132*j,1040,2);
      }
      text('交付说明',100,1160,41,'#253132',650);
      text('电子文件请按用途分类，保留印刷版和屏幕预览版。',100,1240);
      text('确认人签名',100,1472,31,gray);box(293,1490,434,2,'#7a807e');
    }
    box(100,1578,1040,2);text('仅供体验  ·  所有资料均为虚构',100,1644,27,gray);
    text('0'+(i+1)+'   /   02',1008,1644,26,gray);
    pages.push(await makePage(c));release(c);
  }
  return pages;
}
let scriptReady;
export async function recognize(page,language,report,signal){
  report('正在加载本机识别组件…');
  const vendor=new URL('../vendor/',import.meta.url).href;
  scriptReady??=new Promise((ok,bad)=>{
    const script=document.createElement('script');
    script.src=vendor+'tesseract.min.js';script.onload=ok;script.onerror=bad;document.head.append(script);
  });
  let worker,c;
  const stop=()=>worker?.terminate().catch(()=>{});
  signal.addEventListener("abort",stop,{once:true});
  try{
    await scriptReady;
    if(signal.aborted)return;
    worker=await window.Tesseract.createWorker(language,window.Tesseract.OEM.LSTM_ONLY,{
      workerPath:vendor+'worker.min.js',corePath:vendor+'tesseract-core/',langPath:vendor+'tessdata/',
      workerBlobURL:false,gzip:false,
      logger:e=>!signal.aborted&&report(e.status==='recognizing text'?'识别中 · '+Math.round(e.progress*100)+'%':'正在准备本机识别模型…')
    });
    if(signal.aborted)return;
    c=await render(page,2100);
    if(signal.aborted)return;
    const result=await worker.recognize(c);
    return result.data.text.trim();
  }catch{scriptReady=null;throw Error('识别组件未就绪，请联网后再试')}
  finally{signal.removeEventListener("abort",stop);if(c)release(c);if(worker)await worker.terminate().catch(()=>{})}
}
