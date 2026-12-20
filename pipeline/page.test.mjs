// pipeline/page.test.mjs — 도안 상세 페이지(/p/<id>) 렌더링 & 홈 하위호환
//
// 지키려는 것
// 1) 검색·SNS로 바로 들어온 사람이 /p/<id> 에서 미리보기·인쇄·저장·링크 복사를 다 할 수 있다.
// 2) SEO 메타(<title>·description·og:*·canonical·JSON-LD)와 내부 링크가 그대로 남는다.
// 3) 옛 /#<id> 링크는 홈에서 계속 열리고, 주소창만 /p/<id> 로 바뀐다.
// 4) 3초 게이트를 건너뛰는 길(전체 인쇄·화질 높은 확대 보기·DOM 속 고화질 <img>)이 없다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MAIN } from './categories.mjs';
import { buildSeo } from './seo.mjs';
import { richPage, relatedFor, esc } from './page.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const SITE = 'https://color.unledison.com';

const CDN = 'https://res.cloudinary.com/dhfobwnfc/image/upload';

function makeItem({ id = 'winter-closet-swap', type = 'series', pages = 8, ...rest } = {}) {
  const pageList = Array.from({ length: pages }, (_, i) => {
    const n = i + 1;
    const publicId = `uncledison/coloring/${id}/${id}_${String(n).padStart(2, '0')}`;
    const preview = `${CDN}/f_auto,q_auto,w_900,c_limit/${publicId}`;
    return {
      n,
      publicId,
      story: `${n}번째 장 이야기입니다.`,
      preview,
      small: `${CDN}/f_auto,q_auto,w_560,c_limit/${publicId}`,
      print: `${CDN}/f_png,q_auto,w_1240,c_limit/${publicId}`,
      social: `${CDN}/f_auto,q_auto,w_600,c_limit/${publicId}`,
      download: `${CDN}/f_png,q_auto/fl_attachment:${id}-${String(n).padStart(2, '0')}/${publicId}`,
    };
  });

  return {
    id,
    type,
    title: '겨울 옷장 대소동',
    category: '계절',
    tags: ['겨울'],
    difficulty: 2,
    desc: '겨울옷을 꺼내는 날의 소동을 그린 8컷 색칠도안입니다.',
    pageCount: pages,
    mainCategory: MAIN.COLOR,
    audience: '',
    categoryLabel: '계절',
    cover: `uncledison/coloring/${id}/${id}_01`,
    url: `https://color.uncledison.com/p/${id}`,
    thumb: `${CDN}/f_auto,q_auto,w_500,h_700,c_fill,g_north/${id}_01`,
    og: `${CDN}/f_auto,q_auto,w_1200,h_630,c_pad,b_rgb:faf7f3/${id}-grid`,
    promo: `${CDN}/f_auto,q_auto,w_600,c_limit/${id}_01`,
    pages: pageList,
    shareText: `🎨 겨울 옷장 대소동 (색칠도안 8장)\n\n겨울옷을 꺼내는 날의 소동.\n무료로 다운받아 색칠해보세요!\n\n👉 https://color.uncledison.com/p/${id}`,
    ...rest,
  };
}

const render = (it, related = []) => richPage(it, { seo: buildSeo(it, { site: 'https://color.uncledison.com' }), related });

// RES(base64)에 담긴 인쇄·저장 주소를 테스트에서도 풀어 본다
function resOf(html) {
  const m = html.match(/const RES="([A-Za-z0-9+/=]+)"/);
  assert.ok(m, 'RES(게이트 뒤 고화질 주소) 누락');
  return JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
}

