/* =========================================================
   AVEN ENGLISH – STUDENT ACCOUNTS
   Used by: signup, login, reset, account and admin pages.
   Needs config.js (supabaseUrl + supabaseKey) and the
   Supabase library loaded before this file.
   ========================================================= */
(function () {
  var cfg = (typeof AVEN_LINKS !== 'undefined') ? AVEN_LINKS : {};
  var SITE = location.origin;
  var sb = (window.supabase && cfg.supabaseUrl && cfg.supabaseKey)
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey)
    : null;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function msg(el, text, kind) {
    if (!el) return;
    el.textContent = text || '';
    el.className = 'auth-msg' + (kind ? ' ' + kind : '');
    el.hidden = !text;
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || 'Please wait…'; btn.disabled = true; }
    else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
  }
  function friendly(err) {
    var m = (err && err.message) || String(err || '');
    if (/already registered|already been registered|user already exists/i.test(m)) return 'This email already has an account. Please log in instead, or reset your password.';
    if (/invalid login credentials/i.test(m)) return 'The email or password is not correct. Please try again.';
    if (/email not confirmed/i.test(m)) return 'Please confirm your email first. Check your inbox (and spam folder) for the link we sent you.';
    if (/password should be|at least 8|weak password/i.test(m)) return 'Please choose a stronger password: at least 8 characters.';
    if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a few minutes and try again.';
    if (/failed to fetch|network/i.test(m)) return 'We could not connect. Please check your internet connection and try again.';
    return m || 'Something went wrong. Please try again.';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Show/hide password buttons
  document.querySelectorAll('[data-toggle-pw]').forEach(function (b) {
    b.addEventListener('click', function () {
      var input = document.getElementById(b.dataset.togglePw);
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      b.textContent = show ? 'Hide' : 'Show';
    });
  });

  if (sb) {
    window.__avenAuth = true;
    sb.auth.onAuthStateChange(function (ev, session) { if (window.avenHeader) window.avenHeader(!!session); });
  }
  if (!sb) {
    msg($('.auth-msg'), 'Student accounts are not available right now. Please contact us on WhatsApp or email.', 'error');
    return;
  }

  /* ---------- Register ---------- */
  var signup = $('#signup-form');
  if (signup) {
    signup.addEventListener('submit', async function (e) {
      e.preventDefault();
      var out = $('.auth-msg', signup), btn = $('button[type="submit"]', signup);
      var f = signup.elements;
      if (f['bot-field'] && f['bot-field'].value) return;
      var pwEl = document.getElementById('s-pw');
      if (pwEl.value.length < 8) { msg(out, 'Please choose a password with at least 8 characters.', 'error'); return; }
      busy(btn, true, 'Creating your account…'); msg(out, '');
      var data = {
        full_name: f.name.value.trim(), whatsapp: f.whatsapp.value.trim(), country: f.country.value.trim(),
        level: f.level.value, goal: f.goal.value, for_child: f['registering-for-child'].checked
      };
      var email = f.email.value.trim();
      var res = await sb.auth.signUp({
        email: email, password: pwEl.value,
        options: { data: data, emailRedirectTo: SITE + '/account.html' }
      });
      // Supabase hides "email already used" on purpose: it returns a user with no identities.
      if (!res.error && res.data && res.data.user && res.data.user.identities && res.data.user.identities.length === 0) {
        res.error = { message: 'User already registered' };
      }
      if (res.error) { busy(btn, false); msg(out, friendly(res.error), 'error'); return; }

      if (res.data.session) { location.href = 'account.html?welcome=1'; return; }
      // Email confirmation is on: show a clear next step right here.
      signup.hidden = true;
      var done = document.getElementById('signup-done');
      done.querySelector('.done-email').textContent = email;
      done.hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- Log in ---------- */
  var login = $('#login-form');
  if (login) {
    sb.auth.getSession().then(function (r) { if (r.data.session) location.replace('account.html'); });
    login.addEventListener('submit', async function (e) {
      e.preventDefault();
      var out = $('.auth-msg', login), btn = $('button[type="submit"]', login);
      busy(btn, true, 'Logging in…'); msg(out, '');
      var r = await sb.auth.signInWithPassword({ email: login.elements.email.value.trim(), password: login.elements.password.value });
      if (r.error) { busy(btn, false); msg(out, friendly(r.error), 'error'); return; }
      var next = new URLSearchParams(location.search).get('next');
      location.href = (next === 'admin') ? 'admin.html' : 'account.html';
    });
    var forgot = $('#forgot-link');
    if (forgot) forgot.addEventListener('click', async function (e) {
      e.preventDefault();
      var out = $('.auth-msg', login), email = login.elements.email.value.trim();
      if (!email) { msg(out, 'Type your email address above first, then click "Forgot password?" again.', 'error'); login.elements.email.focus(); return; }
      var r = await sb.auth.resetPasswordForEmail(email, { redirectTo: SITE + '/reset.html' });
      if (r.error) { msg(out, friendly(r.error), 'error'); return; }
      msg(out, 'If there is an account for ' + email + ', we have sent a link to reset your password. Please check your inbox and spam folder.', 'ok');
    });
  }

  /* ---------- Set a new password ---------- */
  var reset = $('#reset-form');
  if (reset) {
    var out = $('.auth-msg', reset);
    sb.auth.getSession().then(function (r) {
      if (!r.data.session) msg(out, 'This reset link has expired or was already used. Please go to Log in and click "Forgot password?" again.', 'error');
    });
    reset.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = $('button[type="submit"]', reset), pw = reset.elements.password.value;
      if (pw.length < 8) { msg(out, 'Please choose a password with at least 8 characters.', 'error'); return; }
      busy(btn, true, 'Saving…');
      var r = await sb.auth.updateUser({ password: pw });
      if (r.error) { busy(btn, false); msg(out, friendly(r.error), 'error'); return; }
      msg(out, 'Your new password is saved. Taking you to your account…', 'ok');
      setTimeout(function () { location.href = 'account.html'; }, 1500);
    });
  }

  /* ---------- Log out buttons ---------- */
  document.querySelectorAll('[data-logout]').forEach(function (b) {
    b.addEventListener('click', async function (e) {
      e.preventDefault();
      await sb.auth.signOut();
      location.href = 'index.html';
    });
  });

  /* ---------- My account ---------- */
  var account = $('#account');
  if (account) {
    (async function () {
      var s = await sb.auth.getSession();
      if (!s.data.session) { location.replace('login.html'); return; }
      var user = s.data.session.user;
      var r = await sb.from('students').select('*').eq('id', user.id).maybeSingle();
      var st = r.data || {};
      var first = (st.full_name || '').split(/\s+/)[0] || 'there';
      var isNew = /welcome=1/.test(location.search) || /type=signup/.test(location.hash) || (Date.now() - new Date(st.created_at || 0).getTime() < 15 * 60 * 1000);
      $('#acc-hello').textContent = (isNew ? 'Welcome to Aven English, ' : 'Hi ') + first + '!';
      $('#acc-email').textContent = user.email;
      var form = $('#profile-form');
      ['full_name', 'whatsapp', 'country', 'level', 'goal'].forEach(function (k) { if (st[k] != null) form.elements[k].value = st[k]; });
      form.elements.for_child.checked = !!st.for_child;
      if (r.error) msg($('.auth-msg', form), 'We could not load your details right now. Please refresh the page.', 'error');
      account.hidden = false;
      $('.auth-loading') && ($('.auth-loading').hidden = true);

      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var btn = $('button[type="submit"]', form), out = $('.auth-msg', form);
        busy(btn, true, 'Saving…');
        var u = await sb.from('students').update({
          full_name: form.elements.full_name.value.trim(), whatsapp: form.elements.whatsapp.value.trim(),
          country: form.elements.country.value.trim(), level: form.elements.level.value,
          goal: form.elements.goal.value, for_child: form.elements.for_child.checked
        }).eq('id', user.id);
        busy(btn, false);
        if (u.error) msg(out, friendly(u.error), 'error');
        else { msg(out, 'Your details are saved.', 'ok'); $('#acc-hello').textContent = 'Hi ' + (form.elements.full_name.value.trim().split(/\s+/)[0] || 'there') + '!'; }
      });

      var isAdmin = await sb.rpc('is_admin');
      if (isAdmin.data === true) { var a = $('#admin-link'); if (a) a.hidden = false; }
    })();
  }

  /* ---------- Admin: student list ---------- */
  var admin = $('#admin');
  if (admin) {
    (async function () {
      var s = await sb.auth.getSession();
      if (!s.data.session) { location.replace('login.html?next=admin'); return; }
      var ok = await sb.rpc('is_admin');
      $('.auth-loading').hidden = true;
      if (ok.data !== true) { $('#admin-denied').hidden = false; return; }
      var r = await sb.from('students').select('*').order('created_at', { ascending: false });
      admin.hidden = false;
      if (r.error) { msg($('.auth-msg', admin), friendly(r.error), 'error'); return; }
      var rows = r.data || [];
      var tbody = $('#student-rows'), search = $('#student-search'), count = $('#student-count');
      function fmt(d) { return new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
      function draw() {
        var q = (search.value || '').toLowerCase();
        var list = rows.filter(function (x) { return !q || [x.full_name, x.email, x.country, x.goal, x.level, x.whatsapp].join(' ').toLowerCase().indexOf(q) > -1; });
        count.textContent = list.length + (list.length === 1 ? ' student' : ' students') + (q ? ' found' : ' registered');
        tbody.innerHTML = list.map(function (x) {
          var wa = x.whatsapp ? '<a href="https://wa.me/' + esc(x.whatsapp.replace(/\D/g, '')) + '" target="_blank" rel="noopener">' + esc(x.whatsapp) + '</a>' : '–';
          return '<tr><td data-l="Name"><b>' + esc(x.full_name || '–') + '</b>' + (x.for_child ? ' <span class="tag">Parent</span>' : '') + '</td>' +
            '<td data-l="Email"><a href="mailto:' + esc(x.email) + '">' + esc(x.email) + '</a></td>' +
            '<td data-l="WhatsApp">' + wa + '</td><td data-l="Country">' + esc(x.country || '–') + '</td>' +
            '<td data-l="Level">' + esc(x.level) + '</td><td data-l="Goal">' + esc(x.goal) + '</td><td data-l="Joined">' + fmt(x.created_at) + '</td></tr>';
        }).join('') || '<tr><td colspan="7" class="empty">No students yet.</td></tr>';
      }
      search.addEventListener('input', draw);
      draw();
      var cs = $('#c-students'); if (cs) cs.textContent = rows.length;

      // Tabs
      document.querySelectorAll('.admin-tab').forEach(function (t) {
        t.addEventListener('click', function () {
          document.querySelectorAll('.admin-tab').forEach(function (x) { x.classList.toggle('active', x === t); });
          document.querySelectorAll('.admin-panel').forEach(function (p) { p.hidden = p.dataset.panel !== t.dataset.tab; });
        });
      });

      // Messages
      async function loadMessages() {
        var m = await sb.from('contact_messages').select('id,name,email,interest,message,handled,created_at').order('created_at', { ascending: false });
        var box = $('#message-list'), list = m.data || [];
        var fresh = list.filter(function (x) { return !x.handled; }).length;
        $('#c-messages').textContent = fresh ? fresh + ' new' : '';
        if (m.error) { box.innerHTML = '<p class="auth-msg error">' + esc(friendly(m.error)) + '</p>'; return; }
        box.innerHTML = list.map(function (x) {
          return '<article class="admin-card' + (x.handled ? ' done' : '') + '"><header><b>' + esc(x.name) + '</b> · <a href="mailto:' + esc(x.email) + '?subject=' + encodeURIComponent('Re: your message to Aven English') + '">' + esc(x.email) + '</a><span>' + fmt(x.created_at) + '</span></header>' +
            (x.interest ? '<p class="tag">' + esc(x.interest) + '</p>' : '') + '<p class="admin-text">' + esc(x.message) + '</p>' +
            '<footer><label><input type="checkbox" data-done="' + x.id + '"' + (x.handled ? ' checked' : '') + '> Done</label><button type="button" class="link-btn" data-del-msg="' + x.id + '">Delete</button></footer></article>';
        }).join('') || '<p class="admin-empty">No messages yet.</p>';
        box.querySelectorAll('[data-done]').forEach(function (c) { c.addEventListener('change', async function () { await sb.from('contact_messages').update({ handled: c.checked }).eq('id', c.dataset.done); loadMessages(); }); });
        box.querySelectorAll('[data-del-msg]').forEach(function (b) { b.addEventListener('click', async function () { if (!confirm('Delete this message for good?')) return; await sb.from('contact_messages').delete().eq('id', b.dataset.delMsg); loadMessages(); }); });
      }

      // Reviews
      async function loadReviews() {
        var m = await sb.from('reviews').select('id,rating,name,country,lesson,review,approved,created_at').order('created_at', { ascending: false });
        var box = $('#review-list'), list = m.data || [];
        var waiting = list.filter(function (x) { return !x.approved; }).length;
        $('#c-reviews').textContent = waiting ? waiting + ' to check' : '';
        if (m.error) { box.innerHTML = '<p class="auth-msg error">' + esc(friendly(m.error)) + '</p>'; return; }
        box.innerHTML = list.map(function (x) {
          var stars = '★'.repeat(x.rating) + '☆'.repeat(5 - x.rating);
          return '<article class="admin-card' + (x.approved ? ' done' : '') + '"><header><b>' + esc(x.name) + '</b>' + (x.country ? ' · ' + esc(x.country) : '') + '<span>' + fmt(x.created_at) + '</span></header>' +
            '<p class="stars-line">' + stars + (x.lesson ? ' · ' + esc(x.lesson) : '') + '</p><p class="admin-text">' + esc(x.review) + '</p>' +
            '<footer>' + (x.approved ? '<span class="tag ok">On the website</span><button type="button" class="link-btn" data-hide="' + x.id + '">Hide</button>' : '<button type="button" class="btn btn-blue btn-sm" data-approve="' + x.id + '">Approve</button>') +
            '<button type="button" class="link-btn" data-del-rev="' + x.id + '">Delete</button></footer></article>';
        }).join('') || '<p class="admin-empty">No reviews yet.</p>';
        box.querySelectorAll('[data-approve]').forEach(function (b) { b.addEventListener('click', async function () { await sb.from('reviews').update({ approved: true }).eq('id', b.dataset.approve); loadReviews(); }); });
        box.querySelectorAll('[data-hide]').forEach(function (b) { b.addEventListener('click', async function () { await sb.from('reviews').update({ approved: false }).eq('id', b.dataset.hide); loadReviews(); }); });
        box.querySelectorAll('[data-del-rev]').forEach(function (b) { b.addEventListener('click', async function () { if (!confirm('Delete this review for good?')) return; await sb.from('reviews').delete().eq('id', b.dataset.delRev); loadReviews(); }); });
      }
      loadMessages(); loadReviews();
      $('#export-csv').addEventListener('click', function () {
        var cols = ['full_name', 'email', 'whatsapp', 'country', 'level', 'goal', 'for_child', 'created_at'];
        var csv = [cols.join(',')].concat(rows.map(function (x) {
          return cols.map(function (c) { var v = String(x[c] == null ? '' : x[c]); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(',');
        })).join('\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        a.download = 'aven-english-students.csv'; a.click();
      });
    })();
  }
})();
