/* ==========================================================
   boot.js — التشغيل: التهيئة، الدخول، التنقل، المزامنة التلقائية
   ========================================================== */
(function () {
  var A = window.App;

  function seedBase() {
    var now = Date.now();
    var outlets = [
      { id: 'main', name: 'مخزن ماستر', code: 'M', type: 'store', active: true, updatedAt: now },
      { id: 'o1', name: 'منفذ بيع ١', code: 'S1', type: 'outlet', active: true, updatedAt: now },
      { id: 'o2', name: 'منفذ بيع ٢', code: 'S2', type: 'outlet', active: true, updatedAt: now }
    ];
    return DB.putMany('outlets', outlets).then(function () {
      A.S.outlets = outlets;
    });
  }

  function gate(html) {
    var g = document.getElementById('gate');
    g.hidden = false;
    g.innerHTML = '<div class="gatecard">' + html + '</div>';
    return g;
  }

  /* ---------------- شاشة التهيئة الأولى ---------------- */
  function setup() {
    var g = gate(
      '<img src="assets/eagle.png" alt="">' +
      '<h1>بشري كاشير</h1><p>إعداد أول مرة — دقيقتين</p>' +
      '<div class="field" style="text-align:right"><label>اسم المحل</label><input class="inp" id="su1Shop" value="بشري ماركت"></div>' +
      '<div class="field" style="text-align:right;margin-top:10px"><label>اسمك (مدير النظام)</label><input class="inp" id="su1Name" placeholder="مثلاً: أحمد"></div>' +
      '<div class="field" style="text-align:right;margin-top:10px"><label>كود الدخول (4 أرقام)</label><input class="inp num" id="su1Pin" inputmode="numeric" maxlength="8" value="1234"></div>' +
      '<div class="field" style="text-align:right;margin-top:10px"><label>الجهاز ده إيه؟</label><select class="inp" id="su1Dev">' +
        '<option value="main">الجهاز الرئيسي (مخزن ماستر + إدارة)</option>' +
        '<option value="o1">منفذ بيع ١</option><option value="o2">منفذ بيع ٢</option></select></div>' +
      '<div class="hint gold" style="text-align:right;margin-top:12px">بعد كده هيتم استيراد كتالوج بشري: ٢٨٨ صنف بأسعارهم وصورهم.</div>' +
      '<button class="btn gold lg" id="su1Go" style="width:100%;margin-top:14px">ابدأ</button>');
    g.querySelector('#su1Go').onclick = function () {
      var shop = g.querySelector('#su1Shop').value.trim() || 'بشري ماركت';
      var name = g.querySelector('#su1Name').value.trim();
      var pin = g.querySelector('#su1Pin').value.trim();
      var dev = g.querySelector('#su1Dev').value;
      if (!name) { A.toast('اكتب اسمك', 'bad'); return; }
      if (!/^\d{4,8}$/.test(pin)) { A.toast('الكود 4–8 أرقام', 'bad'); return; }
      A.hashPin(pin).then(function (h) {
        var admin = { id: A.uid('st'), name: name, role: 'admin', outlets: ['main', 'o1', 'o2'], pinHash: h, active: true, updatedAt: Date.now() };
        return A.save('staff', admin).then(function () {
          return A.saveSettings({ shopName: shop, deviceOutlet: dev, deviceName: dev === 'main' ? 'الجهاز الرئيسي' : A.outlet(dev).name, installedAt: Date.now() });
        }).then(function () {
          A.toast('بنجهّز الكتالوج…', 'gold', 2500);
          return A.importCatalog();
        }).then(function () {
          A.toast('تم — ٢٨٨ صنف جاهزين', 'ok', 3000);
          location.reload();
        });
      });
    };
  }

  /* ---------------- شاشة الدخول ---------------- */
  function login() {
    var staff = A.S.staff.filter(function (s) { return s.active !== false; });
    var picked = null, pin = '';
    var g = gate(
      '<img src="assets/eagle.png" alt=""><h1>' + A.esc(A.S.settings.shopName || 'بشري ماركت') + '</h1>' +
      '<p>' + A.esc(A.outlet(A.S.settings.deviceOutlet).name) + ' — ادخل بالكود</p>' +
      '<div id="lgPick" class="staffpick">' + staff.map(function (s) {
        return '<button data-st="' + s.id + '"><span class="av">' + A.esc(s.name.slice(0, 1)) + '</span>' +
          '<span style="flex:1;text-align:right"><b>' + A.esc(s.name) + '</b><br><small>' + ({ admin: 'مدير النظام', supervisor: 'مشرف', cashier: 'كاشير' }[s.role] || s.role) + '</small></span></button>';
      }).join('') + '</div>' +
      '<div id="lgPin" style="display:none">' +
        '<div class="pindots" id="lgDots"><i></i><i></i><i></i><i></i></div>' +
        '<div class="pinpad" id="lgPad">' +
          [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button data-k="' + n + '">' + n + '</button>'; }).join('') +
          '<button data-k="c">C</button><button data-k="0">0</button><button data-k="ok" class="ok">✓</button>' +
        '</div>' +
        '<div class="small" id="lgMsg" style="color:#b3261e;height:18px;margin-top:8px"></div>' +
      '</div>');
    g.querySelector('#lgPick').onclick = function (e) {
      var b = e.target.closest('[data-st]'); if (!b) return;
      picked = staff.find(function (s) { return s.id === b.dataset.st; });
      pin = '';
      g.querySelector('#lgPick').style.display = 'none';
      g.querySelector('#lgPin').style.display = 'block';
      paint();
      g.focus();
    };
    function paint() { A.els('#lgDots i', g).forEach(function (d, i) { d.classList.toggle('on', i < pin.length); }); }
    g.querySelector('#lgPad').onclick = function (e) {
      var b = e.target.closest('[data-k]'); if (!b) return;
      var k = b.dataset.k;
      if (k === 'c') { pin = ''; paint(); return; }
      if (k === 'ok') { submit(); return; }
      if (pin.length < 8) pin += k;
      paint();
      if (pin.length === 4) setTimeout(submit, 120);
    };
    function submit() {
      if (!picked || !pin) return;
      A.hashPin(pin).then(function (h) {
        if (h !== picked.pinHash) { pin = ''; paint(); g.querySelector('#lgMsg').textContent = 'كود غلط'; return; }
        var outlets = picked.outlets || [];
        if (picked.role !== 'admin' && outlets.length && outlets.indexOf(A.S.settings.deviceOutlet) < 0) {
          pin = ''; paint(); g.querySelector('#lgMsg').textContent = 'الحساب ده مش مسموح على المنفذ ده'; return;
        }
        enter(picked);
      });
    }
    function onKey(e) {
      if (!picked || document.getElementById('gate').hidden) return;
      if (e.key >= '0' && e.key <= '9') { if (pin.length < 8) pin += e.key; paint(); if (pin.length === 4) setTimeout(submit, 120); return; }
      if (e.key === 'Backspace') { pin = pin.slice(0, -1); paint(); }
      if (e.key === 'Enter') submit();
    }
    document.addEventListener('keydown', onKey);
    g._onKey = onKey;
    g.tabIndex = -1; g.focus();
  }

  /* ---------------- الدخول ---------------- */
  function enter(staff) {
    var gEl = document.getElementById('gate');
    if (gEl._onKey) document.removeEventListener('keydown', gEl._onKey);
    A.S.session = { staffId: staff.id, name: staff.name, role: staff.role, at: Date.now() };
    sessionStorage.setItem('bsh_session', JSON.stringify(A.S.session));
    document.getElementById('gate').hidden = true;
    document.getElementById('gate').innerHTML = '';
    A.el('#whoami').textContent = staff.name + ' — ' + ({ admin: 'مدير', supervisor: 'مشرف', cashier: 'كاشير' }[staff.role] || '');
    applyPermissions();
    A.nav('pos');
    window.POS.render();
    window.POS.paintShiftChip();
    A.paintSync();
    startTimers();
  }

  function applyPermissions() {
    var allow = { cashier: ['pos', 'shift', 'returns', 'expenses', 'stock', 'customers', 'labels'], supervisor: null };
    A.els('.rail button').forEach(function (b) {
      var n = b.dataset.nav;
      var hide = false;
      if (!A.isAdmin()) {
        if (A.role() === 'cashier' && ['products', 'purchases', 'reports', 'settings', 'closing', 'daily', 'outlets'].indexOf(n) >= 0) hide = true;
        if (A.role() === 'supervisor' && ['settings'].indexOf(n) >= 0) hide = true;
      }
      b.style.display = hide ? 'none' : '';
    });
  }

  /* ---------------- مؤقتات ---------------- */
  var timers = [];
  function startTimers() {
    timers.forEach(clearInterval); timers = [];
    timers.push(setInterval(function () {
      var c = document.getElementById('clock');
      if (c) c.textContent = A.fmtTime(Date.now());
    }, 1000));
    var c = document.getElementById('clock'); if (c) c.textContent = A.fmtTime(Date.now());
    if (A.S.settings.syncEnabled) {
      A.syncNow(true);
      timers.push(setInterval(function () { A.syncNow(true); }, 90000));
    }
    A.pendingCount().then(function (n) { A.S.sync.pending = n; A.paintSync(); });
  }

  /* ---------------- بدء التشغيل ---------------- */
  function start() {
    A.boot().then(function () {
      if (!A.S.outlets.length) return seedBase();
    }).then(function () {
      if (!A.S.staff.length) { setup(); return; }
      var saved = null;
      try { saved = JSON.parse(sessionStorage.getItem('bsh_session') || 'null'); } catch (e) { }
      if (saved) {
        var st = A.S.staff.find(function (s) { return s.id === saved.staffId; });
        if (st) { enter(st); return; }
      }
      login();
    }).then(function () {
      A.initScanner();
      A.els('.rail button').forEach(function (b) {
        b.onclick = function () { A.nav(b.dataset.nav); };
      });
      document.getElementById('btnLock').onclick = function () {
        sessionStorage.removeItem('bsh_session');
        location.reload();
      };
      document.getElementById('chipShift').onclick = function () { A.nav('shift'); };
      document.getElementById('chipSync').onclick = function () { A.nav('settings'); };
      window.addEventListener('online', function () { if (A.S.settings.syncEnabled) A.syncNow(true); A.paintSync(); });
      window.addEventListener('offline', function () { A.paintSync(); });
      if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        navigator.serviceWorker.register('sw.js').catch(function () { });
      }
      window.POS.init();
    });
  }

  document.addEventListener('DOMContentLoaded', start);
})();
