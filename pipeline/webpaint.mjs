// pipeline/webpaint.mjs
// /p/<id> '화면에서 색칠하기'·'화면에서 풀어보기' 캔버스의 핵심 계산부.
//
// 왜 모듈로 빼 두나
// - 페인트통(영역 채우기)은 "검은 외곽선을 건드리지 않고 안쪽만 칠하는" 것이 전부라
//   픽셀 규칙을 눈으로만 확인하면 조용히 깨진다. 여기서 순수 함수로 두고 node 테스트로
//   선 보호·안티앨리어싱 경계·선을 눌렀을 때의 보정·끊긴 선 틈 보정까지 검증한 뒤,
//   paint-ui.mjs 가 **이 함수의 소스를 그대로 인라인**해 브라우저에서 돌린다.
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
 * 끊긴 선(틈) 보정 — 옵션 gap(기본 2px)
 * - 색칠 도안 외곽선이 1~4px 정도 끊겨 있으면 평범한 flood fill 은 그 틈으로 배경까지
 *   통째로 새어 나간다. 그래서 flood fill 에는 선 마스크를 gap 반경으로 **morphological
 *   closing**(dilation → erosion)한 '장벽 마스크'를 쓴다. 선 굵기는 그대로 두고
 *   2×gap px 이하의 틈만 메운다(gap=2 → 최대 4px 틈).
 * - 장벽 마스크는 작은 정상 영역까지 메울 수 있으므로(반경보다 좁은 칸),
 *   원래 선 마스크로 훑은 영역(R)과 닫힌 장벽 안쪽 영역(C)을 비교한다.
 *     · R 이 장벽 밖(가장자리)으로 샜거나 C 보다 확실히 크면 → 틈으로 샌 것 → C 를 칠한다.
 *     · 아니면 R 그대로 → 작은 정상 영역도 원래 모양대로 칠해진다.
 *   누른 지점이 장벽에 가려졌으면 한 단계 작은 반경(2→1→원래 선)으로 물러난다.
 * - 계산량이 큰 closing 은 base 배열에 캐시를 붙여(같은 선화면 한 번만) 재사용한다.
 *
 * @param {Uint8ClampedArray} paint  색칠 레이어(여기에 쓴다)
 * @param {Uint8ClampedArray} base   원본 선화 RGBA
 * @param {number} w @param {number} h
 * @param {number} sx @param {number} sy  누른 지점(픽셀)
 * @param {number[]} rgb  칠할 색 [r,g,b]
 * @param {{lineLum?:number,edgeLum?:number,search?:number,maxCand?:number,gap?:number}} [opts]
 * @returns {boolean} 무언가를 칠했으면 true
 */
