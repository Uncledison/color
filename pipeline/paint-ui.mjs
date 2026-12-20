// pipeline/paint-ui.mjs — '화면에서 색칠하기 · 화면에서 풀어보기' 공통 UI 조각
//
// 왜 모듈로 빼 두나
// - 같은 색칠 판이 두 곳에서 열린다: 도안 상세 페이지(/p/<id>)와 홈(index.html) 모달.
// - 마크업·CSS·스크립트를 여기 한 곳에 두고, page.mjs 는 /p/<id> HTML 에,
//   build.mjs 는 index.html 의 <!-- PAINT_UI_START --> ~ <!-- PAINT_UI_END --> 자리에
//   같은 조각을 그대로 넣는다. (테스트한 구현과 두 화면의 구현이 같아진다.)
//
// mode
// - 'color' : 색칠도안 — 페인트통 기본, 12색 팔레트, 굵기 없음
// - 'draw'  : 두뇌놀이 — 펜 기본, 4색 팔레트, 굵기 3단
// - 'home'  : 홈 모달 — 한 판에서 도안에 따라 color/draw 를 바꿔 쓴다(paintApplyMode).

import { floodFillPaint, hexToRgb } from './webpaint.mjs';

export const PAINT_UI_START = '<!-- PAINT_UI_START -->';
export const PAINT_UI_END = '<!-- PAINT_UI_END -->';

