// pipeline/cards.test.mjs — '카드·편지지' 대분류(크리스마스 카드 세트) 점검
//
// 지키려는 것
// 1) data/cards.json 은 Notion 빌드와 무관하게 레포에 고정된 세트를 담고 있고,
//    그 데이터가 가리키는 미리보기·인쇄 이미지·A4 PDF 파일이 실제로 저장소에 있다.
//    (노션 빌드가 다시 돌아도 카테고리와 세트가 사라지지 않는다)
// 2) /p/<id> 페이지는 4장 세트를 보여주고, 장별 인쇄 · 세트 PDF 받기 모두 3초 게이트를 거친다.
// 3) PDF·고화질 주소는 HTML 에 그대로 노출되지 않는다(게이트 뒤 base64 안에만).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MAIN, normalizeItem, buildShareText, HIDDEN_IDS, sortNewestFirst } from './categories.mjs';
import { buildSeo } from './seo.mjs';
import { richPage } from './page.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const SITE = 'https://color.uncledison.com';
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'cards.json'), 'utf8'));

const raw = DATA.items;
const ids = raw.map((it) => it.id);

test('카드·편지지 정적 데이터: 431종(4장 세트 68 · 2장 카드 세트 1 · 엽서 238[그중 일반+미니 2장 세트 114 · 보딩패스 8] · 1장 뒤집기 22 · 접이식 13 · 카드+봉투 세트 90), 모두 카드·편지지 대분류', () => {
  assert.equal(raw.length, 431);
  const sets = raw.filter((it) => it.type === 'series' && !it.postcard && !it.foldSet);
  const foldSets = raw.filter((it) => it.foldSet);
  const flips = raw.filter((it) => it.type === 'single' && !it.postcard && !it.fold);
  const folds = raw.filter((it) => it.fold);
  const postcards = raw.filter((it) => it.postcard);
  const postSets = postcards.filter((it) => it.type === 'series');
  assert.equal(sets.length, 68);
  assert.equal(flips.length, 22);
  assert.equal(folds.length, 13);
  assert.equal(postcards.length, 238);
  assert.equal(postSets.length, 114);
  assert.equal(foldSets.length, 90);
  for (const it of raw) {
    const norm = normalizeItem(it);
    assert.equal(norm.mainCategory, MAIN.CARD, it.id);
    assert.equal(norm.audience, '', `${it.id}: 카드에는 대상 구분을 쓰지 않는다`);
    assert.equal(norm.cardSet, true, `${it.id}: 카드 세트 표시 누락`);
    assert.ok(it.tags.includes('크리스마스') || it.tags.includes('설날') ||
      it.tags.includes('새 학기') || it.tags.includes('졸업') || it.tags.includes('봄'),
      `${it.id}: 시즌 태그(크리스마스·설날·새 학기·졸업·봄) 누락`);
    for (const pg of norm.pages) {
      assert.ok(pg.story && pg.spec, `${it.id} ${pg.n}장: 설명·규격 누락`);
      // 배지가 길면 '1번째 장 · 접는 카드' 제목이 여러 줄로 꺾인다 — 짧은 크기 표기만
      assert.ok(pg.spec.length <= 12, `${it.id} ${pg.n}장: spec 이 너무 김 (${pg.spec})`);
      assert.match(pg.spec, /^(\d+×\d+mm|지름 \d+mm|A4 1장)$/, `${it.id} ${pg.n}장: spec 형식 (${pg.spec})`);
      // 장별 설명은 자르기·접기·풀칠 핵심만 1~2문장
      assert.ok(pg.story.length <= 200, `${it.id} ${pg.n}장: 설명이 너무 김 (${pg.story.length}자)`);
    }
  }
  for (const it of sets) {
    const norm = normalizeItem(it);
    assert.equal(norm.pageCount, 4);
    assert.equal(norm.pages.length, 4);
    assert.deepEqual(
      norm.pages.map((p) => p.name),
      ['카드', '카드 봉투', '편지지', '편지 봉투']
    );
    assert.match(it.title, /카드|편지/);
  }
  // 접는 카드 세트는 편지지를 빼고 '접는 카드 + 카드 봉투' 2장으로만 만든다(2026-12-07 확정)
  for (const it of foldSets) {
    const norm = normalizeItem(it);
    assert.equal(norm.pageCount, 2, it.id);
    assert.equal(norm.pages.length, 2, it.id);
    assert.deepEqual(norm.pages.map((p) => p.name), ['접는 카드', '카드 봉투']);
    assert.match(it.sizes, /A4 2장/);
    assert.match(it.title, /카드 세트/);
  }
  for (const it of flips) {
    const norm = normalizeItem(it);
    assert.equal(norm.pageCount, 1, it.id);
    assert.equal(norm.pages.length, 1, it.id);
    assert.match(it.sizes, /A4 1장/);
    assert.match(it.sizes, /116mm/);
    assert.match(it.title, /플립카드/);
  }
  for (const it of folds) {
    const norm = normalizeItem(it);
    assert.equal(norm.type, 'single', it.id);
    assert.equal(norm.pageCount, 1, it.id);
    assert.equal(norm.pages.length, 1, it.id);
    // 접는 카드는 'A4 1장' 또는 세로로 접는 'A4 세로 1장' 두 가지 표기를 쓴다
    assert.match(it.sizes, /A4 (가로 |세로 )?1장/);
    assert.match(it.sizes, /반 접어/);
    assert.match(it.title, /카드/);
    // 2026-12-10: spec 배지는 짧은 크기 표기만 — 완성 크기(mm)
    assert.match(it.pages[0].spec, /^\d+×\d+mm$/);
  }
  for (const it of postcards.filter((x) => x.type !== 'series' && !x.boarding)) {
    const norm = normalizeItem(it);
    assert.equal(it.id.startsWith('postcard-'), true, `${it.id}: 엽서 id 는 postcard-*`);
    assert.equal(norm.type, 'single');
    assert.equal(norm.pageCount, 1, it.id);
    assert.equal(norm.pages.length, 1, it.id);
    assert.match(it.sizes, /A4 1장/);
    assert.match(it.sizes, /엽서 2장/);
    assert.match(it.title, /엽서/);
    // 2026-12-10: spec 배지는 짧은 크기 표기만 — 엽서 크기(mm) 또는 모양·컷 엽서는 'A4 1장'
    assert.match(it.pages[0].spec, /^(\d+×\d+mm|A4 1장)$/);
  }
  // 북극행 보딩패스 — A4 세로 1장에 티켓 3장
  for (const it of raw.filter((x) => x.boarding)) {
    const norm = normalizeItem(it);
    assert.equal(norm.type, 'single', it.id);
    assert.equal(norm.pageCount, 1, it.id);
    assert.match(it.sizes, /A4 세로 1장/);
    assert.match(it.sizes, /보딩패스 카드 3장/);
    assert.match(it.title, /보딩패스/);
    assert.match(it.pages[0].spec, /^\d+×\d+mm$/);
  }
  // 일반(100×150mm) + 미니(70×105mm) 2페이지 엽서 세트
  for (const it of postSets) {
    const norm = normalizeItem(it);
    assert.equal(it.id.startsWith('postcard-'), true, `${it.id}: 엽서 id 는 postcard-*`);
    assert.equal(norm.type, 'series');
    assert.equal(norm.pageCount, 2, it.id);
    assert.equal(norm.pages.length, 2, it.id);
    assert.deepEqual(norm.pages.map((p) => p.name), ['일반 엽서', '미니 엽서']);
    assert.match(it.sizes, /A4 2장/);
    assert.match(it.sizes, /100×150mm/);
    assert.match(it.sizes, /70×105mm/);
    assert.match(it.title, /엽서/);
    assert.match(norm.pages[0].spec, /100×150mm/);
    assert.match(norm.pages[1].spec, /70×105mm/);
    assert.equal(norm.pages[0].preview, `/cards/${it.id}/p1.jpg`);
    assert.equal(norm.pages[1].preview, `/cards/${it.id}/p2.jpg`);
    assert.equal(norm.pages[1].print, `/cards/${it.id}/p2-print.jpg`);
    assert.match(it.downloadName, /-a4-2p\.pdf$/);
  }
  assert.equal(new Set(ids).size, ids.length, 'id 중복');
  // 성탄 성경 이야기 20종(xmas-40~59)과 빈티지 수채화 10종(xmas-60~69)이 모두 4장 세트로 들어 있다
  assert.deepEqual(
    raw.filter((it) => it.id.includes('-nativity-')).map((it) => it.id).sort(),
    [
      'xmas-40-nativity-annunciation', 'xmas-41-nativity-bethlehem-journey',
      'xmas-42-nativity-star', 'xmas-43-nativity-mary-jesus',
      'xmas-44-nativity-holy-family', 'xmas-45-nativity-angel-choir',
      'xmas-46-nativity-shepherds', 'xmas-47-nativity-wise-men',
      'xmas-48-nativity-silent-night', 'xmas-49-nativity-olive-wreath',
      'xmas-50-nativity-visitation', 'xmas-51-nativity-no-room',
      'xmas-52-nativity-glad-tidings', 'xmas-53-nativity-three-gifts',
      'xmas-54-nativity-presentation', 'xmas-55-nativity-egypt-flight',
      'xmas-56-nativity-egypt-rest', 'xmas-57-nativity-nazareth-shop',
      'xmas-58-nativity-boy-jesus', 'xmas-59-nativity-light-world',
    ]
  );
  assert.deepEqual(
    raw.filter((it) => it.id.startsWith('xmas-') && it.id.includes('-storybook-')).map((it) => it.id).sort(),
    [
      'xmas-60-storybook-lantern', 'xmas-61-storybook-bethlehem',
      'xmas-62-storybook-drummer', 'xmas-63-storybook-manger',
      'xmas-64-storybook-bells', 'xmas-65-storybook-lullaby',
      'xmas-66-storybook-caravan', 'xmas-67-storybook-window',
      'xmas-68-storybook-forest', 'xmas-69-storybook-doves',
    ]
  );
  // 동화책 스타일 엽서(postcard-storybook-*)도 'storybook' 을 쓰므로 성탄 이야기(xmas-*)로 범위를 좁힌다
  for (const it of raw.filter((x) => x.id.startsWith('xmas-') && /-nativity-|-storybook-/.test(x.id))) {
    assert.equal(it.type, 'series', it.id);
    assert.equal(it.pageCount, 4, it.id);
    assert.equal(it.pages.length, 4, it.id);
  }
  // 성탄 이야기 30종은 '성탄 01 …' ~ '성탄 30 …' 로 이어진다
  for (const it of raw.filter((x) => x.id.startsWith('xmas-') && x.id.includes('-storybook-'))) {
    assert.match(it.title, /^성탄 (2\d|30) /, `${it.id}: 제목이 '성탄 21~30 …' 형식이 아니다`);
  }
  // 동화책 스타일 크리스마스 엽서 6종 — 일반+미니 2페이지 세트
  assert.deepEqual(
    raw.filter((it) => it.id.startsWith('postcard-storybook-')).map((it) => it.id).sort(),
    [
      'postcard-storybook-01-cottage',
      'postcard-storybook-02-forest-santa',
      'postcard-storybook-03-sled-snowman',
      'postcard-storybook-04-window',
      'postcard-storybook-05-treefarm',
      'postcard-storybook-06-cabin',
      'postcard-storybook-07-laundry',
      'postcard-storybook-08-feeder',
      'postcard-storybook-09-classroom',
      'postcard-storybook-10-pasture',
      'postcard-storybook-11-library',
      'postcard-storybook-12-carol',
      'postcard-storybook-13-radio',
      'postcard-storybook-14-lantern',
      'postcard-storybook-15-cobbler',
      'postcard-storybook-16-bakery',
      'postcard-storybook-17-firestation',
      'postcard-storybook-18-orchard',
      'postcard-storybook-19-observatory',
      'postcard-storybook-20-puppet',
      'postcard-storybook-21-ferris',
      'postcard-storybook-22-teahouse',
      'postcard-storybook-23-pouch-sheep',
      'postcard-storybook-24-ricecake-soup',
      'postcard-storybook-25-bamboo-lane',
      'postcard-storybook-26-neolttwigi',
      'postcard-storybook-27-lamb-yard',
      'postcard-storybook-28-grandma-alley',
      'postcard-storybook-29-sparrow-wall',
      'postcard-storybook-30-five-grain-rice',
      'postcard-storybook-31-pond-moon-otter',
      'postcard-storybook-32-school-morning',
      'postcard-storybook-33-duck-stream',
      'postcard-storybook-34-bicycle-dandelion',
      'postcard-storybook-35-spring-stream-otter',
      'postcard-storybook-36-rainbow-grandma-granddaughter',
      'postcard-storybook-37-magnolia-grandma-grandson',
      'postcard-storybook-38-paper-boat-grandpa-grandson',
      'postcard-storybook-39-spring-fawn',
      'postcard-storybook-40-flower-market',
      'postcard-storybook-41-apricot-geese',
      'postcard-storybook-42-grandma-comb',
      'postcard-storybook-43-duck-stream',
      'postcard-storybook-44-cherry-walk',
      'postcard-storybook-45-hen-chick',
      'postcard-storybook-46-spring-bus',
      'postcard-storybook-47-swallow-village',
      'postcard-storybook-48-cotton-candy',
      'postcard-storybook-49-goat-hill',
      'postcard-storybook-50-haircut-grandpa',
      'postcard-storybook-51-puppy-stream',
      'postcard-storybook-52-strawberry-jam',
      'postcard-storybook-53-swan-family',
      'postcard-storybook-54-willow-flute',
      'postcard-storybook-55-gorani-family',
      'postcard-storybook-56-forsythia-vase',
      'postcard-storybook-57-oriole-family',
      'postcard-storybook-58-repotting',
      'postcard-storybook-59-rabbit-meadow',
      'postcard-storybook-60-tadpole-grandpa',
      'postcard-storybook-61-foal-meadow',
      'postcard-storybook-62-cherry-picking',
      'postcard-storybook-63-raccoon-picnic',
      'postcard-storybook-64-arm-wrestle',
      'postcard-storybook-65-giraffe-blossom',
      'postcard-storybook-66-grass-doll',
      'postcard-storybook-67-stork-roof',
      'postcard-storybook-68-cradle-string',
      'postcard-storybook-69-skylark-barley',
      'postcard-storybook-70-play-house',
      'postcard-storybook-71-wisteria-badger',
      'postcard-storybook-72-dandelion-necklace',
      'postcard-storybook-73-egret-watermill',
      'postcard-storybook-74-cucumber-trellis',
      'postcard-storybook-75-bluebird-yard',
      'postcard-storybook-76-petal-handkerchief',
      'postcard-storybook-77-lily-grasshopper',
      'postcard-storybook-78-bleeding-heart-leopardcat',
      'postcard-storybook-79-wind-chime-grandpa-grandson',
      'postcard-storybook-80-ibis-iris',
      'postcard-storybook-81-pumpkin-grandma-grandson',
      'postcard-storybook-82-nightheron-naengi',
      'postcard-storybook-83-soap-grandma-granddaughter',
      'postcard-storybook-84-grebe-seedbed',
      'postcard-storybook-85-egg-basket-grandma-grandson',
      'postcard-storybook-86-catfish-reservoir',
      'postcard-storybook-87-beansprout-grandma-granddaughter',
      'postcard-storybook-88-loach-creek',
      'postcard-storybook-89-rice-planting',
      'postcard-storybook-90-tit-wheat-road',
      'postcard-storybook-91-hopscotch',
      'postcard-storybook-92-hedgehog-blossom',
      'postcard-storybook-93-embroidery',
    ]
  );
});

