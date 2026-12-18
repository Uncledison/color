// pipeline/calendars.test.mjs — 캘린더 정적 데이터(data/calendars.json) 점검
//
// 지키려는 것
// 1) 2027 정미년 캘린더 시리즈(① 1탄 1~4월 · ② 2탄 5~8월 · ③ 3탄 9~12월 · ④ 1~12월 통합본 2종,
//    2차 1~2월·3~4월·5~6월·7~8월·9~10월·11~12월·통합본 2종)의
//    완성형·DIY 항목이 data/calendars.json 에 있고, 대분류가 '캘린더'로 정규화되며
//    A4 가로 4장(통합본은 12장) 시리즈로 잡힌다.
// 2) 달력 날짜가 실제 2027년 월별과 맞는다(1일 시작 요일·마지막 날·공휴일).
// 3) 가리키는 미리보기·인쇄·PDF 파일이 저장소에 있다.
// 4) 제목에 화풍 이름이 없고, 규격(spec)은 짧고 이야기(story)는 200자 이내다.
// 5) /p 페이지는 장 수만큼 미리보기 + A4 가로 인쇄 + PDF 한 부 받기를 만들고,
//    방문자에게 보이는 글에 작업·검수 문구가 없다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MAIN, normalizeMain, normalizeItem, buildShareText } from './categories.mjs';
import { buildSeo, SEO_LIMITS } from './seo.mjs';
import { richPage } from './page.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const SITE = 'https://color.uncledison.com';
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'calendars.json'), 'utf8'));
const raw = DATA.items;

// 2027년 월별 — 1일 시작 요일(0=일 … 6=토), 마지막 날
const MONTH_INFO = {
  1: { firstDow: 5, last: 31 },
  2: { firstDow: 1, last: 28 },
  3: { firstDow: 1, last: 31 },
  4: { firstDow: 4, last: 30 },
  5: { firstDow: 6, last: 31 },
  6: { firstDow: 2, last: 30 },
  7: { firstDow: 4, last: 31 },
  8: { firstDow: 0, last: 31 },
  9: { firstDow: 3, last: 30 },
  10: { firstDow: 5, last: 31 },
  11: { firstDow: 1, last: 30 },
  12: { firstDow: 3, last: 31 },
};

// 2027년 공휴일 [월, 일, 이름] — 1~4월 1탄, 5~8월 2탄, 9~12월 3탄
const HOLIDAYS = [
  [1, 1, '신정'],
  [2, 6, '설날 연휴'],
  [2, 7, '설날'],
  [2, 8, '설날 연휴'],
  [2, 9, '대체공휴일'],
  [3, 1, '삼일절'],
  [5, 1, '노동절'],
  [5, 3, '대체공휴일'],
  [5, 5, '어린이날'],
  [5, 13, '부처님오신날'],
  [6, 6, '현충일'],
  [7, 17, '제헌절'],
  [7, 19, '대체공휴일'],
  [8, 15, '광복절'],
  [8, 16, '대체공휴일'],
  [9, 14, '추석 연휴'],
  [9, 15, '추석'],
  [9, 16, '추석 연휴'],
  [10, 3, '개천절'],
  [10, 4, '대체공휴일'],
  [10, 9, '한글날'],
  [10, 11, '대체공휴일'],
  [12, 25, '기독탄신일'],
  [12, 27, '대체공휴일'],
];

const SETS = [
  { months: [1, 2, 3, 4], range: '1~4월', ids: { color: 'cal-2027-color-01-04', diy: 'cal-2027-diy-01-04' } },
  { months: [5, 6, 7, 8], range: '5~8월', ids: { color: 'cal-2027-color-05-08', diy: 'cal-2027-diy-05-08' } },
  { months: [9, 10, 11, 12], range: '9~12월', ids: { color: 'cal-2027-color-09-12', diy: 'cal-2027-diy-09-12' } },
  { months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], range: '1~12월', ids: { color: 'cal-2027-color-all', diy: 'cal-2027-diy-all' } },
  // 2차 세트(2026-12-17) — 1~4월을 두 달씩 나눈 4종
  { months: [1, 2], range: '1~2월', ids: { color: 'cal2-2027-color-01-02', diy: 'cal2-2027-diy-01-02' } },
  { months: [3, 4], range: '3~4월', ids: { color: 'cal2-2027-color-03-04', diy: 'cal2-2027-diy-03-04' } },
  // 2차 세트 2탄(2026-12-18) — 5~8월을 두 달씩 나눈 4종
  { months: [5, 6], range: '5~6월', ids: { color: 'cal2-2027-color-05-06', diy: 'cal2-2027-diy-05-06' } },
  { months: [7, 8], range: '7~8월', ids: { color: 'cal2-2027-color-07-08', diy: 'cal2-2027-diy-07-08' } },
  // 2차 세트 3탄(2026-12-19) — 9~12월을 두 달씩 나눈 4종 + 2차 1~12월 통합본 2종
  { months: [9, 10], range: '9~10월', ids: { color: 'cal2-2027-color-09-10', diy: 'cal2-2027-diy-09-10' } },
  { months: [11, 12], range: '11~12월', ids: { color: 'cal2-2027-color-11-12', diy: 'cal2-2027-diy-11-12' } },
  { months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], range: '1~12월', ids: { color: 'cal2-2027-color-all', diy: 'cal2-2027-diy-all' } },
];

