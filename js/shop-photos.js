/* Shop photos: search the photos taken inside our Medavakkam store (shop-photos.html)
   and show a "photos for your search" strip on the catalogue page.
   Data: data/shop-photos.js (built by tools/build_shop_photos.py).
   Photos: images/shop/t/<id>.webp (cards)  and  images/shop/l/<id>.webp (viewer).
   Needs js/main.js first (uses its `lang`, `langHooks` and `STORES`). */
(() => {
  'use strict';
  const DATA_URL = 'data/shop-photos.js?v=3';   // a script (not fetch) so the page also works when opened straight from disk
  const PAGE = 24;                       // cards added per scroll step
  const $ = (s, el = document) => el.querySelector(s);
  const L = () => (typeof lang === 'string' ? lang : 'en');
  const STR = {
    photos: { en: n => `${n} photo${n === 1 ? '' : 's'}`, ta: n => `${n} புகைப்படங்கள்` },
    inGroup: { en: n => `${n} photo${n === 1 ? '' : 's'}`, ta: n => `${n} படங்கள்` },
    forQ: { en: (n, q) => `${n} photo${n === 1 ? '' : 's'} for “${q}”`, ta: (n, q) => `“${q}” – ${n} புகைப்படங்கள்` },
    all: { en: 'All photos', ta: 'அனைத்தும்' },
    popular: { en: 'Popular', ta: 'பிரபலமானவை' },
    ph: { en: 'Try “plate”, “kadai”, “mixie”, “தட்டு”…', ta: 'தேடுங்கள்: தட்டு, கடாய், மிக்ஸி, plate…' },
    more: { en: n => `+${n} more in this photo`, ta: n => `+${n} பொருட்கள் இந்தப் படத்தில்` },
    none: { en: q => `No shop photo for “${q}” yet – but we may still have it.`, ta: q => `“${q}” புகைப்படம் இன்னும் இல்லை – ஆனால் கடையில் இருக்கலாம்.` },
    ask: { en: 'Ask us on WhatsApp', ta: 'WhatsApp-ல் கேளுங்கள்' },
    strip: { en: (n, q) => `See ${n} photo${n === 1 ? '' : 's'} of “${q}” in our shop`, ta: (n, q) => `எங்கள் கடையில் “${q}” – ${n} புகைப்படங்களைப் பாருங்கள்` },
    inPhoto: { en: n => `${n} product${n === 1 ? '' : 's'} in this photo`, ta: n => `இந்தப் புகைப்படத்தில் ${n} பொருட்கள்` },
    msg: { en: (p, f, u) => `Hi, I saw ${p} on your website. Is it available today? ${u}`, ta: (p, f, u) => `வணக்கம், உங்கள் இணையதளத்தில் ${p} பார்த்தேன். இன்று கிடைக்குமா? ${u}` },
    askAbout: { en: 'Do you have', ta: 'உங்களிடம் இருக்கிறதா:' },
  };
  const FLOOR_TA = ['தரைத்தளம்', 'முதல் தளம்', 'இரண்டாம் தளம்'];
  const FLOOR_EN = ['Ground floor', 'First floor', 'Second floor'];

  // --- search helpers -------------------------------------------------------
  // Forgiving spelling for Tanglish: thattu = thatu = tatu, kadai = kadhai, vilakku = vilaku
  const norm = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]+/gu, ' ')
    .replace(/w/g, 'v').replace(/h/g, '').replace(/(.)\1+/g, '$1').replace(/\s+/g, ' ').trim()
    // plurals: plates = plate, தட்டுகள் = தட்டு
    .split(' ').map(w => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : (w.length > 4 && w.endsWith('கள்') ? w.slice(0, -3) : w))).join(' ');
  const CATS = [['Stainless steel', 'எவர்சில்வர்'], ['Cookware', 'சமையல் பாத்திரங்கள்'], ['Brass & copper', 'பித்தளை & செம்பு'], ['Pooja items', 'பூஜை பொருட்கள்'],
    ['Appliances', 'மின்சாதனங்கள்'], ['Bottles & flasks', 'பாட்டில்கள் & ஃபிளாஸ்க்'], ['Storage & plastics', 'சேமிப்பு & பிளாஸ்டிக்'], ['Home & household', 'வீட்டுப் பொருட்கள்'], ['Toys', 'பொம்மைகள்'], ['More items', 'மற்றவை']];
  const KEYS = ['steel', 'cookware', 'brass', 'pooja', 'appliances', 'bottles', 'storage', 'home', 'toys', 'other'];   // same order as CATS
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const word = t => (L() === 'ta' && t.ta ? t.ta : t.en);

  let DB = null, loading = null;
  function load() {
    if (DB) return Promise.resolve(DB);
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        if (window.SHOP_PHOTOS) return resolve(window.SHOP_PHOTOS);
        const s = document.createElement('script');
        s.src = DATA_URL;
        s.onload = () => window.SHOP_PHOTOS ? resolve(window.SHOP_PHOTOS) : reject(new Error('empty'));
        s.onerror = reject;
        document.head.appendChild(s);
      }).then(d => {
        d.types = d.types.map(t => ({ en: t[0], ta: t[1], tg: t[2], al: t[3], cat: t[4], h: norm([t[0], t[1], t[2], t[3]].join(' ')) }));
        d.brands = d.brands.map(b => ({ n: b, h: norm(b) }));
        d.photos = d.photos.map(p => ({ id: p[0], fl: p[1], main: p[2], tags: p[3], br: p[4], pt: p[5] }));
        d.count = new Array(d.types.length).fill(0);
        d.photos.forEach(p => p.tags.forEach(v => { d.count[v >> 2]++; }));
        return (DB = d);
      });
    }
    return loading;
  }
  function search(q, fl, cat) {
    const toks = norm(q).split(' ').filter(Boolean);
    const out = [];
    if (!toks.length) {
      DB.photos.forEach((p, i) => { if ((fl < 0 || p.fl === fl) && !(cat >= 0 && DB.types[p.main].cat !== cat)) out.push({ i, t: p.main }); });
      return out;
    }
    const hit = DB.types.map(t => toks.every(k => t.h.includes(k)));
    const bhit = DB.brands.map(b => toks.every(k => b.h.includes(k)));
    DB.photos.forEach((p, i) => {
      if (fl >= 0 && p.fl !== fl) return;
      if (cat >= 0 && DB.types[p.main].cat !== cat) return;
      let best = -1, bt = p.main;
      for (const v of p.tags) {
        const t = v >> 2;
        if (!hit[t]) continue;
        const s = (t === p.main ? 6 : 2) + (v & 3);
        if (s > best) { best = s; bt = t; }
      }
      if (p.br.some(b => bhit[b]) && best < 3) best = 3;
      if (best >= 0) out.push({ i, t: bt, s: best });
    });
    out.sort((a, b) => b.s - a.s || a.i - b.i);
    return out;
  }
  const thumb = p => `images/shop/t/${p.id}.webp`;
  const large = p => `images/shop/l/${p.id}.webp`;
  const dims = p => (p.pt ? 'width="390" height="520"' : 'width="520" height="390"');
  const floorName = p => (L() === 'ta' ? FLOOR_TA : FLOOR_EN)[p.fl];

  // --- "From our shelves" strip: <div class="sp-rail" data-cat="steel"> on any page (no data-cat = all products) ------
  const RAIL = {
    kicker: { en: 'Inside our store', ta: 'எங்கள் கடையின் உள்ளே' },
    all: { en: 'See it on our shelves', ta: 'கடையில் நேரில் பாருங்கள்' },
    seeAll: { en: n => `See all ${n} photos`, ta: n => `அனைத்து ${n} புகைப்படங்கள்` },
  };
  function railPhotos(k, max) {
    const lists = k >= 0 ? [DB.photos.filter(p => DB.types[p.main].cat === k)]
      : KEYS.map((_, c) => DB.photos.filter(p => DB.types[p.main].cat === c)).filter(l => l.length);
    const used = {}, pos = lists.map(() => 0), out = [];
    // take turns between categories; at most 2 photos per product so the strip shows variety
    for (let guard = 0; out.length < max && guard < 400; guard++) {
      const li = guard % lists.length, l = lists[li];
      while (pos[li] < l.length && (used[l[pos[li]].main] || 0) >= 2) pos[li]++;
      if (pos[li] < l.length) { const p = l[pos[li]++]; used[p.main] = (used[p.main] || 0) + 1; out.push(p); }
    }
    return out;
  }
  function fillRail(box) {
    const k = KEYS.indexOf(box.dataset.cat || ''), ta = L() === 'ta', lg = ta ? 'ta' : 'en';
    const total = k >= 0 ? DB.photos.filter(p => DB.types[p.main].cat === k).length : DB.photos.length;
    if (total < 3) { box.hidden = true; return; }   // too few photos to be worth a strip
    const href = 'shop-photos.html' + (k >= 0 ? '?cat=' + KEYS[k] : '');
    const title = k >= 0 ? (ta ? CATS[k][1] + ' – கடையில்' : CATS[k][0] + ' – in our store') : RAIL.all[lg];
    const all = RAIL.seeAll[lg](total);
    const cards = railPhotos(k, 12).map(p => {
      const t = DB.types[p.main];
      return `<a class="sp-card sp-rail-card" href="shop-photos.html?photo=${p.id}" aria-label="${esc(word(t))}"><span class="sp-img"><img src="${thumb(p)}" ${dims(p)} alt="${esc(t.en)} – Medavakkam store | ${esc(t.ta)}" loading="lazy" decoding="async" onload="this.parentNode.classList.add('is-in')"></span><span class="sp-cap"><strong>${esc(word(t))}</strong></span></a>`;
    }).join('');
    box.innerHTML = `<div class="sp-rail-head"><div><p class="kicker">${esc(RAIL.kicker[lg])}</p><h2>${esc(title)}</h2></div>` +
      `<a class="sp-rail-all" href="${href}">${esc(all)}<svg class="ico"><use href="#i-arrow"/></svg></a></div>` +
      `<div class="sp-rail-track">${cards}<a class="sp-rail-more" href="${href}"><svg class="ico"><use href="#i-arrow"/></svg><span>${esc(all)}</span></a></div>`;
  }
  const rails = [...document.querySelectorAll('.sp-rail')];
  if (rails.length) {
    const go = box => load().then(() => fillRail(box)).catch(() => { box.hidden = true; });
    const rio = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { rio.unobserve(e.target); go(e.target); } }), { rootMargin: '500px 0px' }) : null;
    rails.forEach(b => (rio ? rio.observe(b) : go(b)));
    if (typeof langHooks !== 'undefined') langHooks.push(() => { if (DB) rails.forEach(b => { if (b.childElementCount) fillRail(b); }); });
  }

  // --- catalogue page: "See N shop photos" link on every product card --------------
  const catGrid = $('#catGrid');
  if (catGrid) {
    const SKIP = /^(set|with|for|and|of|the|big|small|medium|large|mini|new|pcs|piece|pieces)$/;
    const memo = {};
    // name -> {q, n, p}: tries the whole name, then its last two words, then its last word
    function spMatch(name) {
      if (name in memo) return memo[name];
      const w = name.toLowerCase().replace(/[^a-z\u0b80-\u0bff ]+/g, ' ').split(/\s+/).filter(x => x && !SKIP.test(x) && x.length > 1);
      const tries = [w.join(' '), w.slice(-2).join(' '), w.length > 2 && w[w.length - 1].length > 3 ? w[w.length - 1] : ''];
      let res = null;
      for (const q of tries) {
        if (!q) continue;
        const r = search(q, -1);
        if (r.length) { res = { q, n: r.length, p: DB.photos[r[0].i] }; break; }
      }
      return (memo[name] = res);
    }
    const spLabel = n => (L() === 'ta' ? `கடையில் ${n} புகைப்படங்கள்` : `See ${n} photo${n > 1 ? 's' : ''} in our store`);
    function decorate() {
      if (!DB) return;
      catGrid.querySelectorAll('.pcard').forEach(card => {
        const old = card.querySelector('.pcard-shop');
        if (old) { old.lastElementChild.textContent = spLabel(+old.dataset.n); return; }
        const h = card.querySelector('.pcard-name'), at = card.querySelector('.pcard-actions');
        const m = h && at && spMatch(h.textContent);
        if (!m) return;
        const a = document.createElement('a');
        a.className = 'pcard-shop'; a.dataset.n = m.n;
        a.href = 'shop-photos.html?q=' + encodeURIComponent(m.q);
        a.innerHTML = `<img src="${thumb(m.p)}" width="34" height="34" alt="" loading="lazy" decoding="async"><span>${esc(spLabel(m.n))}</span>`;
        at.parentNode.insertBefore(a, at);
      });
    }
    let busy = false;
    const run2 = () => { if (busy) return; busy = true; load().then(decorate).catch(() => {}).then(() => { busy = false; }); };
    new MutationObserver(run2).observe(catGrid, { childList: true });
    if (catGrid.children.length) run2();
    if (typeof langHooks !== 'undefined') langHooks.push(() => { if (DB) decorate(); });
  }

  // --- catalogue page: strip with matching shop photos ------------------------
  const catInput = $('#catQuery');
  if (catInput && !$('#spGrid')) {
    const status = $('#catStatus');
    let timer = 0, lastQ = '', strip = null;
    const draw = () => {
      const q = catInput.value.trim();
      if (q.length < 2) { if (strip) strip.hidden = true; return; }
      load().then(() => {
        if (q !== catInput.value.trim()) return;
        const r = search(q, -1);
        if (!r.length) { if (strip) strip.hidden = true; return; }
        if (!strip) {
          strip = document.createElement('a');
          strip.id = 'spStrip'; strip.className = 'sp-strip';
          status.insertAdjacentElement('afterend', strip);
        }
        const show = r.slice(0, 4).map(x => DB.photos[x.i]);
        strip.hidden = false;
        strip.href = 'shop-photos.html?q=' + encodeURIComponent(q);
        strip.innerHTML = '<span class="sp-strip-imgs">' + show.map(p => `<img src="${thumb(p)}" ${dims(p)} alt="" loading="lazy" decoding="async">`).join('') + '</span>' +
          `<span class="sp-strip-txt"><b>${esc(STR.strip[L()](r.length, q))}</b><small>${L() === 'ta' ? 'புகைப்படங்கள் மட்டும், விலை இல்லாமல்' : 'Real photos from our shelves'}</small></span>` +
          '<svg class="ico"><use href="#i-arrow"/></svg>';
      }).catch(() => {});
    };
    catInput.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(draw, 350); });
    if (typeof langHooks !== 'undefined') langHooks.push(() => { if (strip && !strip.hidden) draw(); });
    if (catInput.value) setTimeout(draw, 600);
    return;
  }

  // --- shop-photos page ---------------------------------------------------
  const grid = $('#spGrid');
  if (!grid) return;
  const el = {
    q: $('#spQuery'), clear: $('#spClear'), floors: $('#spFloors'), cats: $('#spCats'), types: $('#spTypes'), typesLabel: $('#spTypesLabel'),
    status: $('#spStatus'), empty: $('#spEmpty'), emptyMsg: $('#spEmptyMsg'), emptyCta: $('#spEmptyCta'), sentinel: $('#spSentinel'),
    dlg: $('#spViewer'), img: $('#spvImg'), floor: $('#spvFloor'), title: $('#spvTitle'), sub: $('#spvSub'),
    items: $('#spvItems'), brands: $('#spvBrands'), wa: $('#spvWa'), price: $('#spvPrice'), map: $('#spvMap'),
  };
  let view = [], shown = 0, floorSel = -1, cur = -1, groups = 0, catSel = -1;
  const params = new URLSearchParams(location.search);
  el.q.value = params.get('q') || '';
  catSel = KEYS.indexOf(params.get('cat') || '');

  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { if (es[0].isIntersecting) more(); }, { rootMargin: '900px 0px' }) : null;

  // Group the results under headings: by product when searching, by category when browsing
  function group(list, q) {
    const map = new Map(), qn = norm(q);
    list.forEach(r => {
      const k = (q || catSel >= 0) ? r.t : DB.types[r.t].cat;
      if (!map.has(k)) map.set(k, { k, items: [] });
      map.get(k).items.push(r);
    });
    const gs = [...map.values()];
    if (q || catSel >= 0) gs.sort((a, b) => ((norm(DB.types[a.k].en) === qn) ? 0 : 1) - ((norm(DB.types[b.k].en) === qn) ? 0 : 1) || b.items.length - a.items.length);
    else gs.sort((a, b) => a.k - b.k);
    const out = [];
    gs.forEach(g => g.items.forEach((r, n) => { r.g = g; r.head = n === 0; out.push(r); }));
    groups = gs.length;
    return out;
  }
  const groupLabel = (g, q) => (q || catSel >= 0 ? word(DB.types[g.k]) : CATS[g.k][L() === 'ta' ? 1 : 0]);

  function card(r, n) {
    const p = DB.photos[r.i], t = DB.types[r.t], extra = p.tags.length - 1;
    const first = n < 4;     // first row: load right away, the rest wait until near the screen
    return `<button type="button" class="sp-card" data-v="${n}" aria-label="${esc(word(t))}">` +
      `<span class="sp-img"><img src="${thumb(p)}" ${dims(p)} alt="${esc(t.en)} – Medavakkam store | ${esc(t.ta)}" ${first ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" onload="this.parentNode.classList.add('is-in')"></span>` +
      `<span class="sp-cap"><strong>${esc(word(t))}</strong>` +
      (extra > 0 ? `<small>${esc(STR.more[L()](extra))}</small>` : '') + '</span></button>';
  }
  function more() {
    if (shown >= view.length) return;
    const end = Math.min(view.length, shown + PAGE);
    let html = '';
    const q = el.q.value.trim();
    for (let n = shown; n < end; n++) {
      const r = view[n];
      if ((q || groups > 1) && r.head) html += `<h2 class="sp-group-h"><span>${esc(groupLabel(r.g, q))}</span><small>${esc(STR.inGroup[L()](r.g.items.length))}</small></h2>`;
      html += card(r, n);
    }
    grid.insertAdjacentHTML('beforeend', html);
    shown = end;
    if (!io && shown < view.length) more();
  }
  function renderFloors() {
    if (!el.floors) return;   // the floor filter was removed from the page
    const counts = [0, 0, 0];
    DB.photos.forEach(p => counts[p.fl]++);
    const opts = [[-1, STR.all[L()], DB.photos.length], ...[0, 1, 2].filter(i => counts[i]).map(i => [i, (L() === 'ta' ? FLOOR_TA : FLOOR_EN)[i], counts[i]])];
    el.floors.innerHTML = opts.map(o => `<button type="button" class="fchip${o[0] === floorSel ? ' is-on' : ''}" data-f="${o[0]}">${esc(o[1])} <small>${o[2]}</small></button>`).join('');
  }
  function renderCats() {
    if (!el.cats) return;
    const counts = new Array(KEYS.length).fill(0);
    DB.photos.forEach(p => counts[DB.types[p.main].cat]++);
    const opts = [[-1, STR.all[L()], DB.photos.length], ...KEYS.map((k, i) => [i, CATS[i][L() === 'ta' ? 1 : 0], counts[i]]).filter(o => o[2])];
    el.cats.innerHTML = opts.map(o => `<button type="button" class="fchip${o[0] === catSel ? ' is-on' : ''}" data-c="${o[0]}">${esc(o[1])} <small>${o[2]}</small></button>`).join('');
  }
  function renderTypes() {
    const top = DB.types.map((t, i) => [i, DB.count[i]]).filter(x => catSel < 0 || DB.types[x[0]].cat === catSel).sort((a, b) => b[1] - a[1]).slice(0, 22);
    const cq = norm(el.q.value);
    el.types.innerHTML = top.map(([i, c]) => `<button type="button" class="fchip fchip-sm${cq && cq === norm(DB.types[i].en) ? ' is-on' : ''}" data-t="${i}">${esc(word(DB.types[i]))} <small>${c}</small></button>`).join('');
    el.typesLabel.textContent = STR.popular[L()];
  }
  function run(keepScroll) {
    const q = el.q.value.trim();
    view = group(search(q, floorSel, catSel), q);
    grid.innerHTML = ''; shown = 0;
    more();
    el.clear.hidden = !q;
    el.status.textContent = q ? STR.forQ[L()](view.length, q) : STR.photos[L()](view.length);
    el.empty.hidden = view.length > 0;
    if (!view.length) {
      el.emptyMsg.textContent = STR.none[L()](q);
      el.emptyCta.textContent = STR.ask[L()];
      el.emptyCta.href = (typeof STORES !== 'undefined' ? STORES.medavakkam.wa : 'https://wa.me/919444577336') + '?text=' + encodeURIComponent(STR.askAbout[L()] + ' ' + q + '?');
    }
    renderTypes(); renderCats();
    const u = new URL(location.href);
    q ? u.searchParams.set('q', q) : u.searchParams.delete('q');
    catSel >= 0 ? u.searchParams.set('cat', KEYS[catSel]) : u.searchParams.delete('cat');
    u.searchParams.delete('photo');
    history.replaceState(null, '', u);
    if (!keepScroll) { const top = grid.getBoundingClientRect().top + scrollY - 190; if (scrollY > top) scrollTo({ top, behavior: 'smooth' }); }
  }
  function setQuery(v) { catSel = -1; el.q.value = v; run(); }

  // --- viewer -----------------------------------------------------------------
  function show(n) {
    if (n < 0 || n >= view.length) return;
    cur = n;
    const r = view[n], p = DB.photos[r.i], t = DB.types[r.t];
    el.img.classList.remove('is-in');
    el.img.onload = () => el.img.classList.add('is-in');
    el.img.src = large(p);
    el.img.alt = `${t.en} – Medavakkam store`;
    el.floor.textContent = L() === 'ta' ? 'மேடவாக்கம் கடை' : 'Medavakkam store';
    el.title.textContent = word(t);
    el.sub.textContent = STR.inPhoto[L()](p.tags.length);
    el.items.innerHTML = p.tags.slice().sort((a, b) => (b >> 2 === p.main) - (a >> 2 === p.main) || (b & 3) - (a & 3)).map(v => {
      const ty = DB.types[v >> 2], second = L() === 'ta' ? ty.en : ty.ta;
      return `<li><button type="button" data-t="${v >> 2}"><span><b>${esc(word(ty))}</b><small>${esc(second)} · ${esc(ty.tg)}</small></span><svg class="ico"><use href="#i-search"/></svg></button></li>`;
    }).join('');
    el.brands.innerHTML = p.br.map(b => `<button type="button" class="fchip fchip-sm" data-b="${esc(DB.brands[b].n)}">${esc(DB.brands[b].n)}</button>`).join('');
    const page = location.origin + location.pathname + '?photo=' + p.id;
    const wa = typeof STORES !== 'undefined' ? STORES.medavakkam.wa : 'https://wa.me/919444577336';
    el.wa.href = wa + '?text=' + encodeURIComponent(STR.msg.en(t.en, FLOOR_EN[p.fl], page));
    el.price.href = 'catalogue.html?q=' + encodeURIComponent(t.en.split(' / ')[0].replace(/\s*\(.*\)/, ''));
    el.map.href = typeof STORES !== 'undefined' ? STORES.medavakkam.map : '#';
    [n - 1, n + 1].forEach(k => { if (view[k]) new Image().src = large(DB.photos[view[k].i]); });
    const u = new URL(location.href); u.searchParams.set('photo', p.id); history.replaceState(null, '', u);
  }
  function openAt(n) { show(n); if (!el.dlg.open) el.dlg.showModal(); document.documentElement.classList.add('sp-lock'); }
  function closeViewer() { if (el.dlg.open) el.dlg.close(); }
  el.dlg.addEventListener('close', () => {
    document.documentElement.classList.remove('sp-lock');
    const u = new URL(location.href); u.searchParams.delete('photo'); history.replaceState(null, '', u);
  });
  $('#spvClose').onclick = closeViewer;
  $('#spvPrev').onclick = () => show(cur - 1);
  $('#spvNext').onclick = () => { if (cur + 1 >= shown) more(); show(cur + 1); };
  el.dlg.addEventListener('click', e => { if (e.target === el.dlg) closeViewer(); });
  el.dlg.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') show(cur - 1);
    if (e.key === 'ArrowRight') { if (cur + 1 >= shown) more(); show(cur + 1); }
  });
  let sx = 0;   // swipe on phones
  el.dlg.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  el.dlg.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 60 && e.target.closest('.spv-stage')) { dx < 0 ? $('#spvNext').click() : $('#spvPrev').click(); }
  }, { passive: true });
  el.items.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    closeViewer(); setQuery(DB.types[+b.dataset.t].en);
  });
  el.brands.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { closeViewer(); setQuery(b.dataset.b); } });

  // --- events -----------------------------------------------------------------
  grid.addEventListener('click', e => { const c = e.target.closest('.sp-card'); if (c) openAt(+c.dataset.v); });
  if (el.cats) el.cats.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; catSel = +b.dataset.c; run(); });
  if (el.floors) el.floors.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; floorSel = +b.dataset.f; renderFloors(); run(); });
  el.types.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setQuery(DB.types[+b.dataset.t].en); });
  let timer = 0;
  el.q.addEventListener('input', () => { catSel = -1; clearTimeout(timer); timer = setTimeout(run, 140); });
  el.q.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(timer); run(); el.q.blur(); } });
  el.clear.addEventListener('click', () => { setQuery(''); el.q.focus(); });
  if (typeof langHooks !== 'undefined') langHooks.push(() => { if (!DB) return; el.q.placeholder = STR.ph[L()]; renderFloors(); renderCats(); run(true); if (el.dlg.open) show(cur); });
  el.q.placeholder = STR.ph.en;

  load().then(() => {
    el.q.placeholder = STR.ph[L()];
    renderFloors(); renderCats(); run(true);
    if (io) io.observe(el.sentinel);
    const id = params.get('photo');
    if (id) { const k = view.findIndex(r => String(DB.photos[r.i].id) === id); if (k >= 0) openAt(k); }
  }).catch(() => { el.status.textContent = L() === 'ta' ? 'புகைப்படங்களை ஏற்ற முடியவில்லை. மீண்டும் முயலுங்கள்.' : 'Could not load the photos. Please try again.'; });
})();
