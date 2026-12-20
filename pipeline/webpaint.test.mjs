// pipeline/webpaint.test.mjs — 페인트통(영역 채우기) 규칙
//
// 지키려는 것
// 1) 검은 외곽선은 어떤 경우에도 채워지거나 뭉개지지 않는다.
// 2) 닫힌 영역 밖으로 색이 새지 않는다.
// 3) 경계 회색(안티앨리어싱)은 한 겹까지 칠해 흰 테가 남지 않는다.
// 4) 선 위를 눌러도 가까운 빈 칸을 찾아 칠한다(아이·어르신 터치 배려).
// 5) 같은 영역을 다시 누르면 새 색으로 덮인다.
import test from 'node:test';
import assert from 'node:assert/strict';

import { floodFillPaint, hexToRgb } from './webpaint.mjs';

/** base RGBA 만들기 — fn(x,y) 가 [r,g,b] 를 돌려준다 */
function makeBase(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fn(x, y);
      const o = (y * w + x) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  }
  return data;
}

const empty = (w, h) => new Uint8ClampedArray(w * h * 4);
const painted = (paint, w, x, y) => paint[(y * w + x) * 4 + 3] > 0;
const colorAt = (paint, w, x, y) => {
  const o = (y * w + x) * 4;
  return [paint[o], paint[o + 1], paint[o + 2]];
};

// 9×9: (2..6) 한 변짜리 1px 검은 사각 테두리, 바깥은 하나로 이어진 흰색
const BOX = (x, y) =>
  ((x === 2 || x === 6) && y >= 2 && y <= 6) || ((y === 2 || y === 6) && x >= 2 && x <= 6)
    ? [0, 0, 0]
    : [255, 255, 255];

test('hexToRgb: #rrggbb 를 읽고, 잘못된 값은 흰색', () => {
  assert.deepEqual(hexToRgb('#e23b2e'), [226, 59, 46]);
  assert.deepEqual(hexToRgb('2f9e5a'), [47, 158, 90]);
  assert.deepEqual(hexToRgb(''), [255, 255, 255]);
  assert.deepEqual(hexToRgb('red'), [255, 255, 255]);
});

test('페인트통: 닫힌 영역 안쪽만 칠하고 검은 선은 건드리지 않는다', () => {
  const w = 9;
  const h = 9;
  const base = makeBase(w, h, BOX);
  const paint = empty(w, h);
  assert.equal(floodFillPaint(paint, base, w, h, 4, 4, [226, 59, 46]), true);

  // 안쪽(3..5)은 모두 칠해진다
  for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) assert.ok(painted(paint, w, x, y), `안쪽 ${x},${y} 미칠`);
  assert.deepEqual(colorAt(paint, w, 4, 4), [226, 59, 46]);

  // 검은 선은 한 픽셀도 칠하지 않는다(선 보호)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const isLine = BOX(x, y)[0] === 0;
      if (isLine) assert.ok(!painted(paint, w, x, y), `선 ${x},${y} 이 채워졌다`);
    }
  }

  // 바깥 영역으로 새지 않는다
  assert.ok(!painted(paint, w, 0, 0));
  assert.ok(!painted(paint, w, 4, 0));
  assert.ok(!painted(paint, w, 8, 8));
});

test('페인트통: 바깥을 누르면 바깥만 칠하고 안쪽은 그대로', () => {
  const w = 9;
  const h = 9;
  const base = makeBase(w, h, BOX);
  const paint = empty(w, h);
  assert.equal(floodFillPaint(paint, base, w, h, 0, 0, [47, 111, 208]), true);
  assert.ok(painted(paint, w, 0, 0));
  assert.ok(painted(paint, w, 1, 8), '사각형을 돌아 이어진 같은 바깥 영역은 끝까지 칠해진다');
  assert.ok(painted(paint, w, 8, 8), '바깥은 하나로 이어져 있다');
  assert.ok(!painted(paint, w, 4, 4), '안쪽은 칠해지면 안 된다');
  assert.ok(!painted(paint, w, 2, 4), '선은 칠해지면 안 된다');
});

