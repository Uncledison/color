// pipeline/categories.test.mjs
// 실행: npm test  (node --test pipeline/)
// 3대분류 매핑이 기존 색칠도안 행을 그대로 '색칠도안'으로 두는지, 대분류 값이
// 비어 있어도 카테고리로 유추되는지, 옛 이름 '생활·학습판'이 '스티커판'으로
// 호환 매핑되는지를 확인한다. 의존성 없이 node:test 만 사용.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  normalizeMain, normalizeAudience, normalizeItem, normalizeCategory, buildShareText, MAIN, MAIN_ORDER, CARD_FORMAT_ORDER, HIDDEN_IDS, sortNewestFirst, sortWithLayout,
  isCutPostcard, formatOf, groupOf, isPromoGrid, buildPages, COLOR_SUBS, MINHWA_CATEGORY,
} from './categories.mjs';

const SITE = 'https://color.uncledison.com';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('기존 색칠도안 행(대분류 값 없음)은 모두 색칠도안으로 유지', () => {
  // 운영 Notion 21개 행에 실제로 쓰인 카테고리
  for (const category of ['전통', '전래동화', '동화', '바다', '자연', '판타지', '어른용', '특수']) {
    assert.equal(normalizeMain('', category), MAIN.COLOR, category);
    assert.equal(normalizeAudience('', ['전래동화'], MAIN.COLOR, category), '');
  }
});

test('대분류 값 정규화(표기 흔들림 허용)', () => {
  assert.equal(normalizeMain('색칠도안', ''), MAIN.COLOR);
  assert.equal(normalizeMain('캘린더', ''), MAIN.CALENDAR);
  assert.equal(normalizeMain('달력', ''), MAIN.CALENDAR);
  assert.equal(normalizeMain('두뇌놀이', ''), MAIN.BRAIN);
  assert.equal(normalizeMain('스티커판', ''), MAIN.LIFE);
  assert.equal(normalizeMain('스티커', ''), MAIN.LIFE);
  assert.equal(normalizeMain('sticker', ''), MAIN.LIFE);
  assert.equal(normalizeMain('두뇌 놀이', ''), MAIN.BRAIN);
  assert.equal(normalizeMain(undefined, undefined), MAIN.COLOR);
});

test("옛 이름 '생활·학습판'은 '스티커판'으로 호환 매핑", () => {
  assert.equal(MAIN.LIFE, '스티커판');
  assert.equal(normalizeMain('생활·학습판', ''), MAIN.LIFE);
  assert.equal(normalizeMain('생활학습판', ''), MAIN.LIFE);   // 가운뎃점 없이 입력
  assert.equal(normalizeMain('생활 · 학습판', ''), MAIN.LIFE); // 공백
  assert.equal(normalizeMain('생활', ''), MAIN.LIFE);
  assert.equal(normalizeMain('학습판', ''), MAIN.LIFE);
});

test('카테고리만으로 대분류 유추', () => {
  assert.equal(normalizeMain('', '미로찾기'), MAIN.BRAIN);
  assert.equal(normalizeMain('', '선잇기'), MAIN.BRAIN);
  assert.equal(normalizeMain('', '점잇기'), MAIN.BRAIN);
  assert.equal(normalizeMain('', '칭찬스티커판'), MAIN.LIFE);
  assert.equal(normalizeMain('', '체크표'), MAIN.LIFE);
  assert.equal(normalizeMain('', '판타지'), MAIN.COLOR); // '판' 때문에 생활판으로 새지 않아야 함
});

test('대상(유아용 / 어르신 인지용)', () => {
  assert.equal(normalizeAudience('유아용', [], MAIN.BRAIN, '미로찾기'), '유아용');
  assert.equal(normalizeAudience('어르신 인지용', [], MAIN.BRAIN, '미로찾기'), '어르신 인지용');
  assert.equal(normalizeAudience('', ['유아용'], MAIN.BRAIN, '미로찾기'), '유아용');
  assert.equal(normalizeAudience('', ['어르신'], MAIN.BRAIN, '미로찾기'), '어르신 인지용');
  assert.equal(normalizeAudience('', [], MAIN.BRAIN, '미로찾기'), '');
});

