const LINKS = (typeof AVEN_LINKS !== 'undefined') ? AVEN_LINKS : {};
const CAL_LINKS = { trial: LINKS.calTrial, '30 min': LINKS.cal30, '45 min': LINKS.cal45, '60 min': LINKS.cal60, '30': LINKS.cal30, '45': LINKS.cal45, '60': LINKS.cal60 };
let calLoaded = false;
function loadCal() {
  if (calLoaded) return; calLoaded = true;
  (function (C, A, L) { let p = function (a, ar) { a.q.push(ar); }; let d = C.document; C.Cal = C.Cal || function () { let cal = C.Cal; let ar = arguments; if (!cal.loaded) { cal.ns = {}; cal.q = cal.q || []; d.head.appendChild(d.createElement("script")).src = A; cal.loaded = true; } if (ar[0] === L) { const api = function () { p(api, arguments); }; const namespace = ar[1]; api.q = api.q || []; if (typeof namespace === "string") { cal.ns[namespace] = cal.ns[namespace] || api; p(cal.ns[namespace], ar); p(cal, ["initNamespace", namespace]); } else p(cal, ar); return; } p(cal, ar); }; })(window, "https://app.cal.com/embed/embed.js", "init");
  Cal("init", { origin: "https://cal.com" });
}

// ---------- Mobile menu ----------
const toggle = document.querySelector('.nav-toggle');
const nav = document.querySelector('.nav');
if (toggle && nav) {
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open);
  });
}

// ---------- Links from config.js ----------
document.querySelectorAll('[data-link]').forEach(el => {
  const url = LINKS[el.dataset.link] || '';
  if (url) {
    el.href = url;
    if (/^https?:/.test(url)) { el.target = '_blank'; el.rel = 'noopener'; }
  } else if (el.hasAttribute('data-hide-empty')) {
    (el.closest('li') || el).hidden = true;
  } else {
    el.href = 'contact.html';
  }
});

document.querySelectorAll('.year').forEach(el => el.textContent = new Date().getFullYear());

// ---------- Cart ----------
const store = {
  get() { try { return JSON.parse(localStorage.getItem('aven-cart')) || []; } catch (e) { return memCart; } },
  set(v) { memCart = v; try { localStorage.setItem('aven-cart', JSON.stringify(v)); } catch (e) {} }
};
let memCart = [];

const drawer = document.querySelector('.cart-drawer');
const overlay = document.querySelector('.cart-overlay');

function openCart() {
  if (!drawer) return;
  drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false');
  overlay.hidden = false;
}
function closeCart() {
  if (!drawer) return;
  drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true');
  overlay.hidden = true;
}

function renderCart() {
  const cart = store.get();
  document.querySelectorAll('.cart-count').forEach(c => {
    c.textContent = cart.length;
    c.style.display = cart.length ? 'grid' : 'none';
  });
  if (!drawer) return;
  const list = drawer.querySelector('.cart-items');
  list.innerHTML = '';
  let total = 0;
  cart.forEach((it, i) => {
    total += Number(it.price);
    const li = document.createElement('li');
    li.innerHTML = `<div><b></b><span></span></div><div class="ci-right"><b>$${Number(it.price).toFixed(2)}</b><button type="button" aria-label="Remove">Remove</button></div>`;
    li.querySelector('div b').textContent = it.name;
    li.querySelector('div span').textContent = it.option;
    li.querySelector('button').addEventListener('click', () => {
      const c = store.get(); c.splice(i, 1); store.set(c); renderCart();
    });
    list.appendChild(li);
  });
  drawer.querySelector('.cart-empty').style.display = cart.length ? 'none' : 'block';
  drawer.querySelector('.cart-foot').style.display = cart.length ? 'block' : 'none';
  drawer.querySelector('.cart-total b').textContent = '$' + total.toFixed(2);
  const pay = drawer.querySelector('.cart-checkout');
  if (LINKS.paypalMe) {
    pay.href = `https://www.paypal.me/${LINKS.paypalMe}/${total.toFixed(2)}USD`;
    pay.target = '_blank'; pay.rel = 'noopener';
  } else {
    pay.href = 'contact.html';
  }
  const ps = drawer.querySelector('.cart-paystack');
  const rate = Number(LINKS.usdToZar);
  if (LINKS.paystackKey && rate > 0 && cart.length) {
    ps.hidden = false;
    ps.querySelector('.zar').textContent = 'R' + (total * rate).toFixed(2);
  } else {
    ps.hidden = true;
  }
}

