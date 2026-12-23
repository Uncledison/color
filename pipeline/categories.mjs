// pipeline/categories.mjs
// 5대분류(색칠도안 · 두뇌놀이 · 스티커판 · 카드·편지지 · 캘린더) 표준화.
//
// 2026-11-27: '카드·편지지' 대분류 추가 — 크리스마스 카드·봉투·편지지 4장 세트.
//   노션에 이 대분류가 없어도 되도록, 카드·편지지 항목은 레포에 함께 커밋된
//   data/cards.json(정적 데이터)에서 읽어 붙인다(build.mjs).
//
// 2026-11 개편: 3번째 대분류 이름을 '생활·학습판' → '스티커판'으로 변경.
//   기존 노션/데이터에 남아 있는 '생활·학습판'(표기 흔들림 포함) 값은 별칭으로 흡수해
//   그대로 '스티커판'으로 매핑한다(하위 호환).
//
// 노션에 '대분류' Select 컬럼이 아직 없거나, 있어도 값이 비어 있는 기존 행이 있어도
// 빌드가 멈추지 않도록: (1) '대분류' 값 → (2) '카테고리' 키워드 유추 → (3) 기본값 '색칠도안'
// 순서로 항상 값을 채운다. 기존 색칠도안 행은 카테고리(전통/전래동화/동화/바다)가
// 모두 색칠도안이므로 결과가 그대로 유지된다(하위 호환).

export const MAIN = {
  COLOR: '색칠도안',
  BRAIN: '두뇌놀이',
  LIFE: '스티커판', // ← '생활·학습판'에서 이름 변경
  CARD: '카드·편지지', // ← 2026-11-27 추가(크리스마스 카드·봉투·편지지 세트)
  CALENDAR: '캘린더', // ← 2026-12-13 추가(2027 정미년 캘린더 · 완성형·DIY 색칠)
};

// 사이트에 보이는 대분류 순서(탭·네비·히어로·푸터·필터 공통).
// 2026-11-27: '카드·편지지'를 2번째로 — 색칠도안 → 카드·편지지 → 두뇌놀이 → 스티커판.
// 2026-12-16: '캘린더'와 '스티커판'의 자리를 맞바꿈 — 색칠도안 → 카드·편지지 → 두뇌놀이 → 캘린더 → 스티커판(맨 뒤).
// (index.html 의 MAINS 배열과 반드시 같은 순서를 유지한다 — categories.test.mjs 가 확인)
export const MAIN_ORDER = [MAIN.COLOR, MAIN.CARD, MAIN.BRAIN, MAIN.CALENDAR, MAIN.LIFE];

// 카드·편지지 형식 순서(영구 고정): 직사각 엽서 → 컷엽서 → 카드 세트 → 플립카드
export const CARD_FORMAT_ORDER = ['직사각 엽서', '컷엽서', '카드 세트', '플립카드'];

// 색칠도안 하위 카테고리(사이트 '종류' 칩 순서).
// 2026-12-23 '전통·민화' 신설 — 전통 민화 연화도·모란도 시리즈(minhwa-*).
// '전통' 등은 아래 COLOR_CATEGORY_MERGE 로 '동화'에 합쳐지지만 '전통·민화'는 별도 하위 카테고리로 둔다.
export const COLOR_SUBS = ['계절', '동화', '전통·민화'];
export const MINHWA_CATEGORY = '전통·민화';
// index.html 의 COLOR_SUBS 와 반드시 같은 순서를 유지한다(categories.test.mjs 가 확인).

// 컷 엽서 판별 — 그림 모양대로 오려 쓰는 엽서(모양 엽서 · 컷 엽서)를 한 갈래로 본다.
// 2026-12-10: postcard-cut-* 12종(점선 따라 오리는 컷 엽서)이 '직사각 엽서'로 새고 있었다.
//   데이터에 cutout:true 가 붙어 있는데도 id 접두사(shape|diecut)만 보던 탓이다.
//   이제 (1) cutout:true → (2) id 접두사 shape/diecut/cut → (3) 규격·제목의 '모양 엽서'/'컷 엽서'
//   중 하나라도 걸리면 컷 엽서로 본다. index.html 의 isCutPostcard 와 같은 규칙을 유지한다.
export const isCutPostcard = (it) =>
  !!it?.cutout ||
  /^postcard-(shape|diecut|cut)-/.test(it?.id || '') ||
  /(모양|컷)\s*엽서/.test(`${it?.sizes || ''} ${it?.title || ''}`);

