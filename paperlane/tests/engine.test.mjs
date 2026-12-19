// Run in a throwaway working copy with @napi-rs/canvas installed for Node.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas,Image,ImageData,Path2D,DOMMatrix} from '@napi-rs/canvas';
import {surface,makePage,render,rectify,corners,validQuad,detect,output,overlapRows,importFiles} from '../engine.js';

Object.assign(globalThis,{Image,ImageData,Path2D,DOMMatrix});
globalThis.document={createElement(type){assert.equal(type,'canvas');return createCanvas(1,1)}};
const pixel=(c,x,y)=>[...c.getContext('2d').getImageData(x,y,1,1).data].slice(0,3);
const fill=(c,color,...args)=>{const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(...args)};
// The Node image adapter reads data URLs rather than in-browser blob URLs.
const fixture=async c=>{
  const p=await makePage(c);
  p.blob='data:image/jpeg;base64,'+Buffer.from(await p.blob.arrayBuffer()).toString('base64');
  return p;
};
const page=async()=>{
  const c=surface(320,440,true);
  fill(c,'#ee4422',40,50,70,20);
  const p=await fixture(c);
  p.marks.push({kind:'mask',x:.1,y:.08,w:.3,h:.14});
  return p;
};
test('mask covers the marked area without a half-page offset',async()=>{
  const p=await page(),c=await render(p);
  assert.deepEqual(pixel(c,60,60),[16,17,19]);
  assert.deepEqual(pixel(c,220,280),[255,255,255]);
  const preview=await render(p,220);
  assert.deepEqual(pixel(preview,30,30),[16,17,19]);
});
test('paper edges, crossed corners and full-size perspective transform',()=>{
  const c=surface(300,400,true);
  fill(c,'#151515',0,0,300,400);fill(c,'white',35,40,230,310);
  const q=detect(c);assert.ok(validQuad(q));assert.ok(Math.abs(q[0][0]-35/300)<.02);
  assert.equal(validQuad([[0,0],[1,1],[1,0],[0,1]]),false);
  const crop=rectify(c,q);assert.ok(Math.abs(crop.width-230)<4);assert.ok(Math.abs(crop.height-310)<4);
  const same=rectify(c,corners());assert.equal(same.height,400);assert.deepEqual(pixel(same,50,60),[255,255,255]);
});
test('repeated screenshot region is removed only for a distinct match',()=>{
  const w=96,h=250,n=82;
  const noise=Uint8Array.from({length:w*h*2},(_,i)=>Math.floor((Math.sin(i*683.7)+1)*127));
  assert.equal(overlapRows(noise.slice(0,w*h),noise.slice(w*(h-n),w*(2*h-n)),w),n);
  assert.equal(overlapRows(noise.slice(0,w*h),noise.slice(w*h),w),0);
  const blank=new Uint8Array(w*h).fill(252);
  assert.equal(overlapRows(blank,blank,w),0);
});
test('two-page image PDF has valid object offsets and no original text objects',async()=>{
  const p=await page(),q=await fixture(surface(280,140,true));
  const blob=await output({pages:[p,q],index:0},'pdf',1800,.9,true,()=>{});
  const bytes=Buffer.from(await blob.arrayBuffer()),text=bytes.toString('latin1');
  const xref=Number(text.match(/startxref\n(\d+)/)[1]);
  assert.equal(text.slice(xref,xref+4),'xref');
  const lines=text.slice(xref).split('\n');
  for(let i=1;i<=8;i++)assert.ok(text.startsWith(i+' 0 obj',Number(lines[i+2].slice(0,10))));
  assert.match(text,/\/Count 2/);assert.doesNotMatch(text,/\/Font|\/Annots/);
  assert.match(text,/595\.28 841\.89/);assert.match(text,/841\.89 595\.28/);
  assert.equal((text.match(/\/Subtype \/Image/g)||[]).length,2);
});
test('file limit fails before reading any pixels',async()=>{
  await assert.rejects(importFiles(Array(25).fill(null),24,()=>{}),/24/);
  await assert.rejects(importFiles([{size:56*1024*1024}],24,()=>{}),/55 MB/);
});

test('OCR cleanup keeps Latin spaces, line breaks and tabular data',async()=>{
  const {tidyOcr}=await import('../engine.js');
  assert.equal(tidyOcr('设 计 委 托 确 认 书\nSTUDIO / PROJECT BRIEF\n金 额\t120 元'), '设计委托确认书\nSTUDIO / PROJECT BRIEF\n金额\t120 元');
  assert.equal(tidyOcr('手 写 签 名 。 下 一 页\n中 文 , 测 试'),'手写签名。下一页\n中文,测试');
});