// ---------- Paystack card payments (charged in ZAR) ----------
function loadPaystack() {
  return new Promise((resolve, reject) => {
    if (window.PaystackPop) return resolve();
    const sc = document.createElement('script');
    sc.src = 'https://js.paystack.co/v2/inline.js';
    sc.onload = resolve; sc.onerror = reject;
    document.head.appendChild(sc);
  });
}
function lessonType(cart) {
  const first = cart[0] || {};
  if (/trial/i.test(first.name || '')) return 'trial';
  const m = String(first.option || '').match(/(30|45|60) min/);
  return m ? m[1] : '60';
}
function paymentDone() {
  const cartNow = store.get();
  const hasCourse = cartNow.some(i => /course|pack/i.test(i.option));
  const msg = drawer.querySelector('.done-msg');
  msg.textContent = hasCourse
    ? 'Your lesson time is confirmed where you chose one. For your course or lesson pack, check your email: your welcome message and personal booking link arrive within 24 hours.'
    : 'Your lesson is confirmed. Your lesson link arrives by email.';
  store.set([]); renderCart();
  drawer.querySelector('.cart-empty').style.display = 'none';
  drawer.querySelector('.cart-foot').style.display = 'block';
  drawer.querySelectorAll('.cart-total,.cart-email-label,.cart-email,.cart-checkout,.cart-paystack,.cart-help').forEach(el => el.style.display = 'none');
  drawer.querySelector('.cart-done').hidden = false;
}
drawer?.querySelector('.cart-paystack')?.addEventListener('click', async () => {
  const emailEl = drawer.querySelector('.cart-email');
  const email = emailEl.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { emailEl.focus(); emailEl.classList.add('invalid'); return; }
  emailEl.classList.remove('invalid');
  const cart = store.get();
  const totalUsd = cart.reduce((a, it) => a + Number(it.price), 0);
  const cents = Math.round(totalUsd * Number(LINKS.usdToZar) * 100);
  try {
    await loadPaystack();
    const popup = new PaystackPop();
    popup.newTransaction({
      key: LINKS.paystackKey,
      email,
      amount: cents,
      currency: 'ZAR',
      metadata: { custom_fields: [{ display_name: 'Order', variable_name: 'order', value: cart.map(i => `${i.name} (${i.option})`).join('; ') }] },
      onSuccess: () => paymentDone(),
      onCancel: () => {}
    });
  } catch (e) {
    drawer.querySelector('.cart-help').textContent = 'Card payments could not load right now. Please try PayPal, or contact us.';
  }
});

function addItem(item) {
  const c = store.get(); c.push(item); store.set(c);
  renderCart(); openCart();
}

// Picker: individual lesson by length, with optional 5 or 10-lesson packs
const pOverlay = document.querySelector('.picker-overlay');
const PACKS = [null, ['5-lesson pack', 'save 5%'], ['10-lesson pack', 'save 10%']];
let pCard = null, pMode = 'simple', pData = null;
const money = n => 'US$' + Number(n).toFixed(2);