export function formatOf(it) {
  if (it?.mainCategory !== MAIN.CARD) return '';
  if (it.postcard) return isCutPostcard(it) ? '컷엽서' : '직사각 엽서';
  return it.type === 'series' ? '카드 세트' : '플립카드';
}

export function groupOf(it) {
  return it?.mainCategory === MAIN.CARD ? formatOf(it) : (it?.mainCategory || MAIN.COLOR);
}

// 상단 네비·히어로·탭에서 쓰는 아이콘(투명 WebP). build.mjs가 public/icons/로 복사한다.
export const MAIN_ICONS = {
  [MAIN.COLOR]: '/icons/color.webp',
  [MAIN.BRAIN]: '/icons/brain.webp',
  [MAIN.LIFE]: '/icons/sticker.webp',
  [MAIN.CARD]: '/icons/card.webp',
  [MAIN.CALENDAR]: '/icons/calendar.webp',
};

// 사이트에서 완전히 내린 항목 — 노션·정적 데이터 어느 쪽에 들어 있어도
// build.mjs 가 읽은 뒤 걸러내고, 이미 만들어진 /p/<id> 페이지 파일도 지운다.
// (2026-11-28) '접는 크리스마스 카드 만들기 — 산타와 트리' 삭제 요청
// (2026-11-29) '크리스마스 눈사람 코 분실 대소동' 삭제 요청(그림이 조잡하다는 이유)
// (2026-11-29) 전수 품질 감사에서 저해상도(A4 57·75dpi)로 판정된 전래동화 2종.
//   원본 픽셀이 470×688·616×900 이라 A4 인쇄에서 선이 뭉개진다 — 재제작 전까지 내린다.
//   (선락님이 노션에서 직접 비공개로 돌린 뒤 이 목록에서도 지우면 된다.)
// (2026-11-29 늦은 밤, 지시 변경) '컷 몇 장만 빼기'가 아니라 아래 시리즈를
//   사이트에서 통째로 내린다(목록·검색·/p·data.json·sitemap 모두).
//   - christmas-tree-lighting (아기 펭귄들 트리 점등 대소동) — 8컷 중 3컷 여백 과다
//   - winter-laundry-day (겨울 빨래 널기 대소동) — 4번째 컷 여백 과다
//   - christmas-stocking-fireplace (벙난로 산타 양말 대소동) — 선락님 추가 지시
//     (노션 pageId 426fa84c-93b1-810a-9023-e747377c7e20)
export const HIDDEN_IDS = new Set([
  'card-christmas-fold-santa',
  'christmas-snowman-nose',
  'honest-woodcutter-01',         // 정직한 나무꾼 — 470×688 (A4 57dpi)
  'ondal-pyeonggang',             // 바보 온달과 평강공주 — 616×900 (A4 75dpi)
  'christmas-tree-lighting',      // 아기 펭귄들 트리 점등 대소동
  'winter-laundry-day',           // 겨울 빨래 널기 대소동
  'christmas-stocking-fireplace', // 벙난로 산타 양말 대소동
]);

// 색칠도안 '카테고리' 통합 (2026-11-29): 전통·전래동화·동화·바다는 모두 '동화'로 본다.
// 노션 '카테고리' 값이 예전 이름 그대로여도(새 행 포함) 사이트에는 '동화' 하나로 나온다.
// index.html 의 COLOR_CAT_MERGE 와 같은 규칙을 유지한다(구버전 data.json 캐시 대비).
// (2026-12-23) 키가 정확히 일치할 때만 합치므로 '전통·민화'는 그대로 남는다.
export const COLOR_CATEGORY_MERGE = new Map([
  ['전통', '동화'], ['전래동화', '동화'], ['동화', '동화'], ['바다', '동화'],
]);
export function normalizeCategory(mainCategory, category, id = '') {
  if (mainCategory === MAIN.COLOR) {
    const raw = String(category ?? '').trim();
    if (raw === MINHWA_CATEGORY) return MINHWA_CATEGORY;
    const to = COLOR_CATEGORY_MERGE.get(raw);
    if (to) return to;
    // 노션 '카테고리' select 옵션이 비어 있어도 민화 시리즈 ID(minhwa-*)는 '전통·민화'로 분류한다.
    if (!raw && /^minhwa-/.test(String(id ?? ''))) return MINHWA_CATEGORY;
  }
  return category;
}

// 두뇌놀이 표준 하위분류
export const BRAIN_SUBS = ['미로찾기', '선잇기', '점잇기'];
// 스티커판 표준 하위분류
export const LIFE_SUBS = ['칭찬스티커판', '체크표'];
// 두뇌놀이 대상 필터
export const AUDIENCES = ['유아용', '어르신 인지용'];

