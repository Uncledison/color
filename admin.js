// admin.js — 라이브 화면 위 '즐겨찾기(★) 고정 · 화보 3장 지정 · 뒤로 밀기' 관리자 모드
// 일반 방문자는 이 파일을 내려받지 않는다(?admin, #admin, 또는 푸터 5연타 시 동적 로드).
(function () {
  const api = window.__CU_ADMIN_API;
  if (!api) return;

  const PIN_KEY = 'cu_admin_pin';
  let pin = localStorage.getItem(PIN_KEY) || '';
  let active = false;
  let localOnly = false;
  let previewClean = false;
  let saveTimer = null;
  let saveState = 'idle'; // idle | saving | saved | error
  let heroPickerFor = null; // id of card currently picking hero slot 1/2/3

  const CSS = `
    body.cu-admin{padding-bottom:76px}
    body.cu-admin:not(.cu-preview) .heart-btn,
    body.cu-admin:not(.cu-preview) .card-overlay{display:none!important}
    .cu-adm-badge{
      position:absolute;top:8px;left:8px;z-index:6;
      padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:800;
      background:rgba(28,25,23,.82);color:#fff;backdrop-filter:blur(4px);
      pointer-events:none;letter-spacing:-.2px;box-shadow:0 2px 6px rgba(0,0,0,.22);
    }
    .cu-adm-badge.pin{background:#c8442a;color:#fff}
    .cu-adm-badge.pin.extra{background:#6b5c4d}
    .cu-adm-badge.demote{background:#52525b}
    .cu-adm-tools{
      display:flex;align-items:center;gap:4px;padding:6px 8px;
      background:#f7f3ed;border-top:1px solid #e7dfd3;border-bottom:1px solid #e7dfd3;
      position:relative;z-index:5;flex-wrap:wrap;
    }
    .cu-adm-btn{
      height:30px;padding:0 8px;border-radius:8px;border:1px solid #dfd6c8;
      background:#fff;color:#3d2b1f;font-size:11.5px;font-weight:700;
      display:inline-flex;align-items:center;justify-content:center;gap:3px;
      cursor:pointer;touch-action:manipulation;line-height:1;
    }
    .cu-adm-btn:active{transform:scale(.96)}
    .cu-adm-btn.on{background:#c8442a;border-color:#c8442a;color:#fff}
    .cu-adm-btn.hero-on{background:#d97706;border-color:#d97706;color:#fff}
    .cu-adm-btn.demote-on{background:#52525b;border-color:#52525b;color:#fff}
    .cu-adm-btn.icon{padding:0 7px;min-width:28px}
    .cu-adm-btn.right{margin-left:auto}
    .cu-hero-pop{
      position:absolute;left:8px;right:8px;bottom:42px;z-index:12;
      background:#1c1917;color:#fff;border-radius:10px;padding:6px;
      display:flex;gap:4px;justify-content:space-between;box-shadow:0 8px 24px rgba(0,0,0,.35);
    }
    .cu-hero-pop button{
      flex:1;height:30px;border-radius:7px;border:0;background:rgba(255,255,255,.14);
      color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;
    }
    .cu-hero-pop button.on{background:#d97706}
    .cu-shot-tag{
      position:absolute;top:8px;left:8px;z-index:8;
      padding:4px 9px;border-radius:999px;font-size:11px;font-weight:800;
      background:rgba(28,25,23,.84);color:#fff;cursor:pointer;border:1px solid rgba(255,255,255,.25);
    }
    .cu-shot-tag.pinned{background:#d97706}
    .cu-dock{
      position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:9990;
      width:min(96vw,680px);background:#1c1917;color:#f5efe6;
      border:1px solid rgba(255,255,255,.14);border-radius:16px;
      padding:8px 10px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;
      box-shadow:0 12px 36px rgba(0,0,0,.38);font-size:12.5px;
    }
    .cu-dock-stat{font-weight:700;margin-right:auto;padding:0 4px;white-space:nowrap}
    .cu-dock-stat small{font-weight:500;color:#c9baa8;margin-left:6px}
    .cu-dock button{
      height:32px;padding:0 11px;border-radius:9px;border:1px solid rgba(255,255,255,.18);
      background:rgba(255,255,255,.08);color:#fff;font-size:12px;font-weight:700;cursor:pointer;
    }
    .cu-dock button.primary{background:#c8442a;border-color:#c8442a}
    .cu-dock button.warn{background:#52525b;border-color:#52525b}
    .cu-modal-bg{
      position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.55);
      display:grid;place-items:center;padding:18px;backdrop-filter:blur(4px);
    }
    .cu-modal{
      width:min(94vw,420px);background:#fff;color:#3d2b1f;border-radius:18px;
      padding:22px 20px;box-shadow:0 20px 50px rgba(0,0,0,.35);max-height:82vh;overflow:auto;
    }
    .cu-modal h3{margin:0 0 8px;font-size:18px}
    .cu-modal p{margin:0 0 14px;font-size:13.5px;color:#6b5c4d;line-height:1.55}
    .cu-modal input{
      width:100%;height:44px;padding:0 14px;border-radius:10px;border:1.5px solid #d6cbbd;
      font-size:16px;letter-spacing:3px;text-align:center;margin-bottom:12px;
    }
    .cu-modal-actions{display:flex;gap:8px;justify-content:flex-end}
    .cu-modal-actions button{
      height:38px;padding:0 16px;border-radius:10px;border:1px solid #d6cbbd;
      background:#fff;color:#3d2b1f;font-weight:700;cursor:pointer;
    }
    .cu-modal-actions button.primary{background:#c8442a;border-color:#c8442a;color:#fff}
    .cu-hidden-row{
      display:flex;align-items:center;justify-content:space-between;gap:10px;
      padding:9px 0;border-bottom:1px solid #eee6da;font-size:13.5px;
    }
    .cu-hidden-row button{
      height:30px;padding:0 10px;border-radius:8px;border:1px solid #d6cbbd;
      background:#faf7f3;font-weight:700;cursor:pointer;
    }
  `;

  function injectStyle() {
    if (document.getElementById('cu-admin-style')) return;
    const st = document.createElement('style');
    st.id = 'cu-admin-style';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function cloneLayout() {
    const l = api.getLayout() || {};
    const pins = {};
    for (const [k, v] of Object.entries(l.pins || {})) {
      if (Array.isArray(v)) pins[k] = [...v];
    }
    return {
      heroPins: Array.isArray(l.heroPins) ? [0, 1, 2].map((i) => l.heroPins[i] || '') : ['', '', ''],
      pins,
      demotedIds: Array.isArray(l.demotedIds) ? [...l.demotedIds] : [],
      hiddenIds: Array.isArray(l.hiddenIds) ? [...l.hiddenIds] : [],
    };
  }

  function commitLayout(next, msg) {
    api.setLayout(next);
    api.refresh();
    if (msg) api.toast(msg);
    scheduleSave();
  }

  function scheduleSave() {
    updateDock();
    if (localOnly) return;
    saveState = 'saving';
    updateDock();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveNow(true), 650);
  }

  async function saveNow(silent) {
    if (localOnly) {
      if (!silent) copyLayoutJson();
      return;
    }
    clearTimeout(saveTimer);
    saveState = 'saving';
    updateDock();
    try {
      const res = await fetch('/api/layout', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Pin': pin },
        body: JSON.stringify(api.getLayout()),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        saveState = 'error';
        updateDock();
        if (res.status === 401) {
          localStorage.removeItem(PIN_KEY);
          pin = '';
          api.toast('비밀번호가 만료되었거나 틀렸습니다');
          promptPin();
          return;
        }
        api.toast(j.error || '저장 실패 (' + res.status + ')');
        return;
      }
      if (j.layout) api.setLayout(j.layout);
      saveState = 'saved';
      updateDock();
      if (!silent) api.toast('저장 완료 ✓ (전 세계 즉시 반영)');
    } catch {
      saveState = 'error';
      updateDock();
      if (!silent) api.toast('네트워크 오류 — JSON 복사 백업을 이용해 주세요');
    }
  }

  function togglePin(id) {
    const it = api.getById(id);
    if (!it) return;
    const grp = api.groupOf(it);
    const next = cloneLayout();
    const arr = next.pins[grp] || [];
    const idx = arr.indexOf(id);
    if (idx >= 0) {
      arr.splice(idx, 1);
      next.pins[grp] = arr;
      commitLayout(next, `${grp} 고정 해제`);
    } else {
      arr.push(id);
      next.pins[grp] = arr;
      next.demotedIds = next.demotedIds.filter((x) => x !== id);
      const pos = arr.length;
      const warn = pos > 4 ? ` (첫 줄은 4개까지 노출)` : '';
      commitLayout(next, `${grp} ★${pos} 고정${warn}`);
    }
  }

  function movePin(id, delta) {
    const it = api.getById(id);
    if (!it) return;
    const grp = api.groupOf(it);
    const next = cloneLayout();
    const arr = next.pins[grp] || [];
    const idx = arr.indexOf(id);
    const to = idx + delta;
    if (idx < 0 || to < 0 || to >= arr.length) return;
    [arr[idx], arr[to]] = [arr[to], arr[idx]];
    next.pins[grp] = arr;
    commitLayout(next);
  }

  function toggleDemote(id) {
    const it = api.getById(id);
    if (!it) return;
    const grp = api.groupOf(it);
    const next = cloneLayout();
    const has = next.demotedIds.includes(id);
    if (has) {
      next.demotedIds = next.demotedIds.filter((x) => x !== id);
      commitLayout(next, '뒤로 밀기 해제');
    } else {
      next.demotedIds.push(id);
      if (Array.isArray(next.pins[grp])) next.pins[grp] = next.pins[grp].filter((x) => x !== id);
      commitLayout(next, '맨 뒤로 보냈어요 ↓');
    }
  }

  function hideItem(id) {
    const it = api.getById(id);
    if (!it) return;
    const grp = api.groupOf(it);
    const next = cloneLayout();
    if (!next.hiddenIds.includes(id)) next.hiddenIds.push(id);
    if (Array.isArray(next.pins[grp])) next.pins[grp] = next.pins[grp].filter((x) => x !== id);
    next.demotedIds = next.demotedIds.filter((x) => x !== id);
    next.heroPins = next.heroPins.map((x) => (x === id ? '' : x));
    commitLayout(next, `"${it.title}" 숨김 처리 (하단 '숨김'에서 복구 가능)`);
  }

  function setHeroSlot(slotIdx, id) {
    const next = cloneLayout();
    next.heroPins = [0, 1, 2].map((i) => {
      if (i === slotIdx) return next.heroPins[i] === id ? '' : id;
      return next.heroPins[i] === id ? '' : (next.heroPins[i] || '');
    });
    heroPickerFor = null;
    const activeVal = next.heroPins[slotIdx];
    commitLayout(next, activeVal ? `상단 화보 ${slotIdx + 1}번 고정 ✓` : `상단 화보 ${slotIdx + 1}번 고정 해제`);
  }

  function decorateCards() {
    if (!active) return;
    document.body.classList.add('cu-admin');
    document.body.classList.toggle('cu-preview', previewClean);

    // 1) 상단 화보 3장 표시
    [0, 1, 2].forEach((n) => {
      const box = document.getElementById('seasonShot' + n);
      if (!box) return;
      box.querySelectorAll('.cu-shot-tag').forEach((el) => el.remove());
      if (previewClean) return;
      const layout = api.getLayout();
      const pinnedId = (layout.heroPins || [])[n];
      const tag = document.createElement('button');
      tag.type = 'button';
      tag.className = 'cu-shot-tag' + (pinnedId ? ' pinned' : '');
      tag.textContent = pinnedId ? `화보 ${n + 1} ★ (해제)` : `화보 ${n + 1} (자동)`;
      tag.onclick = (e) => {
        e.stopPropagation();
        if (pinnedId) {
          setHeroSlot(n, pinnedId);
        } else {
          api.toast(`아래 카드의 [화보] 버튼을 눌러 화보 ${n + 1}번에 고정하세요`);
        }
      };
      box.appendChild(tag);
    });

    // 2) 각 도안 카드 위 즐겨찾기 컨트롤
    const layout = api.getLayout();
    const demoted = new Set(layout.demotedIds || []);
    const heroPins = Array.isArray(layout.heroPins) ? layout.heroPins : [];

    document.querySelectorAll('#cardGrid .coloring-card[data-id]').forEach((card) => {
      card.querySelectorAll('.cu-adm-badge, .cu-adm-tools, .cu-hero-pop').forEach((el) => el.remove());
      if (previewClean) return;
      const id = card.getAttribute('data-id');
      const it = api.getById(id);
      if (!it) return;
      const grp = api.groupOf(it);
      const pins = (layout.pins && layout.pins[grp]) || [];
      const pinIdx = pins.indexOf(id);
      const isDem = demoted.has(id);
      const heroSlot = heroPins.indexOf(id);

      if (pinIdx >= 0 || isDem || heroSlot >= 0) {
        const badge = document.createElement('span');
        badge.className =
          'cu-adm-badge ' +
          (pinIdx >= 0 ? (pinIdx < 4 ? 'pin' : 'pin extra') : isDem ? 'demote' : '');
        const parts = [];
        if (pinIdx >= 0) parts.push(`★${pinIdx + 1}`);
        if (heroSlot >= 0) parts.push(`화보${heroSlot + 1}`);
        if (isDem) parts.push('↓뒤로');
        badge.textContent = parts.join(' · ');
        card.appendChild(badge);
      }

      const bar = document.createElement('div');
      bar.className = 'cu-adm-tools';
      bar.onclick = (e) => e.stopPropagation();

      const mkBtn = (label, cls, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cu-adm-btn ' + (cls || '');
        b.textContent = label;
        b.onclick = (e) => {
          e.stopPropagation();
          fn();
        };
        return b;
      };

      bar.appendChild(mkBtn(pinIdx >= 0 ? `★${pinIdx + 1}` : '☆ 고정', pinIdx >= 0 ? 'on' : '', () => togglePin(id)));
      if (pinIdx >= 0) {
        if (pinIdx > 0) bar.appendChild(mkBtn('◀', 'icon', () => movePin(id, -1)));
        if (pinIdx < pins.length - 1) bar.appendChild(mkBtn('▶', 'icon', () => movePin(id, 1)));
      }
      bar.appendChild(
        mkBtn(heroSlot >= 0 ? `화보${heroSlot + 1}` : '화보', heroSlot >= 0 ? 'hero-on' : '', () => {
          heroPickerFor = heroPickerFor === id ? null : id;
          decorateCards();
        })
      );
      bar.appendChild(mkBtn('↓', 'icon' + (isDem ? ' demote-on' : ''), () => toggleDemote(id)));
      bar.appendChild(mkBtn('숨김', 'right', () => hideItem(id)));

      const foot = card.querySelector('.card-foot');
      card.insertBefore(bar, foot || null);

      if (heroPickerFor === id) {
        const pop = document.createElement('div');
        pop.className = 'cu-hero-pop';
        pop.onclick = (e) => e.stopPropagation();
        [0, 1, 2].forEach((s) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = heroSlot === s ? 'on' : '';
          b.textContent = heroSlot === s ? `화보${s + 1} 해제` : `화보 ${s + 1}`;
          b.onclick = (e) => {
            e.stopPropagation();
            setHeroSlot(s, id);
          };
          pop.appendChild(b);
        });
        card.appendChild(pop);
      }
    });

    updateDock();
  }

  function updateDock() {
    let dock = document.getElementById('cu-admin-dock');
    if (!active) {
      if (dock) dock.remove();
      return;
    }
    if (!dock) {
      dock = document.createElement('div');
      dock.id = 'cu-admin-dock';
      dock.className = 'cu-dock';
      document.body.appendChild(dock);
    }
    const lay = api.getLayout();
    const totalPins = Object.values(lay.pins || {}).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
    const hiddenCount = (lay.hiddenIds || []).length;
    const statusText = localOnly
      ? '로컬 미리보기'
      : saveState === 'saving'
      ? '저장 중…'
      : saveState === 'saved'
      ? '저장됨 ✓'
      : saveState === 'error'
      ? '저장 오류'
      : '즉시 저장 준비';

    dock.innerHTML = '';
    const stat = document.createElement('div');
    stat.className = 'cu-dock-stat';
    stat.innerHTML = `★ 고정 ${totalPins}개 <small>${statusText}</small>`;
    dock.appendChild(stat);

    const addDockBtn = (txt, cls, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      if (cls) b.className = cls;
      b.textContent = txt;
      b.onclick = fn;
      dock.appendChild(b);
    };

    if (hiddenCount > 0) {
      addDockBtn(`숨김 ${hiddenCount}`, 'warn', openHiddenModal);
    }
    addDockBtn(previewClean ? '버튼 보이기' : '미리보기', '', () => {
      previewClean = !previewClean;
      decorateCards();
    });
    if (localOnly) {
      addDockBtn('JSON 복사', 'primary', copyLayoutJson);
    } else {
      addDockBtn('지금 저장', 'primary', () => saveNow(false));
      addDockBtn('JSON', '', copyLayoutJson);
    }
    addDockBtn('종료', '', () => {
      active = false;
      previewClean = false;
      localStorage.removeItem(PIN_KEY);
      document.body.classList.remove('cu-admin', 'cu-preview');
      document.querySelectorAll('.cu-adm-badge,.cu-adm-tools,.cu-hero-pop,.cu-shot-tag').forEach((e) => e.remove());
      updateDock();
      api.toast('관리자 모드를 종료했어요');
    });
  }

  function copyLayoutJson() {
    const json = JSON.stringify(api.getLayout(), null, 2);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(json).then(
        () => api.toast('layout.json 복사 완료! (data/layout.json 에 붙여넣기 가능)'),
        () => window.prompt('아래 JSON을 복사하세요:', json)
      );
    } else {
      window.prompt('아래 JSON을 복사하세요:', json);
    }
  }

  function openHiddenModal() {
    const lay = api.getLayout();
    const list = lay.hiddenIds || [];
    const bg = document.createElement('div');
    bg.className = 'cu-modal-bg';
    const box = document.createElement('div');
    box.className = 'cu-modal';
    box.innerHTML = `<h3>숨긴 도안 (${list.length}개)</h3><p>복구하면 다시 목록에 나타납니다.</p>`;
    list.forEach((id) => {
      const it = api.getRawItems().find((x) => x.id === id);
      const row = document.createElement('div');
      row.className = 'cu-hidden-row';
      const label = document.createElement('span');
      label.textContent = it ? `${it.title} (${id})` : id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '복구';
      btn.onclick = () => {
        const next = cloneLayout();
        next.hiddenIds = next.hiddenIds.filter((x) => x !== id);
        commitLayout(next, '복구되었습니다');
        bg.remove();
        if (next.hiddenIds.length) openHiddenModal();
      };
      row.appendChild(label);
      row.appendChild(btn);
      box.appendChild(row);
    });
    const acts = document.createElement('div');
    acts.className = 'cu-modal-actions';
    acts.style.marginTop = '14px';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'primary';
    close.textContent = '닫기';
    close.onclick = () => bg.remove();
    acts.appendChild(close);
    box.appendChild(acts);
    bg.onclick = (e) => { if (e.target === bg) bg.remove(); };
    bg.appendChild(box);
    document.body.appendChild(bg);
  }

  async function verifyPin(candidate) {
    try {
      const res = await fetch('/api/layout?verify=1', {
        headers: { 'X-Admin-Pin': candidate },
        cache: 'no-store',
      });
      if (res.status === 404) {
        localOnly = true;
        return { ok: true, local: true };
      }
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.ok) {
        localOnly = !j.kvReady;
        return { ok: true, local: localOnly };
      }
      return { ok: false, error: j.error || '비밀번호(PIN)가 맞지 않습니다.' };
    } catch {
      localOnly = true;
      return { ok: true, local: true };
    }
  }

  function promptPin() {
    if (document.getElementById('cu-pin-modal')) return;
    const bg = document.createElement('div');
    bg.id = 'cu-pin-modal';
    bg.className = 'cu-modal-bg';
    const box = document.createElement('div');
    box.className = 'cu-modal';
    box.innerHTML =
      '<h3>관리자 즐겨찾기 모드</h3>' +
      '<p>Cloudflare 환경변수(ADMIN_PIN)에 설정한 비밀번호를 입력하세요. (한 번 입력하면 이 기기에 기억됩니다)</p>' +
      '<input type="password" inputmode="numeric" autocomplete="current-password" placeholder="PIN 입력" id="cuPinInput">' +
      '<div class="cu-modal-actions"><button type="button" id="cuPinCancel">취소</button><button type="button" class="primary" id="cuPinOk">열기</button></div>';
    bg.appendChild(box);
    document.body.appendChild(bg);

    const inp = document.getElementById('cuPinInput');
    const okBtn = document.getElementById('cuPinOk');
    document.getElementById('cuPinCancel').onclick = () => bg.remove();
    bg.onclick = (e) => { if (e.target === bg) bg.remove(); };

    const submit = async () => {
      const val = inp.value.trim();
      if (!val) return;
      okBtn.disabled = true;
      okBtn.textContent = '확인 중…';
      const r = await verifyPin(val);
      okBtn.disabled = false;
      okBtn.textContent = '열기';
      if (!r.ok) {
        api.toast(r.error);
        inp.value = '';
        inp.focus();
        return;
      }
      pin = val;
      localStorage.setItem(PIN_KEY, pin);
      bg.remove();
      activate(r.local);
    };
    okBtn.onclick = submit;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    setTimeout(() => inp.focus(), 40);
  }

  function activate(isLocal) {
    active = true;
    localOnly = !!isLocal;
    injectStyle();
    decorateCards();
    api.toast(
      localOnly
        ? '로컬 미리보기 모드 켜짐 (저장 시 JSON 복사 사용)'
        : '즐겨찾기 관리자 모드 켜짐 ★'
    );
  }

  async function open(promptIfMissing) {
    injectStyle();
    if (pin) {
      const r = await verifyPin(pin);
      if (r.ok) {
        activate(r.local);
        return;
      }
      localStorage.removeItem(PIN_KEY);
      pin = '';
    }
    if (promptIfMissing) promptPin();
  }

  window.__CU_ADMIN_RENDER = decorateCards;
  window.__CU_ADMIN_OPEN = open;
  open(!!window.__CU_ADMIN_PROMPT);
})();