function option(type, name, label, price, checked) {
  const l = document.createElement('label');
  l.innerHTML = `<input type="${type}" name="${name}" ${checked ? 'checked' : ''}><span><b></b><em></em></span>`;
  l.querySelector('input').value = label;
  l.querySelector('b').textContent = label;
  l.querySelector('em').textContent = price;
  return l;
}
function current() {
  const len = pOverlay.querySelector('.len-opts input:checked');
  if (pMode === 'simple') return { option: len.value, price: Number(len.dataset.price) };
  const pack = pOverlay.querySelector('.pack-opts input:checked');
  if (!pack) return { option: `${len.value} · Individual lesson`, price: pData[len.value][0] };
  const i = Number(pack.dataset.i);
  return { option: `${len.value} · ${PACKS[i][0]}`, price: pData[len.value][i] };
}
function refresh() {
  if (pMode === 'packs') {
    const len = pOverlay.querySelector('.len-opts input:checked').value;
    pOverlay.querySelectorAll('.pack-opts label').forEach(l => {
      const i = Number(l.querySelector('input').dataset.i);
      const count = i === 1 ? 5 : 10;
      const saved = count * pData[len][0] - pData[len][i];
      const b = l.querySelector('b');
      b.textContent = `${count} lessons (${len}) `;
      const tag = document.createElement('span'); tag.className = 'save-tag'; tag.textContent = i === 1 ? '5% OFF' : '10% OFF';
      b.appendChild(tag);
      const sub = document.createElement('small'); sub.className = 'save-amt'; sub.textContent = `You save ${money(saved)}`;
      b.appendChild(sub);
      l.querySelector('em').textContent = money(pData[len][i]);
    });
  }
  pOverlay.querySelector('.picker-add').textContent = needsTime()
    ? `Next: choose your time · ${money(current().price)}`
    : `Add to cart · ${money(current().price)}`;
}
function needsTime() {
  if (pMode !== 'packs') return false;
  return !pOverlay.querySelector('.pack-opts input:checked');
}
function showOptionsView() {
  pOverlay.querySelector('.picker').classList.remove('wide');
  pOverlay.querySelectorAll('.picker > :not(.picker-cal-step)').forEach(el => el.style.display = '');
  pOverlay.querySelector('.picker-cal-step').hidden = true;
  if (pCard && pCard.id === 'trial') closePicker();
}
function openPicker(card) {
  pCard = card;
  pOverlay.querySelector('.picker').classList.remove('wide');
  pOverlay.querySelectorAll('.picker > :not(.picker-cal-step)').forEach(el => el.style.display = '');
  pOverlay.querySelector('.picker-cal-step').hidden = true;
  pOverlay.querySelector('.picker-sub').textContent = card.dataset.name;
  const lenBox = pOverlay.querySelector('.len-opts');
  const packBox = pOverlay.querySelector('.pack-opts');
  lenBox.innerHTML = ''; packBox.innerHTML = '';
  if (card.dataset.prices) {
    pMode = 'packs';
    pData = JSON.parse(card.dataset.prices);
    const lens = Object.keys(pData);
    lens.forEach((len, i) => lenBox.appendChild(option('radio', 'len', len, money(pData[len][0]), i === lens.length - 1)));
    [1, 2].forEach(i => {
      const l = option('checkbox', 'pack', PACKS[i][0], '', false);
      l.querySelector('input').dataset.i = i;
      l.classList.add('pack');
      l.querySelector('span').insertAdjacentHTML('beforeend', '');
      packBox.appendChild(l);
    });
    // only one pack at a time; click again to remove it
    packBox.querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => {
      if (inp.checked) packBox.querySelectorAll('input').forEach(o => { if (o !== inp) o.checked = false; });
    }));
    pOverlay.querySelector('.len-label').textContent = 'Individual lesson';
    pOverlay.querySelector('.pack-label').hidden = false;
  } else {
    pMode = 'simple';
    const opts = card.dataset.options.split(';').map(o => o.split('|'));
    opts.forEach(([lab, price], i) => {
      const l = option('radio', 'len', lab, money(price), i === 0);
      l.querySelector('input').dataset.price = price;
      lenBox.appendChild(l);
    });
    pOverlay.querySelector('.len-label').textContent = 'Choose an option';
    pOverlay.querySelector('.pack-label').hidden = true;
  }
  pOverlay.querySelectorAll('input').forEach(i => i.addEventListener('change', refresh));
  refresh();
  pOverlay.hidden = false;
  lenBox.querySelector('input:checked').focus();
}
function closePicker() { if (pOverlay) pOverlay.hidden = true; }
pOverlay?.querySelector('.picker-close').addEventListener('click', closePicker);
pOverlay?.addEventListener('click', e => { if (e.target === pOverlay) closePicker(); });
pOverlay?.querySelector('.picker-add').addEventListener('click', () => {
  const c = current();
  const item = { name: pCard.dataset.name, option: c.option, price: c.price };
  if (needsTime()) {
    const len = pOverlay.querySelector('.len-opts input:checked').value;
    showTimeStep(len, item);
  } else {
    addItem(item);
    closePicker();
  }
});
pOverlay?.querySelector('.picker-back').addEventListener('click', showOptionsView);