test('/p 시리즈: 모든 장의 미리보기·인쇄·저장이 한 페이지 안에 있다', () => {
  const it = makeItem();
  const html = render(it);
  for (const pg of it.pages) {
    assert.ok(html.includes(pg.small), `${pg.n}장 미리보기(저해상 캔버스) 주소 누락`);
    assert.ok(html.includes(pg.story), `${pg.n}장 이야기 누락`);
  }
  // 인쇄·저장 URL은 화면 HTML이 아니라 게이트 뒤에 풀리는 base64에 들어 있다
  const res = resOf(html);
  assert.equal(res.length, 8);
  for (const pg of it.pages) {
    assert.equal(res[pg.n - 1].print, pg.print, `${pg.n}장 인쇄 URL 누락`);
    assert.equal(res[pg.n - 1].download, pg.download, `${pg.n}장 다운로드 URL 누락`);
  }
  assert.equal((html.match(/class="sheet"/g) || []).length, 8);
  assert.match(html, /askDownload\(\d/);           // 장별 저장 버튼
  assert.match(html, /copyShare\(\)/);             // 링크 복사
});

test('/p 시리즈: 미리보기는 캔버스에 그린다(지연 로딩 대신 화면에 들어올 때)', () => {
  const html = render(makeItem());
  assert.equal((html.match(/<canvas class="pv" data-pv="\d+"/g) || []).length, 8);
  assert.match(html, /IntersectionObserver/);
  assert.ok(!/loading="lazy"/.test(html), '이미지 지연 로딩은 더 이상 쓰지 않는다');
});

test('/p: SEO 메타·canonical·JSON-LD가 그대로 살아 있다', () => {
  const it = makeItem();
  const seo = buildSeo(it, { site: 'https://color.uncledison.com' });
  const html = render(it);
  assert.ok(html.includes(`<title>${esc(seo.title)}</title>`));
  assert.ok(html.includes(`<meta name="description" content="${esc(seo.description)}">`));
  assert.ok(html.includes(`<link rel="canonical" href="${it.url}">`));
  assert.ok(html.includes(`<meta property="og:url" content="${it.url}">`));
  assert.ok(html.includes(`<meta property="og:image" content="${it.og}">`));
  assert.match(html, /<meta name="robots" content="index,follow/);

  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(m, 'JSON-LD 누락');
  const ld = JSON.parse(m[1]);
  assert.equal(ld['@type'], 'CreativeWork');
  assert.equal(ld.name, it.title);
  assert.equal(ld.url, it.url);
});

test('/p: 링크 복사는 정식 /p/ 주소 하나만 복사한다', () => {
  const it = makeItem();
  const html = render(it);
  const m = html.match(/const SHEET_DATA=(\{.*?\});\n/s);
  assert.ok(m, 'SHEET_DATA 누락');
  const data = JSON.parse(m[1]);
  assert.equal(data.url, it.url);
  // 주소창·링크 입력칸에 그대로 붙여넣을 수 있게 긴 공유 문구는 더 이상 만들지 않는다
  assert.ok(!('shareText' in data), '공유 문구가 남아 있으면 안 된다');
  assert.match(html, /navigator\.clipboard\.writeText\(url\)/);
  assert.ok(!/#winter-closet-swap/.test(html), '옛 /#주소가 남으면 안 된다');
});

test('/p: 인쇄·저장은 홈과 같은 3초 커피 게이트를 거친다', () => {
  const html = render(makeItem());
  assert.match(html, /function openGate\(/);
  assert.match(html, /id="skipBtn"/);
  assert.match(html, /cdFill 3s linear forwards/);
  assert.ok(!/cdFill 5s/.test(html), '5초 게이트가 남아 있으면 안 된다');
  assert.match(html, /var s=3;/);
  assert.match(html, /qr\.kakaopay\.com/);
  // 게이트를 거치지 않는 직접 다운로드 링크가 남아 있으면 정책이 뚫린다
  assert.equal((html.match(/class="btn[^"]*"[^>]*href="https:\/\/res\.cloudinary\.com/g) || []).length, 0);
  // 고화질 주소는 게이트 실행 함수 안에서만 풀린다
  assert.match(html, /openGate\('인쇄',function\(\)\{[\s\S]{0,160}unlockUrls\(\)/);
  assert.match(html, /openGate\('다운로드',function\(\)\{[\s\S]{0,160}unlockUrls\(\)/);
});

test('/p: 전체 인쇄·화질 좋은 확대(라이트박스)가 없다', () => {
  const html = render(makeItem());
  assert.ok(!/전체 인쇄/.test(html), '전체 인쇄 버튼이 남아 있으면 게이트가 뚫린다');
  assert.ok(!/openZoom/.test(html), '확대 보기가 남아 있으면 안 된다');
  assert.ok(!/zoomImg|zoomPrev|zoomNext/.test(html), '라이트박스 DOM이 남아 있으면 안 된다');
  assert.ok(!/askPrint\(\)/.test(html), '장 번호 없는 인쇄 호출이 남아 있으면 안 된다');
  assert.ok(!/printSheets/.test(html), '여러 장 인쇄 함수가 남아 있으면 안 된다');
  assert.match(html, /function printSheet\(src\)/);   // 한 장짜리 인쇄만 남는다
  assert.match(html, /askPrint\(\d\)/);
});

test('/p 인쇄: 용지 안에 그림 전체를 비율 그대로 넣는다(하단 잘림·워터마크 소실 방지)', () => {
  // 1500×2250 처럼 세로로 긴 원본은 width:210mm 고정이면 높이 315mm 가 되어 A4(297mm) 밖으로 18mm가 잘렸다.
  const portrait = render(makeItem());
  assert.match(portrait, /img\{display:block;max-width:100%;max-height:100%;width:auto;height:auto\}/);
  assert.ok(!/img\{display:block;width:210mm/.test(portrait), '폭 고정(210mm)이 남아 있으면 세로 긴 도안 하단이 잘린다');
  assert.match(portrait, /@page\{size:A4 '\+\(land\?'landscape':'portrait'\)\+';margin:0\}/);
  assert.match(portrait, /body\{display:flex;align-items:center;justify-content:center;overflow:hidden\}/);
  assert.match(portrait, /const A4LANDSCAPE=false;/);

  // 가로(엽서·플립카드)도 같은 규칙 — 용지 방향만 landscape
  const land = render(makeItem({ id: 'postcard-x', type: 'single', pages: 1, postcard: true }));
  assert.match(land, /const A4LANDSCAPE=true;/);
  assert.match(land, /max-width:100%;max-height:100%/);
  assert.ok(!/width:297mm/.test(land), '가로도 폭 고정을 쓰지 않는다');
});

test('홈(index.html) 인쇄도 /p 와 같은 규칙을 쓴다', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /max-width:100%;max-height:100%;width:auto;height:auto/);
  assert.ok(!/width:'\+\(land\?'297mm':'210mm'\)\+'/.test(html), '홈의 인쇄 iframe 에 폭 고정이 남아 있다');
});

test('/p: 미리보기 DOM에 고화질 이미지(<img src>)나 고화질 주소가 없다', () => {
  const html = render(makeItem());
  assert.equal((html.match(/<img[^>]+res\.cloudinary\.com/g) || []).length, 0, '도안 <img> 태그가 남아 있다');
  assert.ok(!/w_900/.test(html), '고해상 미리보기 주소가 노출되면 안 된다');
  assert.ok(!/w_1240/.test(html), '인쇄용 주소가 HTML에 노출되면 안 된다');
  assert.ok(!/fl_attachment/.test(html), '다운로드용 주소가 HTML에 노출되면 안 된다');
  assert.ok(!/data-src=|data-preview=/.test(html), '주소를 담은 data 속성을 두지 않는다');
  assert.equal((html.match(/<canvas class="pv"/g) || []).length, 8);
  assert.equal((html.match(/class="shield"/g) || []).length, 8);
  // SNS·검색용 메타는 그대로 남는다
  assert.match(html, /<meta property="og:image" content="https:\/\/res\.cloudinary\.com/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/res\.cloudinary\.com/);
});

test('/p: 우클릭·드래그·길게 누르기 저장을 막는다', () => {
  const html = render(makeItem());
  assert.match(html, /addEventListener\('contextmenu',function\(e\)\{e\.preventDefault\(\);return false\},true\)/);
  assert.match(html, /addEventListener\('dragstart',function\(e\)\{e\.preventDefault\(\);return false\},true\)/);
  assert.match(html, /user-select:none/);
  assert.match(html, /-webkit-touch-callout:none/);
  assert.match(html, /-webkit-user-drag:none/);
  assert.match(html, /\.shield\{position:absolute;inset:0/);   // 투명 방어막
});

test('/p: Ctrl+P 로는 도안이 인쇄되지 않고 안내문만 나온다', () => {
  const html = render(makeItem());
  assert.match(html, /@media print\{/);
  assert.match(html, /body \*\{visibility:hidden!important\}/);
  assert.match(html, /class="print-only"/);
  assert.match(html, /한 장씩 인쇄해 주세요/);
  assert.ok(!/\.grid\{display:block\}/.test(html), '인쇄 시 그리드를 그대로 내보내면 전장 인쇄가 된다');
});

test('/p 단일 워크시트: A4 미리보기 + 인쇄 + 다운로드 + 링크 복사', () => {
  const it = makeItem({ id: 'sticker-scarf-50', type: 'single', pages: 1, mainCategory: MAIN.LIFE, category: '칭찬스티커판' });
  const html = render(it);
  assert.match(html, /A4로 인쇄/);
  assert.match(html, /다운로드/);
  assert.match(html, /copyShare\(\)/);
  assert.ok(html.includes(it.pages[0].small), '저해상 미리보기 주소 누락');
  assert.equal(resOf(html)[0].download, it.pages[0].download);
  assert.equal((html.match(/class="sheet"/g) || []).length, 0); // 단일은 카드 목록 대신 큰 A4 한 장
  assert.match(html, /도안 미리보기/);
  assert.equal((html.match(/<canvas class="pv"/g) || []).length, 1);
});

test('/p: 홈으로 돌아가는 링크가 분명히 있다', () => {
  const html = render(makeItem());
  assert.ok(html.includes('href="/"'), '홈 링크 누락');
  assert.match(html, /전체 도안 보기/);
  assert.match(html, /홈에서 .* 더 보기/);
});

test('/p: 관련 도안 내부 링크(같은 분류 우선, 최대 6개)', () => {
  const it = makeItem();
  const items = [
    it,
    makeItem({ id: 'a', category: '계절' }),
    makeItem({ id: 'b', category: '계절' }),
    makeItem({ id: 'c', category: '동화' }),
    makeItem({ id: 'd', category: '전통' }),
    makeItem({ id: 'e', category: '자연' }),
    makeItem({ id: 'f', category: '바다' }),
    makeItem({ id: 'g', category: '겨울' }),
    makeItem({ id: 'h', category: '여름' }),
    makeItem({ id: 'skip-me', mainCategory: MAIN.BRAIN, category: '미로찾기' }),
  ];
  const rel = relatedFor(it, items);
  assert.equal(rel.length, 6);
  assert.ok(!rel.some((r) => r.id === it.id), '자기 자신은 관련 도안에서 빠져야 한다');
  assert.ok(!rel.some((r) => r.id === 'skip-me'), '다른 대분류는 넣지 않는다');
  assert.deepEqual(rel.slice(0, 2).map((r) => r.category), ['계절', '계절']);

  const html = render(it, rel);
  for (const r of rel) assert.ok(html.includes(`href="/p/${r.id}"`), `${r.id} 링크 누락`);
});

test('/p: 제목·이야기의 HTML이 그대로 실행되지 않게 escape 된다', () => {
  const it = makeItem({ title: '제목 </script><script>alert(1)</script>' });
  it.pages[0].story = '이야기 <img src=x onerror=alert(1)>';
  const html = render(it);
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(!html.includes('<img src=x onerror'));
  assert.ok(html.includes('&lt;script&gt;alert(1)'));
  // SHEET_DATA 안에서도 </script> 로 스크립트가 끊기지 않는다
  const m = html.match(/const SHEET_DATA=(\{.*?\});\n/s);
  assert.ok(m);
  assert.ok(!m[1].includes('</script'));
});

test('esc: 필수 문자 escape', () => {
  assert.equal(esc('a & b < c > d "e"'), 'a &amp; b &lt; c &gt; d &quot;e&quot;');
});

// ── 홈(index.html) 하위 호환: 옛 /#<id> 링크는 계속 열려야 한다 ──
const INDEX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const SW = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

test('홈: 옛 /#<id> 주소를 그대로 읽어서 모달을 연다', () => {
  assert.match(INDEX, /location\.hash\.slice\(1\)/);
  assert.match(INDEX, /if\(h&&byId\[h\]\) openModal\(h\)/);
});

test('홈: 모달을 열면 주소창이 /p/<id> 로 바뀐다', () => {
  assert.match(INDEX, /function itemPath\(id\)\{return '\/p\/'\+encodeURIComponent\(id\)\}/);
  assert.match(INDEX, /history\.replaceState\(null, '', id\?itemPath\(id\):'\/'\)/);
  // 닫으면 홈 주소로 되돌아온다
  assert.match(INDEX, /setModalUrl\(null\)/);
});

test('홈: 링크 복사는 /p/<id> 정식 주소 하나만 복사한다', () => {
  assert.match(INDEX, /function shareUrlFor\(it\)\{return SITE_URL\+itemPath\(it\.id\)\}/);
  assert.match(INDEX, /const url=shareUrlFor\(current\)/);
  assert.match(INDEX, /navigator\.clipboard\.writeText\(url\)/);   // 주소만 복사(문구 아님)
  assert.ok(!/shareTextFor/.test(INDEX), '여러 줄 공유 문구를 만들면 주소창에 붙여도 안 열린다');
  assert.ok(!/history\.replaceState\(null, '', '#'\+/.test(INDEX), '옛 #주소 replaceState가 남아 있으면 안 된다');
});

test('홈: 카드·시리즈·모달 미리보기는 캔버스이고 도안 <img src>가 없다', () => {
  assert.match(INDEX, /function pvHTML\(/);
  assert.match(INDEX, /pvHTML\(it\.thumb,300,420/);                  // 카드
  /* '이야기가 있는 시리즈' 3열 구역은 위 목록과 같은 도안이 중복이라 없앴다(시리즈는 목록에 'N장 세트'로 나온다) */
  assert.ok(!/id="seriesSection"|function seriesHTML\(/.test(INDEX), '중복 시리즈 구역이 다시 생기면 안 된다');
  assert.match(INDEX, /pvHTML\(pg\.small\|\|pg\.preview,620,877/);    // 모달 미리보기
  assert.ok(!/'<img src="'\+it\.thumb/.test(INDEX), '카드 썸네일 <img> 금지');
  assert.ok(!/'<img src="'\+p\.preview/.test(INDEX), '시리즈 썸네일 <img> 금지');
  assert.ok(!/'<img src="'\+pg\.preview/.test(INDEX), '모달 미리보기 <img> 금지');
});

test('홈: 우클릭·드래그·길게 누르기 차단과 Ctrl+P 보호가 있다', () => {
  assert.match(INDEX, /addEventListener\('contextmenu',e=>\{e\.preventDefault\(\);return false\},true\)/);
  assert.match(INDEX, /addEventListener\('dragstart',e=>\{e\.preventDefault\(\);return false\},true\)/);
  assert.match(INDEX, /-webkit-touch-callout:none/);
  assert.match(INDEX, /\.shield\{position:absolute;inset:0/);
  assert.match(INDEX, /class="print-only"/);
  assert.match(INDEX, /@media print\{/);
});

test('홈: 주소가 /p/<id> 여도 상대 링크가 홈 기준으로 풀린다(<base>)', () => {
  assert.match(INDEX, /<base href="\/">/);
});

test('홈: 공유 카드는 사이트가 직접 서빙하는 1200×630 OG 이미지', () => {
  // 카톡·검색이 읽는 값은 홈 메타태그 하나뿐이라, 이미지 경로와 크기가 어깃나면 미리보기가 깨진다.
  assert.ok(INDEX.includes('<meta property="og:title" content="color.uncle — 무료 A4 프린트 놀이터">'));
  const m = INDEX.match(/<meta property="og:image" content="(https:\/\/color\.uncledison\.com\/og-cover-2027\.png\?v=\d+)">/);
  assert.ok(m, '홈 og:image 는 https://color.uncledison.com/og-cover-2027.png?v=… 여야 한다');
  assert.ok(INDEX.includes(`<meta name="twitter:image" content="${m[1]}">`), 'twitter:image 는 og:image 와 같은 주소여야 한다');
  assert.ok(INDEX.includes('<meta property="og:image:width" content="1200">'));
  assert.ok(INDEX.includes('<meta property="og:image:height" content="630">'));
  // build.mjs 가 public/ 로 복사하는 실제 파일이 있어야 배포 뒤 404 가 나지 않는다
  assert.ok(fs.existsSync(path.join(ROOT, 'og-cover-2027.png')), 'og-cover-2027.png 파일이 없다');
});

test('Service Worker: 캐시를 쓰지 않아 배포 후 옛 /p/ 페이지가 남지 않는다', () => {
  assert.ok(!/caches\.open/.test(SW));
  assert.ok(!/cache\.put/.test(SW));
  assert.match(SW, /req\.mode === 'navigate'/);
  assert.match(SW, /cache: 'no-store'/);
});

test('/p 색칠 엽서(A4 가로 2장): 미리보기·인쇄가 가로이고 100×150mm 엽서 2장으로 안내한다', () => {
  const it = makeItem({
    id: 'coloring-storybook-01-cottage',
    type: 'single',
    pages: 1,
    landscape: true,
    mainCategory: MAIN.COLOR,
    category: '계절',
    desc: 'A4 가로 한 장에 100×150mm 엽서 2장이 담겨 있어요.',
  });
  const html = render(it);
  // 미리보기 캔버스는 A4 가로 비율
  assert.match(html, /<canvas class="pv" data-pv="0" width="520" height="368"/);
  assert.match(html, /const A4LANDSCAPE=true;/);
  // 인쇄·저장 안내가 가로 + 엽서 2장 기준
  assert.match(html, /용지 <b>A4 · 가로<\/b>/);
  assert.match(html, /1장 · 엽서 2장/);
  assert.match(html, /가운데 점선을 따라 오리면 엽서 2장/);
  assert.equal((html.match(/class="sheet"/g) || []).length, 0); // 단일은 큰 미리보기 한 장
  assert.equal(resOf(html)[0].print, it.pages[0].print);
});

// ── 화면에서 색칠하기 · 화면에서 풀어보기 (2026-12-16) ─────────────────────────
// 지키려는 것
// 1) 색칠도안에는 '화면에서 색칠하기', 두뇌놀이에는 '화면에서 풀어보기'가 있고 나머지 대분류에는 없다.
// 2) 페인트통이 기본 도구이고, 색은 팝업 없이 큰 동그라미 12개가 바로 보인다(터치 44px 이상).
// 3) 칠한 그림은 localStorage에 도안·컷마다 따로 남고, PNG 저장에는 3초 게이트를 걸지 않는다.
// 4) 도안 이미지는 crossOrigin 으로 받아 캔버스에서 픽셀을 읽는다(CORS).
// 5) 인쇄해도 색칠 화면은 종이에 나가지 않는다.

test('/p 색칠도안: 화면에서 색칠하기 버튼 + 페인트통 기본 + 12색 큰 팔레트', () => {
  const it = makeItem(); // 8컷 색칠도안
  const html = render(it);

  // 상단 버튼과 컷마다 버튼
  assert.match(html, /🎨 화면에서 색칠하기/);
  assert.match(html, /onclick="openPaint\(0\)"/);
  for (let i = 0; i < 8; i++) assert.ok(html.includes(`onclick="openPaint(${i})"`), `${i}번 컷 색칠 버튼 누락`);

  // 판(모달)과 캔버스
  assert.match(html, /<div class="paint" id="paintModal"/);
  assert.match(html, /id="paintCanvas"/);
  assert.match(html, /class="pt on" type="button" data-tool="fill"/);   // 페인트통이 기본
  assert.match(html, /onclick="closePaint\(\)"/);
  assert.match(html, /onclick="paintUndo\(\)"/);
  assert.match(html, /onclick="paintReset\(\)"/);
  assert.match(html, /onclick="paintSave\(\)"/);

  // 12색 팔레트(팝업 없이 바로) — 기본 원색 + 살구 + 파스텔
  const pal = html.match(/var PAINT_PALETTE=(\[\[.*?\]\]);/);
  assert.ok(pal, '팔레트 누락');
  const colors = JSON.parse(pal[1]);
  assert.equal(colors.length, 12);
  for (const [hex, name] of colors) assert.match(hex, /^#[0-9a-f]{6}$/, `${name} 색 형식`);
  const names = colors.map((c) => c[1]);
  for (const need of ['빨강', '주황', '노랑', '연두', '초록', '하늘', '파랑', '보라', '연분홍', '살구', '갈색']) {
    assert.ok(names.includes(need), `${need} 색 누락`);
  }
  // 터치 영역 44px 이상
  assert.match(html, /\.sw\{[^}]*min-width:44px[^}]*min-height:44px/);
  assert.match(html, /grid-template-columns:repeat\(6,1fr\)/);
  assert.match(html, /grid-template-columns:repeat\(12,1fr\)/);
});

test('/p 색칠도안: 페인트통은 선을 보호하고(테스트된 floodFillPaint 인라인) CORS 로 픽셀을 읽는다', () => {
  const html = render(makeItem());
  assert.match(html, /var floodFillPaint=function floodFillPaint\(/);
  assert.match(html, /lineLum:150/, '칠할 수 있는 빈 영역 기준(선 보호)이 없다');
  assert.match(html, /edgeLum:60/, '경계 회색 한 겹(흰 테 방지) 설정이 없다');
  assert.match(html, /im\.crossOrigin='anonymous'/);
  // 원본 선화 위에 multiply 로 색칠 레이어를 얹어 검은 선이 살아 있게
  assert.match(html, /globalCompositeOperation=\(PAINT\.mode==='draw'\)\?'source-over':'multiply'/);
});

test('/p 색칠도안: 칠한 그림은 localStorage 에 도안·컷마다 남고, PNG 저장은 후원 게이트를 걸지 않는다', () => {
  const html = render(makeItem());
  assert.match(html, /function paintKey\(\)\{return 'cu:paint:'\+PAINT_ID\+':'\+PAINT\.mode\+':'\+PAINT\.idx\}/);
  assert.match(html, /localStorage\.setItem\(k,url\)/);
  assert.match(html, /function paintRestore\(\)/);
  assert.match(html, /지난번에 칠하던 그림을 이어서 불러왔어요/);
  // 저장은 캔버스 PNG 직접 — 3초 게이트(unlockUrls)를 거치지 않는다
  assert.match(html, /url=PAINT\.cv\.toDataURL\('image\/png'\)/);
  assert.match(html, /function paintSave\(\)\{\n  if\(!PAINT\.ready\)/);
  const saveFn = html.match(/function paintSave\(\)[\s\S]{0,600}?\n\}/)[0];
  assert.ok(!/openGate/.test(saveFn), '색칠 그림 저장에 게이트가 걸려 있다');
});

test('/p 색칠·풀어보기: 한 점만 톡 눌러도 점이 찍힌다(길이 0 선 보정)', () => {
  const html = render(makeItem());
  // 길이 0 인 path 는 브라우저가 그리지 않으므로 같은 점이면 원을 채운다
  assert.match(html, /l\.arc\(b\.x,b\.y,wd\/2,0,Math\.PI\*2\); l\.fill\(\)/);
  assert.match(html, /Math\.abs\(a\.x-b\.x\)<0\.5&&Math\.abs\(a\.y-b\.y\)<0\.5/);
});

test('/p 두뇌놀이: 화면에서 풀어보기 + 펜 기본 + 색 4종·굵기', () => {
  const it = makeItem({ id: 'maze-seollal-pouch', type: 'single', pages: 1, mainCategory: MAIN.BRAIN, category: '미로' });
  const html = render(it);
  assert.match(html, /✏️ 화면에서 풀어보기/);
  assert.match(html, /onclick="openPaint\(0\)"/);
  assert.match(html, /id="paintSizes"/);
  // 펜이 기본 도구이고 페인트통 버튼은 없다
  assert.match(html, /class="pt on" type="button" data-tool="pen"/);
  assert.ok(!/data-tool="fill"/.test(html), '두뇌놀이에는 페인트통을 두지 않는다');
  const pal = html.match(/var PAINT_PALETTE=(\[\[.*?\]\]);/);
  const colors = JSON.parse(pal[1]);
  assert.deepEqual(colors.map((c) => c[1]), ['검정', '빨강', '파랑', '초록']);
  const sizes = JSON.parse(html.match(/var PAINT_SIZES=(\[\[.*?\]\]);/)[1]);
  assert.deepEqual(sizes.map((s2) => s2[1]), ['가늘게', '보통', '굵게']);
  assert.match(html, /PAINT\.mode==='draw'/);
});

test('/p 카드·캘린더: 색칠·풀어보기 판을 넣지 않는다', () => {
  const card = render(makeItem({ id: 'postcard-x', type: 'single', pages: 1, mainCategory: MAIN.CARD, cardSet: true, postcard: true }));
  assert.ok(!/id="paintModal"/.test(card), '카드·편지지에 색칠 판이 들어갔다');
  assert.ok(!/openPaint\(/.test(card));
  const cal = render(makeItem({ id: 'cal-2027', type: 'single', pages: 1, mainCategory: MAIN.CALENDAR, calendar: true, cardSet: true }));
  assert.ok(!/id="paintModal"/.test(cal), '캘린더에 색칠 판이 들어갔다');
});

test('/p: 색칠 화면은 인쇄·Ctrl+P 로 종이에 나가지 않는다', () => {
  const html = render(makeItem());
  assert.match(html, /@media print\{\.paint\{display:none!important\}\}/);
});

// ── 홈 모달에서도 화면 색칠하기 · 풀어보기 (2026-12-20) ─────────────────────────
// 지키려는 것
// 1) 홈 모달(색칠도안·두뇌놀이)에서도 미리보기 바로 아래 '화면에서 색칠하기/풀어보기' 버튼이 보인다.
// 2) build.mjs 가 paint-ui.mjs 조각(판·스타일·스크립트)을 index.html 표식 자리에 끼워 넣는다.
// 3) 선택한 도구·색·굵기는 강조색 채움 + 바깥 링 + ✓ 로 한눈에 구분된다.
// 4) /p/<id> 페인트통 호출은 끊긴 선 틈 보정(gap:2)을 함께 켠다.
import { injectPaintUi } from './paint-ui.mjs';
const HOME_BUILT = injectPaintUi(INDEX);

test('홈 모달: 색칠도안·두뇌놀이에만 화면 색칠·풀어보기 버튼이 보인다', () => {
  assert.match(INDEX, /<div class="modal-paint-row" id="paintRow" hidden>/);
  assert.match(INDEX, /id="paintBtn" type="button" onclick="openPaintFromHome\(\)">🎨 화면에서 색칠하기<\/button>/);
  assert.match(INDEX, /function openPaintFromHome\(\)\{/);
  assert.match(INDEX, /const isColor=current\.mainCategory==='색칠도안', isBrain=current\.mainCategory==='두뇌놀이'/);
  assert.match(INDEX, /paintRow\.hidden=!\(isColor\|\|isBrain\)/);
  assert.match(INDEX, /PAINT_ID=current\.id/);
  assert.match(INDEX, /openPaint\(currentPage\|\|0\)/);
  // 색칠 판이 열려 있을 때 홈의 Esc 핸들러가 뒤 모달을 같이 닫지 않는다
  assert.match(INDEX, /document\.getElementById\('paintModal'\)\.classList\.contains\('open'\)/);
});

test('홈 빌드: 색칠 판(paint-ui.mjs)이 index.html PAINT_UI 자리에 끼워진다', () => {
  assert.ok(INDEX.includes('<!-- PAINT_UI_START -->') && INDEX.includes('<!-- PAINT_UI_END -->'), 'index.html 에 PAINT_UI 표식 누락');
  assert.match(HOME_BUILT, /<div class="paint" id="paintModal"/);
  assert.match(HOME_BUILT, /id="paintCanvas"/);
  assert.match(HOME_BUILT, /data-tool="fill"/);
  assert.match(HOME_BUILT, /data-tool="pen"/);
  assert.match(HOME_BUILT, /id="paintSizes"/);
  assert.match(HOME_BUILT, /function paintApplyMode\(/);
  assert.match(HOME_BUILT, /PAINT_PALETTES=\{"color":/);
  assert.match(HOME_BUILT, /var floodFillPaint=function floodFillPaint\(/);
  // 표식은 남아 다음 빌드도 같은 자리에 끼운다
  assert.ok(HOME_BUILT.includes('<!-- PAINT_UI_START -->') && HOME_BUILT.includes('<!-- PAINT_UI_END -->'));
  // 표식이 없으면 조용히 지나가지 않고 멈춘다
  assert.throws(() => injectPaintUi('<html><body></body></html>'), /PAINT_UI/);
});

test('홈 색칠: 선택한 도구·색·굵기 강조와 375px에서 읽히는 라벨', () => {
  for (const label of ['페인트통', '펜', '지우개', '되돌리기', '처음부터', '그림 저장']) {
    assert.ok(HOME_BUILT.includes(label), `${label} 라벨 누락`);
  }
  assert.match(HOME_BUILT, /\.pt\.on\{background:var\(--accent,#c8442a\)/);
  assert.match(HOME_BUILT, /\.pt\.on::after\{content:'✓'/);
  assert.match(HOME_BUILT, /\.sw\.on\{[^}]*box-shadow:0 0 0 2px #fff,0 0 0 5px var\(--accent,#c8442a\)/);
  assert.match(HOME_BUILT, /\.ps\.on\{background:var\(--accent,#c8442a\)/);
});

test('/p 색칠 판: 페인트통 호출에 틈 보정(gap:2)이 켜져 있고 선택 도구가 강조된다', () => {
  const html = render(makeItem());
  assert.match(html, /\{lineLum:150,edgeLum:60,search:5,gap:2\}/);
  assert.match(html, /\.pt\.on\{background:var\(--accent,#c8442a\)/);
  assert.match(html, /\.pt\.on::after\{content:'✓'/);
});

// ── 색칠 판 상단 바: 제목 제거 + 375px에서 컷 번호 전부 한 줄 (2026-12-20) ──────
// 지키려는 것
// 1) 상단 바에는 컷 번호와 닫기만 둔다 — '화면에서…' 제목이 자리를 차지해 컷 번호가 잘리던 문제.
// 2) 컷 줄은 왼쪽 1번부터 보이고(flex-start) 9컷 이상이면 가로 스크롤(overflow-x:auto).
// 3) 375px - 좌우 여백 20 - 닫기 40 - 간격 8 = 307px 안에 8컷(34px×8 + 4px×7 = 300px)이 들어간다.
test('색칠 판 상단 바: 제목 텍스트를 빼고 컷 번호 1~8이 375px 한 줄에 다 들어간다', () => {
  const html = render(makeItem()); // 8컷 색칠도안
  // 상단 바(모달) 안에 제목 span 이 없다 — 🎨/✏️ '화면에서…' 문구는 여는 버튼에만 남는다
  assert.ok(!/class="paint-name"/.test(html), '상단 바 제목(.paint-name)이 남아 있다');
  assert.ok(!/id="paintName"/.test(html), '상단 바 제목(id=paintName)이 남아 있다');
  const head = html.match(/<div class="paint-head">[\s\S]*?<\/div>\s*<\/div>/)[0];
  assert.ok(!/화면에서/.test(head), '상단 바 안에 제목 문구가 남아 있다');
  assert.match(head, /<div class="paint-cuts" id="paintCuts"><\/div>/);
  assert.match(head, /class="paint-x"[^>]*aria-label="닫기">✕<\/button>/);
  // 컷 줄: 왼쪽부터(flex-start) + 넘치면 가로 스크롤, 버튼 34px·간격 4px
  assert.match(html, /\.paint-cuts\{[^}]*gap:4px[^}]*overflow-x:auto[^}]*justify-content:flex-start/);
  assert.match(html, /\.paint-cut\{[^}]*width:34px;height:34px/);
  assert.match(html, /\.paint-x\{[^}]*width:40px;height:40px/);
  // 홈 모달 판에도 같은 상단 바가 들어간다
  assert.ok(!/class="paint-name"/.test(HOME_BUILT));
  assert.match(HOME_BUILT, /\.paint-cuts\{[^}]*justify-content:flex-start/);
});

// ── 색칠 확대·축소(100~300%) + 핀치·이동 + 줌 컨트롤 (2026-12-20) ──────────────
// 지키려는 것
// 1) 한 손 컴팩트 줌 컨트롤(− / 100% / +)이 무대 안 모서리에 있고, 컷 번호 줄·도구줄을 가리지 않는다.
// 2) 확대 범위는 100%~300% — 버튼은 100→150→200→250→300 단계, 핀치는 1.0~3.0 연속.
// 3) 포인터 2개가 닿으면 색칠(페인트통·펜)을 막고, 그리던 획은 되돌린다.
// 4) 100% 아래로 줄이면 100% + (0,0) 스냅, 확대 시 이동은 무대 밖으로 도망가지 않게 제한.
// 5) 좌표는 getBoundingClientRect 기준 그대로(오프셋 0) — 저장은 transform 무관한 원본 픽셀.
// 6) 컷을 바꾸면 100% 원위치로 초기화되고, 두뇌놀이(풀어보기)에도 똑같이 동작한다.
test('색칠 판 확대 컨트롤: − / 100% / + 가 무대 안 모서리에 있고 컷 번호·도구줄을 가리지 않는다', () => {
  const html = render(makeItem());
  assert.match(html, /<div class="paint-zoom" id="paintZoom" role="group" aria-label="확대·축소">/);
  assert.match(html, /id="paintZoomOut"[^>]*onclick="paintZoomStep\(-1\)"[^>]*aria-label="축소"/);
  assert.match(html, /id="paintZoomVal"[^>]*onclick="paintZoomReset\(\)"[^>]*aria-label="100%로 되돌리기">100%</);
  assert.match(html, /id="paintZoomIn"[^>]*onclick="paintZoomStep\(1\)"[^>]*aria-label="확대"/);
  // 컨트롤은 상단 바(컷 번호) 밖, 무대(.paint-stage) 안 — 도구줄(.paint-bar)보다 앞
  const head = html.match(/<div class="paint-head">[\s\S]*?<\/button>\s*<\/div>/)[0];
  assert.ok(!/paintZoom/.test(head), '줌 컨트롤이 컷 번호 줄(.paint-head) 안에 들어가 있다');
  assert.ok(head.length < 600, '상단 바 범위를 잘못 잡았다');
  const stage = html.match(/<div class="paint-stage">[\s\S]*?<div class="paint-bar">/)[0];
  assert.match(stage, /id="paintZoom"/);
  assert.match(html, /\.paint-zoom\{position:absolute;right:10px;bottom:10px;z-index:2;display:flex/);
  assert.match(html, /\.pz\{width:36px;height:36px/);
  assert.match(html, /\.paint-zoom\{[^}]*backdrop-filter:blur\(10px\)/);
  // 홈 모달 판에도 같은 컨트롤
  assert.match(HOME_BUILT, /id="paintZoom"/);
  assert.match(HOME_BUILT, /onclick="paintZoomStep\(-1\)"/);
  assert.match(HOME_BUILT, /onclick="paintZoomReset\(\)"/);
});

test('색칠 판 확대: 100%~300% 범위, 버튼 단계 100→150→200→250→300, 핀치 1~3 연속', () => {
  const html = render(makeItem());
  assert.match(html, /var PAINT_ZOOM_STEPS=\[1,1\.5,2,2\.5,3\];/);
  assert.match(html, /var PAINT_ZOOM_MIN=1, PAINT_ZOOM_MAX=3;/);
  assert.match(html, /function paintZoomStep\(dir\)/);
  assert.match(html, /function paintZoomReset\(\)\{paintZoomSet\(1,0,0\)\}/);
  assert.match(html, /cv\.style\.transform='translate\('\+tx\+'px,'\+ty\+'px\) scale\('\+z\+'\)'/);
  assert.match(html, /transform-origin:center center/);
  // 100% 이하로 내리면 100% + (0,0) 스냅, 확대 시 이동은 무대 안으로 클램프
  assert.match(html, /if\(!\(z>1\.0005\)\)\{z=1;tx=0;ty=0\}/);
  assert.match(html, /tx=Math\.max\(-lx,Math\.min\(lx,tx\)\); ty=Math\.max\(-ly,Math\.min\(ly,ty\)\)/);
  // 100% 버튼 라벨은 현재 배율로 갱신된다
  assert.match(html, /lbl\.textContent=Math\.round\(z\*100\)\+'%'/);
});

test('색칠 판 핀치: 두 손가락이 닿으면 색칠을 막고(그리던 획 롤백) 거리로 확대·가운데로 팬', () => {
  const html = render(makeItem());
  assert.match(html, /PAINT\.ptrs\[e\.pointerId\]=\{id:e\.pointerId,x:e\.clientX,y:e\.clientY\}/);
  assert.match(html, /if\(paintPtrList\(\)\.length>=2\)\{/);
  assert.match(html, /if\(PAINT\.drawing\)paintStrokeCancel\(\);\n    if\(!PAINT\.pinch\)paintPinchStart\(\);/);
  assert.match(html, /function paintStrokeCancel\(\)\{[\s\S]*?var img=PAINT\.stack\.pop\(\);[\s\S]*?putImageData\(img,0,0\); paintSync\(\)/);
  assert.match(html, /var z=Math\.max\(PAINT_ZOOM_MIN,Math\.min\(PAINT_ZOOM_MAX,p\.zoom\*d\/p\.dist\)\);/);
  assert.match(html, /var tx=p\.mx-\(p\.mx-\(m\.cx\+p\.tx\)\)\*k-m\.cx\+\(\(a\.x\+b\.x\)\/2-p\.mx\);/);
  assert.match(html, /var ty=p\.my-\(p\.my-\(m\.cy\+p\.ty\)\)\*k-m\.cy\+\(\(a\.y\+b\.y\)\/2-p\.my\);/);
  // 페인트통은 손을 떼는 순간에 칠한다 — 두 번째 손가락이 닿으면 취소(핀치)
  assert.match(html, /PAINT\.tap=\{id:e\.pointerId,x:e\.clientX,y:e\.clientY\};/);
  assert.match(html, /PAINT\.tap=null;\n    if\(PAINT\.drawing\)paintStrokeCancel\(\);/);
  // 한 손가락이 떨어지면 핀치 종료 — 남은 손가락으로는 그리지 않는다
  assert.match(html, /PAINT\.pinch=null; PAINT\.tap=null;\n      if\(id!=null\)return;/);
  // 확대 중에는 두 손가락 이동이 그리기보다 먼저 처리된다
  assert.match(html, /if\(PAINT\.pinch\)\{e\.preventDefault\(\); paintPinchMove\(\); return\}/);
});

test('색칠 판 좌표: 확대·이동 상태에서도 getBoundingClientRect 기준 오프셋 0, 저장은 원본 픽셀', () => {
  const html = render(makeItem());
  assert.match(html, /function paintPosXY\(clientX,clientY\)\{\n  var cv=PAINT\.cv,r=cv\.getBoundingClientRect\(\);/);
  assert.match(html, /return \{x:\(clientX-r\.left\)\*cv\.width\/Math\.max\(1,r\.width\),\n          y:\(clientY-r\.top\)\*cv\.height\/Math\.max\(1,r\.height\)\};/);
  // 페인트통·펜·지우개 모두 paintPos / paintPosXY 를 거친다
  assert.match(html, /PAINT\.last=paintPos\(e\)/);
  assert.match(html, /var p=paintPos\(e\);\n  paintStroke\(PAINT\.last,p\);/);
  assert.match(html, /var p=paintPosXY\(tp\.x,tp\.y\); paintFillAt\(p\.x,p\.y\)/);
  // 저장은 transform 과 무관한 캔버스 원본 픽셀
  const saveFn = html.match(/function paintSave\(\)[\s\S]{0,600}?\n\}/)[0];
  assert.ok(!/getBoundingClientRect|style\.transform/.test(saveFn), '저장이 화면 변형(transform)에 의존한다');
  assert.match(saveFn, /PAINT\.cv\.toDataURL\('image\/png'\)/);
});

test('색칠 판 컷 전환·풀어보기: 컷을 바꾸면 100% 로 초기화, 두뇌놀이에도 같은 확대·핀치', () => {
  const html = render(makeItem());
  const goFn = html.match(/function paintGo\(i\)\{[\s\S]*?\n\}/)[0];
  assert.match(goFn, /paintZoomReset\(\)/);
  assert.match(goFn, /paintCuts\(\); paintLoad\(i\);/);
  const setup = html.match(/function paintSetup\(im,noPixel\)\{[\s\S]*?\n\}/)[0];
  assert.match(setup, /paintZoomReset\(\)/);
  const closeFn = html.match(/function closePaint\(\)\{[\s\S]*?\n\}/)[0];
  assert.match(closeFn, /paintZoomReset\(\)/);
  // 두뇌놀이(풀어보기)도 같은 판·같은 스크립트
  const maze = render(makeItem({ id: 'maze-seollal-pouch', type: 'single', pages: 1, mainCategory: MAIN.BRAIN, category: '미로' }));
  assert.match(maze, /id="paintZoom"/);
  assert.match(maze, /function paintPinchMove\(\)/);
  assert.match(maze, /var PAINT_ZOOM_STEPS=\[1,1\.5,2,2\.5,3\];/);
  assert.match(maze, /onclick="paintZoomStep\(1\)"/);
});
