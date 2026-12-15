// Errand. Copyright (c) 2026 Serhat Topcu (aientegre). Open source under the GNU AGPL v3: see LICENSE.
// Translate buttons on every page (Settings → Page translation): over a picture, a canvas or an embedded PDF, a "Translate"
// button in its top-right corner; after selecting text, two small buttons next to it (Translate, and Fix: the same text
// corrected in its own language); in the field being written in, an icon with the same two. The right-click menu has both
// too. Nothing happens until one is clicked.
// The background takes a screenshot of just that area (so any image works, whatever site it comes from) and the bridge
// has Claude Haiku read and translate it; the result is shown on top of the image, the page itself is not changed.
(() => {
  if (window.__errandTrUi) return;
  if (!(document.documentElement instanceof HTMLElement)) return; // an XML document (a sitemap, a feed): elements made there have no style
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
    fix: 'Fix', fixing: 'Fixing…', fixed: 'Corrected', fixTitle: 'Fix spelling and wording', fixNone: 'Nothing to fix' };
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
      const el = visualAt(e.clientX, e.clientY);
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
    const r = el.getBoundingClientRect();
    const rect = { x: Math.max(0, r.left), y: Math.max(0, r.top), w: Math.min(innerWidth, r.right) - Math.max(0, r.left), h: Math.min(innerHeight, r.bottom) - Math.max(0, r.top), vw: innerWidth };
    if (rect.w < 20 || rect.h < 20) return;
    // Our own buttons and cards must not end up in the screenshot.
    host.style.visibility = 'hidden';
    await frame();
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
    if (c.el) {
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