// ---------- Pick a time (Cal.com) before checkout ----------
let pendingItem = null, calTimer = null, calHooked = false;
function fmtTime(iso) {
  try { return new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return ''; }
}
function finishWithTime(when) {
  if (!pendingItem) return;
  const item = Object.assign({}, pendingItem);
  item.option += when ? ` · ${when}` : ' · time chosen';
  pendingItem = null;
  clearTimeout(calTimer);
  addItem(item);
  closePicker();
}
function showTimeStep(lenKey, item) {
  const link = CAL_LINKS[lenKey];
  if (!link) { addItem(item); closePicker(); return; }
  pendingItem = item;
  const picker = pOverlay.querySelector('.picker');
  picker.classList.add('wide');
  picker.querySelectorAll(':scope > :not(.picker-cal-step):not(.picker-close)').forEach(el => el.style.display = 'none');
  const step = pOverlay.querySelector('.picker-cal-step');
  step.hidden = false;
  const box = document.getElementById('picker-cal-inline');
  box.innerHTML = '';
  pOverlay.hidden = false;
  loadCal();
  if (!calHooked) {
    calHooked = true;
    const done = e => {
      const d = (e && e.detail && e.detail.data) || {};
      const start = d.startTime || d.date || (d.booking && d.booking.startTime);
      finishWithTime(start ? fmtTime(start) : '');
    };
    Cal("on", { action: "bookingSuccessfulV2", callback: done });
    Cal("on", { action: "bookingSuccessful", callback: done });
  }
  Cal("inline", { elementOrSelector: "#picker-cal-inline", calLink: link, layout: "month_view",
    config: { notes: `${item.name} – ${item.option}`, layout: "month_view" } });
  Cal("ui", { styles: { branding: { brandColor: "#2f5bdc" } }, hideEventTypeDetails: true, layout: "month_view" });
  clearTimeout(calTimer);
  calTimer = setTimeout(() => {
    if (box.querySelector('iframe')) return;
    box.innerHTML = '<div class="sched-empty"><b>Open the calendar to pick your time</b><p>The calendar is taking a while to load here. Open it in a new tab, book your time, then come back and continue.</p><a class="btn btn-ghost btn-sm" target="_blank" rel="noopener">Open booking calendar</a><button class="btn btn-blue btn-sm" type="button">I\'ve booked my time, continue</button></div>';
    box.querySelector('a').href = 'https://cal.com/' + link;
    box.querySelector('button').addEventListener('click', () => finishWithTime(''));
  }, 8000);
}