export function floodFillPaint(paint, base, w, h, sx, sy, rgb, opts) {
  var o = opts || {};
  var lineLum = o.lineLum == null ? 150 : o.lineLum; // 이 밝기 이상 = 빈 영역
  var edgeLum = o.edgeLum == null ? 60 : o.edgeLum; // 이 밝기 이상이면 경계 회색도 한 겹 칠한다
  var search = o.search == null ? 4 : o.search; // 선을 눌렀을 때 주변 탐색 반경(px)
  var maxCand = o.maxCand == null ? 8 : o.maxCand; // 한 번에 비교할 후보 수
  var gap = o.gap == null ? 2 : Math.max(0, o.gap | 0); // 끊긴 선 틈 보정 반경(px) — 0이면 끔
  var n = w * h;
  if (!(w > 0 && h > 0) || !paint || !base) return false;
  if (paint.length < n * 4 || base.length < n * 4) return false;

  var x = sx | 0;
  var y = sy | 0;
  if (x < 0 || y < 0 || x >= w || y >= h) return false;

  // 1) 밝기 맵 + 선 마스크(원본은 건드리지 않는다)
  var lum = new Uint8Array(n);
  var line = new Uint8Array(n); // 1 = 선(장벽)
  for (var i = 0, p = 0; i < n; i++, p += 4) {
    var L = (base[p] * 299 + base[p + 1] * 587 + base[p + 2] * 114) / 1000;
    lum[i] = L;
    if (L < lineLum) line[i] = 1;
  }

  // 2) 장벽 마스크 — 선 마스크의 morphological closing (O(n) 슬라이딩 합)
  //    base 는 선화라 색칠하는 동안 바뀌지 않는다 → 닫힌 마스크를 base 에 붙여 캐시한다.
  var CACHE_KEY = '__wpBarrierCache';
  var cache = base[CACHE_KEY];
  if (!cache || cache.w !== w || cache.h !== h || cache.lineLum !== lineLum || cache.gap !== gap) {
    cache = { w: w, h: h, lineLum: lineLum, gap: gap, masks: {} };
    try { base[CACHE_KEY] = cache; } catch (err) { /* 배열이 얼어 있어도 계산은 그대로 */ }
  }
  function morphOnce(src, r, dil) {
    var tmp = new Uint8Array(n), out = new Uint8Array(n);
    var pref = new Int32Array(Math.max(w, h) + 1);
    var xx, yy, row, l, rr, cnt, len;
    for (yy = 0; yy < h; yy++) {
      row = yy * w;
      pref[0] = 0;
      for (xx = 0; xx < w; xx++) pref[xx + 1] = pref[xx] + src[row + xx];
      for (xx = 0; xx < w; xx++) {
        l = xx - r < 0 ? 0 : xx - r;
        rr = xx + r >= w ? w - 1 : xx + r;
        cnt = pref[rr + 1] - pref[l];
        len = rr - l + 1;
        tmp[row + xx] = dil ? (cnt > 0 ? 1 : 0) : (cnt === len ? 1 : 0);
      }
    }
    for (xx = 0; xx < w; xx++) {
      pref[0] = 0;
      for (yy = 0; yy < h; yy++) pref[yy + 1] = pref[yy] + tmp[yy * w + xx];
      for (yy = 0; yy < h; yy++) {
        l = yy - r < 0 ? 0 : yy - r;
        rr = yy + r >= h ? h - 1 : yy + r;
        cnt = pref[rr + 1] - pref[l];
        len = rr - l + 1;
        out[yy * w + xx] = dil ? (cnt > 0 ? 1 : 0) : (cnt === len ? 1 : 0);
      }
    }
    return out;
  }
  function closeMask(r) {
    if (r <= 0) return line;
    if (cache.masks[r]) return cache.masks[r];
    var closed = morphOnce(morphOnce(line, r, true), r, false);
    cache.masks[r] = closed;
    return closed;
  }
  var mask2 = gap >= 2 ? closeMask(2) : null;
  var mask1 = gap >= 1 ? closeMask(1) : null;

  // block(1=막힘) 위에서 (px, py) 가 속한 영역 하나를 훑어 마스크·크기·가장자리 접촉 여부를 돌려준다
  function regionOn(block, px, py) {
    var mask = new Uint8Array(n);
    var stack = [py * w + px];
    var count = 0;
    var border = false;
    while (stack.length) {
      var cur = stack.pop();
      if (mask[cur] || block[cur]) continue;
      var cy = (cur / w) | 0;
      var cx = cur - cy * w;
      var lx = cx;
      while (lx > 0 && !mask[cy * w + lx - 1] && !block[cy * w + lx - 1]) lx--;
      var rx = cx;
      while (rx < w - 1 && !mask[cy * w + rx + 1] && !block[cy * w + rx + 1]) rx++;
      for (var k = lx; k <= rx; k++) {
        var idx = cy * w + k;
        if (mask[idx] || block[idx]) continue;
        mask[idx] = 1;
        count++;
        if (cy === 0 || cy === h - 1 || k === 0 || k === w - 1) border = true;
        if (cy > 0 && !mask[idx - w] && !block[idx - w]) stack.push(idx - w);
        if (cy < h - 1 && !mask[idx + w] && !block[idx + w]) stack.push(idx + w);
      }
    }
    return { mask: mask, count: count, border: border };
  }

  // 빈 칸(px, py)이 속한 '칠할 영역' 고르기 — 틈으로 샌 영역은 닫힌 장벽 안쪽으로 자른다
  function regionAt(px, py) {
    if (line[py * w + px]) return null;
    var R = regionOn(line, px, py);
    if (!R.count) return null;
    var blk = null;
    if (gap >= 2 && mask2 && !mask2[py * w + px]) blk = mask2;
    else if (gap >= 1 && mask1 && !mask1[py * w + px]) blk = mask1;
    if (!blk) return R;
    var C = regionOn(blk, px, py);
    if (!C.count) return R;
    /* 원래 영역이 장벽 밖(가장자리)까지 샜거나 C 보다 눈에 띄게 크면 틈으로 샌 것 → C. */
    var leaked = (R.border && !C.border) || R.count > C.count * 1.25 + 12;
    return leaked ? C : R;
  }

  // 3) 누른 지점 → 실제로 칠할 영역 고르기
  var best = null;
  var startIdx = y * w + x;
  if (!line[startIdx]) {
    best = regionAt(x, y);
  } else {
    var cands = [];
    for (var r = 1; r <= search && cands.length < maxCand; r++) {
      for (var dy = -r; dy <= r && cands.length < maxCand; dy++) {
        for (var dx = -r; dx <= r && cands.length < maxCand; dx++) {
          if (dx !== r && dx !== -r && dy !== r && dy !== -r) continue; // 테두리만
          var nx = x + dx;
          var ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          if (line[ny * w + nx]) continue;
          cands.push([nx, ny, dx * dx + dy * dy]);
        }
      }
    }
    if (!cands.length) return false; // 주변에 빈 칸이 없으면 아무것도 하지 않는다
    // 가장 작은 영역을 고른다(거리가 같으면 앞 후보)
    var bestCount = Infinity;
    for (var c = 0; c < cands.length; c++) {
      var reg = regionAt(cands[c][0], cands[c][1]);
      if (reg && reg.count > 0 && reg.count < bestCount) {
        bestCount = reg.count;
        best = reg;
      }
    }
  }
  if (!best || !best.count) return false;

  var seen = best.mask;

  // 4) 경계 회색 한 겹 — 흰 테가 남지 않게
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

  // 5) 쓰기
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
