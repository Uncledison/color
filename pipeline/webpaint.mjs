// pipeline/webpaint.mjs
// /p/<id> '화면에서 색칠하기'·'화면에서 풀어보기' 캔버스의 핵심 계산부.
//
// 왜 모듈로 빼 두나
// - 페인트통(영역 채우기)은 "검은 외곽선을 건드리지 않고 안쪽만 칠하는" 것이 전부라
//   픽셀 규칙을 눈으로만 확인하면 조용히 깨진다. 여기서 순수 함수로 두고 node 테스트로
//   선 보호·안티앨리어싱 경계·선을 눌렀을 때의 보정까지 검증한 뒤,
//   page.mjs 가 **이 함수의 소스를 그대로 인라인**해 브라우저에서 돌린다.
//   (테스트한 구현과 배포되는 구현이 같아진다.)
//
// 좌표계: 모든 픽셀 값은 RGBA Uint8ClampedArray. base 는 원본 선화(불변),
//        paint 는 투명한 색칠 레이어(여기에만 쓴다).

/**
 * '#rrggbb' → [r,g,b]. 잘못된 값이면 흰색.
 * @param {string} hex
 * @returns {number[]}
 */
export function hexToRgb(hex) {
  var s = String(hex || '').trim();
  var m = /^#?([0-9a-f]{6})$/i.exec(s);
  if (!m) return [255, 255, 255];
  var v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/**
 * 페인트통 — (sx, sy) 가 속한 '닫힌 흰 영역'만 paint 에 칠한다.
 *
 * 선 보호 방식
 * - 밝기(lum)를 기준으로 한다. lineLum 이상인 픽셀만 '칠할 수 있는 빈 영역'이다.
 *   도안의 검은 선(밝기 낮음)은 절대 지나가지 못하므로 선이 뭉개지거나 채워지지 않는다.
 * - 경계의 안티앨리어싱(회색 테두리)은 edgeLum~lineLum 사이 값으로 남는다. 이걸 그대로 두면
 *   칠한 색 둘레에 흰 테가 남으므로, 영역에 닿은 그 회색 픽셀까지만 한 겹 더 칠한다.
 *   화면 합성은 multiply 라서 회색 픽셀은 '조금 어두운 같은 색'이 되어 선은 살아 있고
 *   흰 테는 사라진다.
 * - 선 위를 눌렀을 때는 가까운 빈 칸 후보들을 살펴 **가장 작은 영역**을 고른다.
 *   (선을 살짝 빗나가 눌렀을 때 넓은 배경이 통째로 칠해지는 사고를 막고,
 *    눈동자·단추 같은 작은 영역도 채워지게 한다.)
 *
 * @param {Uint8ClampedArray} paint  색칠 레이어(여기에 쓴다)
 * @param {Uint8ClampedArray} base   원본 선화 RGBA
 * @param {number} w @param {number} h
 * @param {number} sx @param {number} sy  누른 지점(픽셀)
 * @param {number[]} rgb  칠할 색 [r,g,b]
 * @param {{lineLum?:number,edgeLum?:number,search?:number}} [opts]
 * @returns {boolean} 무언가를 칠했으면 true
 */
export function floodFillPaint(paint, base, w, h, sx, sy, rgb, opts) {
  var o = opts || {};
  var lineLum = o.lineLum == null ? 150 : o.lineLum; // 이 밝기 이상 = 빈 영역
  var edgeLum = o.edgeLum == null ? 60 : o.edgeLum; // 이 밝기 이상이면 경계 회색도 한 겹 칠한다
  var search = o.search == null ? 4 : o.search; // 선을 눌렀을 때 주변 탐색 반경(px)
  var maxCand = o.maxCand == null ? 8 : o.maxCand; // 한 번에 비교할 후보 수
  var n = w * h;
  if (!(w > 0 && h > 0) || !paint || !base) return false;
  if (paint.length < n * 4 || base.length < n * 4) return false;

  var x = sx | 0;
  var y = sy | 0;
  if (x < 0 || y < 0 || x >= w || y >= h) return false;

  // 1) 밝기 맵 — 원본은 건드리지 않는다
  var lum = new Uint8Array(n);
  for (var i = 0, p = 0; i < n; i++, p += 4) {
    lum[i] = (base[p] * 299 + base[p + 1] * 587 + base[p + 2] * 114) / 1000;
  }

  function open(idx) {
    return lum[idx] >= lineLum;
  }

  // 닫힌 영역 하나를 훑어 마스크와 크기를 돌려준다(칠한 곳은 paint 에 아직 쓰지 않는다)
  function regionOf(px, py) {
    var mask = new Uint8Array(n);
    var stack = [py * w + px];
    var count = 0;
    while (stack.length) {
      var cur = stack.pop();
      if (mask[cur] || lum[cur] < lineLum) continue;
      var cy = (cur / w) | 0;
      var cx = cur - cy * w;
      var lx = cx;
      while (lx > 0 && !mask[cy * w + lx - 1] && lum[cy * w + lx - 1] >= lineLum) lx--;
      var rx = cx;
      while (rx < w - 1 && !mask[cy * w + rx + 1] && lum[cy * w + rx + 1] >= lineLum) rx++;
      for (var k = lx; k <= rx; k++) {
        var idx = cy * w + k;
        if (mask[idx]) continue;
        mask[idx] = 1;
        count++;
        if (cy > 0 && !mask[idx - w] && lum[idx - w] >= lineLum) stack.push(idx - w);
        if (cy < h - 1 && !mask[idx + w] && lum[idx + w] >= lineLum) stack.push(idx + w);
      }
    }
    return { mask: mask, count: count };
  }

  // 2) 누른 지점 → 실제로 칠할 영역 고르기
  var best = null;
  var startIdx = y * w + x;
  if (open(startIdx)) {
    best = regionOf(x, y);
  } else {
    var cands = [];
    for (var r = 1; r <= search && cands.length < maxCand; r++) {
      for (var dy = -r; dy <= r && cands.length < maxCand; dy++) {
        for (var dx = -r; dx <= r && cands.length < maxCand; dx++) {
          if (dx !== r && dx !== -r && dy !== r && dy !== -r) continue; // 테두리만
          var nx = x + dx;
          var ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          if (!open(ny * w + nx)) continue;
          cands.push([nx, ny, dx * dx + dy * dy]);
        }
      }
    }
    if (!cands.length) return false; // 주변에 빈 칸이 없으면 아무것도 하지 않는다
    // 가장 작은 영역을 고른다(거리가 같으면 앞 후보)
    var bestCount = Infinity;
    for (var c = 0; c < cands.length; c++) {
      var reg = regionOf(cands[c][0], cands[c][1]);
      if (reg.count > 0 && reg.count < bestCount) {
        bestCount = reg.count;
        best = reg;
      }
    }
  }
  if (!best || !best.count) return false;

  var seen = best.mask;

  // 3) 경계 회색 한 겹 — 흰 테가 남지 않게
  var ring = new Uint8Array(n);
  function ringAt(j) {
    if (seen[j] || ring[j]) return;
    if (lum[j] < edgeLum) return; // 검은 선심은 그대로 보호
    ring[j] = 1;
  }
  for (var q = 0; q < n; q++) {
    if (!seen[q]) continue;
    var qy = (q / w) | 0;
    var qx = q - qy * w;
    if (qx > 0) ringAt(q - 1);
    if (qx < w - 1) ringAt(q + 1);
    if (qy > 0) ringAt(q - w);
    if (qy < h - 1) ringAt(q + w);
  }

  // 4) 쓰기
  for (var t = 0; t < n; t++) {
    if (!seen[t] && !ring[t]) continue;
    var o2 = t * 4;
    paint[o2] = rgb[0];
    paint[o2 + 1] = rgb[1];
    paint[o2 + 2] = rgb[2];
    paint[o2 + 3] = 255;
  }
  return true;
}