// 대분류별 문구(공유문구·OG·복사용 페이지에서 공통 사용)
export const MAIN_COPY = {
  [MAIN.COLOR]: {
    emoji: '🎨',
    noun: '색칠도안',
    cta: '무료로 다운받아 색칠해보세요!',
    ogLabel: '무료 색칠도안',
    pageNoun: '색칠도안',
  },
  [MAIN.BRAIN]: {
    emoji: '🧩',
    noun: '두뇌놀이',
    cta: '무료로 프린트해서 놀아보세요!',
    ogLabel: '무료 두뇌놀이',
    pageNoun: '두뇌놀이 활동지',
  },
  [MAIN.LIFE]: {
    emoji: '⭐',
    noun: '스티커판',
    cta: '무료로 프린트해서 바로 써보세요!',
    ogLabel: '무료 스티커판',
    pageNoun: '스티커판',
  },
  [MAIN.CARD]: {
    emoji: '💌',
    noun: '카드·편지지',
    cta: '무료로 프린트해서 마음을 전해보세요!',
    ogLabel: '무료 카드·편지지 도안',
    pageNoun: '카드·편지지 세트',
  },
  [MAIN.CALENDAR]: {
    emoji: '📅',
    noun: '캘린더',
    cta: '무료로 인쇄해서 벽에 걸어보세요!',
    ogLabel: '무료 캘린더 도안',
    pageNoun: '캘린더',
  },
};

// 표기 흔들림 흡수: 공백·가운뎃점·하이픈·슬래시·점 제거 + 소문자
const key = (s) => String(s ?? '').toLowerCase().replace(/[\s·・.．\-_/()]/g, '');

const MAIN_ALIASES = new Map([
  ['색칠도안', MAIN.COLOR], ['색칠', MAIN.COLOR], ['도안', MAIN.COLOR], ['coloring', MAIN.COLOR],
  ['두뇌놀이', MAIN.BRAIN], ['두뇌', MAIN.BRAIN], ['brain', MAIN.BRAIN], ['퍼즐', MAIN.BRAIN], ['놀이', MAIN.BRAIN],
  // 새 이름
  ['스티커판', MAIN.LIFE], ['스티커', MAIN.LIFE], ['sticker', MAIN.LIFE],
  // 옛 이름(하위 호환) — '생활·학습판' 시절 값도 그대로 스티커판으로
  ['생활학습판', MAIN.LIFE], ['생활학습', MAIN.LIFE], ['생활', MAIN.LIFE], ['학습판', MAIN.LIFE],
  ['life', MAIN.LIFE],
  // 카드·편지지 (key()가 '·'를 지우므로 붙여 쓴 값도 함께)
  ['카드편지지', MAIN.CARD], ['카드', MAIN.CARD], ['편지지', MAIN.CARD],
  ['카드봉투', MAIN.CARD], ['card', MAIN.CARD], ['letter', MAIN.CARD],
  // 캘린더 (2026-12-13)
  ['캘린더', MAIN.CALENDAR], ['달력', MAIN.CALENDAR], ['calendar', MAIN.CALENDAR],
]);

// '카테고리'만 보고 대분류를 유추할 때 쓰는 키워드
const BRAIN_KEYWORDS = [
  '미로', '선잇기', '점잇기', '점선잇기', '퍼즐', '다른그림', '틀린그림', '숨은그림',
  '낱말', '퀴즈', '기억', '짝맞추기', '같은그림', '관찰', '집중놀이', '브레인',
];
const LIFE_KEYWORDS = [
  '칭찬', '스티커', '체크표', '체크리스트', '생활', '학습', '계획표', '일과표',
  '이름표', '달력', '용돈', '심부름', '습관', '스티커판', '칭찬판', '생활판', '학습판',
];
// '카드·편지지'로 유추하는 키워드. '낱말카드' 같은 학습 자료가 카드로 새지 않도록
// normalizeMain 은 두뇌놀이 키워드를 먼저 본다.
const CARD_KEYWORDS = [
  '카드', '편지지', '봉투', '엽서', '연하장', '카드만들기', '크리스마스카드',
];
// '캘린더'로 유추하는 키워드. LIFE_KEYWORDS 에도 '달력'이 있으므로 반드시 LIFE 보다 먼저 본다.
const CALENDAR_KEYWORDS = ['캘린더', '달력', 'calendar', '만년달력'];

const SENIOR_KEYWORDS = ['어르신', '어른신', '시니어', '인지', '치매', '요양', '노인', '경로', '실버', 'senior'];
const KID_KEYWORDS = ['유아', '아이', '어린이', '키즈', '아동', '초등', 'kid'];

