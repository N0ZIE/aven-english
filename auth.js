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
    if (/not authorized|error sending|sending (confirmation|recovery)|email rate limit|over_email_send_rate_limit/i.test(m)) return 'We could not send the email just now. Please message us on WhatsApp or email nozizwe@avenenglish.com and we will sort out your account straight away.';
    if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a few minutes and try again.';
    if (/failed to fetch|network/i.test(m)) return 'We could not connect. Please check your internet connection and try again.';
    return m || 'Something went wrong. Please try again.';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }


  /* ---------- Lesson helpers (portal + admin) ---------- */
  var STATUS = { upcoming: 'Upcoming', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show' };
  function when(iso) {
    return new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function lessonSummary(pkgs, lessons) {
    var total = pkgs.reduce(function (n, p) { return n + (p.lessons_total || 0); }, 0);
    var done = lessons.filter(function (l) { return l.status === 'completed'; }).length;
    var used = lessons.filter(function (l) { return l.package_id && (l.status === 'completed' || l.status === 'no_show'); }).length;
    var upcoming = lessons.filter(function (l) { return l.status === 'upcoming'; }).length;
    return { total: total, done: done, used: used, left: Math.max(0, total - used), upcoming: upcoming };
  }
  function statsHtml(s, hasPkgs) {
    return '<div class="stat"><b>' + s.done + '</b><span>Lessons completed</span></div>' +
      '<div class="stat"><b>' + s.upcoming + '</b><span>Upcoming lessons</span></div>' +
      '<div class="stat accent"><b>' + (hasPkgs ? s.left : '–') + '</b><span>' + (hasPkgs ? 'Lessons left in package' + (s.total ? ' (of ' + s.total + ')' : '') : 'No package yet') + '</span></div>';
  }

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
        options: { data: data, emailRedirectTo: SITE + '/account' }
      });
      // Supabase hides "email already used" on purpose: it returns a user with no identities.
      if (!res.error && res.data && res.data.user && res.data.user.identities && res.data.user.identities.length === 0) {
        res.error = { message: 'User already registered' };
      }
      if (res.error) { busy(btn, false); msg(out, friendly(res.error), 'error'); return; }

      if (res.data.session) { location.href = 'account?welcome=1'; return; }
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
    sb.auth.getSession().then(function (r) { if (r.data.session) location.replace('account'); });
    login.addEventListener('submit', async function (e) {
      e.preventDefault();
      var out = $('.auth-msg', login), btn = $('button[type="submit"]', login);
      busy(btn, true, 'Logging in…'); msg(out, '');
      var r = await sb.auth.signInWithPassword({ email: login.elements.email.value.trim(), password: login.elements.password.value });
      if (r.error) { busy(btn, false); msg(out, friendly(r.error), 'error'); return; }
      var next = new URLSearchParams(location.search).get('next');
      location.href = (next === 'admin') ? 'admin' : 'account';
    });
    var forgot = $('#forgot-link');
    if (forgot) forgot.addEventListener('click', async function (e) {
      e.preventDefault();
      var out = $('.auth-msg', login), email = login.elements.email.value.trim();
      if (!email) { msg(out, 'Type your email address above first, then click "Forgot password?" again.', 'error'); login.elements.email.focus(); return; }
      var r = await sb.auth.resetPasswordForEmail(email, { redirectTo: SITE + '/reset' });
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
      setTimeout(function () { location.href = 'account'; }, 1500);
    });
  }

  /* ---------- Log out buttons ---------- */
  document.querySelectorAll('[data-logout]').forEach(function (b) {
    b.addEventListener('click', async function (e) {
      e.preventDefault();
      await sb.auth.signOut();
      location.href = '/';
    });
  });

  /* ---------- My account ---------- */
  var account = $('#account');
  if (account) {
    (async function () {
      var s = await sb.auth.getSession();
      if (!s.data.session) { location.replace('login'); return; }
      var user = s.data.session.user;
      if (window.avenHeader) window.avenHeader(true);
      var r = await sb.from('students').select('*').eq('id', user.id).maybeSingle();
      var st = r.data || {};
      var first = (st.full_name || '').split(/\s+/)[0] || 'there';
      $('#acc-hello').textContent = 'Hi ' + first + '!';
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

      // My lessons
      var P = await sb.from('packages').select('id,title,lessons_total,purchased_on').eq('student_id', user.id).order('purchased_on', { ascending: false });
      var L = await sb.from('lessons').select('id,package_id,starts_at,minutes,status,topic,note').eq('student_id', user.id).order('starts_at', { ascending: true });
      var pk = P.data || [], ls = L.data || [];
      var sum = lessonSummary(pk, ls);
      $('#my-stats').innerHTML = statsHtml(sum, pk.length > 0);
      var up = ls.filter(function (l) { return l.status === 'upcoming'; });
      $('#my-upcoming').innerHTML = up.map(function (l) {
        return '<div class="lesson-item"><b>' + esc(when(l.starts_at)) + '</b><span>' + l.minutes + ' min' + (l.topic ? ' · ' + esc(l.topic) : '') + '</span></div>';
      }).join('') || '<p class="muted">No lessons booked yet. <a href="book">Book a lesson</a></p>';
      var cov = ls.filter(function (l) { return l.status === 'completed'; }).reverse();
      $('#my-covered').innerHTML = cov.map(function (l) {
        return '<div class="lesson-item"><b>' + esc(l.topic || 'Lesson') + '</b><span>' + esc(new Date(l.starts_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })) + ' · ' + l.minutes + ' min</span>' +
          (l.note ? '<p class="lesson-note">' + esc(l.note) + '</p>' : '') + '</div>';
      }).join('') || '<p class="muted">Your completed lessons and what you covered will appear here.</p>';
      if (pk.length) {
        $('#my-packages-box').hidden = false;
        $('#my-packages').innerHTML = pk.map(function (p) {
          var usedP = ls.filter(function (l) { return l.package_id === p.id && (l.status === 'completed' || l.status === 'no_show'); }).length;
          return '<div class="lesson-item"><b>' + esc(p.title) + '</b><span>' + Math.max(0, p.lessons_total - usedP) + ' of ' + p.lessons_total + ' lessons left · bought ' + esc(new Date(p.purchased_on).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })) + '</span></div>';
        }).join('');
      }

      var isAdmin = await sb.rpc('is_admin');
      if (isAdmin.data === true) { var a = $('#admin-link'); if (a) a.hidden = false; }
    })();
  }

  /* ---------- Admin: student list ---------- */
  var admin = $('#admin');
  if (admin) {
    (async function () {
      var s = await sb.auth.getSession();
      if (!s.data.session) { location.replace('login?next=admin'); return; }
      if (window.avenHeader) window.avenHeader(true);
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
          return '<tr><td data-l="Name"><button type="button" class="name-btn" data-open="' + x.id + '">' + esc(x.full_name || x.email) + '</button>' + (x.for_child ? ' <span class="tag">Parent</span>' : '') + '</td>' +
            '<td data-l="Email"><a href="mailto:' + esc(x.email) + '">' + esc(x.email) + '</a></td>' +
            '<td data-l="WhatsApp">' + wa + '</td><td data-l="Country">' + esc(x.country || '–') + '</td>' +
            '<td data-l="Level">' + esc(x.level) + '</td><td data-l="Goal">' + esc(x.goal) + '</td><td data-l="Joined">' + fmt(x.created_at) + '</td></tr>';
        }).join('') || '<tr><td colspan="7" class="empty">No students yet.</td></tr>';
      }
      search.addEventListener('input', draw);
      draw();
      tbody.addEventListener('click', function (e) {
        var b = e.target.closest('[data-open]'); if (!b) return;
        openStudent(rows.find(function (x) { return x.id === b.dataset.open; }));
      });

      // ----- One student: packages and lessons -----
      var current = null, pkgs = [], lessons = [];
      function showPanel(name) { document.querySelectorAll('.admin-panel').forEach(function (p) { p.hidden = p.dataset.panel !== name; }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      $('#back-to-students').addEventListener('click', function () { showPanel('students'); document.querySelectorAll('.admin-tab').forEach(function (x) { x.classList.toggle('active', x.dataset.tab === 'students'); }); });
      var lf = $('#lesson-form'), pf = $('#package-form');
      function pad(n) { return String(n).padStart(2, '0'); }
      function toLocalInput(iso) { var d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
      function resetLessonForm() {
        lf.reset(); lf.elements.id.value = ''; lf.elements.minutes.value = '60';
        $('#lesson-form-title').textContent = 'Add a lesson'; $('#lesson-cancel').hidden = true;
        var open = pkgs.filter(function (p) { return true; });
        if (open.length) lf.elements.package_id.value = String(open[0].id);
      }
      async function openStudent(st) {
        if (!st) return;
        current = st;
        $('#sd-name').textContent = st.full_name || st.email;
        $('#sd-meta').innerHTML = '<a href="mailto:' + esc(st.email) + '">' + esc(st.email) + '</a>' + (st.whatsapp ? ' · <a href="https://wa.me/' + esc(st.whatsapp.replace(/\D/g, '')) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') + ' · ' + esc(st.level) + ' · ' + esc(st.goal);
        pf.elements.purchased_on.value = new Date().toISOString().slice(0, 10);
        showPanel('student');
        await loadStudent();
        resetLessonForm();
      }
      async function loadStudent() {
        var P = await sb.from('packages').select('*').eq('student_id', current.id).order('purchased_on', { ascending: false });
        var L = await sb.from('lessons').select('*').eq('student_id', current.id).order('starts_at', { ascending: false });
        pkgs = P.data || []; lessons = L.data || [];
        $('#sd-stats').innerHTML = statsHtml(lessonSummary(pkgs, lessons), pkgs.length > 0);
        var sel = lf.elements.package_id, keep = sel.value;
        sel.innerHTML = '<option value="">No package (single lesson)</option>' + pkgs.map(function (p) { return '<option value="' + p.id + '">' + esc(p.title) + '</option>'; }).join('');
        sel.value = keep && sel.querySelector('option[value="' + keep + '"]') ? keep : (pkgs[0] ? String(pkgs[0].id) : '');
        $('#sd-packages').innerHTML = pkgs.map(function (p) {
          var usedP = lessons.filter(function (l) { return l.package_id === p.id && (l.status === 'completed' || l.status === 'no_show'); }).length;
          return '<div class="pkg"><div><b>' + esc(p.title) + '</b><span>' + Math.max(0, p.lessons_total - usedP) + ' of ' + p.lessons_total + ' left · ' + esc(p.purchased_on) + (p.note ? ' · ' + esc(p.note) : '') + '</span></div><button type="button" class="link-btn" data-del-pkg="' + p.id + '">Delete</button></div>';
        }).join('');
        $('#sd-lessons').innerHTML = lessons.map(function (l) {
          var opts = Object.keys(STATUS).map(function (k) { return '<option value="' + k + '"' + (k === l.status ? ' selected' : '') + '>' + STATUS[k] + '</option>'; }).join('');
          return '<tr class="st-' + l.status + '"><td data-l="Date">' + esc(when(l.starts_at)) + '</td><td data-l="Length">' + l.minutes + ' min</td>' +
            '<td data-l="Status"><select data-status="' + l.id + '">' + opts + '</select></td>' +
            '<td data-l="Covered">' + esc(l.topic || '–') + (l.note ? '<br><small>' + esc(l.note) + '</small>' : '') + '</td>' +
            '<td><button type="button" class="link-btn plain" data-edit="' + l.id + '">Edit</button> <button type="button" class="link-btn" data-del-lesson="' + l.id + '">Delete</button></td></tr>';
        }).join('') || '<tr><td colspan="5" class="empty">No lessons yet. Add the first one above.</td></tr>';
      }
      $('#sd-lessons').addEventListener('change', async function (e) {
        var s = e.target.closest('[data-status]'); if (!s) return;
        var r = await sb.from('lessons').update({ status: s.value }).eq('id', s.dataset.status);
        if (r.error) alert(friendly(r.error));
        loadStudent();
      });
      $('#sd-lessons').addEventListener('click', async function (e) {
        var ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del-lesson]');
        if (ed) {
          var l = lessons.find(function (x) { return String(x.id) === ed.dataset.edit; });
          lf.elements.id.value = l.id; lf.elements.starts_at.value = toLocalInput(l.starts_at);
          lf.elements.minutes.value = String(l.minutes); lf.elements.status.value = l.status;
          lf.elements.package_id.value = l.package_id ? String(l.package_id) : '';
          lf.elements.topic.value = l.topic; lf.elements.note.value = l.note;
          $('#lesson-form-title').textContent = 'Edit lesson'; $('#lesson-cancel').hidden = false;
          lf.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        if (del) {
          if (!confirm('Delete this lesson for good?')) return;
          await sb.from('lessons').delete().eq('id', del.dataset.delLesson); loadStudent();
        }
      });
      $('#lesson-cancel').addEventListener('click', resetLessonForm);
      lf.addEventListener('submit', async function (e) {
        e.preventDefault();
        var out = $('.auth-msg', lf), btn = $('button[type="submit"]', lf);
        var row = {
          student_id: current.id, starts_at: new Date(lf.elements.starts_at.value).toISOString(),
          minutes: Number(lf.elements.minutes.value), status: lf.elements.status.value,
          package_id: lf.elements.package_id.value ? Number(lf.elements.package_id.value) : null,
          topic: lf.elements.topic.value.trim(), note: lf.elements.note.value.trim()
        };
        busy(btn, true, 'Saving…');
        var id = lf.elements.id.value;
        var r = id ? await sb.from('lessons').update(row).eq('id', id) : await sb.from('lessons').insert(row);
        busy(btn, false);
        if (r.error) { msg(out, friendly(r.error), 'error'); return; }
        msg(out, 'Lesson saved.', 'ok'); setTimeout(function () { msg(out, ''); }, 2500);
        resetLessonForm(); loadStudent();
      });
      pf.addEventListener('submit', async function (e) {
        e.preventDefault();
        var out = $('.auth-msg', pf), btn = $('button[type="submit"]', pf);
        busy(btn, true, 'Adding…');
        var r = await sb.from('packages').insert({
          student_id: current.id, title: pf.elements.title.value.trim(), lessons_total: Number(pf.elements.lessons_total.value),
          purchased_on: pf.elements.purchased_on.value, note: pf.elements.note.value.trim()
        });
        busy(btn, false);
        if (r.error) { msg(out, friendly(r.error), 'error'); return; }
        pf.elements.title.value = ''; pf.elements.note.value = '';
        msg(out, 'Package added.', 'ok'); setTimeout(function () { msg(out, ''); }, 2500);
        await loadStudent(); resetLessonForm();
      });
      $('#sd-packages').addEventListener('click', async function (e) {
        var b = e.target.closest('[data-del-pkg]'); if (!b) return;
        if (!confirm('Delete this package? Its lessons stay, but no longer count against it.')) return;
        await sb.from('packages').delete().eq('id', b.dataset.delPkg); loadStudent();
      });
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