test('페인트통: 경계 회색(안티앨리어싱)은 한 겹 칠하고, 반대편 회색은 건드리지 않는다', () => {
  const w = 11;
  const h = 11;
  // 가운데 3px 검은 선 + 양옆 1px 회색(밝기 약 140) — 실제 도안 선의 단면
  const base = makeBase(w, h, (x, y) => {
    const d = Math.abs(x - 5);
    if (d <= 1) return [0, 0, 0];
    if (d === 2) return [140, 140, 140];
    return [255, 255, 255];
  });
  const paint = empty(w, h);
  assert.equal(floodFillPaint(paint, base, w, h, 1, 5, [47, 158, 90]), true);

  // 안쪽에서 만난 회색(밝기 140)은 칠해져 흰 테가 남지 않는다
  assert.ok(painted(paint, w, 3, 5), '안쪽 경계 회색이 비어 흰 테가 남는다');
  // 검은 선은 그대로
  assert.ok(!painted(paint, w, 4, 5));
  assert.ok(!painted(paint, w, 5, 5));
  assert.ok(!painted(paint, w, 6, 5));
  // 반대편 회색은 영역에 닿지 않았으므로 칠하지 않는다(넘어가지 않는다)
  assert.ok(!painted(paint, w, 7, 5), '반대편 경계까지 넘어갔다');
  // 흰 영역은 칠해진다
  assert.ok(painted(paint, w, 0, 5));
});

test('페인트통: 선 위를 누르면 주변에서 가장 작은 영역을 칠한다(배경이 통째로 칠해지지 않게)', () => {
  const w = 9;
  const h = 9;
  const base = makeBase(w, h, BOX);
  const paint = empty(w, h);
  // 선(2,4) 정확히 누름 → 안쪽(3×3)이 바깥 띠(2×9)보다 작으므로 안쪽을 칠한다
  assert.equal(floodFillPaint(paint, base, w, h, 2, 4, [242, 167, 46]), true);
  assert.ok(painted(paint, w, 4, 4), '작은 영역(안쪽)이 칠해져야 한다');
  assert.ok(!painted(paint, w, 0, 0), '넓은 배경이 통째로 칠해지면 안 된다');
  assert.ok(!painted(paint, w, 2, 4), '선 자체는 여전히 칠하지 않는다');
});

test('페인트통: 빈 칸이 전혀 없으면 아무것도 하지 않고 false', () => {
  const w = 5;
  const h = 5;
  const base = makeBase(w, h, () => [0, 0, 0]);
  const paint = empty(w, h);
  assert.equal(floodFillPaint(paint, base, w, h, 2, 2, [226, 59, 46]), false);
  for (let i = 0; i < w * h; i++) assert.equal(paint[i * 4 + 3], 0);
});

test('페인트통: 같은 영역을 다시 누르면 새 색으로 덮인다', () => {
  const w = 9;
  const h = 9;
  const base = makeBase(w, h, BOX);
  const paint = empty(w, h);
  floodFillPaint(paint, base, w, h, 4, 4, [226, 59, 46]);
  floodFillPaint(paint, base, w, h, 4, 4, [47, 111, 208]);
  assert.deepEqual(colorAt(paint, w, 4, 4), [47, 111, 208]);
  assert.deepEqual(colorAt(paint, w, 3, 3), [47, 111, 208]);
});

test('페인트통: 캔버스 밖 좌표·잘못된 배열은 false 로 조용히 돌아온다', () => {
  const w = 5;
  const h = 5;
  const base = makeBase(w, h, () => [255, 255, 255]);
  const paint = empty(w, h);
  assert.equal(floodFillPaint(paint, base, w, h, -1, 2, [0, 0, 0]), false);
  assert.equal(floodFillPaint(paint, base, w, h, 9, 2, [0, 0, 0]), false);
  assert.equal(floodFillPaint(paint, base, w, h, 2, 2, [0, 0, 0]), true);
});