/**
 * '대분류' 원시값과 '카테고리'로 대분류를 확정한다.
 * @param {string} rawMain   노션 '대분류' 값(없으면 '')
 * @param {string} category  노션 '카테고리' 값
 */
export function normalizeMain(rawMain, category = '') {
  const direct = MAIN_ALIASES.get(key(rawMain));
  if (direct) return direct;

  const cat = key(category);
  if (cat) {
    if (BRAIN_KEYWORDS.some((k) => cat.includes(k))) return MAIN.BRAIN;
    if (CALENDAR_KEYWORDS.some((k) => cat.includes(k))) return MAIN.CALENDAR;
    if (CARD_KEYWORDS.some((k) => cat.includes(k))) return MAIN.CARD;
    if (LIFE_KEYWORDS.some((k) => cat.includes(k))) return MAIN.LIFE;
  }
  return MAIN.COLOR; // 기본값 — 기존 색칠도안 행은 전부 여기로
}

/**
 * 대상(유아용 / 어르신 인지용). '대상' 컬럼이 있으면 그 값을, 없으면 태그·카테고리로 유추.
 * 색칠도안은 대상 구분을 쓰지 않으므로 빈 값.
 */
export function normalizeAudience(rawAudience, tags = [], mainCategory = MAIN.COLOR, category = '') {
  const explicit = String(rawAudience || '').trim();
  if (explicit) {
    const k = key(explicit);
    if (SENIOR_KEYWORDS.some((w) => k.includes(key(w)))) return AUDIENCES[1];
    if (KID_KEYWORDS.some((w) => k.includes(key(w)))) return AUDIENCES[0];
  }
  if (mainCategory === MAIN.COLOR || mainCategory === MAIN.CARD || mainCategory === MAIN.CALENDAR) return '';

  const hay = [category, ...(tags || [])].map(key).join('|');
  if (SENIOR_KEYWORDS.some((w) => hay.includes(key(w)))) return AUDIENCES[1];
  if (KID_KEYWORDS.some((w) => hay.includes(key(w)))) return AUDIENCES[0];
  return '';
}

/**
 * 최신순 정렬 — updated(날짜 'YYYY-MM-DD' 또는 ISO 시각) 내림차순.
 * 같은 시각이면 원래 순서를 그대로 둔다(안정 정렬):
 *  - 노션에서 이미 최신순으로 온 목록의 순서가 흔들리지 않는다.
 *  - 새로 추가한 카드·엽서는 updated 에 제작 시각을 함께 적어(data/cards.json)
 *    같은 날 올린 것들보다 위에 오게 한다.
 * index.html 의 prepareData() 도 같은 규칙으로 한 번 더 정렬한다(구버전 캐시 대비).
 */
export function sortNewestFirst(list) {
  const ts = (v) => {
    const t = Date.parse(v || '');
    return Number.isNaN(t) ? 0 : t;
  };
  // 정렬 기준은 '올린 시각'(added: 노션 행 생성 시각)이 있으면 그것, 없으면 updated(정적 카드·엽서·색칠도안).
  // 마지막 수정 시각으로 정렬하면 옛 도안을 고치거나 자동 기록(핀터레스트 체크)만 남겨도 맨 위로 올라온다.
  const key = (it) => ts(it.added || it.updated);
  return list
    .map((it, i) => ({ it, i }))
    .sort((a, b) => key(b.it) - key(a.it) || a.i - b.i)
    .map((o) => o.it);
}

export function emptyLayout() {
  return { heroPins: [], pins: {}, demotedIds: [], hiddenIds: [] };
}

/**
 * 레이아웃(고정·뒤로 밀기·숨김) 반영 정렬:
 * 1) 그룹별 즐겨찾기 고정(pins[group]) 순서대로 최상단
 * 2) 일반 항목 최신순(sortNewestFirst)
 * 3) 뒤로 민 항목(demotedIds) 최하단
 * hiddenIds 에 포함된 항목은 제외한다.
 */
export function sortWithLayout(list, layout = emptyLayout()) {
  const hidden = new Set(layout?.hiddenIds || []);
  const demoted = new Set(layout?.demotedIds || []);
  const pins = layout?.pins || {};
  const newest = sortNewestFirst((list || []).filter((it) => !hidden.has(it.id)));

  const rankOf = (it) => {
    const grp = groupOf(it);
    const arr = Array.isArray(pins[grp]) ? pins[grp] : [];
    const pinIdx = arr.indexOf(it.id);
    if (pinIdx >= 0) return { bucket: 0, pinIdx };
    if (demoted.has(it.id)) return { bucket: 2, pinIdx: 0 };
    return { bucket: 1, pinIdx: 0 };
  };

  return newest
    .map((it, i) => ({ it, i, ...rankOf(it) }))
    .sort((a, b) => a.bucket - b.bucket || a.pinIdx - b.pinIdx || a.i - b.i)
    .map((o) => o.it);
}

