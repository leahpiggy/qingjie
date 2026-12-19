const paths={
  home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1Z',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  folder:'M2 7V5q0-1 2-1h5l2 3h9q2 0 2 2v9q0 2-2 2H4q-2 0-2-2ZM2 10h20',
  shield:'M12 2 3.5 5v6c0 6 6 10 8.5 11 2.5-1 8.5-5 8.5-11V5ZM8.5 11.5l2.5 2.6 5-5',
  moon:'M21 13a9 9 0 1 1-10-10A7 7 0 0 0 21 13Z',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.8Q12 12 12 14m0 3h.01',
  camera:'M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  plus:'M4 12h16M12 4v16', minus:'M4 12h16',next:'m9 5 7 7-7 7',back:'m15 5-7 7 7 7',
  arrow:'M3 12h17m-6-6 6 6-6 6',close:'M5 5l14 14M19 5 5 19',check:'m4 12 5 5L20 6',
  undo:'M4 4v6h6M4 10l3-3a8 8 0 1 1 0 12',
  redo:'M20 4v6h-6m6 0-3-3a8 8 0 1 0 0 12',
  save:'M4 3h13l4 4v13q0 1-1 1H4q-1 0-1-1V4q0-1 1-1Zm3 18v-8h10v8M8 3v5h7V3',
  export:'M12 16V3m-5 5 5-5 5 5M4 13v6q0 2 2 2h12q2 0 2-2v-6',
  download:'M12 15V3m-5 7 5 5 5-5M4 16v3q0 2 2 2h12q2 0 2-2v-3',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  pencil:'m4 15 12-12q1-1 2 0l3 3q1 1 0 2L9 20l-6 1zM14 5l5 5',
  rotate:'M20 11a8 8 0 1 1-3-6l3 2m0-5v6h-6',
  page:'M5 2h10l4 4v16H5zM14 2v5h5M9 12h6m-6 4h4',
  crop:'M3 7V3h4M17 3h4v4M3 17v4h4m10 0h4v-4M7 7h10v10H7z',
  tone:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 3v18m3-17v16m3-14v12',
  ink:'M2 17c6 0 10-15 7-14-4 1-8 17-3 16 2 0 7-11 6-8s-2 10 2 5 1 3 8-1M2 22h19',
  mask:'M3 5h18v14H3Zm0 8 8-8M6 19 20 5m-8 14 9-9m-3 9 3-3',
  type:'M4 7V4h16v3m-8-3v16m-4 0h8',
  water:'M12 2C9 7 4 11 4 15a8 8 0 0 0 16 0c0-4-5-8-8-13ZM8 15a4 4 0 0 0 4 4',
  ocr:'M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M8 9h8m-8 3h8m-8 3h4',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  copy:'M8 8h13v13H8zM4 16H3V3h13v1',
  merge:'M10 3H4v15h3M14 6h3l4 4v11H10V6h4M16 6v5h5m-8 4h5m-5 3h4',
  long:'M6 2h12v20H6zM6 14l5-5 4 4 3-2M6 17h12M14 6h.01',
  compress:'M3 3h18v18H3zM7 12h5V7m0 5L7 7m1 14 7-7 6 6',
  up:'M5 14l7-7 7 7', down:'M5 10l7 7 7-7'
};
export function icon(name){
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
}
export function hydrate(){
  document.querySelectorAll('[data-i]').forEach(el=>{el.outerHTML=icon(el.dataset.i)});
}