test('normalizeItem 은 원본을 바꾸지 않는다', () => {
  const src = { id: 'x', category: '미로찾기', tags: ['유아용'] };
  const out = normalizeItem(src);
  assert.equal(src.mainCategory, undefined);
  assert.equal(out.mainCategory, MAIN.BRAIN);
  assert.equal(out.audience, '유아용');
});

test('대분류 표시 순서: 색칠도안 → 카드·편지지 → 두뇌놀이 → 캘린더 → 스티커판', () => {
  assert.deepEqual(MAIN_ORDER, ['색칠도안', '카드·편지지', '두뇌놀이', '캘린더', '스티커판']);

  // 홈 화면은 index.html 안에서 순서를 직접 적으므로, 여기서 어긋나면 바로 잡는다.
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const mains = html.match(/const MAINS=\[([^\]]+)\]/);
  assert.ok(mains, 'index.html 의 MAINS 배열을 찾지 못함');
  const tabsOrder = mains[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, ''));
  assert.deepEqual(tabsOrder, MAIN_ORDER, '홈 상단 탭 순서');

  // 데스크톱 네비 · 히어로 바로가기 · 푸터도 같은 순서여야 한다
  const navOrder = [...html.matchAll(/class="nav-link[^"]*" data-main="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(navOrder, MAIN_ORDER, '데스크톱 네비 순서');
  const heroOrder = [...html.matchAll(/<button class="hero-cat" onclick="selectMain\('([^']+)'\)"/g)].map((m) => m[1]);
  assert.deepEqual(heroOrder, MAIN_ORDER, '히어로 카테고리 순서');
  const footOrder = [...html.matchAll(/<li><a href="#" onclick="return selectMain\('([^']+)'\)"><img class="foot-ico"/g)].map((m) => m[1]);
  assert.deepEqual(footOrder, MAIN_ORDER, '푸터 카테고리 순서');
});

test('공유문구 — 색칠도안은 기존 문구 그대로', () => {
  assert.equal(
    buildShareText({ id: 'a', title: 'T', type: 'series', pageCount: 10, desc: 'D', mainCategory: MAIN.COLOR }, SITE),
    `🎨 T (색칠도안 10장)\n\nD\n무료로 다운받아 색칠해보세요!\n\n👉 ${SITE}/p/a`
  );
  assert.equal(
    buildShareText({ id: 'b', title: 'T', type: 'single', pageCount: 1, desc: 'D', mainCategory: MAIN.COLOR }, SITE),
    `🎨 T (색칠도안)\n\nD\n무료로 다운받아 색칠해보세요!\n\n👉 ${SITE}/p/b`
  );
});

test('공유문구 — 두뇌놀이·스티커판은 대분류 문구로 분기', () => {
  assert.equal(
    buildShareText({ id: 'c', title: '숫자 미로찾기', desc: 'D', mainCategory: MAIN.BRAIN, category: '미로찾기', audience: '어르신 인지용' }, SITE),
    `🧩 숫자 미로찾기 — 어르신 인지용\n\nD\n무료로 프린트해서 놀아보세요!\n\n👉 ${SITE}/p/c`
  );
  assert.equal(
    buildShareText({ id: 'd', title: '할 일 체크표', desc: 'D', mainCategory: MAIN.LIFE, category: '체크표' }, SITE),
    `⭐ 할 일 체크표 (스티커판)\n\nD\n무료로 프린트해서 바로 써보세요!\n\n👉 ${SITE}/p/d`
  );
});

test("색칠도안 카테고리 통합: 전통·전래동화·동화·바다는 모두 '동화'", () => {
  for (const c of ['전통', '전래동화', '동화', '바다', ' 전통 ']) {
    assert.equal(normalizeCategory(MAIN.COLOR, c), '동화', c);
    assert.equal(normalizeItem({ id: 'x', category: c, mainCategory: '' }).category, '동화', c);
  }
  // 다른 카테고리·다른 대분류는 건드리지 않는다
  assert.equal(normalizeCategory(MAIN.COLOR, '계절'), '계절');
  assert.equal(normalizeCategory(MAIN.COLOR, '자연'), '자연');
  assert.equal(normalizeCategory(MAIN.BRAIN, '바다'), '바다');
  assert.equal(normalizeCategory(MAIN.COLOR, undefined), undefined);
});