test('최신순 정렬: 2027-02-06 4종이 맨 위, 그다음 2027-02-05 4종, 그다음 2027-01-29 4종, 그다음 2027-01-28 4종, 그다음 2027-01-27 4종, 그다음 2027-01-26 3종, 그다음 2027-01-25 4종, 그다음 2026-12-06 동화책 스타일 엽서 3종, 그다음 2027-01-24 3종 → 2027-01-23 4종(플립카드·2월 매조 엽서·접는 카드·호숫가 엽서) → 2027-01-22 볼드 라인 4종 → 2027-01-21 볼드 라인 3종 → 12-03 21:40 송학 엽서 세트 → 2027-01-20 볼드 라인 3종 → 2027-01-19 볼드 라인 4종 → 화투 민화 엽서 세트 → 2027-01-18 볼드 라인 3종 → 빈티지 수채화 10종(xmas-60~69) 순', () => {
  const ALL = sortNewestFirst(raw.map(normalizeItem));
  assert.equal(ALL.length, raw.length);
  // 2026-12-17~18에 올린 18종(02-22~02-26 각 3종, 02-28 3종)이 맨 위
  const NEW6 = ['spring-set-61-milk-kittens', 'postcard-cut-90-dadeumi-girl',
    'postcard-storybook-93-embroidery',
    'spring-set-60-azure-magpie', 'postcard-cut-89-chameleon-blossom',
    'postcard-storybook-92-hedgehog-blossom',
    'spring-set-59-silkworm-tray', 'postcard-cut-88-beanbag-boy',
    'postcard-storybook-91-hopscotch',
    'spring-set-58-wheat-mallard', 'postcard-cut-87-longhorn-beetle',
    'postcard-storybook-90-tit-wheat-road',
    'spring-set-57-washplace', 'postcard-cut-86-yeot-vendor',
    'postcard-storybook-89-rice-planting',
    'spring-set-56-sandpiper-shoal', 'postcard-cut-85-platypus-cattail',
    'postcard-storybook-88-loach-creek',
    'spring-set-55-grass-fight-grandpa-grandson', 'postcard-cut-84-magnifier-boy',
    'postcard-storybook-87-beansprout-grandma-granddaughter',
    'spring-set-54-gull-family-reeds', 'postcard-cut-83-diving-beetle',
    'postcard-storybook-86-catfish-reservoir',
    'spring-set-53-pebble-tower-grandma-grandson', 'postcard-cut-82-flute-boy',
    'postcard-storybook-85-egg-basket-grandma-grandson',
    'spring-set-52-camel-dandelion', 'postcard-cut-81-parrot-multiflora',
    'postcard-storybook-84-grebe-seedbed',
    'spring-set-51-rose-trellis-grandpa-granddaughter', 'postcard-cut-80-freesia-girl',
    'postcard-storybook-83-soap-grandma-granddaughter',
    'spring-set-50-meerkat-hyacinth', 'postcard-cut-79-stag-beetle-kerria',
    'postcard-storybook-82-nightheron-naengi',
    'spring-set-49-flower-fan-grandma-granddaughter', 'postcard-cut-78-straw-hat-boy',
    'postcard-storybook-81-pumpkin-grandma-grandson',
    'spring-set-48-peony-goldfish', 'postcard-cut-77-ostrich-raspberry',
    'postcard-storybook-80-ibis-iris',
    'spring-set-47-chick-hatching-grandma-grandson', 'postcard-cut-76-flower-soap-girl',
    'postcard-storybook-79-wind-chime-grandpa-grandson',
    'spring-set-46-primrose-weasel', 'postcard-cut-75-dianthus-goral',
    'postcard-storybook-78-bleeding-heart-leopardcat',
    'spring-set-45-plum-tit', 'postcard-cut-74-stag-beetle-phlox',
    'postcard-storybook-77-lily-grasshopper',
    'spring-set-44-water-dropwort', 'postcard-cut-73-dyed-scarf-girl',
    'postcard-storybook-76-petal-handkerchief',
    'spring-set-43-toad-bank', 'postcard-cut-72-hoopoe-violet',
    'postcard-storybook-75-bluebird-yard',
    'spring-set-42-pepper-planting', 'postcard-cut-71-trowel-girl',
    'postcard-storybook-74-cucumber-trellis',
    'spring-set-41-dove-spirea', 'postcard-cut-70-mantis-daisy',
    'postcard-storybook-73-egret-watermill',
    'spring-set-40-pear-blossom', 'postcard-cut-69-flower-shoes-girl',
    'postcard-storybook-72-dandelion-necklace',
    'spring-set-39-daffodil-hedgehog', 'postcard-cut-68-hippo-lilac',
    'postcard-storybook-71-wisteria-badger',
    'spring-set-38-dasulgi-stream', 'postcard-cut-67-magnolia-girl',
    'postcard-storybook-70-play-house',
    'spring-set-37-crane-mist', 'postcard-cut-66-flying-squirrel-dandelion',
    'postcard-storybook-69-skylark-barley',
    'spring-set-36-dallae-pancake', 'postcard-cut-65-crayon-girl',
    'postcard-storybook-68-cradle-string',
    'spring-set-35-tiger-hillside', 'postcard-cut-64-fox-azalea',
    'postcard-storybook-67-stork-roof',
    'spring-set-34-flower-bookmark', 'postcard-cut-63-butterfly-net-girl',
    'postcard-storybook-66-grass-doll',
    'spring-set-33-turtle-walk', 'postcard-cut-62-koala-blossom',
    'postcard-storybook-65-giraffe-blossom',
    'spring-set-32-wheelbarrow', 'postcard-cut-61-flower-crown-girl',
    'postcard-storybook-64-arm-wrestle',
    'spring-set-31-fawn-swing', 'postcard-cut-60-duck-hideseek',
    'postcard-storybook-63-raccoon-picnic',
    'spring-set-30-straw-rope', 'postcard-cut-59-grandpa-shoulders',
    'postcard-storybook-62-cherry-picking',
    'spring-set-29-ladybug-family', 'postcard-cut-58-owl-forsythia',
    'postcard-storybook-61-foal-meadow',
    'spring-set-28-flower-sketch', 'postcard-cut-57-egg-basket-girl',
    'postcard-storybook-60-tadpole-grandpa',
    'spring-set-27-bee-meadow', 'postcard-cut-56-chick-eggshell',
    'postcard-storybook-59-rabbit-meadow',
    'spring-set-26-flower-tea', 'postcard-cut-55-strawberry-boy',
    'postcard-storybook-58-repotting',
    'spring-set-25-panda-family', 'postcard-cut-54-mouse-strawberry',
    'postcard-storybook-57-oriole-family',
    'spring-set-24-janggu', 'postcard-cut-53-dandelion-child',
    'postcard-storybook-56-forsythia-vase',
    'spring-set-23-woodpecker', 'postcard-cut-52-kingfisher',
    'postcard-storybook-55-gorani-family',
    'spring-set-22-chick-feed', 'postcard-cut-51-raincoat-child',
    'postcard-storybook-54-willow-flute',
    'spring-set-21-mandarin-ducks', 'postcard-cut-50-monkey-blossom',
    'postcard-storybook-53-swan-family',
    'spring-set-20-millstone', 'postcard-cut-49-seed-child',
    'postcard-storybook-52-strawberry-jam',
    'spring-set-19-cat-picnic', 'postcard-cut-48-rabbit-crown',
    'postcard-storybook-51-puppy-stream',
    'spring-set-18-injeolmi', 'postcard-cut-47-paper-plane-child',
    'postcard-storybook-50-haircut-grandpa',
    'spring-set-17-raccoon-laundry', 'postcard-cut-46-squirrel-sprout',
    'postcard-storybook-49-goat-hill',
    'spring-set-16-well-grandma', 'postcard-cut-45-chick-child',
    'postcard-storybook-48-cotton-candy',
    'spring-set-15-ant-picnic', 'postcard-cut-44-foal-dandelion',
    'postcard-storybook-47-swallow-village',
    'spring-set-14-flower-pancake', 'postcard-cut-43-pinwheel-child',
    'postcard-storybook-46-spring-bus',
    'spring-set-13-lion-crown', 'postcard-cut-42-elephant-bouquet',
    'postcard-storybook-45-hen-chick',
    'spring-set-12-photo', 'postcard-cut-41-grandma-basket',
    'postcard-storybook-44-cherry-walk',
    'spring-set-11-raccoon-nap', 'postcard-cut-40-kitten-bouquet',
    'postcard-storybook-43-duck-stream',
    'spring-set-10-doenjang', 'postcard-cut-39-gardener-child',
    'postcard-storybook-42-grandma-comb',
    'spring-set-09-pond-frogs', 'postcard-cut-38-cherry-bee',
    'postcard-storybook-41-apricot-geese',
    'spring-set-08-vegetable-garden', 'postcard-cut-37-tulip-butterfly',
    'postcard-storybook-40-flower-market',
    'spring-set-07-bird-nest', 'postcard-cut-36-spring-snail',
    'postcard-storybook-39-spring-fawn',
    'spring-set-06-picnic-lunch', 'postcard-cut-35-spring-frog',
    'postcard-storybook-38-paper-boat-grandpa-grandson',
    'spring-set-05-school-hello', 'postcard-cut-34-goat-kid',
    'postcard-storybook-37-magnolia-grandma-grandson',
    'spring-set-04-park-bench', 'postcard-cut-33-flowerpot-girl',
    'postcard-storybook-36-rainbow-grandma-granddaughter',
    'spring-set-03-fox-hill', 'postcard-cut-32-hedgehog-violet',
    'postcard-storybook-35-spring-stream-otter',
    'spring-set-02-spring-greens', 'postcard-cut-31-dandelion-girl',
    'postcard-storybook-34-bicycle-dandelion',
    'spring-set-01-azalea-rabbits', 'postcard-cut-30-rain-cat', 'postcard-storybook-33-duck-stream',
    'school-set-01-graduation-flowers', 'postcard-cut-29-school-books', 'postcard-storybook-32-school-morning'];
  assert.deepEqual(ALL.slice(0, NEW6.length).map((it) => it.id), NEW6);
  ALL.splice(0, NEW6.length);
  // 2026-12-12 신규 4종은 아래 별도 테스트에서 확인하고, 이 테스트는 기존 순서 회귀만 본다
  const NEW4 = ['seollal-set-09-daljip-raccoon', 'postcard-cut-28-moon-rabbit',
    'postcard-storybook-31-pond-moon-otter',
    'seollal-set-08-deowi-palgi', 'postcard-cut-27-full-moon-child',
    'postcard-storybook-30-five-grain-rice',
    'seollal-set-07-jangdok-squirrel', 'postcard-cut-26-pine-deer',
    'postcard-storybook-29-sparrow-wall',
    'seollal-set-06-family-ondol', 'postcard-cut-25-bundle-child',
    'postcard-storybook-28-grandma-alley',
    'seollal-set-05-snowy-dog-yard', 'postcard-cut-24-lantern',
    'postcard-storybook-27-lamb-yard',
    'seollal-set-04-seolbim', 'postcard-cut-23-greeting-girl',
    'postcard-storybook-26-neolttwigi',
    'seollal-set-03-bokjori', 'postcard-cut-22-persimmon-magpie',
    'postcard-storybook-25-bamboo-lane',
    'seollal-set-02-kite', 'postcard-cut-21-ricecake-soup',
    'postcard-storybook-24-ricecake-soup',
    'seollal-set-01-pouch-sheep', 'postcard-cut-20-pouch-sheep',
    'postcard-storybook-23-pouch-sheep',
    'xmas-set-19-teahouse', 'postcard-cut-19-coffee', 'postcard-storybook-22-teahouse',
    'postcard-rect-13-boarding-pass-8',
    'xmas-set-18-ferris', 'postcard-cut-18-ferris', 'postcard-storybook-21-ferris',
    'xmas-set-17-puppet', 'postcard-cut-17-puppet', 'postcard-storybook-20-puppet',
    'xmas-set-16-observatory', 'postcard-cut-16-star',
    'postcard-storybook-19-observatory', 'postcard-rect-12-boarding-pass-7'];
  assert.deepEqual(ALL.slice(0, NEW4.length).map((it) => it.id), NEW4);
  const sortedAll = ALL.filter((it) => !NEW4.includes(it.id));
  assert.equal(sortedAll.length, raw.length - NEW6.length - NEW4.length);
  // 0-(-6) 2027-02-08 3종(사과 과수원 카드 세트·사과 모양 컷 엽서·사과 과수원 엽서)
  assert.deepEqual(sortedAll.slice(0, 3).map((it) => it.id), [
    'xmas-set-15-orchard', 'postcard-cut-15-apple', 'postcard-storybook-18-orchard',
  ]);
  // 0-(-5) 2027-02-07 3종(소방서 카드 세트·소방관 헬멧 컷 엽서·소방서 엽서)
  assert.deepEqual(sortedAll.slice(3, 6).map((it) => it.id), [
    'xmas-set-14-firestation', 'postcard-cut-14-firehelmet', 'postcard-storybook-17-firestation',
  ]);
  // 0-(-4) 2027-02-06 4종(보딩패스 6탄·다람쥐 빵집 카드 세트·빵 바구니 컷 엽서·다람쥐 빵집 엽서)
  assert.deepEqual(sortedAll.slice(6, 10).map((it) => it.id), [
    'postcard-rect-11-boarding-pass-6', 'xmas-set-13-bakery',
    'postcard-cut-13-basket', 'postcard-storybook-16-bakery',
  ]);
  // 0-(-3) 2027-02-05 4종(구두방 카드 세트·10월 단풍 민화 엽서·빨간 장화 컷 엽서·구두방 엽서)
  assert.deepEqual(sortedAll.slice(10, 14).map((it) => it.id), [
    'xmas-set-12-cobbler', 'postcard-maple-deer-01-xmas',
    'postcard-cut-12-boot', 'postcard-storybook-15-cobbler',
  ]);
  // 0-(-2) 2027-02-04 3종(얼음 등불 축제 카드 세트·얼음 등불 컷 엽서·얼음 등불 엽서)
  assert.deepEqual(sortedAll.slice(14, 17).map((it) => it.id), [
    'xmas-set-11-lantern', 'postcard-cut-11-lantern', 'postcard-storybook-14-lantern',
  ]);
  // 0-(-1) 2027-02-03 5종(방송국 카드 세트·라디오 컷 엽서·홍싸리 민화 엽서·보딩패스·방송국 엽서)
  assert.deepEqual(sortedAll.slice(17, 22).map((it) => it.id), [
    'xmas-set-10-radio', 'postcard-cut-10-radio', 'postcard-hongssari-01-xmas',
    'postcard-rect-10-boarding-pass-5', 'postcard-storybook-13-radio',
  ]);
  // 0) 2027-02-02 3종(캐럴 합창단 카드 세트·나팔 컷 엽서·캐럴 합창단 엽서)
  assert.deepEqual(sortedAll.slice(22, 25).map((it) => it.id), [
    'xmas-set-09-carol', 'postcard-cut-09-horn', 'postcard-storybook-12-carol',
  ]);
  // 0-0) 2027-02-01 3종(도서관 카드 세트·책 세 권 컷 엽서·도서관 엽서)
  assert.deepEqual(sortedAll.slice(25, 28).map((it) => it.id), [
    'xmas-set-08-library', 'postcard-cut-08-books', 'postcard-storybook-11-library',
  ]);
  // 0-0) 2027-01-31 5종(목장 엽서·모란 민화 엽서·목장 카드 세트·헛간 컷 엽서·북극행 보딩패스)
  assert.deepEqual(sortedAll.slice(28, 33).map((it) => it.id), [
    'postcard-rect-09-boarding-pass-4', 'postcard-peony-01-xmas', 'xmas-set-07-pasture',
    'postcard-cut-07-barn', 'postcard-storybook-10-pasture',
  ]);
  // 0-0) 2027-01-30 3종(교실 엽서·교실 카드 세트·선물 상자 컷 엽서)
  assert.deepEqual(sortedAll.slice(33, 36).map((it) => it.id), [
    'xmas-set-06-classroom', 'postcard-cut-06-gift', 'postcard-storybook-09-classroom',
  ]);
  // 0-1) 2027-01-29 4종(5월 난초 민화 엽서·새 모이통 카드 세트·새 모이통 엽서·새 모이통 컷 엽서)
  assert.deepEqual(sortedAll.slice(36, 40).map((it) => it.id), [
    'postcard-orchid-01-xmas', 'xmas-set-05-feeder',
    'postcard-storybook-08-feeder', 'postcard-cut-05-feeder',
  ]);
  // 0-1) 2027-01-28 4종(빨래날 엽서·빨래날 카드 세트·양말 컷 엽서·북극행 보딩패스)
  assert.deepEqual(sortedAll.slice(40, 44).map((it) => it.id), [
    'postcard-storybook-07-laundry', 'xmas-set-04-santa-laundry',
    'postcard-cut-04-stocking', 'postcard-rect-08-boarding-pass-3',
  ]);
  // 0-2) 2027-01-27 4종(4월 흑싸리 민화 엽서·곰 가족 카드 세트·리스 컷 엽서·오두막 엽서)
  assert.deepEqual(sortedAll.slice(44, 48).map((it) => it.id), [
    'postcard-ssari-01-xmas', 'xmas-set-03-bear-cabin',
    'postcard-cut-03-wreath', 'postcard-storybook-06-cabin',
  ]);
  // 0-3) 2027-01-26 3종(헛간 카드 세트·화분 트리 컷 엽서·트리 농장 엽서)
  assert.deepEqual(sortedAll.slice(48, 51).map((it) => it.id), [
    'xmas-set-02-barn', 'postcard-cut-02-fir', 'postcard-storybook-05-treefarm',
  ]);
  // 0-4) 2027-01-25 4종(온실 카드 세트·3월 벚꽃 민화 엽서·종 컷 엽서·동화책 엽서)
  assert.deepEqual(sortedAll.slice(51, 55).map((it) => it.id), [
    'postcard-cherry-01-xmas', 'xmas-set-01-greenhouse',
    'postcard-cut-01-bell', 'postcard-storybook-04-window',
  ]);
  // 0-5) 2026-12-06 동화책 스타일 크리스마스 엽서 3종(일반 100×150mm + 미니 70×105mm 2페이지)
  assert.deepEqual(sortedAll.slice(55, 58).map((it) => it.id), [
    'postcard-storybook-03-sled-snowman', 'postcard-storybook-02-forest-santa',
    'postcard-storybook-01-cottage',
  ]);
  // 아래 기대값은 이 6종을 빼고 기존 순서 그대로인지 본다
  const NEW_IDS = new Set(['xmas-set-01-greenhouse', 'postcard-cut-01-bell', 'postcard-storybook-04-window',
    'postcard-cherry-01-xmas', 'xmas-set-02-barn', 'postcard-cut-02-fir',
    'postcard-storybook-05-treefarm', 'postcard-ssari-01-xmas', 'xmas-set-03-bear-cabin',
    'postcard-cut-03-wreath', 'postcard-storybook-06-cabin', 'postcard-storybook-07-laundry',
    'xmas-set-04-santa-laundry', 'postcard-cut-04-stocking', 'postcard-rect-08-boarding-pass-3',
    'postcard-storybook-08-feeder', 'postcard-cut-05-feeder', 'xmas-set-05-feeder',
    'postcard-orchid-01-xmas', 'xmas-set-06-classroom', 'postcard-cut-06-gift',
    'postcard-storybook-09-classroom', 'postcard-rect-09-boarding-pass-4',
    'postcard-peony-01-xmas', 'xmas-set-07-pasture', 'postcard-cut-07-barn',
    'xmas-set-08-library', 'postcard-cut-08-books', 'postcard-storybook-11-library',
    'xmas-set-09-carol', 'postcard-cut-09-horn',
    'xmas-set-10-radio', 'postcard-cut-10-radio', 'postcard-rect-10-boarding-pass-5',
    'postcard-hongssari-01-xmas', 'postcard-storybook-13-radio',
    'xmas-set-11-lantern', 'postcard-cut-11-lantern',
    'xmas-set-12-cobbler', 'postcard-cut-12-boot', 'postcard-maple-deer-01-xmas',
    'postcard-rect-11-boarding-pass-6', 'xmas-set-13-bakery', 'postcard-cut-13-basket',
    'xmas-set-14-firestation', 'postcard-cut-14-firehelmet',
    'xmas-set-15-orchard', 'postcard-cut-15-apple']);
  const sorted = sortedAll.filter((it) => !it.id.startsWith('postcard-storybook-') && !NEW_IDS.has(it.id));
  assert.equal(sorted.length, sortedAll.length - 58);
  // 0) 2027-01-24 3종(플립카드·접는 카드·엽서)
  assert.deepEqual(sorted.slice(0, 3).map((it) => it.id), [
    'xmas-flip-22-baby-squirrel', 'xmas-fold-13-station', 'postcard-mini-15-carol',
  ]);
  // 0-1) 2027-01-23 4종(플립카드·2월 매조 엽서·접는 카드·호숫가 엽서)
  assert.deepEqual(sorted.slice(3, 7).map((it) => it.id), [
    'xmas-flip-21-baby-hedgehog', 'postcard-maejo-01-xmas',
    'xmas-fold-12-gift-night', 'postcard-mini-14-lakeside',
  ]);
  // 0-2) 2027-01-22 볼드 라인 4종(엽서·접는 카드·플립카드·보딩패스)
  assert.deepEqual(sorted.slice(7, 11).map((it) => it.id), [
    'postcard-mini-13-story-grandma', 'xmas-fold-11-night-market',
    'xmas-flip-20-baby-deer', 'postcard-rect-07-boarding-pass-2',
  ]);
  // 0-2) 2027-01-21 볼드 라인 3종(엽서·접는 카드·플립카드)
  assert.deepEqual(sorted.slice(11, 14).map((it) => it.id), [
    'postcard-mini-12-hanok-village', 'xmas-fold-10-family-star', 'xmas-flip-19-baby-owl',
  ]);
  // 0-3) 12-03 21:40 에 올린 전통 민화(송학) 엽서 세트
  assert.deepEqual(sorted.slice(14, 15).map((it) => it.id), ['postcard-songhak-01-xmas']);
  // 아래는 새 세트를 뺀 나머지 순서
  const rest = sorted.slice(15);
  // 0) 2027-01-20 볼드 라인 3종(플립·접는 카드·엽서) → 2027-01-19 볼드 라인 4종(플립·접는 카드·엽서·보딩패스)
  assert.deepEqual(rest.slice(0, 3).map((it) => it.id), [
    'xmas-flip-18-rabbit-wreath', 'xmas-fold-09-village-square', 'postcard-mini-11-letter-kids',
  ]);
  assert.deepEqual(rest.slice(3, 7).map((it) => it.id), [
    'xmas-flip-17-mouse-cake', 'xmas-fold-08-star-night',
    'postcard-mini-10-lighthouse', 'postcard-rect-06-boarding-pass',
  ]);
  // 0-1) 12-02 22:30 에 올린 전통 민화(화투) 엽서 세트 → 2027-01-18 볼드 라인 3종
  assert.deepEqual(rest.slice(7, 8).map((it) => it.id), ['postcard-hwatu-01-xmas']);
  assert.deepEqual(rest.slice(8, 11).map((it) => it.id), [
    'xmas-flip-16-puppy-gift', 'postcard-mini-09-cookie-kitchen', 'xmas-fold-07-sledding',
  ]);
  assert.deepEqual(rest.slice(11, 16).map((it) => it.id), [
    'xmas-fold-02-star-deer', 'xmas-fold-03-white-ornament',
    'xmas-fold-04-rooftop-santa', 'xmas-fold-05-bookshop', 'xmas-fold-06-windmill',
  ]);
  assert.deepEqual(rest.slice(16, 18).map((it) => it.id), [
    'postcard-mini-08-chapel', 'xmas-flip-15-carousel',
  ]);
  assert.deepEqual(rest.slice(18, 20).map((it) => it.id), [
    'postcard-mini-07-toyshop', 'postcard-mini-06-postoffice',
  ]);
  assert.deepEqual(rest.slice(20, 22).map((it) => it.id), [
    'postcard-mini-05-belltower', 'postcard-mini-04-stargazing',
  ]);
  assert.deepEqual(rest.slice(22, 24).map((it) => it.id), [
    'xmas-flip-14-bridge', 'postcard-mini-03-christmas-morning',
  ]);
  assert.deepEqual(rest.slice(24, 27).map((it) => it.id), [
    'xmas-flip-13-polar-bear', 'postcard-mini-02-skate-rink', 'postcard-mini-01-tree-market',
  ]);
  // 1) 성탄 이야기 30종(성탄 21~30) — 빈티지 수채화 → 성탄 성경 1부 → 성탄 성경 2부
  assert.deepEqual(rest.slice(27, 37).map((it) => it.id), [
    'xmas-69-storybook-doves', 'xmas-68-storybook-forest',
    'xmas-67-storybook-window', 'xmas-66-storybook-caravan',
    'xmas-65-storybook-lullaby', 'xmas-64-storybook-bells',
    'xmas-63-storybook-manger', 'xmas-62-storybook-drummer',
    'xmas-61-storybook-bethlehem', 'xmas-60-storybook-lantern',
  ]);
  assert.deepEqual(rest.slice(37, 47).map((it) => it.id), [
    'xmas-59-nativity-light-world', 'xmas-58-nativity-boy-jesus',
    'xmas-57-nativity-nazareth-shop', 'xmas-56-nativity-egypt-rest',
    'xmas-55-nativity-egypt-flight', 'xmas-54-nativity-presentation',
    'xmas-53-nativity-three-gifts', 'xmas-52-nativity-glad-tidings',
    'xmas-51-nativity-no-room', 'xmas-50-nativity-visitation',
  ]);
  // 2) main 에서 올린 호두까기 인형 엽서·우유와 쿠키 플립카드·진저브레드 접이식 카드·금빛 오너먼트 엽서·홀리 새 엽서
  assert.deepEqual(rest.slice(47, 53).map((it) => it.id), [
    'postcard-classic-07-nutcracker', 'xmas-flip-12-milk-cookies',
    'xmas-fold-01-gingerbread', 'postcard-diecut-06-ornament',
    'postcard-classic-06-holly-birds', 'xmas-flip-11-fox-lantern',
  ]);
  // 3) 성탄 성경 1부
  assert.deepEqual(rest.slice(53, 63).map((it) => it.id), [
    'xmas-49-nativity-olive-wreath', 'xmas-48-nativity-silent-night',
    'xmas-47-nativity-wise-men', 'xmas-46-nativity-shepherds',
    'xmas-45-nativity-angel-choir', 'xmas-44-nativity-holy-family',
    'xmas-43-nativity-mary-jesus', 'xmas-42-nativity-star',
    'xmas-41-nativity-bethlehem-journey', 'xmas-40-nativity-annunciation',
  ]);
  // 4) 페이퍼컷 4종 → 네이비 산타 썰매 → 카드 세트 9종
  assert.deepEqual(rest.slice(63, 77).map((it) => it.id), [
    'xmas-39-papercut-iceblue-train', 'xmas-38-papercut-burgundy-fireplace',
    'xmas-37-papercut-ivory-candle', 'xmas-36-papercut-snowglobe-gifts',
    'xmas-35-papercut-navy-sleigh',
    'xmas-26-white-joy', 'xmas-27-white-pine-tree', 'xmas-28-white-arch-ornaments',
    'xmas-29-bigface-santa', 'xmas-30-bigface-snowman', 'xmas-31-bigface-rudolph',
    'xmas-32-papercut-green-forest', 'xmas-33-papercut-red-village',
    'xmas-34-papercut-kraft-ornament',
  ]);
  // 5) 그다음이 엽서 20종 (10종씩 두 묶음)
  const post20 = rest.slice(77, 97);
  assert.ok(post20.every((it) => it.postcard), '엽서 20종이 카드 세트 다음이 아니다: ' + post20.map((it) => it.id).join(', '));
  assert.equal(post20[0].id, 'postcard-diecut-01-tree');
  assert.equal(post20[9].id, 'postcard-classic-05-stamps');
  assert.equal(post20[10].id, 'postcard-rect-01-village');
  assert.equal(post20[19].id, 'postcard-shape-05-stocking');
  // 날짜(최신순)가 흐트러지지 않는다
  const ts = sorted.map((it) => Date.parse(it.updated));
  for (let i = 1; i < ts.length; i++) assert.ok(ts[i - 1] >= ts[i], `${sorted[i - 1].id} → ${sorted[i].id} 순서 오류`);
  // 원본 배열은 건드리지 않는다
  assert.equal(raw[0].id, 'xmas-01-hiphop-santa');
});

