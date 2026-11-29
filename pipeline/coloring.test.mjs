// pipeline/coloring.test.mjs — 색칠도안 정적 데이터(data/coloring.json) 점검
//
// 지키려는 것
// 1) 노션 밖에서 레포에 고정한 색칠도안 시리즈(까치와 호랑이의 크리스마스 대소동)가
//    data/coloring.json 에 있고, 가리키는 미리보기·인쇄·다운로드·OG 파일이 실제 저장소에 있다.
// 2) 대분류는 '색칠도안'으로 정규화되고, 공유 문구는 기존 색칠도안 문구를 그대로 쓴다.
// 3) /p/<id> 페이지는 8장 미리보기 + 장별 인쇄·저장을 만들고,
//    다운로드 파일 이름(downloadName)이 게이트 뒤(base64)에만 실린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MAIN, normalizeItem, buildShareText, sortNewestFirst } from './categories.mjs';
import { buildSeo } from './seo.mjs';
import { richPage } from './page.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const SITE = 'https://color.uncledison.com';
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'coloring.json'), 'utf8'));

const raw = DATA.items;
const SERIES = raw.find((it) => it.id === 'christmas-tiger-magpie');

test('색칠도안 정적 데이터: 까치와 호랑이의 크리스마스 대소동 8컷 · 색칠도안 대분류', () => {
  assert.ok(SERIES, 'christmas-tiger-magpie 항목 없음');
  const norm = normalizeItem(SERIES);
  assert.equal(norm.mainCategory, MAIN.COLOR);
  assert.equal(norm.category, '계절');
  assert.equal(norm.type, 'series');
  assert.equal(norm.title, '까치와 호랑이의 크리스마스 대소동');
  assert.equal(norm.pages.length, 8);
  assert.equal(norm.pageCount, 8);
  assert.ok(norm.desc.includes('8컷'), '소개문에 컷 수 표기');
  for (const [i, pg] of norm.pages.entries()) {
    assert.equal(pg.n, i + 1, `${i + 1}번 장 번호`);
    assert.ok(pg.story && pg.story.length > 10, `${i + 1}번 장 스토리 누락`);
    assert.ok(pg.downloadName.endsWith(`-${String(i + 1).padStart(2, '0')}.png`), `${i + 1}번 장 저장 파일명`);
  }
});

test('색칠도안 정적 데이터가 가리키는 파일이 저장소에 있다', () => {
  const exists = (url) => fs.existsSync(path.join(ROOT, 'assets', url.replace(/^\/coloring\//, 'coloring/')));
  for (const it of raw) {
    const files = [it.cover, it.thumb, it.og, it.promo];
    for (const pg of it.pages) files.push(pg.preview, pg.small, pg.print, pg.social, pg.download);
    for (const f of files) {
      assert.ok(f.startsWith('/coloring/'), `${it.id}: /coloring/ 경로가 아님 (${f})`);
      assert.ok(exists(f), `${it.id}: 파일 없음 ${f}`);
      // Cloudflare Pages 파일당 25MB 제한
      assert.ok(fs.statSync(path.join(ROOT, 'assets', f.replace(/^\/coloring\//, 'coloring/'))).size < 25 * 1024 * 1024, `${f}: 25MB 초과`);
    }
  }
});

test('색칠도안 정적 데이터는 최신순 목록에서 맨 위에 온다', () => {
  const list = sortNewestFirst([{ id: 'old', updated: '2026-11-01T00:00:00+09:00' }, { ...SERIES }]);
  assert.equal(list[0].id, SERIES.id);
});

test('공유 문구: 색칠도안 문구(장수·무료 다운로드)로 분기', () => {
  const text = buildShareText(normalizeItem(SERIES), SITE);
  assert.match(text, /까치와 호랑이의 크리스마스 대소동/);
  assert.match(text, /색칠도안 8장/);
  assert.match(text, /무료로 다운받아 색칠해보세요/);
  assert.ok(text.includes(`${SITE}/p/christmas-tiger-magpie`));
});

// build.mjs 의 enrich() 중 정적 항목 처리와 같은 모양을 만든다
function enriched() {
  const it = normalizeItem(SERIES);
  return {
    ...it,
    cloud: 'dhfobwnfc',
    categoryLabel: it.category,
    url: `${SITE}/p/${it.id}`,
    og: `${SITE}${it.og}`,
    thumb: it.thumb,
    promo: it.promo,
    pages: it.pages.map((pg, i) => ({ ...pg, n: Number(pg.n) || i + 1 })),
    shareText: buildShareText(it, SITE),
  };
}

function resOf(html) {
  const m = html.match(/const RES="([A-Za-z0-9+/=]+)"/);
  assert.ok(m, 'RES(게이트 뒤 주소) 누락');
  return JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
}

test('/p 색칠도안: 8장 미리보기 + 장별 인쇄·저장', () => {
  const it = enriched();
  const html = richPage(it, { seo: buildSeo(it, { site: SITE }), related: [] });
  assert.equal((html.match(/<canvas class="pv" data-pv="\d+"/g) || []).length, 8);
  for (const pg of it.pages) {
    assert.ok(html.includes(pg.small), `${pg.n}장 미리보기 주소 누락`);
    assert.ok(html.includes(pg.story), `${pg.n}장 스토리 누락`);
  }
  assert.match(html, /askPrint\(\d\)/);
  assert.match(html, /askDownload\(\d\)/);
});

test('/p 색칠도안: 인쇄·다운로드 주소와 저장 파일명은 게이트 뒤(base64)에만 있다', () => {
  const it = enriched();
  const html = richPage(it, { seo: buildSeo(it, { site: SITE }), related: [] });
  const res = resOf(html);
  assert.equal(res.length, 8);
  for (const [i, entry] of res.entries()) {
    assert.equal(entry.print, it.pages[i].print);
    assert.equal(entry.download, it.pages[i].download);
    assert.equal(entry.name, it.pages[i].downloadName);
  }
  assert.ok(!html.includes(it.pages[0].print), '인쇄용 주소가 HTML 에 노출됨');
  assert.ok(!html.includes(it.pages[0].downloadName), '저장 파일명이 HTML 에 노출됨');
  assert.match(html, /if\(s\.name\)a\.setAttribute\('download',s\.name\)/);
});

test('/p 색칠도안: SEO 메타·OG(정적 og.jpg)', () => {
  const it = enriched();
  const seo = buildSeo(it, { site: SITE });
  const html = richPage(it, { seo, related: [] });
  assert.match(html, /<title>/);
  assert.ok(html.includes(it.og), 'og:image 누락');
  assert.match(html, /까치와 호랑이의 크리스마스 대소동/);
});
