// Errand. Copyright (c) 2026 Serhat Topcu (aientegre). Open source under the GNU AGPL v3: see LICENSE.
// Translate buttons on every page (Settings → Page translation): over a picture, a canvas or an embedded PDF, a "Translate"
// button in its top-right corner; after selecting text, two small buttons next to it (Translate, and Fix: the same text
// corrected in its own language); in the field being written in, an icon with the same two. The right-click menu has both
// too. Nothing happens until one is clicked.
// The background takes a screenshot of just that area (so any image works, whatever site it comes from) and the bridge
// has Claude read and translate it, with where each piece of text is; each translation is then drawn over its original on
// the picture (like Google Lens), in the picture's own colours. The page itself is not changed. A bridge older than 1.13.6
// gives no positions: then the lines are shown in a card over the picture.
(() => {
  if (window.__errandTrUi) return;
  // An XML document (a sitemap, a feed): elements made there have no style. Chrome's XML viewer gives such a page an HTML
  // root, so ask about what matters: whether a new element is an HTML one.
  if (!(document.createElement('div') instanceof HTMLElement)) return;
  window.__errandTrUi = true;
  let cfg = null; // { enabled, strings }
  const ready = chrome.runtime.sendMessage({ type: 'tr_ui_init' }).then((r) => { cfg = r; }).catch(() => {});
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === 'tr_ui_config') { cfg = m.cfg; if (!cfg.enabled) hideAll(); }
    if (m?.type === 'tr_menu') ready.then(() => menuAction(m.op)); // the right-click menu: works with the buttons switched off too
  });

  const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 5h9M8.5 3v2M6 5c.8 3.2 3 5.8 6 7.2M11 5c-.8 3.6-3.4 6.6-7 8"/><path d="M12.5 21l4-10 4 10M14 17.5h5"/></svg>';
  const FIX_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4.2-1L18.6 8.6a2.2 2.2 0 0 0-3.2-3.2L5 15.8z"/><path d="M13.6 7.2l3.2 3.2"/></svg>';
  const host = document.createElement('div');
  host.id = 'errand-tr-ui';
  host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    :host{--bg:#fff;--fg:#1f1e1d;--mut:#6b6a66;--bd:rgba(0,0,0,.12);--acc:#d97757}
    @media (prefers-color-scheme:dark){:host{--bg:#30302e;--fg:#ecebe6;--mut:#a3a29c;--bd:rgba(255,255,255,.14)}}
    *{box-sizing:border-box;font:13px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
    [hidden]{display:none!important}
    .pill{position:fixed;display:flex;align-items:center;gap:6px;padding:5px 10px 5px 8px;border-radius:999px;border:1px solid var(--bd);
      background:var(--bg);color:var(--fg);box-shadow:0 4px 14px rgba(0,0,0,.18);cursor:pointer;white-space:nowrap}
    .pill:hover{color:var(--acc)} .pill.icon{padding:6px;border-radius:50%} .pill.busy{cursor:default;color:var(--mut)}
    .pill svg{flex:none}
    .selbar{position:fixed;display:flex;gap:1px;padding:3px;border-radius:999px;border:1px solid var(--bd);background:var(--bg);box-shadow:0 4px 14px rgba(0,0,0,.18)}
    .selbar button{display:grid;place-items:center;border:0;background:none;color:var(--fg);padding:4px;border-radius:50%;cursor:pointer}
    .selbar button:hover{color:var(--acc);background:rgba(127,127,127,.15)}
    .card{position:fixed;display:flex;flex-direction:column;border-radius:12px;border:1px solid var(--bd);background:var(--bg);color:var(--fg);
      box-shadow:0 10px 30px rgba(0,0,0,.25);overflow:hidden}
    .card.over{background:rgba(24,24,22,.92);color:#f5f4ef;--mut:#bdbbb4;--bd:rgba(255,255,255,.14)}
    .head{display:flex;align-items:center;gap:8px;padding:7px 8px 7px 12px;border-bottom:1px solid var(--bd);flex:none}
    .head b{color:var(--acc);font-weight:600} .head span{color:var(--mut);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .head button{border:0;background:none;color:inherit;cursor:pointer;padding:3px 7px;border-radius:7px}
    .head button:hover{background:rgba(127,127,127,.2)}
    .body{padding:10px 12px;overflow:auto;flex:1;min-height:0} .body p{margin:0 0 6px} .body p:last-child{margin:0}
    .body .none{color:var(--mut)}
    .cico{position:fixed;width:26px;height:26px;padding:0;display:grid;place-items:center;border-radius:50%;border:1px solid rgba(255,255,255,.55);
      background:var(--acc);color:#fff;box-shadow:0 2px 8px rgba(0,0,0,.25);cursor:pointer}
    .cico:hover,.cico.on{background:#c4633f}
    .cbar{position:fixed;display:flex;align-items:center;gap:6px;padding:6px;border-radius:12px;border:1px solid var(--bd);background:var(--bg);
      color:var(--fg);box-shadow:0 8px 24px rgba(0,0,0,.22)}
    .cbar select{border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--fg);padding:4px 6px;max-width:170px}
    .cbar .go{border:0;border-radius:8px;background:var(--acc);color:#fff;padding:5px 11px;cursor:pointer;white-space:nowrap}
    .cbar .go:disabled{opacity:.6;cursor:default}
    .cbar .sep{width:1px;align-self:stretch;background:var(--bd);margin:0 2px}
    .cbar .go.alt{background:none;color:var(--fg);border:1px solid var(--bd)} .cbar .go.alt:hover{color:var(--acc)}
    .cbar .undo{border:0;background:none;color:var(--mut);padding:5px 6px;cursor:pointer;white-space:nowrap}
    .cbar .undo:hover{color:var(--fg)} .cbar .msg{color:var(--mut);padding:0 4px;white-space:nowrap}
    .lens{position:fixed;pointer-events:none}
    .lens .blk{position:absolute;display:flex;align-items:center;overflow:hidden;pointer-events:auto;border-radius:3px;
      background:linear-gradient(to right,var(--bl),var(--br));box-shadow:0 0 3px 1px var(--bgc);transition:opacity .12s;cursor:default}
    .lens .blk::before{content:"";position:absolute;inset:0;background:linear-gradient(to right,var(--tl),var(--tr));
      -webkit-mask-image:linear-gradient(#000,transparent);mask-image:linear-gradient(#000,transparent)}
    .lens .blk>div{position:relative;width:100%;overflow-wrap:normal;word-break:normal;hyphens:auto}
    .lens .blk:hover,.lens.orig .blk{opacity:0}
    .lbar{position:absolute;right:6px;top:6px;display:flex;align-items:center;gap:2px;padding:2px 3px 2px 9px;border-radius:999px;pointer-events:auto;
      background:rgba(24,24,22,.82);color:#f5f4ef;box-shadow:0 2px 10px rgba(0,0,0,.3);backdrop-filter:blur(6px);opacity:.92}
    .lbar:hover{opacity:1}
    .lbar *{font-size:12px;line-height:1.3} .lbar b{color:var(--acc);font-weight:600;margin-right:3px}
    .lbar button{border:0;background:none;color:inherit;cursor:pointer;padding:3px 8px;border-radius:999px;white-space:nowrap}
    .lbar button:hover{background:rgba(255,255,255,.16)}
  </style>
  <button class="pill img" hidden>${ICON}<span></span></button>
  <div class="selbar" hidden><button class="st">${ICON}</button><button class="sf">${FIX_ICON}</button></div>
  <button class="cico" hidden>${ICON}</button>
  <div class="cbar" hidden><button class="go alt fix"></button><span class="sep"></span><select></select><button class="go tr"></button><button class="undo" hidden></button><span class="msg" hidden></span></div>`;
  const imgPill = root.querySelector('.img');
  const selPill = root.querySelector('.selbar');
  const attach = () => { if (!host.isConnected) document.documentElement.appendChild(host); };
  const EN = { translate: 'Translate', translating: 'Translating…', failed: 'Translation failed', noText: 'No text found here.', copy: 'Copy',
    copied: 'Copied', to: 'Translation', composeTo: 'Translate what you write into', undo: 'Undo', composeTitle: 'Translate or fix what you wrote',
    fix: 'Fix', fixing: 'Fixing…', fixed: 'Corrected', fixTitle: 'Fix spelling and wording', fixNone: 'Nothing to fix',
    showOriginal: 'Show original', showTranslated: 'Show translation' };
  // The focused element, also inside the page's own web components: open shadow roots and closed ones (a site's search box
  // is often in one; chrome.dom lets an extension's script look inside).
  const shadowOf = (el) => { try { return (el && el !== host && chrome.dom?.openOrClosedShadowRoot(el)) || el?.shadowRoot || null; } catch { return el?.shadowRoot || null; } };
  const inward = (el) => { for (let r = shadowOf(el); r?.activeElement; r = shadowOf(el)) el = r.activeElement; return el; };
  const deepActive = () => inward(document.activeElement);
  const targetOf = (e) => inward(e.composedPath()[0]); // an event's real target
  const str = (k) => { const v = cfg?.strings?.[k]; return v && v !== `tr${k[0].toUpperCase()}${k.slice(1)}` && !/^[a-z]+[A-Z]\w*$/.test(v) ? v : EN[k] || ''; };

  // ---------------------------------------------------------------- what counts as a picture or a document
  const MIN_W = 120;
  const MIN_H = 60;
  const VISUAL = 'img,canvas,embed[type="application/pdf"],object[type="application/pdf"],iframe[src*=".pdf"],embed[src*=".pdf"]';
  function visualAt(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      if (el === host) return null;
      if (el.matches?.('input,textarea,select,button,[contenteditable=""],[contenteditable="true"],[role=textbox],[role=button]')) return null; // a control on top, not a picture
      if (!el.matches?.(VISUAL)) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= MIN_W && r.height >= MIN_H) return el;
    }
    return null;
  }

  // ---------------------------------------------------------------- the button over a picture
  let over = null; // the picture the button belongs to
  let hideTimer = null;
  let moveFrame = 0;
  function placeImgPill() {
    const r = over.getBoundingClientRect();
    imgPill.style.left = '0px';
    imgPill.hidden = false;
    const w = imgPill.offsetWidth;
    imgPill.style.left = `${Math.max(4, Math.min(innerWidth - w - 4, r.right - w - 8))}px`;
    imgPill.style.top = `${Math.max(4, Math.min(innerHeight - 40, r.top + 8))}px`;
  }
  document.addEventListener('mousemove', (e) => {
    if (!cfg?.enabled || moveFrame) return;
    moveFrame = requestAnimationFrame(() => {
      moveFrame = 0;
      if (imgPill.classList.contains('busy')) return;
      const path = e.composedPath();
      if (path.includes(host)) { clearTimeout(hideTimer); return; }
      let el = visualAt(e.clientX, e.clientY);
      if (el && cards.some((c) => c.lens && c.el === el)) el = null; // already translated in place: its own bar is there
      if (el) {
        clearTimeout(hideTimer);
        if (el !== over || imgPill.hidden) {
          over = el;
          attach();
          imgPill.querySelector('span').textContent = str('translate');
          placeImgPill();
        }
      } else if (!imgPill.hidden) {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => { imgPill.hidden = true; over = null; }, 500);
      }
    });
  }, { passive: true });
  addEventListener('scroll', () => { if (over && !imgPill.hidden) placeImgPill(); }, { passive: true, capture: true });

  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  imgPill.addEventListener('click', async () => {
    const el = over;
    if (!el || imgPill.classList.contains('busy')) return;
    // Our own buttons and cards must not end up in the screenshot.
    host.style.visibility = 'hidden';
    await frame();
    // Only the part on the screen is captured; the boxes are relative to it, so remember it as a part of the picture
    // (fractions of its rect): the drawing then follows the picture when the page scrolls or the window is resized.
    const r = el.getBoundingClientRect();
    const rect = { x: Math.max(0, r.left), y: Math.max(0, r.top), w: Math.min(innerWidth, r.right) - Math.max(0, r.left), h: Math.min(innerHeight, r.bottom) - Math.max(0, r.top), vw: innerWidth };
    if (rect.w < 20 || rect.h < 20 || r.width < 1 || r.height < 1) { host.style.visibility = ''; return; }
    const part = { fx: (rect.x - r.left) / r.width, fy: (rect.y - r.top) / r.height, fw: rect.w / r.width, fh: rect.h / r.height };
    const src = srcOf(el);
    let cap = null;
    try { cap = await chrome.runtime.sendMessage({ type: 'tr_capture', rect, dpr: devicePixelRatio }); } catch {}
    host.style.visibility = '';
    if (!cap?.ok) return showCard(el, null, str('failed'));
    imgPill.classList.add('busy');
    imgPill.querySelector('span').textContent = str('translating');
    let res = null;
    try { res = await chrome.runtime.sendMessage({ type: 'tr_image', image: cap.image }); } catch {}
    imgPill.classList.remove('busy');
    imgPill.querySelector('span').textContent = str('translate');
    imgPill.hidden = true;
    if (!res?.ok) return showCard(el, null, str('failed'));
    if (res.lines.length && Array.isArray(res.boxes) && res.boxes.some(okBox)) {
      if (!el.isConnected || srcOf(el) !== src) return; // the picture went or changed while it was being read
      try { return await showLens(el, part, cap.image, res.lines, res.boxes, src); } catch {} // can't draw it: the card below
    }
    showCard(el, res.lines, res.lines.length ? '' : str('noText'));
  });

  // ---------------------------------------------------------------- the button next to selected text
  let selRange = null;
  function selectionNow() {
    const s = getSelection();
    if (!s || s.isCollapsed || !s.rangeCount) return null;
    const text = s.toString().trim();
    if (text.length < 2 || text.length > 4000) return null;
    const a = s.anchorNode?.nodeType === 1 ? s.anchorNode : s.anchorNode?.parentElement;
    if (a?.closest?.('input,textarea,[contenteditable=""],[contenteditable="true"]')) return null; // typing, not reading
    return { text, range: s.getRangeAt(0).cloneRange() };
  }
  document.addEventListener('mouseup', (e) => {
    if (!cfg?.enabled || e.composedPath().includes(host)) return;
    setTimeout(() => {
      const s = selectionNow();
      if (!s) { selPill.hidden = true; selRange = null; return; }
      selRange = s;
      attach();
      const r = s.range.getBoundingClientRect();
      selPill.hidden = false;
      selPill.querySelector('.st').title = str('translate');
      selPill.querySelector('.sf').title = str('fixTitle');
      selPill.style.left = `${Math.max(4, Math.min(innerWidth - 66, r.right + 4))}px`;
      selPill.style.top = `${Math.max(4, Math.min(innerHeight - 36, r.bottom + 6))}px`;
    }, 10);
  });
  document.addEventListener('selectionchange', () => { if (!selPill.hidden && !getSelection()?.toString().trim()) selPill.hidden = true; });
  selPill.addEventListener('mousedown', (e) => e.preventDefault()); // keep the selection
  // Text that is read, not written: the result goes into a card next to it (the page is not changed).
  async function selectionRun(op, s) {
    const fix = op === 'fix';
    const card = showCard(null, null, str(fix ? 'fixing' : 'translating'), s.range.getBoundingClientRect(), fix ? str('fixed') : '');
    let res = null;
    try { res = await chrome.runtime.sendMessage({ type: fix ? 'tr_fix' : 'tr_text', text: s.text }); } catch {}
    fillCard(card, res?.ok ? String(res.text || '').split('\n') : null, res?.ok ? '' : str('failed'));
  }
  for (const [cls, op] of [['.st', 'translate'], ['.sf', 'fix']]) {
    selPill.querySelector(cls).addEventListener('click', () => {
      const s = selRange;
      if (!s) return;
      selPill.hidden = true;
      selectionRun(op, s);
    });
  }
  // From the right-click menu: the field being written in (its selected part, or all of it), else the selected text.
  function menuAction(op) {
    const f = editableFrom(deepActive(), true);
    const sel = getSelection();
    if (f && (isText(f) || !sel || sel.isCollapsed || (f.contains(sel.anchorNode) && f.contains(sel.focusNode)))) {
      field = f;
      attach();
      openBar(true);
      return composeRun(op);
    }
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const text = sel.toString().trim().slice(0, 4000);
    if (text.length < 2) return;
    attach();
    selPill.hidden = true;
    selectionRun(op, { text, range: sel.getRangeAt(0).cloneRange() });
  }

  // ---------------------------------------------------------------- translating what the user writes in a field
  // A small icon in the corner of the focused field; it opens a bar: the language (remembered) and Translate. The text
  // Fix comes first and apart: it has no language (the text stays in its own); the language belongs to Translate only.
  // (or the selected part of it) is replaced through the editor's own insertText, so the page's undo and events still work.
  const cico = root.querySelector('.cico');
  const cbar = root.querySelector('.cbar');
  const csel = cbar.querySelector('select');
  const cgo = cbar.querySelector('.tr');
  const cfix = cbar.querySelector('.fix');
  const cundo = cbar.querySelector('.undo');
  const cmsg = cbar.querySelector('.msg');
  let field = null; // the field the icon belongs to
  let undo = null; // { field, before } after a translation
  let putting = false; // our own insertText is not the user typing
  // The bar lies over the text, so it goes away as soon as the user carries on: typing, a click anywhere else, Escape.
  const closeBar = () => { if (!cbar.hidden) { cbar.hidden = true; cico.classList.remove('on'); } };
  const EDITABLE = 'textarea,input[type=text],input[type=search],input:not([type]),[contenteditable=""],[contenteditable="true"],[role=textbox][contenteditable]';
  function editableFrom(el, anySize) { // anySize: asked for by name (the menu), so a small field counts too
    const f = el?.closest?.(EDITABLE);
    if (!f || f.closest('#errand-tr-ui') || f.matches('[readonly],[disabled]')) return null;
    if (f.isContentEditable && f.parentElement?.isContentEditable) { let top = f; while (top.parentElement?.isContentEditable) top = top.parentElement; return top; }
    const r = f.getBoundingClientRect();
    return anySize || (r.width >= 160 && r.height >= 24) ? f : null;
  }
  const isText = (f) => f.tagName === 'TEXTAREA' || f.tagName === 'INPUT';
  function fieldText(f) {
    if (isText(f)) {
      const a = f.selectionStart ?? 0, b = f.selectionEnd ?? 0;
      return a !== b ? { text: f.value.slice(a, b), part: true } : { text: f.value, part: false };
    }
    const s = getSelection();
    if (s?.rangeCount && !s.isCollapsed && f.contains(s.anchorNode) && f.contains(s.focusNode)) return { text: s.toString(), part: true };
    return { text: f.innerText, part: false };
  }
  // keep: the selected part as it was when the request started (the user may have clicked elsewhere meanwhile)
  function putText(f, text, part, keep) {
    f.focus();
    if (part && keep) {
      if (keep.range) { const s = getSelection(); s.removeAllRanges(); s.addRange(keep.range); } else f.setSelectionRange(keep.a, keep.b);
    }
    if (isText(f)) {
      if (!part) f.select();
      if (!document.execCommand('insertText', false, text)) { // the editor refused: set the value the way frameworks notice
        const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(f), 'value').set;
        set.call(f, part ? f.value.slice(0, f.selectionStart) + text + f.value.slice(f.selectionEnd) : text);
        f.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return;
    }
    if (!part) { const r = document.createRange(); r.selectNodeContents(f); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    if (!document.execCommand('insertText', false, text)) f.innerText = text;
  }
  function placeCompose() {
    if (!field?.isConnected) return hideCompose();
    const r = field.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) { cico.hidden = true; cbar.hidden = true; return; }
    cico.hidden = false;
    const x = Math.min(innerWidth - 30, r.right - 32), y = Math.min(innerHeight - 30, Math.max(4, r.bottom - 32));
    cico.style.left = `${x}px`;
    cico.style.top = `${y}px`;
    if (!cbar.hidden) {
      const w = cbar.offsetWidth, h = cbar.offsetHeight;
      cbar.style.left = `${Math.max(4, Math.min(innerWidth - w - 4, x + 26 - w))}px`;
      cbar.style.top = `${y - h - 6 > 4 ? y - h - 6 : y + 32}px`;
    }
  }
  function hideCompose() { cico.hidden = true; cbar.hidden = true; cico.classList.remove('on'); field = null; }
  function fillLangs() {
    if (csel.options.length) return;
    let names = null;
    try { names = new Intl.DisplayNames([cfg?.uiLang || 'en'], { type: 'language' }); } catch {}
    for (const c of cfg?.langs || ['en']) csel.appendChild(new Option(names?.of(c) || c, c));
  }
  document.addEventListener('focusin', (e) => {
    if (!cfg?.enabled || e.composedPath().includes(host)) return;
    const f = editableFrom(targetOf(e));
    if (!f) { if (field && !cbar.hidden) return; hideCompose(); return; }
    if (f !== field) { cbar.hidden = true; cico.classList.remove('on'); }
    field = f;
    attach();
    cico.title = str('composeTitle');
    placeCompose();
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      const a = deepActive();
      if (a === host || document.activeElement === host || (field && (a === field || field.contains(a)))) return; // into our bar, or still in the field
      hideCompose();
    }, 150);
  });
  document.addEventListener('input', (e) => { const el = targetOf(e); if (field && (el === field || field.contains(el))) { if (!putting) closeBar(); placeCompose(); if (undo?.field === field) { undo = null; cundo.hidden = true; } } }, true);
  addEventListener('scroll', () => { if (field) placeCompose(); }, { passive: true, capture: true });
  addEventListener('resize', () => { if (field) placeCompose(); }, { passive: true });
  for (const b of [cico, cgo, cfix, cundo]) b.addEventListener('mousedown', (e) => e.preventDefault()); // keep the field focused
  function openBar(show) {
    if (!field) return;
    fillLangs();
    csel.value = cfg?.composeTo || 'en';
    cgo.textContent = str('translate');
    cfix.textContent = str('fix');
    cfix.title = str('fixTitle');
    cundo.textContent = str('undo');
    cmsg.hidden = true;
    cundo.hidden = !(undo && undo.field === field);
    cbar.hidden = !show;
    cico.classList.toggle('on', show);
    placeCompose();
  }
  cico.addEventListener('click', () => openBar(cbar.hidden));
  csel.addEventListener('change', () => {
    if (cfg) cfg.composeTo = csel.value;
    chrome.runtime.sendMessage({ type: 'tr_compose_lang', lang: csel.value }).catch(() => {});
    field?.focus();
  });
  // op 'translate': into the chosen language; 'fix': the same language, corrected. Either replaces the text in the field.
  async function composeRun(op) {
    const f = field;
    if (!f || cgo.disabled) return;
    const fix = op === 'fix';
    const say = (k) => { cmsg.hidden = false; cmsg.textContent = str(k); placeCompose(); };
    const { text, part } = fieldText(f);
    if (!text.trim()) return say('noText');
    const keep = !part ? null : isText(f) ? { a: f.selectionStart, b: f.selectionEnd } : { range: getSelection().getRangeAt(0).cloneRange() };
    cgo.disabled = cfix.disabled = true;
    cmsg.hidden = true;
    (fix ? cfix : cgo).textContent = str(fix ? 'fixing' : 'translating');
    placeCompose();
    let r = null;
    try { r = await chrome.runtime.sendMessage(fix ? { type: 'tr_fix', text } : { type: 'tr_compose', text, to: csel.value }); } catch {}
    cgo.disabled = cfix.disabled = false;
    cgo.textContent = str('translate');
    cfix.textContent = str('fix');
    if (!r?.ok || !r.text?.trim()) return say('failed');
    if (fix && r.text.trim() === text.trim()) return say('fixNone');
    if (!f.isConnected) return;
    const before = isText(f) ? f.value : f.innerText;
    putting = true;
    try { putText(f, r.text, part, keep); } finally { putting = false; }
    undo = { field: f, before };
    cundo.hidden = false;
    cmsg.hidden = true;
    placeCompose();
  }
  cgo.addEventListener('click', () => composeRun('translate'));
  cfix.addEventListener('click', () => composeRun('fix'));
  cundo.addEventListener('click', () => {
    if (!undo || undo.field !== field) return;
    putting = true;
    try { putText(field, undo.before, false); } finally { putting = false; }
    undo = null;
    cundo.hidden = true;
    placeCompose();
  });

  // ---------------------------------------------------------------- the translation drawn on the picture
  // Each line becomes a block over the place of its original text, in the colour around it (sampled from the screenshot
  // that was translated) and in the original text's colour when that reads well, else black or white. The font is sized so
  // the text fills the box. Hovering a block, or "Show original" in the corner, shows the picture as it is.
  const srcOf = (el) => el.currentSrc || el.src || el.data || '';
  const okBox = (b) => Array.isArray(b) && b.length === 4 && b.every((v) => typeof v === 'number' && v >= 0 && v <= 1000) && b[2] > b[0] && b[3] > b[1];
  async function decodeJpeg(b64) {
    const bin = atob(b64);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([u], { type: 'image/jpeg' }));
    const cv = document.createElement('canvas');
    cv.width = bmp.width;
    cv.height = bmp.height;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0);
    bmp.close?.();
    return { w: cv.width, h: cv.height, px: g.getImageData(0, 0, cv.width, cv.height).data };
  }
  const median = (a) => { if (!a.length) return 0; a.sort((x, y) => x - y); return a[a.length >> 1]; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const pixelAt = (img, x, y) => { x = Math.max(0, Math.min(img.w - 1, Math.round(x))); y = Math.max(0, Math.min(img.h - 1, Math.round(y))); const i = (y * img.w + x) * 4; return [img.px[i], img.px[i + 1], img.px[i + 2]]; };
  const far = (p, bg) => Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]);
  // The colours for one box (in image pixels): the background in its four corners (medians of the ring just outside it,
  // a quarter each, so a gradient in any direction stays one) and the text's colour (the pixels inside that differ most).
  function colours(img, [x0, y0, x1, y1], [ix0, iy0, ix1, iy1]) {
    const at = (x, y) => pixelAt(img, x, y);
    const corner = () => [[], [], []];
    const q = { tl: corner(), tr: corner(), bl: corner(), br: corner() };
    const put = (c, p) => p.forEach((v, k) => c[k].push(v));
    const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
    const hstep = Math.max(1, (x1 - x0) / 40), vstep = Math.max(1, (y1 - y0) / 16);
    for (let x = x0 - 3; x <= x1 + 3; x += hstep) for (const d of [3, 5]) { put(q[x < xm ? 'tl' : 'tr'], at(x, y0 - d)); put(q[x < xm ? 'bl' : 'br'], at(x, y1 + d)); }
    for (let y = y0; y <= y1; y += vstep) for (const d of [3, 5]) { put(q[y < ym ? 'tl' : 'bl'], at(x0 - d, y)); put(q[y < ym ? 'tr' : 'br'], at(x1 + d, y)); }
    const med = (c) => [0, 1, 2].map((k) => median(c[k]));
    const corners = { tl: med(q.tl), tr: med(q.tr), bl: med(q.bl), br: med(q.br) };
    // A colour that covers most of the inside of the box is what the letters sit on. A corner far from it lies outside
    // that ground (a small button: the ring around it is the picture behind): it takes the inside colour.
    const buckets = new Map();
    const bx = Math.max(1, (ix1 - ix0) / 60), by = Math.max(1, (iy1 - iy0) / 16);
    for (let y = iy0; y < iy1; y += by) for (let x = ix0; x < ix1; x += bx) {
      const p = at(x, y), key = (p[0] >> 4) * 256 + (p[1] >> 4) * 16 + (p[2] >> 4);
      const e = buckets.get(key) || { n: 0, s: [0, 0, 0] };
      e.n++; e.s[0] += p[0]; e.s[1] += p[1]; e.s[2] += p[2];
      buckets.set(key, e);
    }
    let top = null, all = 0;
    for (const e of buckets.values()) { all += e.n; if (!top || e.n > top.n) top = e; }
    if (top && top.n > all * 0.45) { // (big bold letters on a gradient: their own colour is the commonest, but not over half)
      const inside = top.s.map((v) => Math.round(v / top.n));
      for (const n of Object.keys(corners)) if (far(corners[n], inside) > 150) corners[n] = inside;
    }
    const bg = [0, 1, 2].map((k) => Math.round((corners.tl[k] + corners.tr[k] + corners.bl[k] + corners.br[k]) / 4));
    // inside: the letters are the pixels far from the background; the farthest third of them (not the anti-aliased edges)
    // give their colour, and how much of the box they cover tells bold from regular
    const ink = [];
    let n = 0;
    const sx = Math.max(1, (ix1 - ix0) / 80), sy = Math.max(1, (iy1 - iy0) / 24);
    for (let y = iy0; y < iy1; y += sy) for (let x = ix0; x < ix1; x += sx) {
      n++;
      const p = at(x, y); const d = far(p, bg);
      if (d > 120) ink.push([d, p]);
    }
    ink.sort((a, z) => z[0] - a[0]);
    const core = ink.slice(0, Math.max(1, Math.ceil(ink.length / 3))).map((f) => f[1]);
    let fg = ink.length > 6 ? [0, 1, 2].map((k) => median(core.map((p) => p[k]))) : null;
    if (!fg || contrast(fg, bg) < 2.5) fg = lum(bg) > 0.4 ? [17, 17, 17] : [255, 255, 255];
    return { corners, bg, fg, bold: n > 0 && ink.length / n > 0.38 };
  }
  // A box the model drew too narrow leaves the end of the original showing: widen it to the right while there is still
  // ink in that row (up to a gap of most of a line's height), not into the next box and not more than half again.
  function inkRight(img, [x0, y0, x1, y1], bg, limit) {
    const h = y1 - y0;
    const stop = Math.min(limit, img.w - 1, x1 + (x1 - x0) * 0.5);
    let last = x1;
    for (let x = x1 + 1; x <= stop && x - last <= h * 0.8; x++) {
      let n = 0, hit = 0;
      for (let y = y0 + h * 0.15; y <= y1 - h * 0.15; y += Math.max(1, h / 10)) { n++; if (far(pixelAt(img, x, y), bg) > 120) hit++; }
      if (n && hit === n) break; // a whole column unlike the ground: the edge of a button or a panel, not letters
      if (hit) last = x;
    }
    return last;
  }
  // A block is a little larger than the letters, so ascenders, descenders and anti-aliasing are covered too and a box the
  // model drew a bit tight still hides its text. h: the box's height; k: pixels per CSS pixel. Returns [vertical, horizontal].
  const pad = (h, k) => [Math.min(h * 0.16, 6 * k) + 2 * k, Math.min(h * 0.2, 10 * k) + 2 * k];
  const rgb = (a) => `rgb(${a.join(',')})`;
  function paint(blk, c) {
    for (const [n, v] of Object.entries(c.corners)) blk.style.setProperty(`--${n}`, rgb(v));
    blk.style.setProperty('--bgc', rgb(c.bg));
    blk.style.color = rgb(c.fg);
  }
  async function showLens(el, part, image, lines, boxes, src) {
    const img = await decodeJpeg(image);
    const cssW = part.fw * el.getBoundingClientRect().width; // the captured part's width on the page, to convert pixels
    attach();
    const card = document.createElement('div');
    card.className = 'lens';
    const blocks = [];
    const k = img.w / Math.max(1, cssW); // image pixels per CSS pixel
    const toImg = (b) => [b[0] * img.w / 1000, b[1] * img.h / 1000, b[2] * img.w / 1000, b[3] * img.h / 1000];
    const all = boxes.map((b, i) => (okBox(b) && lines[i]?.trim() ? toImg(b) : null));
    lines.forEach((text, i) => {
      let ib = all[i];
      if (!ib) return;
      const blk = document.createElement('div');
      blk.className = 'blk';
      // the colours are read just outside the block (pad: see layoutLens), in the image's pixels
      const around = (r) => { const [py, px] = pad(r[3] - r[1], k); return [r[0] - px, r[1] - py, r[2] + px, r[3] + py].map(Math.round); };
      let c = colours(img, around(ib), ib.map(Math.round));
      const next = Math.min(...all.filter((o) => o && o !== ib && o[0] > ib[2] && o[1] < ib[3] && o[3] > ib[1]).map((o) => o[0] - 2 * k), Infinity);
      const right = inkRight(img, ib, c.bg, next);
      if (right > ib[2] + k) { ib = [ib[0], ib[1], right + k, ib[3]]; all[i] = ib; c = colours(img, around(ib), ib.map(Math.round)); }
      const b = [ib[0] * 1000 / img.w, ib[1] * 1000 / img.h, ib[2] * 1000 / img.w, ib[3] * 1000 / img.h];
      paint(blk, c);
      const t = document.createElement('div');
      t.textContent = text;
      blk.appendChild(t);
      card.appendChild(blk);
      blocks.push({ blk, t, b, ib: ib.map(Math.round), c, bold: c.bold });
    });
    const bar = document.createElement('div');
    bar.className = 'lbar';
    bar.innerHTML = '<b>Errand</b><button class="tog"></button><button class="copy"></button><button class="close" aria-label="×">×</button>';
    const tog = bar.querySelector('.tog');
    tog.textContent = str('showOriginal');
    tog.addEventListener('click', () => { const o = card.classList.toggle('orig'); tog.textContent = str(o ? 'showTranslated' : 'showOriginal'); c.lens.key = ''; place(c); });
    bar.querySelector('.copy').textContent = str('copy');
    bar.querySelector('.copy').addEventListener('click', async (e) => {
      try { await navigator.clipboard.writeText(lines.join('\n')); e.target.textContent = str('copied'); } catch {}
    });
    bar.querySelector('.close').addEventListener('click', () => close(card));
    card.appendChild(bar);
    root.appendChild(card);
    const c = { card, el, lens: { part, blocks, src, img, w: 0, h: 0, key: '' } };
    cards.push(c);
    place(c);
    // A picture shown so small that much of its text can't be written readably in place: the card reads better.
    if (c.lens.cramped > blocks.length / 3) { close(card); return showCard(el, lines, ''); }
    watchLenses();
    return card;
  }
  // The largest font size at which the text fits the box (w×h, text area), at most about the original's size (cap). A line
  // that doesn't fit at that size may first grow to the right into free space (room) rather than shrink; else it shrinks,
  // and wraps if wrapped is not much smaller (a paragraph). Below 9px the block grows and counts as cramped.
  function fitBlock({ blk, t, bold }, w, h, cap, room) {
    blk.style.minHeight = '';
    t.style.cssText = `font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-weight:${bold ? 700 : 500};line-height:1.12;text-align:left;margin:0`;
    blk.style.height = `${h}px`;
    const top = Math.max(9, Math.min(200, h / 1.12, cap));
    t.style.whiteSpace = 'nowrap';
    t.style.fontSize = `${top}px`;
    const natural = t.scrollWidth;
    if (natural <= w + 0.5) return { grow: 0 };
    if (natural <= w + room && t.offsetHeight <= h + 0.5) return { grow: natural - w + 1 };
    const fits = (s) => { t.style.fontSize = `${s}px`; return t.scrollWidth <= w + 0.5 && t.offsetHeight <= h + 0.5; };
    const best = (wrap) => {
      t.style.whiteSpace = wrap ? 'normal' : 'nowrap';
      let lo = 9, hi = top;
      if (!fits(lo)) return 0;
      for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
      return lo;
    };
    const one = best(false), many = best(true);
    if (!one && !many) { t.style.whiteSpace = 'normal'; t.style.overflowWrap = 'anywhere'; t.style.fontSize = '9px'; blk.style.height = 'auto'; blk.style.minHeight = `${h}px`; return { grow: 0, cramped: true }; }
    const single = one >= many * 0.75;
    t.style.whiteSpace = single ? 'nowrap' : 'normal';
    t.style.fontSize = `${single ? one : many}px`;
    return { grow: 0 };
  }
  function layoutLens(c, w, h) {
    const bl = c.lens.blocks;
    const px = (k) => [(k.b[0] * w) / 1000, (k.b[1] * h) / 1000, (k.b[2] * w) / 1000, (k.b[3] * h) / 1000];
    // Lines of about the same height get the same size (a list stays even): each one's cap is the median of its peers'.
    const caps = bl.map((k) => { const r = px(k); return (r[3] - r[1]) * 1.05; });
    c.lens.cramped = 0;
    bl.forEach((k, i) => {
      const r = px(k);
      const [py, pxx] = pad(r[3] - r[1], 1);
      const x0 = r[0] - pxx, x1 = r[2] + pxx, y0 = r[1] - py, y1 = r[3] + py;
      const cap = median(caps.filter((v) => v > caps[i] * 0.75 && v < caps[i] * 1.33));
      // free space to the right: up to the next box on the same row or the picture's edge, at most half the box again
      const next = Math.min(w - 2, ...bl.filter((o) => o !== k && o.b[0] > k.b[2] && o.b[1] < k.b[3] && o.b[3] > k.b[1]).map((o) => (o.b[0] * w) / 1000 - 2));
      const room = Math.max(0, Math.min(next - x1, x1 - x0));
      k.blk.style.left = `${x0}px`;
      k.blk.style.top = `${y0}px`;
      k.blk.style.width = `${x1 - x0}px`;
      const inset = Math.max(1, pxx - 3); // the text starts about where the original did; the block's edge covers the rest
      k.blk.style.padding = `0 ${inset}px`;
      let f = fitBlock(k, x1 - x0 - 2 * inset, y1 - y0, cap, room);
      paint(k.blk, k.c);
      if (f.grow) {
        // It may grow only over the same background (not out of a button): its right corners then come from its new edge.
        const s = c.lens.img.w / w;
        const g = colours(c.lens.img, [x0 * s, y0 * s, (x1 + f.grow) * s, y1 * s].map(Math.round), k.ib);
        const strip = [[], [], []]; // what the new part would cover
        for (let y = y0 * s; y <= y1 * s; y += Math.max(1, ((y1 - y0) * s) / 8)) for (let x = x1 * s; x <= (x1 + f.grow) * s; x += Math.max(1, (f.grow * s) / 12)) pixelAt(c.lens.img, x, y).forEach((v, n) => strip[n].push(v));
        const ground = [0, 1, 2].map((n) => Math.round((k.c.corners.tr[n] + k.c.corners.br[n]) / 2));
        if (far([0, 1, 2].map((n) => median(strip[n])), ground) <= 90) {
          k.blk.style.width = `${x1 - x0 + f.grow}px`;
          paint(k.blk, g);
        } else f = fitBlock(k, x1 - x0 - 2 * inset, y1 - y0, cap, 0);
      }
      if (f.cramped) c.lens.cramped++;
    });
    // The bar goes in the first corner where it covers no text (top right, top left, bottom right, bottom left).
    const bar = c.card.querySelector('.lbar');
    const bw = bar.offsetWidth, bh = bar.offsetHeight;
    const hits = (x, y) => c.lens.blocks.some(({ blk }) => { const l = blk.offsetLeft, tp = blk.offsetTop;
      return x < l + blk.offsetWidth && x + bw > l && y < tp + blk.offsetHeight && y + bh > tp; });
    // (a picture too small for that: just below it, or above it)
    const spots = [[w - bw - 6, 6, 'right'], [6, 6, 'left'], [w - bw - 6, h - bh - 6, 'right'], [6, h - bh - 6, 'left'], [w - bw, h + 6, 'right'], [w - bw, -bh - 6, 'right']];
    const [, by, side] = spots.find(([x, y]) => !hits(x, y)) || spots[0];
    c.lens.bar = { el: bar, y: by, h: bh, side };
  }
  // A bar at the top stays on the screen while the top of the picture is scrolled out of it (and the rest is still there).
  // Its side is kept when its text changes (Show original ↔ Show translation); on a picture narrower than the bar it may
  // stick out of the picture, but never out of the window.
  function placeBar(c, x, y, w, h) {
    const b = c.lens.bar;
    if (!b) return;
    const top = b.y < h / 2 ? Math.max(b.y, Math.min(h - b.h - 6, 6 - y)) : Math.min(b.y, Math.max(6, innerHeight - 6 - b.h - y));
    const bw = b.el.offsetWidth;
    const left = Math.max(4 - x, Math.min(innerWidth - 4 - bw - x, b.side === 'right' ? w - bw - 6 : 6));
    b.el.style.top = `${top}px`;
    b.el.style.left = `${left}px`;
    b.el.style.right = 'auto';
  }
  // While a picture has its translation drawn on it, follow it every frame (layout can move it without a scroll event),
  // and take the drawing away when the picture goes or shows another image.
  let lensFrame = 0;
  function watchLenses() {
    if (lensFrame) return;
    const tick = () => {
      lensFrame = 0;
      const lenses = cards.filter((c) => c.lens);
      if (!lenses.length) return;
      for (const c of lenses) place(c);
      lensFrame = requestAnimationFrame(tick);
    };
    lensFrame = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- the card with the translation
  let cards = [];
  function showCard(el, lines, note, anchor, title) {
    attach();
    const card = document.createElement('div');
    card.className = `card${el ? ' over' : ''}`;
    card.innerHTML = '<div class="head"><b>Errand</b><span></span><button class="copy"></button><button class="close" aria-label="×">×</button></div><div class="body"></div>';
    card.querySelector('.head span').textContent = title || str('to');
    card.querySelector('.copy').textContent = str('copy');
    card.querySelector('.close').addEventListener('click', () => close(card));
    card.querySelector('.copy').addEventListener('click', async (e) => {
      try { await navigator.clipboard.writeText(card._text || ''); e.target.textContent = str('copied'); } catch {}
    });
    root.appendChild(card);
    const c = { card, el, anchor };
    cards.push(c);
    fillCard(card, lines, note);
    place(c);
    return card;
  }
  function fillCard(card, lines, note) {
    const body = card.querySelector('.body');
    body.textContent = '';
    if (note || !lines) {
      const p = document.createElement('p');
      p.className = 'none';
      p.textContent = note || str('failed');
      body.appendChild(p);
    }
    for (const l of lines || []) { const p = document.createElement('p'); p.textContent = l; body.appendChild(p); }
    card._text = (lines || []).join('\n');
    card.querySelector('.copy').hidden = !card._text;
  }
  // Over the picture, following it as the page scrolls; for a selection, just below it.
  function place(c) {
    const { card } = c;
    if (c.lens) {
      const el = c.el;
      if (!el.isConnected || srcOf(el) !== c.lens.src) return close(card);
      const r = el.getBoundingClientRect();
      const { part } = c.lens;
      const x = r.left + part.fx * r.width, y = r.top + part.fy * r.height, w = part.fw * r.width, h = part.fh * r.height;
      const key = `${x},${y},${w},${h}`;
      if (key === c.lens.key) return;
      c.lens.key = key;
      card.style.left = `${x}px`;
      card.style.top = `${y}px`;
      card.style.width = `${w}px`;
      card.style.height = `${h}px`;
      card.hidden = w < 4 || h < 4;
      if (Math.abs(w - c.lens.w) > 0.5 || Math.abs(h - c.lens.h) > 0.5) { c.lens.w = w; c.lens.h = h; layoutLens(c, w, h); }
      placeBar(c, x, y, w, h);
    } else if (c.el) {
      if (!c.el.isConnected) return close(card);
      const r = c.el.getBoundingClientRect();
      const w = Math.max(260, Math.min(r.width, innerWidth - 8));
      const h = Math.max(160, Math.min(r.height, innerHeight - 8));
      card.style.width = `${w}px`;
      card.style.maxHeight = `${h}px`;
      card.style.left = `${Math.max(4, Math.min(innerWidth - w - 4, r.left))}px`;
      card.style.top = `${Math.max(4, Math.min(innerHeight - Math.min(h, card.offsetHeight) - 4, r.top))}px`;
    } else {
      const r = c.anchor;
      const w = Math.min(380, innerWidth - 8);
      card.style.width = `${w}px`;
      card.style.maxHeight = '50vh';
      card.style.left = `${Math.max(4, Math.min(innerWidth - w - 4, r.left))}px`;
      const below = r.bottom + 8;
      card.style.top = `${below + card.offsetHeight < innerHeight ? below : Math.max(4, r.top - card.offsetHeight - 8)}px`;
    }
  }
  function close(card) {
    card.remove();
    cards = cards.filter((c) => c.card !== card);
  }
  function hideAll() {
    hideCompose();
    imgPill.hidden = true;
    selPill.hidden = true;
    for (const c of [...cards]) close(c.card);
  }
  addEventListener('scroll', () => { for (const c of cards) if (c.el) place(c); else close(c.card); }, { passive: true, capture: true });
  addEventListener('resize', () => cards.forEach(place), { passive: true });
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; closeBar(); if (cards.length) close(cards[cards.length - 1].card); }, true);
  document.addEventListener('mousedown', (e) => {
    if (e.composedPath().includes(host)) return;
    closeBar();
    for (const c of [...cards]) if (!c.el) close(c.card); // a selection's card closes on a click elsewhere
  }, true);
  ready.then(() => { if (!cfg?.enabled) hideAll(); });
})();