test('페인트통: 동그라미 선(굵은 선 + 회색 경계)도 뚫리지 않는다', () => {
  const w = 21;
  const h = 21;
  // 가운데 빈 얼굴: 안쪽 흰색, 3.6~5.2 검은 선, 5.2~5.8 회색 경계, 바깥 흰색
  const base = makeBase(w, h, (x, y) => {
    const r = Math.hypot(x - 10, y - 10);
    if (r < 3.6) return [255, 255, 255];
    if (r < 5.2) return [0, 0, 0];
    if (r < 5.8) return [140, 140, 140];
    return [255, 255, 255];
  });
  const paint = empty(w, h);
  assert.equal(floodFillPaint(paint, base, w, h, 10, 10, [226, 59, 46]), true);
  assert.ok(painted(paint, w, 10, 10), '얼굴 안쪽이 칠해져야 한다');
  assert.ok(!painted(paint, w, 0, 0), '동그라미 밖으로 새면 안 된다');
  let leaked = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (base[o] < 60 && painted(paint, w, x, y)) leaked++;
    }
  }
  assert.equal(leaked, 0, '검은 선 픽셀이 칠해지면 선이 뭉개진다');
});

// ── 끊긴 선(틈) 보정 ──────────────────────────────────────────────────────────
// 도안 외곽선이 1~4px 정도 끊겨 있으면 평범한 flood fill 은 그 틈으로 배경까지 통째로
// 새어 나간다. 장벽 마스크(morphological closing)로 틈을 메워 배경 번짐을 막는다.
// (지키려는 것: 틈이 있어도 안쪽만 칠하고, 좁은 정상 영역은 그대로 칠한다.)

const squareWithGap = (size, gapStart, gapEnd) => (x, y) => {
  const lo = 2, hi = size - 3;
  const onEdge = ((x === lo || x === hi) && y >= lo && y <= hi) || ((y === lo || y === hi) && x >= lo && x <= hi);
  const inGap = y === lo && x >= gapStart && x <= gapEnd; // 윗변 가운데가 끊긴 부분
  return onEdge && !inGap ? [0, 0, 0] : [255, 255, 255];
};

function paintStats(paint, w, h, isLine) {
  let linePainted = 0, outsidePainted = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!painted(paint, w, x, y)) continue;
    if (isLine(x, y)) linePainted++;
  }
  return { linePainted };
}

test('페인트통: 2px 틈이 있는 사각형 — 안쪽만 칠하고 배경으로 새지 않는다', () => {
  const w = 21, h = 21;
  const fn = squareWithGap(w, 9, 10); // 윗변 x=9,10 (2px) 이 끊김
  const base = makeBase(w, h, fn);
  const paint = empty(w, h);
  assert.equal(floodFillPaint(paint, base, w, h, 10, 10, [226, 59, 46]), true);

  // 안쪽(3..17)은 모두 칠해진다
  for (let y = 3; y <= 17; y++) for (let x = 3; x <= 17; x++) assert.ok(painted(paint, w, x, y), `안쪽 ${x},${y} 미칠`);
  // 바깥·틈 너머로는 새지 않는다
  assert.ok(!painted(paint, w, 0, 0), '바깥 왼쪽 위로 샜다');
  assert.ok(!painted(paint, w, 10, 0), '틈 바로 위 바깥으로 샜다');
  assert.ok(!painted(paint, w, 10, 1), '틈 바로 위 바깥으로 샜다');
  assert.ok(!painted(paint, w, 20, 20), '바깥 오른쪽 아래로 샜다');
  // 검은 선은 한 픽셀도 칠하지 않는다
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (fn(x, y)[0] === 0) assert.ok(!painted(paint, w, x, y), `선 ${x},${y} 이 채워졌다`);
  }
});