test('사이트에서 내린 도안(접는 크리스마스 카드 만들기 — 산타와 트리)은 숨김 목록에만 있고 카드 데이터에는 없다', () => {
  // build.mjs 가 Notion 데이터를 읽은 뒤 HIDDEN_IDS 로 걸러내므로 data.json·홈·sitemap·/p 에서 빠진다.
  assert.ok(HIDDEN_IDS.has('card-christmas-fold-santa'));
  for (const it of raw) assert.ok(!HIDDEN_IDS.has(it.id), `${it.id}: 숨김 목록의 id 가 카드 데이터에 남아 있다`);
});

test('카드·편지지 정적 데이터가 가리키는 파일이 저장소에 있다', () => {
  const exists = (url) => fs.existsSync(path.join(ROOT, 'assets', url.replace(/^\/cards\//, 'cards/')));
  for (const it of raw) {
    const files = [it.cover, it.thumb, it.og, it.promo, it.setPdf];
    for (const pg of it.pages) files.push(pg.preview, pg.small, pg.print);
    for (const f of files) {
      assert.ok(f.startsWith('/cards/'), `${it.id}: /cards/ 경로가 아님 (${f})`);
      assert.ok(exists(f), `${it.id}: 파일 없음 ${f}`);
    }
    // Cloudflare Pages 파일당 25MB 제한
    const size = fs.statSync(path.join(ROOT, 'assets', it.setPdf.replace(/^\/cards\//, 'cards/'))).size;
    assert.ok(size < 25 * 1024 * 1024, `${it.id}: 세트 PDF 가 25MB 초과 (${size})`);
  }
});

function it0() {
  return raw[0];
}

// build.mjs 의 enrich() 중 정적 항목 처리와 같은 모양을 만든다
function cardItem(src = it0()) {
  const it = normalizeItem(src);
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

const render = (it) => richPage(it, { seo: buildSeo(it, { site: SITE }), related: [] });

function resOf(html) {
  const m = html.match(/const RES="([A-Za-z0-9+/=]+)"/);
  assert.ok(m, 'RES(게이트 뒤 주소) 누락');
  return JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
}

test('/p 카드 세트: 4장 미리보기 + 장별 인쇄 + 세트 PDF 버튼', () => {
  const it = cardItem();
  const html = render(it);
  assert.equal((html.match(/<canvas class="pv" data-pv="\d+"/g) || []).length, 4);
  assert.equal((html.match(/class="sheet"/g) || []).length, 4);
  for (const pg of it.pages) {
    assert.ok(html.includes(pg.small), `${pg.n}장 미리보기 주소 누락`);
    assert.ok(html.includes(pg.story), `${pg.n}장 설명 누락`);
    assert.ok(html.includes(pg.name), `${pg.n}장 이름(카드·봉투 등) 누락`);
    assert.ok(html.includes(pg.spec), `${pg.n}장 규격 누락`);
  }
  assert.match(html, /askPrint\(\d\)/);          // 장별 인쇄
  assert.match(html, /askSetPdf\(\)/);           // 세트 PDF
  assert.match(html, /A4 PDF 4장 한 번에 받기/);
  assert.ok(html.includes('카드 95×135mm'), '구성·규격 안내 누락');
  // 카드 세트는 장별 '저장' 대신 세트 PDF 하나로 받는다
  assert.ok(!/askDownload\(\d/.test(html), '카드 세트에 장별 저장 버튼이 남아 있다');
});

test('/p 카드 세트: 세트 PDF·인쇄 주소는 게이트 뒤(base64)에서만 풀린다', () => {
  const it = cardItem();
  const html = render(it);
  const res = resOf(html);
  assert.equal(res.length, 4);
  for (const entry of res) {
    assert.equal(entry.set, it.setPdf);
    assert.equal(entry.setName, it.downloadName);
  }
  assert.equal(res[1].print, it.pages[1].print);
  // HTML 본문에 PDF·인쇄용 이미지 주소가 직접 노출되면 게이트가 뚫린다
  assert.ok(!html.includes('href="' + it.setPdf + '"'), '세트 PDF 직접 링크 금지');
  assert.ok(!html.includes(it.pages[0].print), '인쇄용 주소가 HTML 에 노출됨');
  assert.match(html, /openGate\('PDF 저장',function\(\)\{[\s\S]{0,200}unlockUrls\(\)/);
  assert.match(html, /var s=3;/);                // 3초
  assert.ok(!/cdFill 5s/.test(html), '5초 게이트가 남아 있으면 안 된다');
});

test('/p 카드 세트: SEO 메타·OG·JSON-LD', () => {
  const it = cardItem();
  const html = render(it);
  const seo = buildSeo(it, { site: SITE });
  assert.match(seo.title, /크리스마스 카드 도안/);
  assert.ok(seo.title.length <= 62, `제목 길이 초과: ${seo.title.length}`);
  assert.ok(seo.description.length <= 155, `설명 길이 초과: ${seo.description.length}`);
  assert.match(seo.description, /A4/);
  assert.ok(seo.keywords.includes('크리스마스 편지지'));
  assert.ok(html.includes('<title>' + seo.title.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</title>'));
  // og:image 는 절대 주소(로컬 /cards/ 경로를 그대로 쓰면 카톡·검색이 못 읽는다)
  assert.ok(html.includes(`<meta property="og:image" content="${SITE}${it.og.replace(SITE, '')}">`));
  assert.match(html, /<meta property="og:image" content="https:\/\/color\.uncledison\.com\/cards\//);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld['@type'], 'CreativeWork');
  assert.equal(ld.url, it.url);
});

test('공유 문구: 카드·편지지 문구로 분기', () => {
  const it = normalizeItem(it0());
  const text = buildShareText(it, SITE);
  assert.match(text, /💌/);
  assert.match(text, /\(카드·편지지\)/);
  assert.ok(text.includes(`${SITE}/p/${it.id}`));
});

/* ── 1장 플립카드(xmas-flip-*) ─────────────────────────────────── */
const flip0 = raw.find((it) => it.id === 'xmas-flip-01-snowman');

function flipItem(src = flip0) {
  const it = normalizeItem(src);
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

test('/p 플립카드: A4 1장 미리보기 + 1장 PDF 버튼', () => {
  const it = flipItem();
  const html = render(it);
  // 1장짜리는 장 그리드가 아니라 큰 미리보기 한 장
  assert.equal((html.match(/<canvas class="pv" data-pv="\d+"/g) || []).length, 1);
  assert.ok(html.includes(it.pages[0].small), '1장 미리보기 주소 누락');
  assert.match(html, /askSetPdf\(\)/);
  assert.match(html, /A4 PDF 1장 받기/);
  assert.ok(html.includes('A4 1장 · 완성 지름 116mm'), '규격 안내 누락');
  assert.ok(!/askDownload\(\d/.test(html), '플립카드에 장별 저장 버튼이 남아 있다');
  assert.ok(!/카드 봉투|편지 봉투/.test(html), '플립카드에 4장 세트 문구가 남아 있다');
  const res = resOf(html);
  assert.equal(res.length, 1);
  assert.equal(res[0].set, it.setPdf);
  assert.equal(res[0].setName, it.downloadName);
  assert.equal(res[0].pages, 1);
  assert.ok(!html.includes('href="' + it.setPdf + '"'), 'PDF 직접 링크 금지');
});

test('/p 플립카드: SEO 설명이 1장 카드로 분기', () => {
  const it = flipItem();
  const seo = buildSeo(it, { site: SITE });
  assert.match(seo.title, /플립카드/);
  assert.ok(seo.title.length <= 62, `제목 길이 초과: ${seo.title.length}`);
  assert.ok(seo.description.length <= 155, `설명 길이 초과: ${seo.description.length}`);
  assert.match(seo.description, /플립카드/);
  assert.ok(!/4장/.test(seo.description), '1장 카드에 4장 설명이 남아 있다');
  assert.ok(seo.keywords.includes('플립카드'));
  assert.ok(seo.keywords.includes('뒤집기 카드'), '옛 이름 검색어도 유지');
});

/* ── 엽서(postcard-*) — A4 가로 1장 = 엽서 2장 ─────────────────────── */
const post0 = raw.find((it) => it.id === 'postcard-rect-01-village');
const postShape0 = raw.find((it) => it.id === 'postcard-shape-01-tree');

function postItem(src = post0) {
  const it = normalizeItem(src);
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

test('/p 엽서: A4 가로 1장 미리보기 + 1장 PDF 버튼, 플립카드 문구 없음', () => {
  const it = postItem();
  const html = render(it);
  // 1장짜리는 장 그리드가 아니라 큰 미리보기 한 장 (가로 700×495 비율)
  assert.equal((html.match(/<canvas class="pv" data-pv="\d+"/g) || []).length, 1);
  assert.match(html, /width="520" height="368"/);
  assert.ok(html.includes(it.pages[0].small), '엽서 미리보기 주소 누락');
  assert.match(html, /askSetPdf\(\)/);
  assert.match(html, /A4 PDF 1장 받기/);
  assert.ok(html.includes('1장 · 엽서 2장'), '엽서 장수 안내 누락');
  assert.ok(html.includes('A4 1장 · 엽서 2장 (100×150mm)'), '규격 안내 누락');
  assert.match(html, /<b>A4 · 가로<\/b>/); // 인쇄는 A4 가로
  assert.ok(!/뒤집기|플립/.test(html), '엽서에 플립카드 문구가 남아 있다');
  assert.ok(!/카드 봉투|편지 봉투/.test(html), '엽서에 4장 세트 문구가 남아 있다');
  assert.ok(!/askDownload\(\d/.test(html), '엽서에 장별 저장 버튼이 남아 있다');
  // 인쇄 iframe 은 A4 가로로 뽑아야 한다
  assert.ok(html.includes('const A4LANDSCAPE=true;'), '엽서 인쇄 방향(가로) 플래그 누락');
  const res = resOf(html);
  assert.equal(res.length, 1);
  assert.equal(res[0].set, it.setPdf);
  assert.equal(res[0].setName, it.downloadName);
  assert.equal(res[0].pages, 1);
  assert.ok(!html.includes('href="' + it.setPdf + '"'), 'PDF 직접 링크 금지');
});

test('/p 엽서: 모양 엽서도 같은 규칙(가로 · 엽서 2장)', () => {
  const html = render(postItem(postShape0));
  assert.ok(html.includes('A4 1장 · 모양 엽서 2장'), '모양 엽서 규격 안내 누락');
  assert.ok(html.includes('const A4LANDSCAPE=true;'));
  assert.ok(!/뒤집기|플립/.test(html));
});

test('/p 엽서: SEO 가 엽서 도안으로 분기', () => {
  const it = postItem();
  const seo = buildSeo(it, { site: SITE });
  assert.match(seo.title, /엽서/);
  assert.ok(seo.title.length <= 62, `제목 길이 초과: ${seo.title.length}`);
  assert.ok(seo.description.length <= 155, `설명 길이 초과: ${seo.description.length}`);
  assert.match(seo.description, /엽서/);
  assert.ok(!/뒤집기|플립/.test(seo.description), '엽서 설명에 뒤집기 문구가 남아 있다');
  assert.ok(seo.keywords.includes('크리스마스 엽서 도안'));
});

/* ── 일반(100×150mm) + 미니(70×105mm) 2페이지 엽서 세트 ─────────────── */
const post2p = raw.find((it) => it.id === 'postcard-mini-04-stargazing');

test('/p 2페이지 엽서: 1페이지 일반 · 2페이지 미니, 장별 인쇄 + 2장 PDF', () => {
  const it = postItem(post2p);
  const html = render(it);
  // 두 장을 각각 A4 가로 비율 칸으로 보여 준다(찌그러짐 없이)
  assert.equal((html.match(/<canvas class="pv" data-pv="\d+"/g) || []).length, 2);
  assert.equal((html.match(/width="520" height="368"/g) || []).length, 2);
  assert.equal((html.match(/class="sheet"/g) || []).length, 2);
  for (const pg of it.pages) {
    assert.ok(html.includes(pg.small), `${pg.n}장 미리보기 주소 누락`);
    assert.ok(html.includes(pg.story), `${pg.n}장 설명 누락`);
    assert.ok(html.includes(pg.name), `${pg.n}장 이름 누락`);
    assert.ok(html.includes(pg.spec), `${pg.n}장 규격 누락`);
  }
  assert.match(html, /askPrint\(\d\)/);
  assert.match(html, /askSetPdf\(\)/);
  assert.match(html, /A4 PDF 2장 한 번에 받기/);
  assert.ok(html.includes('2장 · 일반 100×150mm · 미니 70×105mm'), '장수·규격 안내 누락');
  assert.ok(html.includes('일반 엽서 2장(100×150mm)'), '일반 엽서 안내 누락');
  assert.ok(html.includes('미니 엽서 2장(70×105mm)'), '미니 엽서 안내 누락');
  assert.ok(!/엽서 2장<\/b>이 나란히/.test(html), '1장짜리 엽서 문구가 남아 있다');
  assert.ok(!/4칸|카드 봉투/.test(html), '4장 카드 세트 문구가 섞였다');
  assert.ok(!/askDownload\(\d/.test(html), '2페이지 세트에 장별 저장 버튼이 남아 있다');
  assert.ok(html.includes('const A4LANDSCAPE=true;'), '엽서 인쇄 방향(가로) 플래그 누락');
  const res = resOf(html);
  assert.equal(res.length, 2);
  for (const entry of res) {
    assert.equal(entry.set, it.setPdf);
    assert.equal(entry.setName, it.downloadName);
  }
  assert.equal(res[1].print, it.pages[1].print);
  assert.ok(!html.includes(it.pages[0].print), '인쇄용 주소가 HTML 에 노출됨');
  assert.ok(!html.includes('href="' + it.setPdf + '"'), 'PDF 직접 링크 금지');
});

test('/p 2페이지 엽서: SEO 설명이 두 장 세트로 분기', () => {
  const it = postItem(post2p);
  const seo = buildSeo(it, { site: SITE });
  assert.match(seo.title, /엽서/);
  assert.ok(seo.title.length <= 62, `제목 길이 초과: ${seo.title.length}`);
  assert.ok(seo.description.length <= 155, `설명 길이 초과: ${seo.description.length}`);
  assert.match(seo.description, /100×150mm/);
  assert.match(seo.description, /70×105mm/);
  assert.ok(!/같은 엽서 2장이 되는/.test(seo.description), '1장짜리 엽서 설명이 남아 있다');
});