for (const set of SETS) {
  set.color = raw.find((it) => it.id === set.ids.color);
  set.diy = raw.find((it) => it.id === set.ids.diy);
  set.info = set.months.map((m) => ({ m, ...MONTH_INFO[m] }));
  set.holidays = HOLIDAYS.filter(([m]) => set.months.includes(m));
}

test('캘린더 대분류: 스티커판 옆 ' + "'캘린더'" + ' 탭', () => {
  assert.equal(MAIN.CALENDAR, '캘린더');
  assert.equal(normalizeMain('캘린더', ''), MAIN.CALENDAR);
  assert.equal(normalizeMain('달력', ''), MAIN.CALENDAR);
  assert.equal(normalizeMain('Calendar', ''), MAIN.CALENDAR);
  // 카테고리만으로도 캘린더로 유추되고, 옛 '달력' 스티커판 항목이 캘린더로 새지 않도록
  // 대분류가 '스티커판'으로 명시된 행은 그대로 스티커판이다.
  assert.equal(normalizeMain('', '2027 정미년'), MAIN.COLOR);
  assert.equal(normalizeMain('스티커판', '주간 달력'), MAIN.LIFE);
});

test('캘린더 정적 데이터: 1차 4세트 + 2차 1~12월·통합본 세트 각 완성형·DIY, A4 가로', () => {
  assert.equal(raw.length, 22);
  for (const it of raw) {
    const norm = normalizeItem(it);
    const n = it.pages.length;
    assert.equal(norm.mainCategory, MAIN.CALENDAR, `${it.id} 대분류`);
    assert.equal(norm.audience, '', `${it.id} 대상 없음`);
    assert.equal(norm.landscape === undefined ? true : norm.landscape, true, `${it.id} A4 가로`);
    assert.equal(norm.type, 'series');
    assert.equal(norm.cardSet, true);
    assert.equal(norm.calendar, true);
    assert.equal(norm.pageCount, n, `${it.id} 장 수`);
    assert.equal(norm.pages.length, n);
    assert.equal(norm.sizes, `A4 가로 · ${n}장`);
    for (const [i, pg] of norm.pages.entries()) {
      assert.equal(pg.n, i + 1);
      assert.equal(pg.spec, 'A4 가로');
      assert.ok(pg.story.length > 10, `${it.id} ${pg.name} 이야기`);
      assert.ok(pg.story.length <= 200, `${it.id} ${pg.name} 이야기 200자 초과`);
    }
  }
  for (const set of SETS) {
    assert.ok(set.color, `완성형 없음 ${set.ids.color}`);
    assert.ok(set.diy, `DIY 없음 ${set.ids.diy}`);
    for (const it of [set.color, set.diy]) {
      assert.deepEqual(
        it.pages.map((pg) => pg.name),
        set.months.map((m) => `${m}월`),
        `${it.id} 장 이름`,
      );
    }
    assert.ok(set.color.title.includes('2027') && set.color.title.includes(set.range), set.color.id);
    assert.ok(set.diy.title.includes('색칠') && set.diy.title.includes(set.range), set.diy.id);
  }
});

test('제목에 화풍 이름을 넣지 않는다', () => {
  const styles = ['수채화', '과슈', '오일파스텔', '크레파스', '동화책', '볼드 라인', '매드', '캐리커처'];
  for (const it of raw) {
    for (const s of styles) assert.ok(!it.title.includes(s), `${it.id} 제목에 화풍명 '${s}'`);
  }
});

test('달력 데이터: 2027년 1일 시작 요일·마지막 날·공휴일', () => {
  // Node 의 Date 로 한 번 더 확인 (0=일 … 6=토)
  for (const [m, { firstDow, last }] of Object.entries(MONTH_INFO)) {
    assert.equal(new Date(Date.UTC(2027, Number(m) - 1, 1)).getUTCDay(), firstDow, `${m}월 1일 요일`);
    assert.equal(new Date(Date.UTC(2027, Number(m), 0)).getUTCDate(), last, `${m}월 마지막 날`);
  }
  for (const set of SETS) {
    for (const { m, firstDow, last } of set.info) {
      assert.equal(new Date(Date.UTC(2027, m - 1, 1)).getUTCDay(), firstDow, `${m}월 1일 요일`);
      assert.equal(new Date(Date.UTC(2027, m, 0)).getUTCDate(), last, `${m}월 마지막 날`);
    }
    // 각 달 이야기 카드에 그 달 공휴일이 실제로 적혀 있는지
    for (const it of [set.color, set.diy]) {
      if (!it) continue;
      for (const [m, day, name] of set.holidays) {
        const story = it.pages[m - set.months[0]].story;
        assert.ok(story.includes(name), `${it.id} ${m}월 이야기에 '${name}' 없음`);
        assert.ok(story.includes(`${m}월 ${day}일`), `${it.id} ${m}월 ${day}일 표기 없음`);
      }
    }
  }
});