// ── 2026-12-23 '전통·민화' 색칠도안 하위 카테고리 신설 (연화도·모란도) ──
test("색칠도안 '전통·민화'는 '동화' 통합에 휩쓸리지 않고 별도 하위 카테고리로 남는다", () => {
  assert.equal(MINHWA_CATEGORY, '전통·민화');
  assert.deepEqual(COLOR_SUBS, ['계절', '동화', '전통·민화']);
  assert.equal(normalizeCategory(MAIN.COLOR, '전통·민화'), '전통·민화');
  assert.equal(normalizeCategory(MAIN.COLOR, ' 전통·민화 '), '전통·민화');
  assert.equal(
    normalizeItem({ id: 'minhwa-yeonhwado', category: '전통·민화', mainCategory: '색칠도안' }).category,
    '전통·민화',
  );
  // 노션 '카테고리' 값이 비어도 minhwa-* ID 는 '전통·민화'로 분류(빌드 매핑 폴백)
  assert.equal(normalizeItem({ id: 'minhwa-morando', category: '', mainCategory: '' }).category, '전통·민화');
  // 기존 통합·다른 카테고리·id 접미사 minhwa 는 그대로
  assert.equal(normalizeCategory(MAIN.COLOR, '전통'), '동화');
  assert.equal(normalizeCategory(MAIN.COLOR, '계절'), '계절');
  assert.equal(normalizeItem({ id: 'maple-deer-minhwa', category: '전통' }).category, '동화');
  // index.html 도 같은 순서·같은 폴백 규칙을 쓴다
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const m = html.match(/const COLOR_SUBS=\[([^\]]+)\]/);
  assert.ok(m, 'index.html 에 COLOR_SUBS 가 없다');
  assert.deepEqual(
    m[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')),
    COLOR_SUBS,
    '홈 색칠도안 하위 카테고리 칩 순서',
  );
  assert.ok(html.includes("'색칠도안':'동화 · 계절 · 전통·민화"), 'MAIN_SUB 안내문에 전통·민화');
  assert.ok(html.includes("/^minhwa-/.test(it.id||'')"), 'index.html 에 minhwa-* 폴백 규칙');
});

test('내리기로 한 도안: 크리스마스 눈사람 코 분실 대소동', () => {
  assert.ok(HIDDEN_IDS.has('christmas-snowman-nose'));
});

test('품질 미달 시리즈 5종은 통째로 내린다', () => {
  // 2026-11-29 전수 품질 감사 → 선락님 지시로 5개 시리즈 전체를 사이트에서 내림.
  const hide = ['honest-woodcutter-01', 'ondal-pyeonggang', 'christmas-tree-lighting', 'winter-laundry-day', 'christmas-stocking-fireplace'];
  for (const id of hide) assert.equal(HIDDEN_IDS.has(id), true, id);
  // build.mjs 의 걸러내기와 같은 식으로 확인
  const items = [...hide, 'winter-gukbap-shop'].map((id) => ({ id })).filter((it) => !HIDDEN_IDS.has(it.id));
  assert.deepEqual(items.map((i) => i.id), ['winter-gukbap-shop']);
});

test('최신순 정렬은 올린 시각(added)이 우선 — 옛 도안을 고쳐도(updated) 위로 올라오지 않는다', () => {
  const list = [
    { id: 'old-edited', added: '2026-07-12T05:31:16Z', updated: '2026-11-28T19:54:00Z' }, // 7월에 만들고 어제 수정
    { id: 'new-a', added: '2026-11-25T19:54:21Z', updated: '2026-11-25T19:54:00Z' },
    { id: 'static', updated: '2026-11-29T14:50:00+09:00' }, // 정적 데이터는 added 없이 updated 만
    { id: 'new-b', added: '2026-11-25T19:31:52Z', updated: '2026-11-25T19:31:00Z' },
  ];
  assert.deepEqual(sortNewestFirst(list).map((i) => i.id), ['static', 'new-a', 'new-b', 'old-edited']);
});