// ---------- Course details popup (Programs page) ----------
const COURSE_INFO = {
  foundations: { intro: 'For complete beginners. Learn to introduce yourself, talk about your family and your day, and manage simple everyday conversations.',
    cando: ['Introduce yourself and spell your name', 'Talk about your family, job and home', 'Describe your daily routine and tell the time', 'Say what you like and order in a café'] },
  everyday: { intro: 'Build on the basics and start talking about everyday life: routines, shopping, food, directions and plans.',
    cando: ['Talk about what you did last weekend', 'Shop, order food and ask for directions', 'Describe people, places and your routine in more detail', 'Make simple plans with friends'] },
  reallife: { intro: 'Handle real situations with confidence: travel, appointments and natural small talk.',
    cando: ['Get around when you travel: hotels, transport, tickets', 'Make appointments and simple phone calls', 'Make small talk with colleagues and neighbours', 'Describe past experiences in a simple story'] },
  growing: { intro: 'Move into independent speaking: share experiences and opinions and keep a conversation going.',
    cando: ['Tell a story about something that happened to you', 'Give your opinion and say why', 'Keep a conversation going on familiar topics', 'Deal with most situations when you travel'] },
  expressing: { intro: 'Explain, compare and give reasons in detail, so people understand exactly what you mean.',
    cando: ['Explain a problem and suggest solutions', 'Compare options and give clear reasons', 'Agree and disagree politely', 'Describe your plans, hopes and ambitions'] },
  speaking: { intro: 'Speak fluently on a wide range of topics with less hesitation, at work and in daily life.',
    cando: ['Discuss a wide range of topics fluently', 'Present and defend your point of view', 'Follow and join fast, natural conversations', 'Handle unexpected questions with confidence'] },
  confident: { intro: 'Polish your English to speak accurately and persuasively in any situation.',
    cando: ['Speak accurately with a wide range of vocabulary', 'Persuade, negotiate and debate', 'Adjust your tone for formal and informal situations', 'Give clear, well-organised talks and presentations'] },
  ielts: { intro: 'A structured 12-week plan for the IELTS exam, focused on the speaking and writing tasks where personal feedback helps most.',
    cando: ['Answer all three Speaking test parts with confidence', 'Plan and write Task 1 and Task 2 answers', 'Use exam strategies for Listening and Reading', 'Know your likely band score before test day'],
    included: ['36 one-to-one lessons, 60 minutes each', 'Standard pace: 3 lessons a week for 12 weeks, or Relaxed: 2 a week for 18 weeks', 'Complete your course within 6 months', 'Speaking and writing practice for every task type', 'Mock tests with band-score feedback', 'Personal workbook with marked homework'] }
};
const LEVEL_INCLUDED = ['36 one-to-one lessons, 60 minutes each', 'Standard pace: 3 lessons a week for 12 weeks, or Relaxed: 2 a week for 18 weeks', 'Complete your course within 6 months', 'Personal shared workbook with weekly homework, marked by Nozizwe', 'Progress check halfway through', 'End-of-level speaking test and certificate', 'Your lessons and progress in your student portal'];
const cOverlay = document.querySelector('.course-overlay');
let cCard = null;
function courseItem(card) {
  const [option, price] = card.dataset.options.split(';')[0].split('|');
  return { name: card.dataset.name, option, price };
}
function openCourse(card) {
  const info = COURSE_INFO[card.id]; if (!cOverlay || !info) return false;
  cCard = card;
  const item = courseItem(card);
  cOverlay.querySelector('.cm-lvl').textContent = card.querySelector('.lvl').textContent;
  cOverlay.querySelector('#cm-title').textContent = card.querySelector('h3').textContent;
  cOverlay.querySelector('.cm-intro').textContent = info.intro;
  const fill = (sel, arr) => { const ul = cOverlay.querySelector(sel); ul.innerHTML = ''; arr.forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); }); };
  fill('.cm-included', info.included || LEVEL_INCLUDED);
  fill('.cm-cando', info.cando);
  cOverlay.querySelector('.cm-step-end').innerHTML = card.id === 'ielts'
    ? '<b>Mock test and feedback</b> to see your likely band score before the exam.'
    : '<b>Final speaking test:</b> pass, get your certificate, and move up to the next level.';
  cOverlay.querySelector('.cm-price').textContent = money(item.price).replace('.00', '');
  cOverlay.querySelector('.cm-per').textContent = 'about ' + money(item.price / 36) + ' per lesson';
  cOverlay.querySelector('.cm-enrol').textContent = 'Enrol now · ' + money(item.price).replace('.00', '');
  cOverlay.hidden = false;
  cOverlay.querySelector('.cm-close').focus();
  return true;
}
function closeCourse() { if (cOverlay) cOverlay.hidden = true; }
cOverlay?.querySelector('.cm-close').addEventListener('click', closeCourse);
cOverlay?.addEventListener('click', e => { if (e.target === cOverlay) closeCourse(); });
cOverlay?.querySelector('.cm-enrol').addEventListener('click', () => { closeCourse(); addItem(courseItem(cCard)); });
document.querySelectorAll('.course-more').forEach(b => b.addEventListener('click', () => openCourse(b.closest('.course'))));
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCourse(); });

document.querySelectorAll('.book-now').forEach(btn => {
  btn.addEventListener('click', () => {
    const card = btn.closest('[data-options],[data-prices]');
    if (card.classList.contains('course') && openCourse(card)) return;
    if (!card.dataset.prices) {
      const opts = card.dataset.options.split(';').map(o => o.split('|'));
      if (opts.length === 1) {
        const item = { name: card.dataset.name, option: opts[0][0], price: opts[0][1] };
        if (card.id === 'trial' && pOverlay && CAL_LINKS.trial) { pCard = card; showTimeStep('trial', item); return; }
        addItem(item); return;
      }
    }
    if (pOverlay) openPicker(card);
  });
});

document.querySelectorAll('.cart-btn').forEach(b => b.addEventListener('click', openCart));
document.querySelector('.cart-close')?.addEventListener('click', closeCart);
overlay?.addEventListener('click', closeCart);
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeCart(); closePicker(); } });

renderCart();

// Trial button from other pages: add the trial and open the cart
if (location.hash === '#trial-checkout') {
  history.replaceState(null, '', location.pathname + '#trial');
  const trialBtn = document.querySelector('#trial .book-now');
  if (trialBtn && CAL_LINKS.trial) trialBtn.click();
  else {
    const c = store.get();
    if (!c.some(i => i.name === 'Trial Lesson')) { c.push({ name: 'Trial Lesson', option: '30 min', price: '4.99' }); store.set(c); }
    renderCart(); openCart();
  }
}