test('캘린더 정적 데이터가 가리키는 파일이 저장소에 있다', () => {
  for (const it of raw) {
    const files = [it.cover, it.thumb, it.og, it.promo, it.setPdf];
    for (const pg of it.pages) files.push(pg.preview, pg.small, pg.print, pg.social, pg.download);
    for (const f of files) {
      assert.ok(f.startsWith('/calendars/'), `${it.id}: /calendars/ 경로가 아님 (${f})`);
      const abs = path.join(ROOT, 'assets', f.replace(/^\//, ''));
      assert.ok(fs.existsSync(abs), `${it.id}: 파일 없음 ${f}`);
      assert.ok(fs.statSync(abs).size < 25 * 1024 * 1024, `${f}: Cloudflare 25MB 제한 초과`);
    }
  }
});

test('공유 문구: 캘린더 문구(무료 인쇄)로 분기', () => {
  for (const set of SETS) {
    const text = buildShareText(normalizeItem(set.color), SITE);
    assert.match(text, /📅 2027 정미년 .*캘린더/);
    assert.ok(text.includes(set.range), `${set.color.id} 공유 문구에 ${set.range}`);
    assert.match(text, /무료로 인쇄해서 벽에 걸어보세요/);
    assert.ok(text.includes(`${SITE}/p/${set.color.id}`));
  }
});

function enriched(it) {
  const norm = normalizeItem(it);
  return {
    ...norm,
    cloud: 'dhfobwnfc',
    categoryLabel: norm.category,
    url: `${SITE}/p/${norm.id}`,
    og: `${SITE}${norm.og}`,
    thumb: norm.thumb,
    cover: norm.cover,
    promo: norm.promo,
    pages: norm.pages.map((pg, i) => ({ ...pg, n: Number(pg.n) || i + 1 })),
    shareText: buildShareText(norm, SITE),
  };
}

function resOf(html) {
  const m = html.match(/const RES="([A-Za-z0-9+/=]+)"/);
  assert.ok(m, 'RES(게이트 뒤 주소) 누락');
  return JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
}

test('/p 캘린더: 장 수만큼 미리보기 + A4 가로 인쇄 + PDF 한 부', () => {
  for (const it of raw) {
    const e = enriched(it);
    const n = e.pages.length;
    const html = richPage(e, { seo: buildSeo(e, { site: SITE }), related: [] });
    assert.equal((html.match(/<canvas class="pv" data-pv="\d+"/g) || []).length, n, `${it.id}: 미리보기 장 수`);
    assert.match(html, /A4LANDSCAPE=true/, `${it.id}: A4 가로 인쇄`);
    assert.match(html, /askSetPdf\(\)/, `${it.id}: PDF 한 부 받기 버튼`);
    assert.match(html, new RegExp(`A4 PDF ${n}장 한 번에 받기`));
    // PDF 안내문이 그 세트의 월 범위를 말한다(1탄 1~4월 / 2탄 5~8월 / 3탄 9~12월 / 통합본 1~12월)
    assert.ok(
      html.includes(`${e.pages[0].name}~${e.pages[e.pages.length - 1].name} PDF 한 부`),
      `${it.id}: PDF 안내문 월 범위`,
    );
    for (const pg of e.pages) {
      assert.ok(html.includes(pg.small), `${it.id} ${pg.n}장 미리보기 주소 누락`);
      assert.ok(html.includes(pg.story), `${it.id} ${pg.n}장 이야기 누락`);
    }
    const res = resOf(html);
    assert.equal(res.length, n);
    assert.equal(res[0].set, e.setPdf);
    assert.equal(res[0].setName, e.downloadName);
    assert.equal(res[0].pages, n);
    assert.ok(!html.includes(e.pages[0].print), '인쇄용 주소가 HTML 에 노출됨');
    // 방문자에게 보이는 글에 작업·검수 문구가 없어야 한다
    for (const word of ['검수', 'dpi', 'AI 생성', '업로드', '테스트']) {
      assert.ok(!html.includes(word), `${it.id}: 금지 문구 '${word}'`);
    }
  }
});

test('/p 캘린더: SEO 제목·설명 길이와 2027 검색어', () => {
  for (const it of raw) {
    const seo = buildSeo(normalizeItem(it), { site: SITE });
    assert.ok(seo.title.length <= SEO_LIMITS.title, `${it.id} 제목 ${seo.title.length}자`);
    assert.ok(seo.description.length <= SEO_LIMITS.description, `${it.id} 설명 ${seo.description.length}자`);
    assert.match(seo.title, /2027/);
    assert.ok(seo.keywords.includes('2027 캘린더'));
    assert.match(seo.alt, /2027 캘린더/);
    // 검색어에 그 세트의 월 이름이 들어간다
    for (const pg of it.pages) {
      assert.ok(seo.keywords.some((k) => k.includes(pg.name)), `${it.id} 키워드에 ${pg.name}`);
    }
  }
});