/* 얇은 라인 SVG 아이콘 — 이모지 대신 어느 기기에서나 같은 모양으로 보인다 */
const SVG = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  fill: SVG('<path d="m19 11-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z"/><path d="m5 2 5 5"/><path d="M2 13h15"/><path d="M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z"/>'),
  pen: SVG('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
  erase: SVG('<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>'),
  undo: SVG('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  reset: SVG('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  save: SVG('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/>'),
  zoomOut: SVG('<path d="M5 12h14"/>'),
  zoomIn: SVG('<path d="M5 12h14"/><path d="M12 5v14"/>'),
};

export const PAINT_CSS = `
  /* ── 화면에서 색칠하기 · 화면에서 풀어보기 ──
     어르신·아이 기준: 화면을 가득 채우고, 도구는 한 줄, 색은 12개 큰 동그라미로 바로 노출한다.
     선택한 도구·색·굵기는 강조색 채움 + 바깥 링 + ✓ 표시로 한눈에 구분한다. */
  .paint{position:fixed;inset:0;z-index:900;display:none;flex-direction:column;background:#efe9df}
  .paint.open{display:flex}
  /* 상단 바는 컷 번호 + 닫기만 둔다(제목을 빼야 375px에서 1~8 컷이 한 줄에 다 들어간다).
     컷이 9개 이상이면 왼쪽 1번부터 보이고 오른쪽으로 밀어 스크롤한다(flex-start + overflow-x:auto). */
  .paint-head{flex:none;display:flex;align-items:center;gap:8px;padding:8px 10px;background:#fff;border-bottom:1px solid var(--border)}
  .paint-cuts{display:none;gap:4px;overflow-x:auto;overflow-y:hidden;flex:1 1 auto;min-width:0;justify-content:flex-start;
              flex-wrap:nowrap;overscroll-behavior-x:contain;scrollbar-width:none;-webkit-overflow-scrolling:touch}
  .paint-cuts::-webkit-scrollbar{display:none}
  .paint-cut{flex:none;width:34px;height:34px;border-radius:50%;border:1px solid var(--border);background:#fff;
             font-size:13px;font-weight:700;line-height:1;color:var(--ink-2);cursor:pointer;padding:0}
  .paint-cut.on{background:var(--accent,#c8442a);border-color:var(--accent,#c8442a);color:#fff;box-shadow:0 0 0 3px rgba(200,68,42,.22)}
  .paint-x{flex:none;width:40px;height:40px;border-radius:50%;border:1px solid var(--border);background:#fff;
           font-size:17px;line-height:1;cursor:pointer;margin-left:auto}
  .paint-stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:8px;overflow:hidden}
  #paintCanvas{max-width:100%;max-height:100%;width:auto;height:auto;background:#fff;border-radius:8px;
               box-shadow:0 4px 18px rgba(0,0,0,.12);touch-action:none;cursor:crosshair;
               transform-origin:center center;will-change:transform}
  /* 한 손 컴팩트 줌 컨트롤 — 그림 오른쪽 아래 모서리에 떠 있는 작은 유리 알약(100% → 300%).
     컷 번호 줄(.paint-head)·도구줄(.paint-bar) 바깥인 무대 안에 있어 둘을 가리지 않는다.
     가운데 100% 버튼은 누르면 바로 100% 원위치로 되돌린다. */
  .paint-zoom{position:absolute;right:10px;bottom:10px;z-index:2;display:flex;align-items:center;gap:1px;padding:3px;
              border-radius:100px;background:rgba(255,255,255,.9);border:1px solid rgba(61,43,31,.14);
              box-shadow:0 4px 14px rgba(0,0,0,.16);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);
              user-select:none;-webkit-user-select:none}
  .pz{width:36px;height:36px;border-radius:50%;border:none;background:transparent;color:var(--ink,#3d2b1f);
      padding:0;cursor:pointer;display:flex;align-items:center;justify-content:center;touch-action:manipulation;
      transition:background .12s,opacity .12s}
  .pz svg{width:17px;height:17px;display:block}
  .pz:active{background:rgba(61,43,31,.09)}
  .pz.off{opacity:.3}
  .pz-val{min-width:50px;height:36px;border-radius:100px;border:none;background:transparent;color:var(--ink,#3d2b1f);
          font-size:12px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums;padding:0 2px;cursor:pointer;
          touch-action:manipulation;transition:background .12s}
  .pz-val:active{background:rgba(61,43,31,.09)}
  .paint-note{position:absolute;inset:0;display:none;align-items:center;justify-content:center;padding:24px;
              background:rgba(255,255,255,.9);font-size:14px;color:var(--ink-2);text-align:center;line-height:1.7}
  .paint-note.on{display:flex}
  .paint-bar{flex:none;background:#fff;border-top:1px solid var(--border);padding:8px 10px calc(8px + env(safe-area-inset-bottom))}
  .paint-inner{max-width:600px;margin:0 auto}
  .paint-tools{display:flex;gap:6px;margin-bottom:10px;padding-top:4px}
  .pt{position:relative;flex:1 1 0;min-width:0;height:54px;border-radius:12px;border:1.5px solid rgba(61,43,31,.16);background:#fff;
      font-size:11.5px;font-weight:700;color:var(--ink-2);display:flex;flex-direction:column;align-items:center;
      justify-content:center;gap:2px;padding:0 2px;cursor:pointer;line-height:1.15;word-break:keep-all;
      transition:background .15s,color .15s,border-color .15s,box-shadow .15s,transform .15s}
  .pt i{font-style:normal;font-size:16px;line-height:1;display:flex;align-items:center;justify-content:center}
  .pt i svg{width:18px;height:18px;display:block}
  .pt:active{transform:scale(.97)}
  .pt.on{background:var(--accent,#c8442a);border-color:var(--accent,#c8442a);color:#fff;
         box-shadow:0 0 0 3px rgba(200,68,42,.22),0 6px 14px rgba(200,68,42,.30);transform:translateY(-1px)}
  .pt.on::after{content:'✓';position:absolute;top:-7px;right:-4px;width:19px;height:19px;border-radius:50%;
         background:#fff;color:var(--accent,#c8442a);font-size:11px;font-weight:900;line-height:19px;text-align:center;
         box-shadow:0 1px 4px rgba(0,0,0,.28)}
  .pt.on i svg{width:20px;height:20px}
  .pt.act{border-style:dashed}
  .pt.act.on{border-style:solid}
  .paint-colors{display:grid;grid-template-columns:repeat(6,1fr);gap:7px;margin-bottom:8px}
  .sw{position:relative;aspect-ratio:1/1;border-radius:50%;border:2px solid rgba(61,43,31,.18);background:var(--c,#fff);
      padding:0;min-width:44px;min-height:44px;cursor:pointer;transition:transform .12s,box-shadow .12s,border-color .12s}
  .sw.on{border-color:var(--accent,#c8442a);box-shadow:0 0 0 2px #fff,0 0 0 5px var(--accent,#c8442a),0 4px 10px rgba(0,0,0,.18);transform:scale(1.08)}
  .sw.on::after{content:'✓';position:absolute;inset:0;display:grid;place-items:center;font-size:15px;font-weight:900;color:#fff;
      text-shadow:0 0 2px rgba(0,0,0,.85),0 1px 3px rgba(0,0,0,.6);pointer-events:none}
  .paint-sizes{display:flex;gap:7px;margin-bottom:8px}
  .ps{flex:1;height:40px;border-radius:10px;border:1.5px solid rgba(61,43,31,.16);background:#fff;display:flex;
      align-items:center;justify-content:center;cursor:pointer;padding:0;transition:background .15s,box-shadow .15s}
  .ps span{display:block;background:var(--ink);border-radius:50%}
  .ps.on{background:var(--accent,#c8442a);border-color:var(--accent,#c8442a);box-shadow:0 0 0 3px rgba(200,68,42,.22)}
  .ps.on span{background:#fff}
  .paint-hint{font-size:12px;color:var(--ink-2);font-weight:600;margin-bottom:7px;text-align:center;line-height:1.4}
  .paint-acts{display:flex;gap:8px}
  .paint-save{flex:2 1 0;height:52px;border:none;border-radius:100px;background:var(--accent,#c8442a);color:#fff;
              font-size:15px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}
  .paint-save svg{width:18px;height:18px}
  .paint-close2{flex:1 1 0;height:52px;border-radius:100px;border:1px solid var(--border);background:#fff;
                font-size:15px;font-weight:700;cursor:pointer}
  .paint-save:active,.paint-close2:active{transform:translateY(1px)}
  @media (min-width:600px){
    .paint-colors{grid-template-columns:repeat(12,1fr)}
    .pt{flex-direction:row;gap:5px;font-size:13px;height:50px}
    .pt i{font-size:17px}
  }
  @media print{.paint{display:none!important}}
`;

/**
 * 화면에서 색칠 · 풀어보기 — 마크업
 * @param {'color'|'draw'|'home'} mode
 */
export function paintHtml(mode) {
  const home = mode === 'home';
  const draw = mode === 'draw';
  const label = draw ? '화면에서 풀어보기' : '화면에서 색칠하기';
  return `<!-- ${label} — 어르신·아이도 한눈에 쓸 수 있게 화면을 가득 채우는 판 -->
<div class="paint" id="paintModal" aria-hidden="true" role="dialog" aria-label="${label}">
  <div class="paint-head">
    <div class="paint-cuts" id="paintCuts"></div>
    <button class="paint-x" type="button" onclick="closePaint()" aria-label="닫기">✕</button>
  </div>
  <div class="paint-stage">
    <canvas id="paintCanvas" width="560" height="792" aria-label="${draw ? '풀이하는 그림' : '색칠하는 그림'}"></canvas>
    <div class="paint-zoom" id="paintZoom" role="group" aria-label="확대·축소">
      <button class="pz off" type="button" id="paintZoomOut" onclick="paintZoomStep(-1)" aria-label="축소">${ICON.zoomOut}</button>
      <button class="pz-val" type="button" id="paintZoomVal" onclick="paintZoomReset()" aria-label="100%로 되돌리기">100%</button>
      <button class="pz" type="button" id="paintZoomIn" onclick="paintZoomStep(1)" aria-label="확대">${ICON.zoomIn}</button>
    </div>
    <div class="paint-note" id="paintNote">그림을 불러오는 중이에요…</div>
  </div>
  <div class="paint-bar"><div class="paint-inner">
    <p class="paint-hint" id="paintHint">${draw ? '색을 고르고 화면에 손가락으로 그어 보세요' : '색을 고르고 그림 안을 톡 누르면 칠해져요'}</p>
    <div class="paint-tools">
      ${draw
        ? ''
        : `<button class="pt on" type="button" data-tool="fill" id="ptFill"><i>${ICON.fill}</i>페인트통</button>`}
      <button class="pt${draw ? ' on' : ''}" type="button" data-tool="pen"><i>${ICON.pen}</i>펜</button>
      <button class="pt" type="button" data-tool="erase"><i>${ICON.erase}</i>지우개</button>
      <button class="pt act" type="button" onclick="paintUndo()"><i>${ICON.undo}</i>되돌리기</button>
      <button class="pt act" type="button" onclick="paintReset()"><i>${ICON.reset}</i>처음부터</button>
    </div>
    <div class="paint-colors" id="paintColors"></div>
    ${draw || home ? `<div class="paint-sizes" id="paintSizes"${home ? ' style="display:none"' : ''}></div>` : ''}
    <div class="paint-acts">
      <button class="paint-save" type="button" onclick="paintSave()">${ICON.save} 그림 저장</button>
      <button class="paint-close2" type="button" onclick="closePaint()">닫기</button>
    </div>
  </div></div>
</div>`;
}

/**
 * 화면에서 색칠 · 풀어보기 — 스크립트
 *
 * - 페인트통은 webpaint.mjs 의 함수 **소스를 그대로 인라인**해 테스트한 구현을 쓴다.
 * - 선화(base)와 색칠 레이어(layer)를 나누고, 화면에는 base 위에 layer 를 multiply 로 얹는다.
 *   그래서 검은 선은 어떤 색을 칠해도 선명하게 남고(검정×색=검정), 경계 회색은 조금 어두운
 *   같은 색이 되어 흰 테가 남지 않는다.
 * - 되돌리기는 레이어 스냅샷 12단계. "처음부터"도 되돌릴 수 있다.
 * - 칠한 상태는 localStorage 에 자동 저장해 창을 닫았다 열어도 이어진다(도안·컷마다 따로).
 * - 그림 저장은 지금 칠한 그대로의 PNG. 인쇄·다운로드와 달리 후원 게이트를 두지 않는다
 *   (저해상 썸네일 위에 칠한 결과물이라 고화질 원본을 대신하지 못한다).
 *
 * @param {'color'|'draw'|'home'} mode
 */
export function paintScript(mode) {
  const home = mode === 'home';
  const draw = mode === 'draw';
  /* 팔레트: 팝업 없이 화면 아래에 큰 동그라미로 바로 노출(기본 원색 + 살구 + 파스텔 연분홍·하늘·연두) */
  const paletteColor = [
    ['#e23b2e', '빨강'], ['#f0801f', '주황'], ['#f5c518', '노랑'], ['#8cc63f', '연두'],
    ['#2f9e5a', '초록'], ['#5ec8e8', '하늘'], ['#2f6fd0', '파랑'], ['#8557c8', '보라'],
    ['#f7a8c4', '연분홍'], ['#f9c9a6', '살구'], ['#8a5a3b', '갈색'], ['#fffdf5', '아이보리'],
  ];
  const paletteDraw = [['#2b2b2b', '검정'], ['#e23b2e', '빨강'], ['#2f6fd0', '파랑'], ['#2f9e5a', '초록']];
  const palette = draw ? paletteDraw : paletteColor;
  const sizes = [[5, '가늘게'], [9, '보통'], [14, '굵게']];
  return `
/* ── 화면에서 ${home ? '색칠하기 · 풀어보기' : draw ? '풀어보기' : '색칠하기'} ── */
var hexToRgb=${hexToRgb.toString()};
var floodFillPaint=${floodFillPaint.toString()};
var PAINT_PALETTE=${JSON.stringify(palette)};
var PAINT_PALETTES=${home ? JSON.stringify({ color: paletteColor, draw: paletteDraw }) : 'null'};
var PAINT_SIZES=${JSON.stringify(sizes)};
/* 확대는 100%~300% — 버튼은 50%씩 단계로, 핀치는 이 범위 안에서 연속으로 */
var PAINT_ZOOM_STEPS=[1,1.5,2,2.5,3];
var PAINT_ZOOM_MIN=1, PAINT_ZOOM_MAX=3;
var PAINT_ID=${home ? "'home'" : "SHEET_DATA.id||'sheet'"};
var PAINT_PV=(typeof PV!=='undefined'&&PV)?PV:[];
var PAINT={mode:'${draw ? 'draw' : 'color'}',idx:-1,tool:'${draw ? 'pen' : 'fill'}',color:PAINT_PALETTE[0][0],
           size:${draw ? 9 : 12},ready:false,noPixel:false,done:false,
           cv:null,ctx:null,base:null,bctx:null,layer:null,lctx:null,baseData:null,
           stack:[],drawing:false,last:null,saveTimer:null,
           zoom:1,tx:0,ty:0,ptrs:{},pinch:null,tap:null,drawId:null};

function paintEl(id){return document.getElementById(id)}
function paintBuildColors(){
  var box=paintEl('paintColors'); if(!box)return;
  var html='',i;
  for(i=0;i<PAINT_PALETTE.length;i++){
    html+='<button class="sw'+(i===0?' on':'')+'" type="button" data-color="'+PAINT_PALETTE[i][0]+'" style="--c:'+PAINT_PALETTE[i][0]+'" aria-label="'+PAINT_PALETTE[i][1]+'" title="'+PAINT_PALETTE[i][1]+'"></button>';
  }
  box.innerHTML=html;
  if(!box.getAttribute('data-wired')){
    box.setAttribute('data-wired','1');
    box.addEventListener('click',function(e){
      var b=e.target.closest?e.target.closest('.sw'):null; if(!b)return;
      paintColor(b.getAttribute('data-color'));
    });
  }
}
function paintBuild(){
  var cv=paintEl('paintCanvas'); if(!cv)return;
  PAINT.cv=cv; PAINT.ctx=cv.getContext('2d');
  PAINT.base=document.createElement('canvas'); PAINT.bctx=PAINT.base.getContext('2d');
  PAINT.layer=document.createElement('canvas'); PAINT.lctx=PAINT.layer.getContext('2d');

  paintBuildColors();

  var sbox=paintEl('paintSizes');
  if(sbox){
    var sh='',i;
    for(i=0;i<PAINT_SIZES.length;i++){
      var d=PAINT_SIZES[i][0];
      sh+='<button class="ps'+(d===PAINT.size?' on':'')+'" type="button" data-size="'+d+'" aria-label="'+PAINT_SIZES[i][1]+'">'
        +'<span style="width:'+d+'px;height:'+d+'px"></span></button>';
    }
    sbox.innerHTML=sh;
    sbox.addEventListener('click',function(e){
      var b=e.target.closest?e.target.closest('.ps'):null; if(!b)return;
      paintSize(+b.getAttribute('data-size'));
    });
  }

  var tools=document.querySelectorAll('.pt[data-tool]'),k;
  for(k=0;k<tools.length;k++){
    tools[k].addEventListener('click',function(e){
      paintTool(e.currentTarget.getAttribute('data-tool'));
    });
  }
  cv.addEventListener('pointerdown',paintDown);
  cv.addEventListener('pointermove',paintMove);
  cv.addEventListener('pointerup',paintUp);
  cv.addEventListener('pointercancel',paintUp);
  document.addEventListener('keydown',function(e){if(e.key==='Escape')closePaint()});
  document.addEventListener('visibilitychange',function(){if(document.hidden&&PAINT.ready)paintStore()});
  window.addEventListener('pagehide',function(){if(PAINT.ready)paintStore()});
  /* 화면을 돌리거나 크기가 바뀌면 이동 범위를 다시 맞춘다 */
  window.addEventListener('resize',function(){if(PAINT.ready)paintZoomSet(PAINT.zoom,PAINT.tx,PAINT.ty)});
}

function paintTool(t){
  if(!t)return;
  PAINT.tool=t;
  var bs=document.querySelectorAll('.pt[data-tool]'),i;
  for(i=0;i<bs.length;i++){if(bs[i].getAttribute('data-tool')===t)bs[i].classList.add('on');else bs[i].classList.remove('on')}
}
function paintColor(c){
  if(!c)return;
  PAINT.color=c;
  var bs=document.querySelectorAll('.sw'),i;
  for(i=0;i<bs.length;i++){if(bs[i].getAttribute('data-color')===c)bs[i].classList.add('on');else bs[i].classList.remove('on')}
  if(PAINT.tool==='erase')paintTool('${draw ? 'pen' : 'fill'}');
}
function paintSize(d){
  if(!d)return;
  PAINT.size=d;
  var bs=document.querySelectorAll('.ps'),i;
  for(i=0;i<bs.length;i++){if(+bs[i].getAttribute('data-size')===d)bs[i].classList.add('on');else bs[i].classList.remove('on')}
  if(PAINT.tool==='erase')paintTool('pen');
}
/* 홈 모달처럼 한 판에서 색칠도안·두뇌놀이를 오갈 때(PAINT_PALETTES 가 있을 때만) 모드에 맞게 판을 바꾼다 */
function paintApplyMode(mode){
  if(!PAINT_PALETTES)return;
  var d=(mode==='draw');
  PAINT.mode=d?'draw':'color';
  var pal=PAINT_PALETTES[PAINT.mode];
  PAINT_PALETTE=pal; PAINT.color=pal[0][0]; PAINT.size=d?9:12;
  var pm=paintEl('paintModal'); if(pm)pm.setAttribute('aria-label',d?'화면에서 풀어보기':'화면에서 색칠하기');
  var hint=paintEl('paintHint'); if(hint)hint.textContent=d?'색을 고르고 화면에 손가락으로 그어 보세요':'색을 고르고 그림 안을 톡 누르면 칠해져요';
  var fill=paintEl('ptFill'); if(fill){fill.style.display=d?'none':'';fill.classList.remove('on')}
  var sbox=paintEl('paintSizes'); if(sbox)sbox.style.display=d?'':'none';
  paintBuildColors();
  var bs=document.querySelectorAll('.ps'),i;
  for(i=0;i<bs.length;i++){if(+bs[i].getAttribute('data-size')===PAINT.size)bs[i].classList.add('on');else bs[i].classList.remove('on')}
  paintTool(d?'pen':'fill');
  paintZoomReset();
}

function openPaint(idx){
  if(!PAINT.cv)paintBuild();
  var m=paintEl('paintModal'); if(!m)return;
  m.classList.add('open'); m.setAttribute('aria-hidden','false');
  document.body.style.overflow='hidden';
  paintGo(idx||0);
}
function closePaint(){
  var m=paintEl('paintModal'); if(!m||!m.classList.contains('open'))return;
  if(PAINT.ready)paintStore();
  m.classList.remove('open'); m.setAttribute('aria-hidden','true');
  /* 홈에서는 뒤에 상세 모달이 열린 채라, 모달이 열려 있으면 본문 스크롤 잠금을 그대로 둔다 */
  var behind=paintEl('modal');
  document.body.style.overflow=(behind&&behind.classList.contains('open'))?'hidden':'';
  PAINT.ready=false; PAINT.stack=[];
  PAINT.ptrs={}; PAINT.pinch=null; PAINT.tap=null; PAINT.drawing=false; PAINT.drawId=null;
  paintZoomReset();
}
function paintGo(i){
  var n=PAINT_PV.length; i=Math.max(0,Math.min(n-1,i|0));
  if(PAINT.ready&&i===PAINT.idx)return;
  if(PAINT.ready)paintStore();
  PAINT.idx=i; PAINT.ready=false; PAINT.stack=[]; PAINT.baseData=null;
  /* 컷을 바꾸면 확대·이동은 100% 원위치에서 시작한다 */
  PAINT.ptrs={}; PAINT.pinch=null; PAINT.tap=null; PAINT.drawing=false; PAINT.drawId=null;
  paintZoomReset();
  paintCuts(); paintLoad(i);
}
function paintCuts(){
  var box=paintEl('paintCuts'); if(!box)return;
  if(PAINT_PV.length<2){box.style.display='none';return}
  box.style.display='flex';
  var h='',i;
  for(i=0;i<PAINT_PV.length;i++)h+='<button class="paint-cut'+(i===PAINT.idx?' on':'')+'" type="button" data-cut="'+i+'" aria-label="'+(i+1)+'번째 컷">'+(i+1)+'</button>';
  box.innerHTML=h;
  if(!box.getAttribute('data-wired')){
    box.setAttribute('data-wired','1');
    box.addEventListener('click',function(e){
      var b=e.target.closest?e.target.closest('.paint-cut'):null; if(!b)return;
      paintGo(+b.getAttribute('data-cut'));
    });
  }
}

function paintLoad(i){
  var note=paintEl('paintNote');
  if(note){note.className='paint-note on';note.textContent='그림을 불러오는 중이에요…'}
  var url=PAINT_PV[i];
  var im=new Image();
  /* Cloudinary(res.cloudinary.com)는 Access-Control-Allow-Origin: * 를 내려주므로
     crossOrigin 을 걸면 캔버스에서 픽셀을 읽어(페인트통) 저장할 수 있다. */
  im.crossOrigin='anonymous';
  im.onload=function(){paintSetup(im,false)};
  im.onerror=function(){
    /* 혹시 CORS 가 막히면 그림은 그리고 펜·지우개만 쓰게 한다(읽기만 막힌다) */
    var im2=new Image();
    im2.onload=function(){paintSetup(im2,true)};
    im2.onerror=function(){if(note)note.textContent='그림을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'};
    im2.src=url;
  };
  im.src=url;
}
function paintSetup(im,noPixel){
  var w=im.naturalWidth||im.width,h=im.naturalHeight||im.height;
  var cv=PAINT.cv;
  if(!w||!h){return}
  cv.width=w; cv.height=h;
  PAINT.base.width=w; PAINT.base.height=h;
  PAINT.layer.width=w; PAINT.layer.height=h;
  PAINT.bctx.setTransform(1,0,0,1,0,0);
  PAINT.bctx.clearRect(0,0,w,h);
  PAINT.bctx.drawImage(im,0,0,w,h);
  PAINT.lctx.setTransform(1,0,0,1,0,0);
  PAINT.lctx.clearRect(0,0,w,h);
  PAINT.noPixel=!!noPixel; PAINT.baseData=null; PAINT.stack=[];
  PAINT.ready=true;
  paintZoomReset();
  paintSync();
  var note=paintEl('paintNote'); if(note)note.className='paint-note';
  if(noPixel)paintTool('pen');
  paintRestore();
}

/* 화면 = 원본 선화 위에 색칠 레이어. 색칠 모드는 multiply 라 선이 살아 있다. */
function paintSync(){
  if(!PAINT.ready)return;
  var c=PAINT.ctx,cv=PAINT.cv;
  c.setTransform(1,0,0,1,0,0);
  c.globalCompositeOperation='source-over';
  c.clearRect(0,0,cv.width,cv.height);
  c.drawImage(PAINT.base,0,0);
  c.globalCompositeOperation=(PAINT.mode==='draw')?'source-over':'multiply';
  c.drawImage(PAINT.layer,0,0);
  c.globalCompositeOperation='source-over';
}

function paintPosXY(clientX,clientY){
  var cv=PAINT.cv,r=cv.getBoundingClientRect();
  /* transform(확대·이동)이 걸려 있어도 rect 가 화면에 그려진 실제 크기·위치라
     클릭한 그림 위치에 정확히(오프셋 0) 찍힌다 */
  return {x:(clientX-r.left)*cv.width/Math.max(1,r.width),
          y:(clientY-r.top)*cv.height/Math.max(1,r.height)};
}
function paintPos(e){return paintPosXY(e.clientX,e.clientY)}

/* ── 확대·축소(100%~300%) + 두 손가락 핀치·이동 ─────────────────────────────
   - 모양은 CSS transform: translate(tx,ty) scale(zoom) (기준점 = 캔버스 가운데).
   - 좌표는 늘 getBoundingClientRect() 기준(paintPosXY)이라 확대·이동 상태에서도
     페인트통·펜·지우개가 손가락 아래 그림에 그대로 찍힌다.
   - 그림 저장은 캔버스 원본 픽셀(toDataURL)이라 transform 영향을 받지 않는다. */
function paintZoomMetrics(){
  var cv=PAINT.cv,st=cv.parentElement||cv;
  var sr=st.getBoundingClientRect();
  return {cx:sr.left+sr.width/2,cy:sr.top+sr.height/2,sw:sr.width,sh:sr.height,
          bw:cv.offsetWidth||cv.width,bh:cv.offsetHeight||cv.height};
}
function paintZoomSet(z,tx,ty){
  var cv=PAINT.cv; if(!cv)return;
  z=Math.max(PAINT_ZOOM_MIN,Math.min(PAINT_ZOOM_MAX,z));
  if(!(z>1.0005)){z=1;tx=0;ty=0}
  else{
    /* 그림이 무대 밖으로 완전히 도망가지 않게 — 무대보다 큰 쪽은 무대를 항상 덮고,
       무대보다 작은 쪽은 가운데(t=0)에 둔다. */
    var m=paintZoomMetrics();
    var lx=Math.max(0,(m.bw*z-m.sw)/2), ly=Math.max(0,(m.bh*z-m.sh)/2);
    tx=Math.max(-lx,Math.min(lx,tx)); ty=Math.max(-ly,Math.min(ly,ty));
  }
  PAINT.zoom=z; PAINT.tx=tx; PAINT.ty=ty;
  cv.style.transform='translate('+tx+'px,'+ty+'px) scale('+z+')';
  var lbl=paintEl('paintZoomVal'); if(lbl)lbl.textContent=Math.round(z*100)+'%';
  var zo=paintEl('paintZoomOut'), zi=paintEl('paintZoomIn');
  if(zo)zo.classList.toggle('off',z<=PAINT_ZOOM_MIN+0.001);
  if(zi)zi.classList.toggle('off',z>=PAINT_ZOOM_MAX-0.001);
}
/* 초점(fx,fy) 아래의 그림 점을 그 자리에 둔 채 z 로 확대·축소(초점 없으면 무대 가운데) */
function paintZoomTo(z,fx,fy){
  z=Math.max(PAINT_ZOOM_MIN,Math.min(PAINT_ZOOM_MAX,z));
  var m=paintZoomMetrics();
  if(fx==null){fx=m.cx} if(fy==null){fy=m.cy}
  var k=z/PAINT.zoom;
  var tx=fx-(fx-(m.cx+PAINT.tx))*k-m.cx;
  var ty=fy-(fy-(m.cy+PAINT.ty))*k-m.cy;
  paintZoomSet(z,tx,ty);
}
function paintZoomStep(dir){
  var i,z=PAINT.zoom;
  if(dir>0){
    z=PAINT_ZOOM_MAX;
    for(i=0;i<PAINT_ZOOM_STEPS.length;i++){if(PAINT_ZOOM_STEPS[i]>PAINT.zoom+0.001){z=PAINT_ZOOM_STEPS[i];break}}
  }else{
    z=PAINT_ZOOM_MIN;
    for(i=PAINT_ZOOM_STEPS.length-1;i>=0;i--){if(PAINT_ZOOM_STEPS[i]<PAINT.zoom-0.001){z=PAINT_ZOOM_STEPS[i];break}}
  }
  paintZoomTo(z);
}
function paintZoomReset(){paintZoomSet(1,0,0)}

/* 두 손가락 추적 — 포인터 2개가 닿으면 핀치(거리 비율=확대, 가운데 이동=팬) */
function paintPtrList(){
  var out=[],k;
  for(k in PAINT.ptrs)if(Object.prototype.hasOwnProperty.call(PAINT.ptrs,k))out.push(PAINT.ptrs[k]);
  return out;
}
function paintPinchStart(){
  var list=paintPtrList(); if(list.length<2)return;
  var a=list[0],b=list[1];
  PAINT.pinch={a:a.id,b:b.id,
    dist:Math.max(1,Math.sqrt((a.x-b.x)*(a.x-b.x)+(a.y-b.y)*(a.y-b.y))),
    mx:(a.x+b.x)/2,my:(a.y+b.y)/2,
    zoom:PAINT.zoom,tx:PAINT.tx,ty:PAINT.ty};
}
function paintPinchMove(){
  var p=PAINT.pinch; if(!p)return;
  var a=PAINT.ptrs[p.a],b=PAINT.ptrs[p.b]; if(!a||!b)return;
  var d=Math.max(1,Math.sqrt((a.x-b.x)*(a.x-b.x)+(a.y-b.y)*(a.y-b.y)));
  var z=Math.max(PAINT_ZOOM_MIN,Math.min(PAINT_ZOOM_MAX,p.zoom*d/p.dist));
  var m=paintZoomMetrics(),k=z/p.zoom;
  /* 시작할 때 두 손가락 가운데 아래의 그림 점이 지금 가운데를 따라오게(확대+팬) */
  var tx=p.mx-(p.mx-(m.cx+p.tx))*k-m.cx+((a.x+b.x)/2-p.mx);
  var ty=p.my-(p.my-(m.cy+p.ty))*k-m.cy+((a.y+b.y)/2-p.my);
  paintZoomSet(z,tx,ty);
}
/* 펜으로 그리다 두 번째 손가락이 닿으면 방금 시작한 획을 되돌린다(스택은 그대로) */
function paintStrokeCancel(){
  if(!PAINT.drawing)return;
  PAINT.drawing=false; PAINT.drawId=null; PAINT.last=null;
  try{
    var img=PAINT.stack.pop();
    if(img){PAINT.lctx.putImageData(img,0,0); paintSync();}
  }catch(err){}
}
function paintDown(e){
  if(!PAINT.ready)return;
  if(e.pointerType==='mouse'&&e.button)return;
  e.preventDefault();
  PAINT.ptrs[e.pointerId]={id:e.pointerId,x:e.clientX,y:e.clientY};
  try{PAINT.cv.setPointerCapture(e.pointerId)}catch(err){}
  if(paintPtrList().length>=2){
    /* 두 손가락이 닿으면 색칠(페인트통·펜)을 막고 핀치·이동을 시작한다 */
    PAINT.tap=null;
    if(PAINT.drawing)paintStrokeCancel();
    if(!PAINT.pinch)paintPinchStart();
    return;
  }
  if(PAINT.tool==='fill'){
    /* 페인트통은 손을 떼는 순간에 칠한다 — 두 번째 손가락이 닿아 핀치가 되면 칠하지 않는다 */
    PAINT.tap={id:e.pointerId,x:e.clientX,y:e.clientY};
    return;
  }
  PAINT.drawing=true; PAINT.drawId=e.pointerId; PAINT.last=paintPos(e);
  paintPush();
  paintStroke(PAINT.last,PAINT.last);
}
function paintMove(e){
  var pt=PAINT.ptrs[e.pointerId];
  if(pt){pt.x=e.clientX;pt.y=e.clientY}
  if(PAINT.pinch){e.preventDefault(); paintPinchMove(); return}
  if(!PAINT.drawing||(PAINT.drawId!=null&&e.pointerId!==PAINT.drawId))return;
  e.preventDefault();
  var p=paintPos(e);
  paintStroke(PAINT.last,p);
  PAINT.last=p;
}
function paintUp(e){
  var id=(e&&e.pointerId!=null)?e.pointerId:null;
  if(id!=null)delete PAINT.ptrs[id];
  if(PAINT.pinch){
    if(id==null||!PAINT.ptrs[PAINT.pinch.a]||!PAINT.ptrs[PAINT.pinch.b]){
      /* 한 손가락이 떨어지면 핀치 끝 — 남은 손가락은 떼기 전까지 그리지 않는다 */
      PAINT.pinch=null; PAINT.tap=null;
      if(id!=null)return;
    }
  }
  if(PAINT.tap&&(id==null||PAINT.tap.id===id)){
    var tp=PAINT.tap; PAINT.tap=null;
    if(PAINT.ready&&PAINT.tool==='fill'){
      if(PAINT.noPixel){toast('이 그림은 페인트통을 쓸 수 없어요. 펜으로 칠해 주세요')}
      else{var p=paintPosXY(tp.x,tp.y); paintFillAt(p.x,p.y)}
    }
    return;
  }
  if(!PAINT.drawing||(id!=null&&PAINT.drawId!=null&&id!==PAINT.drawId))return;
  PAINT.drawing=false; PAINT.drawId=null;
  paintSync(); paintStoreSoon();
}
function paintStroke(a,b){
  var l=PAINT.lctx,k=PAINT.cv.width/560;
  l.lineCap='round'; l.lineJoin='round';
  var erase=(PAINT.tool==='erase');
  var wd=erase?PAINT.size*2.6*k:PAINT.size*k;
  var col=erase?'#000':PAINT.color;
  l.globalCompositeOperation=erase?'destination-out':'source-over';
  l.strokeStyle=col; l.fillStyle=col; l.lineWidth=wd;
  if(Math.abs(a.x-b.x)<0.5&&Math.abs(a.y-b.y)<0.5){
    /* 한 점만 톡 눌러도 점이 찍히게 — 길이 0 인 선은 브라우저가 그리지 않는다 */
    l.beginPath(); l.arc(b.x,b.y,wd/2,0,Math.PI*2); l.fill();
  }else{
    l.beginPath(); l.moveTo(a.x,a.y); l.lineTo(b.x,b.y); l.stroke();
  }
  l.globalCompositeOperation='source-over';
  paintSync();
}
function paintFillAt(px,py){
  var w=PAINT.cv.width,h=PAINT.cv.height;
  try{
    if(!PAINT.baseData)PAINT.baseData=PAINT.bctx.getImageData(0,0,w,h).data;
    var img=PAINT.lctx.getImageData(0,0,w,h);
    var ok=floodFillPaint(img.data,PAINT.baseData,w,h,Math.round(px),Math.round(py),hexToRgb(PAINT.color),
                          {lineLum:150,edgeLum:60,search:5,gap:2});
    if(!ok){toast('여기는 칠할 수 없어요. 흰 곳을 눌러 주세요');return}
    paintPush();
    PAINT.lctx.putImageData(img,0,0);
    paintSync(); paintStoreSoon();
  }catch(err){
    PAINT.noPixel=true; paintTool('pen');
    toast('이 그림은 페인트통을 쓸 수 없어요. 펜으로 칠해 주세요');
  }
}

function paintPush(){
  if(!PAINT.ready)return;
  try{
    PAINT.stack.push(PAINT.lctx.getImageData(0,0,PAINT.cv.width,PAINT.cv.height));
    while(PAINT.stack.length>12)PAINT.stack.shift();
  }catch(err){}
}
function paintUndo(){
  if(!PAINT.ready){return}
  var img=PAINT.stack.pop();
  if(!img){toast('되돌릴 것이 없어요');return}
  PAINT.lctx.putImageData(img,0,0);
  paintSync(); paintStoreSoon();
}
function paintReset(){
  if(!PAINT.ready)return;
  paintPush();
  PAINT.lctx.clearRect(0,0,PAINT.cv.width,PAINT.cv.height);
  paintSync(); paintStoreSoon();
  toast('처음부터 다시 칠할 수 있어요');
}

/* 컷·도안마다 따로 임시 저장 — 창을 닫았다 열어도 이어진다 */
function paintKey(){return 'cu:paint:'+PAINT_ID+':'+PAINT.mode+':'+PAINT.idx}
function paintStoreSoon(){clearTimeout(PAINT.saveTimer);PAINT.saveTimer=setTimeout(paintStore,600)}
function paintStore(){
  if(!PAINT.ready||!PAINT.layer)return;
  try{
    var url=PAINT.layer.toDataURL('image/png');
    var list=[];
    try{list=JSON.parse(localStorage.getItem('cu:paint:list')||'[]')}catch(e){list=[]}
    if(!(list instanceof Array))list=[];
    var k=paintKey();
    var out=[];
    for(var i=0;i<list.length;i++)if(list[i]!==k)out.push(list[i]);
    out.push(k);
    while(out.length>8){try{localStorage.removeItem(out.shift())}catch(e){}}
    localStorage.setItem(k,url);
    localStorage.setItem('cu:paint:list',JSON.stringify(out));
  }catch(e){}
}
function paintRestore(){
  var url=null;
  try{url=localStorage.getItem(paintKey())}catch(e){url=null}
  if(!url)return;
  var im=new Image();
  im.onload=function(){
    if(!PAINT.ready)return;
    PAINT.lctx.clearRect(0,0,PAINT.cv.width,PAINT.cv.height);
    PAINT.lctx.drawImage(im,0,0,PAINT.cv.width,PAINT.cv.height);
    paintSync();
    toast('지난번에 칠하던 그림을 이어서 불러왔어요');
  };
  im.src=url;
}

/* 그림 저장 — 지금 칠한 그대로의 PNG */
function paintSave(){
  if(!PAINT.ready){toast('잠시만요, 그림을 불러오는 중이에요');return}
  var url;
  try{url=PAINT.cv.toDataURL('image/png')}catch(err){toast('이 그림은 저장할 수 없어요');return}
  var a=document.createElement('a');
  a.href=url;
  a.download=PAINT_ID+'-'+(PAINT.idx+1)+(PAINT.mode==='draw'?'-풀이':'-색칠')+'.png';
  document.body.appendChild(a); a.click(); a.remove();
  toast('그림을 저장했어요. 사진첩·다운로드에서 확인해 보세요');
}
`;
}

/** 홈 index.html 에 끼워 넣을 한 덩어리(스타일 + 색칠 판 + 스크립트) */
export function paintUiBundle() {
  return `<style id="paintUiCss">${PAINT_CSS}</style>
${paintHtml('home')}
<script>
${paintScript('home')}
</script>`;
}

/**
 * index.html 의 PAINT_UI_START ~ PAINT_UI_END 사이를 색칠 판 한 덩어리로 바꾼다.
 * 표식이 없으면 조용히 지나가지 않고 빌드를 멈춘다(홈에서 색칠 버튼만 뜨고 판이 없는 사고 방지).
 */
export function injectPaintUi(html) {
  const s = html.indexOf(PAINT_UI_START);
  const e = html.indexOf(PAINT_UI_END);
  if (s < 0 || e < 0 || e < s) {
    throw new Error('index.html 에 화면 색칠 UI 삽입 표식(PAINT_UI_START / PAINT_UI_END)이 없습니다');
  }
  return `${html.slice(0, s + PAINT_UI_START.length)}\n${paintUiBundle()}\n${html.slice(e)}`;
}