// ---------- Schedule page: Cal.com calendar ----------
const calBox = document.getElementById('cal-inline');
if (calBox) {
  const links = { trial: LINKS.calTrial, '30': LINKS.cal30, '45': LINKS.cal45, '60': LINKS.cal60 };
  const tabs = document.querySelectorAll('.sched-tabs button');
  const available = Object.keys(links).filter(k => links[k]);
  tabs.forEach(t => { if (!links[t.dataset.type]) t.hidden = true; });
  let fallbackTimer = null;
  function fallback(type) {
    // If the calendar can't load (blocked or slow connection), offer a direct link
    if (calBox.querySelector('iframe')) return;
    calBox.innerHTML = '<div class="sched-empty"><b>Open the booking calendar</b><p>The calendar is taking a while to load here. You can open it in a new tab instead.</p><a class="btn btn-blue btn-sm" target="_blank" rel="noopener">Open booking calendar</a></div>';
    calBox.querySelector('a').href = 'https://cal.com/' + links[type];
  }
  function show(type) {
    tabs.forEach(t => t.setAttribute('aria-selected', t.dataset.type === type));
    calBox.innerHTML = '';
    clearTimeout(fallbackTimer);
    fallbackTimer = setTimeout(() => fallback(type), 8000);
    loadCal();
    Cal("inline", { elementOrSelector: "#cal-inline", calLink: links[type], layout: "month_view" });
    Cal("ui", { styles: { branding: { brandColor: "#2f5bdc" } }, hideEventTypeDetails: false, layout: "month_view" });
  }
  if (available.length) {
    const wanted = location.hash.slice(1);
    show(available.includes(wanted) ? wanted : available[available.length - 1]);
    tabs.forEach(t => t.addEventListener('click', () => show(t.dataset.type)));
  } else {
    document.querySelector('.sched-tabs').hidden = true;
  }
}