test('페인트통: 4px 틈이 있는 사각형 — 안쪽만 칠하고 배경으로 새지 않는다', () => {
  const w = 25, h = 25;
  const fn = squareWithGap(w, 10, 13); // 윗변 x=10..13 (4px) 이 끊김
  const base = makeBase(w, h, fn);
  const paint = empty(w, h);
  assert.equal(floodFillPaint(paint, base, w, h, 12, 12, [47, 111, 208]), true);

  assert.ok(painted(paint, w, 12, 12), '가운데가 안 칠해졌다');
  assert.ok(painted(paint, w, 4, 4), '안쪽 구석이 안 칠해졌다');
  assert.ok(painted(paint, w, 20, 20), '안쪽 반대 구석이 안 칠해졌다');
  assert.ok(!painted(paint, w, 12, 0), '틈 위 바깥으로 샜다');
  assert.ok(!painted(paint, w, 0, 0), '바깥 왼쪽 위로 샜다');
  assert.ok(!painted(paint, w, 24, 24), '바깥 오른쪽 아래로 샜다');
  const { linePainted } = paintStats(paint, w, h, (x, y) => fn(x, y)[0] === 0);
  assert.equal(linePainted, 0, '선이 칠해지면 선이 뭉개진다');
});

test('페인트통: 틈이 있는 동그라미 — 가운데를 칠해도 바깥으로 새지 않는다', () => {
  const w = 33, h = 33;
  // 가운데(16,16) 둘레 반지름 10~13 검은 링, 오른쪽(3시 방향)에 세로 3px 틈
  const fn = (x, y) => {
    const r = Math.hypot(x - 16, y - 16);
    const inGap = x >= 25 && Math.abs(y - 16) <= 1;
    return r >= 10 && r <= 13 && !inGap ? [0, 0, 0] : [255, 255, 255];
  };
  const base = makeBase(w, h, fn);
  const paint = empty(w, h);
  assert.equal(floodFillPaint(paint, base, w, h, 16, 16, [47, 158, 90]), true);

  assert.ok(painted(paint, w, 16, 16), '가운데가 안 칠해졌다');
  assert.ok(painted(paint, w, 16, 11), '안쪽 위가 안 칠해졌다');
  assert.ok(!painted(paint, w, 0, 0), '바깥 왼쪽 위로 샜다');
  assert.ok(!painted(paint, w, 30, 16), '틈 바깥(오른쪽)으로 샜다');
  assert.ok(!painted(paint, w, 32, 32), '바깥 오른쪽 아래로 샜다');
  let linePainted = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fn(x, y)[0] === 0 && painted(paint, w, x, y)) linePainted++;
  assert.equal(linePainted, 0, '검은 링이 칠해졌다');
});

test('페인트통: 틈이 있어도 작은 정상 영역(3×3)은 원래 모양 그대로 칠해진다', () => {
  // 위 BOX(9×9, 안쪽 3×3)가 이미 이 경우 — 틈 보정(gap=2)이 좁은 정상 영역을 막지 않는지 다시 못박는다
  const w = 9, h = 9;
  const base = makeBase(w, h, BOX);
  const paint = empty(w, h);
  assert.equal(floodFillPaint(paint, base, w, h, 4, 4, [226, 59, 46]), true);
  for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) assert.ok(painted(paint, w, x, y), `작은 영역 ${x},${y} 미칠`);
  assert.ok(!painted(paint, w, 0, 0));
});

test('페인트통: gap:0 이면 틈 보정을 끈다(틈이 있으면 예전처럼 배경까지 샌다)', () => {
  const w = 21, h = 21;
  const base = makeBase(w, h, squareWithGap(w, 9, 10));
  const paint = empty(w, h);
  assert.equal(floodFillPaint(paint, base, w, h, 10, 10, [226, 59, 46], { gap: 0 }), true);
  assert.ok(painted(paint, w, 0, 0), 'gap:0 이면 틈으로 배경까지 새야 한다(보정 끔 확인)');
});