test('카드·편지지 형식 순서 고정: 직사각 엽서 → 컷엽서 → 카드 세트 → 플립카드 (홈·탭 일치)', () => {
  assert.deepEqual(CARD_FORMAT_ORDER, ['직사각 엽서', '컷엽서', '카드 세트', '플립카드']);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const parseArr = (re) => {
    const m = html.match(re);
    assert.ok(m, `배열 누락: ${re}`);
    return m[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, ''));
  };
  assert.deepEqual(parseArr(/const FORMATS=\[([^\]]+)\]/), CARD_FORMAT_ORDER);
  assert.deepEqual(parseArr(/const OVERVIEW_FORMATS=\[([^\]]+)\]/), CARD_FORMAT_ORDER);
});

// ── 컷 엽서(postcard-cut-*) 분류 회귀 ──
// 2026-12-10: #11509 — postcard-cut-01-bell ~ 12-boot 12종이 '직사각 엽서'로 노출되는 버그.
// 원인: isCutPostcard 가 id 접두사(shape|diecut)만 보고 데이터의 cutout:true 를 무시했다.
test('컷 엽서: cutout/postcard-cut-* 는 모두 컷엽서, 직사각·미니·민화 엽서는 직사각 엽서', () => {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'cards.json'), 'utf8'));
  const items = data.items.map(normalizeItem).filter((it) => it.mainCategory === MAIN.CARD && it.postcard);

  const cut = items.filter((it) => formatOf(it) === '컷엽서');
  const rect = items.filter((it) => formatOf(it) === '직사각 엽서');

  // postcard-cut-* 50종은 반드시 컷엽서
  const cutIds = items.filter((x) => /^postcard-cut-/.test(x.id)).map((x) => x.id);
  assert.equal(cutIds.length, 89);
  for (const id of cutIds) {
    const it = items.find((x) => x.id === id);
    assert.equal(formatOf(it), '컷엽서', id);
    assert.equal(groupOf(it), '컷엽서', id);
  }
  // 모양 엽서(shape·diecut)도 그대로 컷엽서
  for (const it of items.filter((x) => /^postcard-(shape|diecut)-/.test(x.id))) {
    assert.equal(formatOf(it), '컷엽서', it.id);
  }
  // cutout:true 인데 직사각으로 떨어지는 항목이 하나도 없어야 한다
  for (const it of items.filter((x) => x.cutout)) assert.equal(formatOf(it), '컷엽서', it.id);
  // 직사각 엽서에 컷·모양 엽서가 섞이지 않는다
  for (const it of rect) assert.doesNotMatch(`${it.title} ${it.sizes || ''}`, /(모양|컷)\s*엽서/, it.id);
  assert.equal(cut.length + rect.length, items.length);
  assert.equal(cut.length, 100); // 모양 5 + 다이컷 6 + 컷 89
});

test('컷 엽서: 필드 하나만으로도 판별된다(cutout / id 접두사 / 규격 표기)', () => {
  const base = { mainCategory: MAIN.CARD, postcard: true };
  // cutout 만 있어도
  assert.equal(isCutPostcard({ ...base, id: 'postcard-new-x', cutout: true }), true);
  assert.equal(formatOf({ ...base, id: 'postcard-new-x', cutout: true }), '컷엽서');
  // id 접두사 cut 만 있어도
  assert.equal(formatOf({ ...base, id: 'postcard-cut-99-sample' }), '컷엽서');
  // 규격·제목의 '컷 엽서'/'모양 엽서' 표기만 있어도(공백 변형 포함)
  assert.equal(formatOf({ ...base, id: 'postcard-x', sizes: 'A4 1장 · 컷엽서 2장' }), '컷엽서');
  assert.equal(formatOf({ ...base, id: 'postcard-y', title: '눈사람 모양엽서' }), '컷엽서');
  // 일반 엽서는 그대로 직사각
  assert.equal(formatOf({ ...base, id: 'postcard-rect-99', sizes: 'A4 1장 · 엽서 2장 (100×150mm)' }), '직사각 엽서');
});

test('index.html 클라이언트 분류 규칙도 컷 엽서를 놓치지 않는다(서버와 같은 규칙)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const m = html.match(/const isCutPostcard=it=>([^;\n]+);/);
  assert.ok(m, 'index.html 에 isCutPostcard 가 없다');
  const rule = m[1];
  assert.match(rule, /it\.cutout/, 'cutout:true 를 봐야 한다');
  assert.match(rule, /postcard-\(shape\|diecut\|cut\)/, 'postcard-cut-* 를 포함해야 한다');
  assert.match(rule, /\(모양\|컷\)/, "'컷 엽서' 표기도 인식해야 한다");
});