// ---------- Student reviews (approved in the admin page; reviews.json is an optional extra) ----------
const reviewsBox = document.getElementById('reviews');
if (reviewsBox) {
  const sbRest = (LINKS.supabaseUrl && LINKS.supabaseKey)
    ? fetch(LINKS.supabaseUrl + '/rest/v1/reviews?select=rating,name,country,lesson,review&approved=eq.true&order=created_at.desc&limit=12',
        { headers: { apikey: LINKS.supabaseKey } })
        .then(r => r.ok ? r.json() : []).then(l => l.map(x => ({ rating: x.rating, name: x.name, country: x.country, lesson: x.lesson, text: x.review })))
        .catch(() => [])
    : Promise.resolve([]);
  Promise.all([
    fetch('reviews.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : []).catch(() => []),
    sbRest
  ])
    .then(([a, b]) => (Array.isArray(a) ? a : []).concat(b))
    .then(list => {
      if (!Array.isArray(list) || !list.length) return;
      document.getElementById('reviews-empty').hidden = true;
      list.forEach(rv => {
        const n = Math.max(1, Math.min(5, Number(rv.rating) || 5));
        const card = document.createElement('article');
        card.className = 'review';
        card.innerHTML = '<div class="review-stars"></div><p class="review-text"></p><div class="review-who"><b></b><span></span></div>';
        card.querySelector('.review-stars').textContent = '★'.repeat(n) + '☆'.repeat(5 - n);
        card.querySelector('.review-stars').setAttribute('aria-label', n + ' out of 5 stars');
        card.querySelector('.review-text').textContent = '"' + (rv.text || '') + '"';
        card.querySelector('.review-who b').textContent = rv.name || 'Student';
        card.querySelector('.review-who span').textContent = [rv.country, rv.lesson].filter(Boolean).join(' · ');
        reviewsBox.appendChild(card);
      });
      const avg = list.reduce((a, r) => a + (Number(r.rating) || 0), 0) / list.length;
      const avgEl = document.querySelector('.reviews-avg');
      avgEl.textContent = `★ ${avg.toFixed(1)} out of 5 from ${list.length} review${list.length > 1 ? 's' : ''}`;
      avgEl.hidden = false;
    });
}

// Show card logos only once Paystack card payments are connected
if (LINKS.paystackKey && Number(LINKS.usdToZar) > 0) {
  document.querySelectorAll('.card-icons').forEach(el => el.hidden = false);
}

/* Email subject for Netlify form notifications: "New registration: Name" */
document.querySelectorAll('input[name="subject"][data-subject]').forEach(function(sub){
  var form = sub.form, nameInput = form && form.querySelector('[name="name"]');
  if (!form || !nameInput) return;
  var update = function(){ var n = nameInput.value.trim(); sub.value = sub.dataset.subject + (n ? ': ' + n : '') + ' | Aven English'; };
  nameInput.addEventListener('input', update);
  form.addEventListener('submit', update);
});

/* Posts: filter festivals by region */
(function(){
  var chips = document.querySelectorAll('.chip[data-region]');
  if (!chips.length) return;
  var cards = document.querySelectorAll('.post-card'), none = document.querySelector('.posts-none');
  chips.forEach(function(chip){
    chip.addEventListener('click', function(){
      chips.forEach(function(c){ c.classList.toggle('on', c === chip); });
      var r = chip.dataset.region, shown = 0;
      cards.forEach(function(card){
        var ok = !r || card.dataset.regions.split('|').indexOf(r) > -1;
        card.hidden = !ok; if (ok) shown++;
      });
      if (none) none.hidden = shown > 0;
    });
  });
})();

/* Contact: preselect topic from link, e.g. contact.html?interest=festival */
(function(){
  var sel = document.getElementById('interest'); if (!sel) return;
  if (/[?&]interest=festival/.test(location.search)) {
    sel.value = 'Suggest a festival';
    var msg = document.getElementById('message');
    if (msg && !msg.value) msg.placeholder = 'Which festival, which country, and how do you celebrate it?';
  }
})();

/* Header: "Log in" + "Sign up" when logged out, "My account" when logged in.
   Reads the saved login from this browser only; no extra downloads. */
window.avenHeader = function(forceLoggedIn){
  var actions = document.querySelector('.header-actions');
  var btn = actions && actions.querySelector('.account-btn');
  if (!btn) return;
  var loggedIn = !!forceLoggedIn;
  if (!loggedIn) try {
    var ref = ((LINKS.supabaseUrl || '').match(/https:\/\/([^.]+)\./) || [])[1];
    var raw = ref && localStorage.getItem('sb-' + ref + '-auth-token');
    if (raw) { var s = JSON.parse(raw); loggedIn = !!(s && (s.refresh_token || (s.currentSession && s.currentSession.refresh_token))); }
  } catch (e) {}
  var link = actions.querySelector('.login-link');
  if (loggedIn) {
    btn.textContent = 'My account'; btn.href = 'account.html';
    if (link) link.remove();
  } else {
    btn.textContent = 'Sign up'; btn.href = 'signup.html';
    if (!link) {
      link = document.createElement('a');
      link.className = 'login-link'; link.href = 'login.html'; link.textContent = 'Log in';
      actions.insertBefore(link, btn);
    }
  }
};
window.avenHeader();

/* Contact and review forms: saved to Supabase (only the admin can read them). */
(function(){
  var URL_ = LINKS.supabaseUrl, KEY = LINKS.supabaseKey;
  document.querySelectorAll('form[data-table]').forEach(function(form){
    form.addEventListener('submit', function(e){
      e.preventDefault();
      if (form.elements['bot-field'] && form.elements['bot-field'].value) { location.href = form.getAttribute('action'); return; }
      var btn = form.querySelector('button[type="submit"]'), out = form.querySelector('.form-error');
      var data = {};
      form.dataset.fields.split(',').forEach(function(k){
        var el = form.elements[k]; if (!el) return;
        if (el.type === 'checkbox') data[k] = el.checked;
        else if (k === 'rating') { var c = form.querySelector('[name="rating"]:checked'); data[k] = c ? Number(c.value) : null; }
        else data[k] = (el.value || '').trim();
      });
      if (!URL_ || !KEY) { if (out) { out.hidden = false; out.textContent = 'Sorry, the form is not working right now. Please email nozizwe@avenenglish.com or message us on WhatsApp.'; } return; }
      var label = btn.textContent; btn.disabled = true; btn.textContent = 'Sending…'; if (out) out.hidden = true;
      fetch(URL_ + '/rest/v1/' + form.dataset.table, {
        method: 'POST',
        headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(data)
      }).then(function(r){
        if (!r.ok) throw new Error('HTTP ' + r.status);
        location.href = form.getAttribute('action');
      }).catch(function(){
        btn.disabled = false; btn.textContent = label;
        if (out) { out.hidden = false; out.textContent = 'Sorry, your message could not be sent. Please check your internet connection and try again, or email nozizwe@avenenglish.com.'; }
      });
    });
  });
})();
