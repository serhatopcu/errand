// Errand. Copyright (c) 2026 Serhat Topcu (aientegre). Open source under the GNU AGPL v3: see LICENSE.
// Page translation, injected into a tab by the background (chrome.scripting, isolated world). Replaces the page's text
// nodes (and a few attributes) with translations, keeps the originals to switch back, and translates text the page adds
// later. Only what is on or near the screen is translated; the rest waits until the user scrolls to it, so a long page
// doesn't spend the plan on text nobody reads or hold up the next page. The background does the caching and talks to the bridge.
(() => {
  if (window.__errandTr) return;
  if (!(document.createElement('div') instanceof HTMLElement)) return; // an XML document (also in Chrome's XML viewer, whose root is HTML): its elements have no style
  const S = (window.__errandTr = {
    active: false, showing: 'translated', target: '', strings: {}, auto: false,
    nodes: new Map(), // text node -> { orig, done, state: 'new' | 'sent' | 'done' | 'failed', tries }
    attrs: [], // [{ el, name, orig, done, state, tries }]
    pending: 0, total: 0, failed: false, observer: null, timer: null, io: null,
  });
  const SKIP = 'script,style,noscript,code,pre,textarea,select,option,svg,math,kbd,samp,var,template,iframe,canvas,'
    + '[contenteditable=""],[contenteditable="true"],#errand-tr-host';
  // "Don't translate" marks (translate="no", class notranslate) count on parts of a page: a name, a product, code. A mark over
  // the whole page (on <html> or <body>, or on a wrapper around most of its text: sites do that to keep the browser's own
  // translator out of their app) doesn't: the user asked Errand to translate this page.
  const MARK = '[translate="no"],.notranslate';
  const wide = new WeakMap(); // mark element -> it covers the page
  let pageLen = 0;
  let pageAt = 0;
  function pageWide(m) {
    if (m === document.documentElement || m === document.body) return true;
    let v = wide.get(m);
    if (v === undefined) {
      if (Date.now() - pageAt > 3000) { pageLen = (document.body?.innerText || '').length; pageAt = Date.now(); }
      v = pageLen > 0 && (m.innerText || '').length >= pageLen * 0.6;
      wide.set(m, v);
    }
    return v;
  }
  const skipped = (el) => {
    if (el.closest(SKIP)) return true;
    for (let m = el.closest(MARK); m; m = m.parentElement?.closest(MARK)) if (!pageWide(m)) return true;
    return false;
  };
  const ATTRS = ['placeholder', 'title', 'alt', 'aria-label'];
  const LETTER = /\p{L}/u;
  const ours = new WeakMap(); // text node -> the value we wrote, so the observer doesn't take our own writes for page changes

  const worth = (s) => s.length > 1 && LETTER.test(s);
  const isRoot = (n) => n.nodeType === Node.DOCUMENT_FRAGMENT_NODE; // an open shadow root: web components keep their text there
  function shadowRoots(root) {
    if (root.nodeType !== Node.ELEMENT_NODE && !isRoot(root)) return [];
    const out = [];
    for (const el of [root, ...root.querySelectorAll('*')]) if (el.shadowRoot) out.push(el.shadowRoot, ...shadowRoots(el.shadowRoot));
    return out;
  }
  function textNodes(root) {
    if (root.nodeType === Node.TEXT_NODE) return root.parentElement && !skipped(root.parentElement) && worth(root.nodeValue.trim()) ? [root] : [];
    if (!isRoot(root) && (root.nodeType !== Node.ELEMENT_NODE || skipped(root))) return [];
    const out = [];
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (worth(n.nodeValue.trim()) && n.parentElement && !skipped(n.parentElement) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n);
    return out;
  }
  function attrItems(root) {
    if (root.nodeType !== Node.ELEMENT_NODE && !isRoot(root)) return [];
    const els = [...(isRoot(root) ? [] : [root]), ...root.querySelectorAll(ATTRS.map((a) => `[${a}]`).join(',') + ',input[type=submit],input[type=button]')];
    const out = [];
    for (const el of els) {
      if (skipped(el)) continue;
      const names = [...ATTRS, ...(el.matches?.('input[type=submit],input[type=button]') ? ['value'] : [])];
      for (const name of names) {
        const v = el.getAttribute(name);
        if (v && worth(v.trim()) && !S.attrs.some((a) => a.el === el && a.name === name)) out.push({ el, name, orig: v, done: null, state: 'new', tries: 0 });
      }
    }
    return out;
  }
  const inView = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight * 1.5;
  };

  // ---------------------------------------------------------------- the little bar on the page
  let pill = null;
  function bar() {
    if (pill) return pill;
    // A bar left over from before the extension was reloaded belongs to a script that no longer runs.
    document.querySelectorAll('#errand-tr-host').forEach((e) => e.remove());
    const host = document.createElement('div');
    host.id = 'errand-tr-host';
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;right:16px;bottom:16px;';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
      .b{font:13px/1.3 system-ui,-apple-system,sans-serif;display:flex;align-items:center;gap:8px;padding:7px 8px 7px 12px;border-radius:18px;
         background:#1f1e1c;color:#f5f4ef;box-shadow:0 4px 16px rgba(0,0,0,.25)}
      b{font-weight:600;color:#e8a283}button{font:inherit;border:0;border-radius:12px;padding:3px 9px;cursor:pointer;background:#3a3935;color:#f5f4ef}
      button:hover{background:#4a4945}.x{background:none;padding:3px 6px}.s{opacity:.85}</style>
      <div class="b"><b>Errand</b><span class="s"></span><button class="t" hidden></button><button class="n" hidden></button><button class="x" aria-label="×">×</button></div>`;
    pill = { host, s: root.querySelector('.s'), t: root.querySelector('.t'), n: root.querySelector('.n'), x: root.querySelector('.x') };
    pill.t.addEventListener('click', () => (S.showing === 'translated' ? showOriginal() : showTranslated()));
    pill.n.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'tr_never', host: location.hostname }).then(() => stop()));
    pill.x.addEventListener('click', () => { host.remove(); pill = null; });
    document.documentElement.appendChild(host);
    return pill;
  }
  function renderBar() {
    const p = bar();
    const str = S.strings;
    if (S.failed && !S.pending) p.s.textContent = str.failed;
    else if (S.pending) p.s.textContent = `${str.translating} ${Math.max(0, S.total - S.pending)}/${S.total}`;
    else p.s.textContent = S.showing === 'translated' ? str.done : str.originalShown;
    p.t.hidden = !!S.pending && S.showing === 'translated';
    p.t.textContent = S.showing === 'translated' ? str.showOriginal : str.showTranslated;
    p.n.hidden = !S.auto || !!S.pending;
    p.n.textContent = str.never;
  }

  // ---------------------------------------------------------------- translating
  function set(node, value) { ours.set(node, value); node.nodeValue = value; }
  function wrap(orig, tr) { const lead = orig.match(/^\s*/)[0]; const trail = orig.match(/\s*$/)[0]; return lead + tr.trim() + trail; }
  // A paragraph's text nodes go to the model as one sentence, so "Use code <b>X</b> at checkout" is translated whole:
  // ⟦1⟧ ⟦2⟧ … mark where each node's text starts, and the translation is split back at the same marks.
  const INLINE = new Set(['A', 'ABBR', 'B', 'BDI', 'BDO', 'CITE', 'DATA', 'DFN', 'EM', 'FONT', 'I', 'LABEL', 'MARK', 'Q', 'S', 'SMALL', 'SPAN', 'STRONG', 'SUB', 'SUP', 'TIME', 'U']);
  const blockOf = (n) => { let e = n.parentElement; while (e && INLINE.has(e.tagName) && e.parentElement && e !== document.body) e = e.parentElement; return e; };
  function units(nodes) {
    const byBlock = new Map();
    for (const n of nodes) { const b = blockOf(n); if (!byBlock.has(b)) byBlock.set(b, []); byBlock.get(b).push(n); }
    const out = [];
    for (const [block, ns] of byBlock) {
      for (let i = 0; i < ns.length; i += 12) { // a very long paragraph goes in pieces
        const part = ns.slice(i, i + 12);
        // Pieces keep their own spacing, so the translation's spaces between the marks land where they belong.
        const key = part.length === 1 ? part[0].nodeValue.trim() : part.map((n, k) => `⟦${k + 1}⟧${n.nodeValue.replace(/\s+/g, ' ')}`).join('').trim();
        out.push({ nodes: part, key, visible: !!block && inView(block) });
      }
    }
    return out;
  }
  function split(u, tr) {
    if (u.nodes.length === 1) return [tr.replace(/⟦\d+⟧/g, '')];
    const bits = tr.split(/⟦(\d+)⟧/);
    const parts = [];
    for (let k = 1; k < bits.length; k += 2) parts[Number(bits[k]) - 1] = (parts[Number(bits[k]) - 1] || '') + bits[k + 1];
    if (bits[0].trim() && parts[0] != null) parts[0] = bits[0] + parts[0];
    if (u.nodes.every((_, k) => parts[k] != null)) return parts;
    return u.nodes.map((_, k) => (k ? '' : tr.replace(/⟦\d+⟧/g, ''))); // marks lost: the whole sentence in the first piece
  }
  async function translate(nodes, attrs) {
    // Unique texts, the visible ones first; each batch is one call to the model.
    const items = [];
    const seen = new Map();
    const add = (key, visible, target) => {
      if (!seen.has(key)) { seen.set(key, { text: key, visible, targets: [] }); items.push(seen.get(key)); }
      const it = seen.get(key);
      if (visible) it.visible = true;
      it.targets.push(target);
    };
    for (const n of nodes) S.nodes.get(n).state = 'sent';
    for (const u of units(nodes)) add(u.key, u.visible, { unit: u });
    for (const a of attrs) { a.state = 'sent'; add(a.orig.trim(), false, { attr: a }); }
    if (!items.length) return;
    items.sort((a, b) => b.visible - a.visible);
    const batches = [];
    let cur = [];
    let chars = 0;
    for (const it of items) {
      const limit = batches.length < 4 ? [12, 700] : [40, 2500]; // small batches for the visible part, sent in parallel
      if (cur.length && (cur.length >= limit[0] || chars + it.text.length > limit[1])) { batches.push(cur); cur = []; chars = 0; }
      cur.push(it);
      chars += it.text.length;
    }
    if (cur.length) batches.push(cur);
    if (!S.pending) S.total = 0; // the count in the bar is for the part being translated now
    S.total += batches.length;
    S.pending += batches.length;
    renderBar();
    await Promise.all(batches.map(async (batch) => {
      let r = null;
      try { r = await chrome.runtime.sendMessage({ type: 'tr_batch', texts: batch.map((b) => b.text) }); } catch {}
      S.pending--;
      batch.forEach((it, i) => {
        const tr = r?.ok ? r.texts[i] : null;
        if (typeof tr !== 'string' || !tr.trim()) { for (const tg of it.targets) again(tg); return; }
        for (const tg of it.targets) {
          if (tg.attr) {
            const a = tg.attr;
            a.state = 'done';
            a.done = tr.replace(/⟦\d+⟧/g, '').trim();
            if (S.showing === 'translated' && a.el.getAttribute(a.name) === a.orig) a.el.setAttribute(a.name, a.done);
            continue;
          }
          const parts = split(tg.unit, tr);
          tg.unit.nodes.forEach((n, k) => {
            const rec = S.nodes.get(n);
            if (!rec) return;
            rec.state = 'done';
            if (tg.unit.nodes.length === 1) rec.done = wrap(rec.orig, parts[0]);
            else rec.done = k ? parts[k] : parts[0].replace(/^\s+/, rec.orig.match(/^\s*/)[0]); // the model's own spacing between pieces
            if (S.showing === 'translated' && n.isConnected && n.nodeValue === rec.orig) set(n, rec.done);
          });
        }
      });
      renderBar();
    }));
  }
  // A batch that failed (the bridge was busy, the model's answer couldn't be read) is tried once more by itself; after that
  // the bar says so, and the Translate button tries again.
  function again(tg) {
    const recs = tg.attr ? [[null, tg.attr]] : tg.unit.nodes.map((n) => [n, S.nodes.get(n)]);
    for (const [n, rec] of recs) {
      if (!rec || rec.state !== 'sent') continue;
      if (++rec.tries >= 2) { rec.state = 'failed'; S.failed = true; continue; }
      rec.state = 'new';
      setTimeout(() => { if (S.active && rec.state === 'new') hold(n ? watchEl(n) : rec.el, n, n ? null : rec); }, 1500);
    }
  }
  // ---------------------------------------------------------------- what to translate, and when
  const waiting = new Map(); // element -> { nodes, attrs } not translated yet: watched until it comes near the screen
  const due = new Set();
  let dueTimer = null;
  // The element whose position says when a text is needed: its paragraph, or its own parent inside a very tall block.
  function watchEl(n, tall = new Map()) {
    if (!n.isConnected) return null;
    const b = blockOf(n);
    if (!b) return n.parentElement;
    if (!tall.has(b)) tall.set(b, b.getBoundingClientRect().height > innerHeight * 3);
    return tall.get(b) ? n.parentElement : b;
  }
  function hold(el, node, attr) {
    if (!el) return;
    let w = waiting.get(el);
    if (!w) { waiting.set(el, (w = { nodes: new Set(), attrs: [] })); S.io.observe(el); }
    if (node) w.nodes.add(node);
    if (attr) w.attrs.push(attr);
  }
  function flush() {
    dueTimer = null;
    if (!S.active || S.showing !== 'translated') return;
    const nodes = [];
    const attrs = [];
    for (const el of due) {
      const w = waiting.get(el);
      if (!w) continue;
      waiting.delete(el);
      S.io.unobserve(el);
      for (const n of w.nodes) if (n.isConnected && S.nodes.get(n)?.state === 'new') nodes.push(n);
      for (const a of w.attrs) if (a.state === 'new') attrs.push(a);
    }
    due.clear();
    if (nodes.length || attrs.length) translate([...new Set(nodes)], [...new Set(attrs)]);
  }
  const watched = new WeakSet(); // shadow roots the observer already follows
  const OBSERVE = { childList: true, subtree: true, characterData: true };
  function scan(roots) {
    const all = roots.flatMap((r) => [r, ...shadowRoots(r)]);
    for (const r of all) if (isRoot(r) && !watched.has(r)) { watched.add(r); S.observer.observe(r, OBSERVE); }
    const tall = new Map();
    for (const n of new Set(all.flatMap(textNodes))) {
      if (S.nodes.has(n)) continue;
      S.nodes.set(n, { orig: n.nodeValue, done: null, state: 'new', tries: 0 });
      hold(watchEl(n, tall), n, null);
    }
    for (const a of all.flatMap(attrItems)) { S.attrs.push(a); hold(a.el, null, a); }
  }
  function showOriginal() {
    S.showing = 'original';
    for (const [n, rec] of S.nodes) if (rec.done != null && n.nodeValue === rec.done) set(n, rec.orig);
    for (const a of S.attrs) if (a.done && a.el.getAttribute(a.name) === a.done) a.el.setAttribute(a.name, a.orig);
    renderBar();
  }
  function showTranslated() {
    S.showing = 'translated';
    for (const [n, rec] of S.nodes) if (rec.done != null && n.nodeValue === rec.orig) set(n, rec.done);
    for (const a of S.attrs) if (a.done && a.el.getAttribute(a.name) === a.orig) a.el.setAttribute(a.name, a.done);
    flush();
    renderBar();
  }
  // Text the page adds or changes later (menus, infinite scroll, single-page apps).
  const fresh = new Set();
  function watch() {
    S.observer = new MutationObserver((list) => {
      // A single-page app went to another page in the same document: the user asked for that one page, not the site.
      if (S.active && !S.auto && pageKey() !== S.page) { stop(); return; }
      if (!S.active || S.showing !== 'translated') return;
      for (const m of list) {
        if (m.type === 'characterData') {
          if (ours.get(m.target) === m.target.nodeValue) continue;
          S.nodes.delete(m.target);
          fresh.add(m.target);
        } else m.addedNodes.forEach((n) => fresh.add(n));
      }
      clearTimeout(S.timer);
      S.timer = setTimeout(() => {
        const roots = [...fresh].filter((n) => n.isConnected);
        fresh.clear();
        scan(roots);
      }, 500);
    });
    S.observer.observe(document.body, OBSERVE);
    S.io = new IntersectionObserver((list) => {
      for (const e of list) if (e.isIntersecting && waiting.has(e.target)) due.add(e.target);
      if (due.size && !dueTimer) dueTimer = setTimeout(flush, 120);
    }, { rootMargin: '50% 0px 250% 0px' }); // half a screen above, two and a half below
  }
  const pageKey = () => location.pathname + location.search;
  function start(m) {
    S.page = pageKey();
    S.target = m.target;
    S.strings = m.strings;
    S.auto = !!m.auto;
    if (S.active) { // the button again: show the translation, and try what failed or was missed once more
      S.failed = false;
      for (const [n, rec] of S.nodes) if (rec.state === 'failed') { rec.state = 'new'; rec.tries = 0; hold(watchEl(n), n, null); }
      for (const a of S.attrs) if (a.state === 'failed') { a.state = 'new'; a.tries = 0; hold(a.el, null, a); }
      scan([document.body]);
      if (S.showing !== 'translated') showTranslated();
      renderBar();
      return;
    }
    S.active = true;
    S.showing = 'translated';
    S.failed = false;
    watch();
    scan([document.body]);
  }
  function stop() {
    showOriginal();
    S.observer?.disconnect();
    S.io?.disconnect();
    clearTimeout(dueTimer);
    dueTimer = null;
    waiting.clear();
    due.clear();
    S.active = false;
    S.nodes.clear();
    S.attrs = [];
    S.total = S.pending = 0;
    pill?.host.remove();
    pill = null;
  }
  chrome.runtime.onMessage.addListener((m, _sender, respond) => {
    if (m?.type === 'tr_start') start(m);
    else if (m?.type === 'tr_stop') stop();
    else if (m?.type === 'tr_state') respond({ active: S.active, showing: S.showing });
  });
})();