/**
 * '색칠 엽서' 가로 시트 — A4 가로 한 장에 100×150mm 엽서 2장을 담아 뽑는 색칠도안.
 *
 * 노션에 규격 컬럼이 없어서, 소개(또는 규격)에 `A4 가로`라고 적어 두면 가로 시트로 본다.
 * (예: "… A4 가로 한 장에 엽서 2장이 담겨 있어요 …")
 * 가로 시트는 목록 썸네일을 엽서 한 장으로 잘라 보여주고, 상세 미리보기·인쇄 용지를 가로로 맞춘다.
 * 항목에 `landscape: true|false`를 직접 넣으면 그 값이 우선한다(정적 데이터용).
 */
export function isLandscapeSheet(it, mainCategory) {
  if (!it) return false;
  if (typeof it.landscape === 'boolean') return it.landscape;
  const main = mainCategory || it.mainCategory;
  // 캘린더는 A4 가로 한 장이 기본 — 규격 문구가 없어도 가로 시트로 본다.
  if (main === MAIN.CALENDAR) return true;
  if (main !== MAIN.COLOR || it.type === 'series') return false;
  return /A4\s*가로/.test(`${it.desc || ''} ${it.sizes || ''}`);
}

/** item 한 건에 mainCategory/audience/landscape를 채워 돌려준다(원본 불변). */
export function normalizeItem(it) {
  const mainCategory = normalizeMain(it.mainCategory, it.category);
  const category = normalizeCategory(mainCategory, it.category, it.id);
  const audience = normalizeAudience(it.audience, it.tags, mainCategory, category);
  const landscape = isLandscapeSheet(it, mainCategory);
  return { ...it, mainCategory, category, audience, ...(landscape ? { landscape: true } : {}) };
}

/** 공유 문구 — 대분류에 맞는 문구로 분기(색칠도안 문구는 기존과 동일). */
// 홍보용 합본(그리드) 판별 — `<id>-grid` 는 네 컷을 한 장에 모은 홍보용 합본이라
// 색칠도안 한 장이 아니다. 노션 '이미지' 칸에 이 줄이 섞이면 페이지 수가 한 장 더 세어져
// 제목·'수록된 도안'이 '5장'으로 표기되고 빈 5번째 칸이 생긴다(2026-12-16 수정).
export const isPromoGrid = (publicId) => /-grid$/i.test(String(publicId ?? '').trim());

/**
 * 노션 '이미지' 줄 + '스토리' 줄 → 페이지 목록.
 * 홍보용 합본(-grid) 줄은 빼고 1..n 으로 다시 번호를 매긴다.
 * 스토리는 원래 줄 순서에 맞춰 붙이므로, 합본 줄이 빠져도 1~4번째 장 설명이 밀리지 않는다.
 */
export function buildPages(imgs = [], stories = []) {
  return imgs
    .map((img, i) => ({ publicId: String(img ?? '').trim(), story: stories[i] || '' }))
    .filter((pg) => pg.publicId && !isPromoGrid(pg.publicId))
    .map((pg, i) => ({ n: i + 1, ...pg }));
}

export function buildShareText(it, siteUrl) {
  const copy = MAIN_COPY[it.mainCategory] || MAIN_COPY[MAIN.COLOR];
  const url = `${siteUrl}/p/${it.id}`;
  if (it.mainCategory === MAIN.COLOR) {
    // 기존 문구 그대로(하위 호환)
    return (
      `🎨 ${it.title}` +
      (it.type === 'series' ? ` (색칠도안 ${it.pageCount}장)` : ' (색칠도안)') +
      `\n\n${it.desc}\n무료로 다운받아 색칠해보세요!\n\n👉 ${url}`
    );
  }
  const parts = [];
  if (it.category && !String(it.title).includes(it.category)) parts.push(it.category);
  if (it.audience) parts.push(it.audience);
  const detail = parts.join(' · ');
  const head = `${copy.emoji} ${it.title}` + (detail ? ` — ${detail}` : ` (${copy.noun})`);
  return `${head}\n\n${it.desc}\n${copy.cta}\n\n👉 ${url}`;
}

/** 카드·OG에서 쓰는 짧은 분류 라벨: '미로찾기 · 유아용' */
export function categoryLabel(it) {
  return [it.category, it.audience].filter(Boolean).join(' · ');
}
