// Errand demo site. Copyright (c) 2026 Serhat Topcu (aientegre). GNU AGPL v3: see LICENSE.
// A made-up shop back office to try Errand on: orders, a bookkeeping program, customer reviews and a supplier page in German.
// Everything lives in this browser's localStorage; "Reset demo" on the home page starts over. No real company, no real data.
const SEED = {
  orders: [
    { no: '1048', customer: 'Maya Lindqvist', item: 'Atelier chair (Oak)', qty: 2, total: 298, status: 'new' },
    { no: '1047', customer: 'Tomás Rivera', item: 'Pine stool', qty: 4, total: 380, status: 'new' },
    { no: '1046', customer: 'Aiko Tanaka', item: 'Fjord armchair (Walnut)', qty: 1, total: 420, status: 'new' },
    { no: '1045', customer: 'Jonas Becker', item: 'Harbor dining chair (Oak)', qty: 6, total: 1134, status: 'invoiced' },
    { no: '1044', customer: 'Leyla Demir', item: 'Studio chair (Ash)', qty: 2, total: 264, status: 'shipped' },
  ],
  invoices: [{ id: 'INV-0312', order: '1045', customer: 'Jonas Becker', amount: 1134, date: '2026-12-08' }],
  reviews: [
    { id: 'r1', who: 'Maya L.', stars: 5, text: 'The oak chairs are beautiful. Delivery took two days longer than promised, though.', reply: '' },
    { id: 'r2', who: 'Tomás R.', stars: 2, text: 'One of the four stools arrived with a scratched leg. Can you replace it?', reply: '' },
    { id: 'r3', who: 'Aiko T.', stars: 4, text: 'Lovely armchair. Do you sell a matching footstool?', reply: '' },
    { id: 'r4', who: 'Jonas B.', stars: 5, text: 'Third order from Linden & Co. Always solid.', reply: 'Thank you, Jonas! See you at the next one.' },
  ],
};
const db = {
  get(k) { try { return JSON.parse(localStorage.getItem('demo:' + k)) || structuredClone(SEED[k]); } catch { return structuredClone(SEED[k]); } },
  set(k, v) { localStorage.setItem('demo:' + k, JSON.stringify(v)); },
  reset() { for (const k of Object.keys(SEED)) localStorage.removeItem('demo:' + k); },
};
const $ = (s) => document.querySelector(s);
const money = (n) => '$' + Number(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function toast(text) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); } t.textContent = text; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 2200); }
function header(active) {
  const pages = [['orders.html', 'Orders'], ['books.html', 'Bookkeeping'], ['reviews.html', 'Reviews'], ['supplier.html', 'Supplier']];
  document.body.insertAdjacentHTML('afterbegin', `<header class="site"><a class="logo" href="index.html" style="text-decoration:none;color:inherit">Linden <b>&amp;</b> Co.</a><nav>${pages.map(([h, n]) => `<a href="${h}" class="${h === active ? 'on' : ''}">${n}</a>`).join('')}</nav><span class="who">Demo back office · signed in as Sam</span></header>`);
}
const STATUS = { new: ['New', ''], invoiced: ['Invoiced', 'ok'], shipped: ['Shipped', 'ok'] };

function ordersPage() {
  header('orders.html');
  const orders = db.get('orders');
  const fresh = orders.filter((o) => o.status === 'new');
  $('#stats').innerHTML = `<div class="stat"><b>${fresh.length}</b><span>New orders</span></div><div class="stat"><b>${money(fresh.reduce((s, o) => s + o.total, 0))}</b><span>Waiting to be invoiced</span></div><div class="stat"><b>${orders.length}</b><span>Orders this week</span></div>`;
  $('#orders').innerHTML = orders.map((o) => `<tr><td>#${o.no}</td><td>${esc(o.customer)}</td><td>${esc(o.item)}</td><td class="num">${o.qty}</td><td class="num">${money(o.total)}</td><td><span class="pill ${STATUS[o.status][1]}">${STATUS[o.status][0]}</span></td></tr>`).join('');
}

function booksPage() {
  header('books.html');
  const draw = () => {
    const inv = db.get('invoices');
    $('#invoices').innerHTML = inv.map((i) => `<tr><td>${i.id}</td><td>#${esc(i.order)}</td><td>${esc(i.customer)}</td><td class="num">${money(i.amount)}</td><td>${i.date}</td></tr>`).join('');
    $('#count').textContent = `${inv.length} invoice${inv.length === 1 ? '' : 's'}`;
  };
  draw();
  $('#new-invoice').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const order = String(f.get('order')).replace('#', '').trim(); const customer = String(f.get('customer')).trim(); const amount = Number(f.get('amount'));
    if (!order || !customer || !(amount > 0)) { toast('Fill in the order number, the customer and the amount.'); return; }
    const inv = db.get('invoices');
    if (inv.some((i) => i.order === order)) { toast(`Order #${order} already has an invoice.`); return; }
    const id = 'INV-' + String(313 + inv.length - 1).padStart(4, '0');
    inv.unshift({ id, order, customer, amount, date: new Date().toISOString().slice(0, 10) });
    db.set('invoices', inv);
    const orders = db.get('orders'); const o = orders.find((x) => x.no === order); if (o && o.status === 'new') { o.status = 'invoiced'; db.set('orders', orders); }
    e.target.reset(); draw(); toast(`Invoice ${id} issued.`);
  });
}

function reviewsPage() {
  header('reviews.html');
  const draw = () => {
    const rs = db.get('reviews');
    $('#waiting').textContent = `${rs.filter((r) => !r.reply).length} waiting for a reply`;
    $('#reviews').innerHTML = rs.map((r) => `<div class="review" data-id="${r.id}"><div class="row"><strong>${esc(r.who)}</strong><span class="stars">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</span></div><div>${esc(r.text)}</div>${r.reply ? `<div class="reply"><span class="meta">Your reply</span><br>${esc(r.reply)}</div>` : `<form><input name="reply" placeholder="Write a reply to ${esc(r.who)}…" aria-label="Reply to ${esc(r.who)}"><button class="primary small">Send reply</button></form>`}</div>`).join('');
  };
  draw();
  $('#reviews').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = e.target.closest('.review').dataset.id; const text = e.target.reply.value.trim();
    if (!text) return;
    const rs = db.get('reviews'); rs.find((r) => r.id === id).reply = text; db.set('reviews', rs); draw(); toast('Reply sent.');
  });
}