test('sortWithLayout: 그룹별 즐겨찾기 고정(pins) → 최신순 → 뒤로 밀기(demotedIds), hiddenIds 제외', () => {
  const list = [
    { id: 'r1', mainCategory: MAIN.CARD, postcard: true, updated: '2026-11-01' },
    { id: 'r2', mainCategory: MAIN.CARD, postcard: true, updated: '2026-11-29' }, // 최신이지만 뒤로 밀기 대상
    { id: 'r3', mainCategory: MAIN.CARD, postcard: true, updated: '2026-11-10' },
    { id: 'r4', mainCategory: MAIN.CARD, postcard: true, updated: '2026-11-20' },
    { id: 'r5', mainCategory: MAIN.CARD, postcard: true, updated: '2026-11-25' }, // 숨김 대상
  ];
  const out = sortWithLayout(list, {
    pins: { '직사각 엽서': ['r1', 'r3'] },
    demotedIds: ['r2'],
    hiddenIds: ['r5'],
  });
  assert.deepEqual(out.map((x) => x.id), ['r1', 'r3', 'r4', 'r2']);
});

// ── A4 가로 시트(색칠 엽서 2장) ──
test('색칠 엽서: 소개에 "A4 가로"라고 적은 단일 색칠도안은 가로 시트로 본다', () => {
  const sheet = normalizeItem({
    id: 'coloring-storybook-01-cottage',
    type: 'single',
    mainCategory: MAIN.COLOR,
    category: '계절',
    title: '동화책 크리스마스 엽서 색칠도안 — 눈 내리는 산장과 아기 순록',
    desc: 'A4 가로 한 장에 100×150mm 엽서 2장이 담겨 있어요. 색칠한 뒤 점선을 따라 오리면 그대로 엽서가 됩니다.',
    pages: [{ n: 1, publicId: 'x' }],
  });
  assert.equal(sheet.landscape, true);

  // 시리즈(8컷)나 다른 대분류는 가로 시트로 보지 않는다
  const base = { ...sheet, landscape: undefined };

  // 명시한 값(landscape)은 그대로 존중한다 — 정적 데이터·시리즈에도 쓸 수 있다
  assert.equal(normalizeItem({ ...base, id: 's', type: 'series', landscape: true }).landscape, true);

  // 가로 표기가 없으면 세로 도안 그대로
  assert.equal(normalizeItem({ ...base, id: 'p', desc: 'A4 한 장에 크게 인쇄하는 색칠도안이에요.' }).landscape, undefined);

  // 카드·편지지 엽서는 postcard 로 이미 처리되므로 landscape 를 붙이지 않는다
  assert.equal(normalizeItem({ ...base, id: 'c', mainCategory: MAIN.CARD, postcard: true }).landscape, undefined);
});

// 2026-12-16: 노션 '이미지' 칸에 홍보용 합본(<id>-grid) 줄이 섞여 페이지 수가 한 장 더
// 세어지던 문제(제목·'수록된 도안'이 '5장', 빈 5번째 칸) — 합본은 페이지로 세지 않는다.
test('홍보용 합본(-grid) 줄은 페이지 수에 넣지 않는다', () => {
  assert.equal(isPromoGrid('uncledison/coloring/x/x-grid'), true);
  assert.equal(isPromoGrid('uncledison/coloring/x/x_01'), false);
  assert.equal(isPromoGrid(''), false);

  const pages = buildPages(
    ['x_01', 'x_02', 'x_03', 'x_04', 'x-grid'],
    ['하나', '둘', '셋', '넷', '마무리 팁'],
  );
  assert.equal(pages.length, 4, '4컷 + 합본 = 4장');
  assert.deepEqual(pages.map((pg) => pg.n), [1, 2, 3, 4]);
  assert.deepEqual(pages.map((pg) => pg.story), ['하나', '둘', '셋', '넷']);
  assert.deepEqual(pages.map((pg) => pg.publicId), ['x_01', 'x_02', 'x_03', 'x_04']);
});
