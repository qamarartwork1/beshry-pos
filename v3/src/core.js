/* ==========================================================
   core.js — الحالة، التخزين، الحسابات، الصلاحيات، المزامنة، السكانر
   كل المبالغ في النظام مخزّنة بالقروش (أعداد صحيحة) لتجنّب أخطاء الكسور.
   ========================================================== */
window.App = (function () {
  var A = {};

  /* ---------------- أدوات ---------------- */
  A.P = function (v) { return Math.round((Number(v) || 0) * 100); };          // جنيه → قروش
  A.r2 = function (n) { return Math.round((Number(n) || 0) * 100) / 100; };
  A.money = function (pi) {                                                   // قروش → نص
    var n = Math.round(Number(pi) || 0);
    var neg = n < 0; n = Math.abs(n);
    var egp = Math.floor(n / 100), c = n % 100;
    var s = String(egp).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + String(c).padStart(2, '0');
    return (neg ? '-' : '') + s;
  };
  A.num = function (n) {
    n = Number(n) || 0;
    return Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000);
  };
  A.uid = function (p) {
    var r = (crypto.getRandomValues(new Uint8Array(8))).reduce(function (a, b) { return a + b.toString(16).padStart(2, '0'); }, '');
    return (p || 'x') + '-' + Date.now().toString(36) + r.slice(0, 6);
  };
  A.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  A.el = function (sel, root) { return (root || document).querySelector(sel); };
  A.els = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  A.dayKey = function (ts) { var d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  A.startOfDay = function (ts) { var d = new Date(ts || Date.now()); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  A.fmtDate = function (ts) { var d = new Date(ts); return d.toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit', year: 'numeric' }); };
  A.fmtTime = function (ts) { var d = new Date(ts); return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }); };
  A.fmtDT = function (ts) { return A.fmtDate(ts) + ' — ' + A.fmtTime(ts); };

  /* ---------------- الحالة ---------------- */
  var S = A.S = {
    settings: null, staff: [], outlets: [], products: [], moves: [], sales: [], expenses: [],
    customers: [], payments: [], suppliers: [], purchases: [], shifts: [], stocktakes: [],
    transfers: [], session: null, sync: { state: 'local', pending: 0, lastPull: 0, lastPush: 0, error: '' },
    ready: false
  };
  A.DEFAULTS = {
    shopName: 'بشري ماركت', shopPhone: '01501512001', shopAddress: '٩٨ شارع الشعراوي، فلمنج، الإسكندرية',
    receiptFooter: 'شكراً لزيارتكم — بشري ماركت', cur: 'ج.م', taxNo: '',
    paperWidth: 80, printerMode: 'browser', receiptCopies: 1, printLogo: true,
    scannerEnter: true, scannerMinLen: 6, scannerMaxGap: 45,
    lowDefault: 3, allowNegStock: false, maxDiscountPct: 20,
    invoicePrefix: 'BS', nextNo: 1001, nextTransferNo: 1,
    deviceId: null, deviceOutlet: 'main', deviceName: '',
    catalogImportedAt: null, catalogVersion: null,
    syncUrl: '', syncKey: '', syncShop: 'beshry', syncEnabled: false,
    v: 3, installedAt: null
  };

  /* ---------------- تحميل ---------------- */
  A.boot = function () {
    return DB.all('meta').then(function (rows) {
      var m = {};
      rows.forEach(function (r) { m[r.id] = r.value; });
      S.settings = Object.assign({}, A.DEFAULTS, m.settings || {});
      if (!S.settings.deviceId) { S.settings.deviceId = A.uid('dev'); }
      return Promise.all([
        DB.all('staff'), DB.all('outlets'), DB.all('products'), DB.all('moves'), DB.all('sales'),
        DB.all('expenses'), DB.all('customers'), DB.all('payments'), DB.all('suppliers'),
        DB.all('purchases'), DB.all('shifts'), DB.all('stocktakes'), DB.all('transfers')
      ]);
    }).then(function (r) {
      S.staff = r[0]; S.outlets = r[1]; S.products = r[2]; S.moves = r[3]; S.sales = r[4];
      S.expenses = r[5]; S.customers = r[6]; S.payments = r[7]; S.suppliers = r[8];
      S.purchases = r[9]; S.shifts = r[10]; S.stocktakes = r[11]; S.transfers = r[12];
      S.ready = true;
      return S;
    });
  };

  /* ---------------- حفظ ---------------- */
  function setMeta(key, val) {
    S.settings[key] = val;
    return DB.put('meta', { id: 'settings', value: S.settings });
  }
  A.setMeta = setMeta;
  A.saveSettings = function (patch) {
    Object.assign(S.settings, patch || {});
    return DB.put('meta', { id: 'settings', value: S.settings });
  };

  var ENTITIES = ['staff', 'outlets', 'products', 'moves', 'sales', 'expenses', 'customers',
    'payments', 'suppliers', 'purchases', 'shifts', 'stocktakes', 'transfers'];

  A.save = function (entity, rec, opts) {
    opts = opts || {};
    rec.updatedAt = rec.updatedAt || Date.now();
    rec.origin = rec.origin || S.settings.deviceId;
    var arr = S[entity];
    var i = arr.findIndex(function (x) { return x.id === rec.id; });
    if (i >= 0) arr[i] = rec; else arr.push(rec);
    var writes = [DB.put(entity, rec)];
    if (!opts.noSync) writes.push(queue(entity, rec.id));
    return Promise.all(writes).then(function () { return rec; });
  };
  A.saveMany = function (entity, recs) {
    recs.forEach(function (r) { r.updatedAt = r.updatedAt || Date.now(); r.origin = r.origin || S.settings.deviceId; });
    var arr = S[entity];
    recs.forEach(function (rec) {
      var i = arr.findIndex(function (x) { return x.id === rec.id; });
      if (i >= 0) arr[i] = rec; else arr.push(rec);
    });
    return DB.putMany(entity, recs).then(function () {
      return Promise.all(recs.map(function (r) { return queue(entity, r.id); }));
    });
  };
  A.del = function (entity, id) {
    var arr = S[entity];
    var i = arr.findIndex(function (x) { return x.id === id; });
    if (i >= 0) arr.splice(i, 1);
    return Promise.all([DB.del(entity, id), queue(entity, id, true)]);
  };

  /* ---------------- صندوق الصادر (للمزامنة) ---------------- */
  function queue(entity, recId, deleted) {
    var id = entity + ':' + recId;
    return DB.get('outbox', id).then(function (ex) {
      var entry = { id: id, entity: entity, recId: recId, ts: Date.now(), deleted: !!deleted, tries: ex ? (ex.tries || 0) : 0 };
      return DB.put('outbox', entry);
    }).then(function () {
      S.sync.pending = (S.sync.pending || 0) + 1;
      A.paintSync && A.paintSync();
    });
  }
  A.pendingCount = function () { return DB.count('outbox'); };

  /* ---------------- الصلاحيات ---------------- */
  A.role = function () { return S.session ? S.session.role : null; };
  A.me = function () { return S.session ? S.staff.find(function (s) { return s.id === S.session.staffId; }) : null; };
  A.isAdmin = function () { return A.role() === 'admin'; };
  A.isSuper = function () { return A.role() === 'admin' || A.role() === 'supervisor'; };
  A.can = function (what) {
    var r = A.role();
    if (r === 'admin') return true;
    var map = {
      sell: ['supervisor', 'cashier'], return: ['supervisor', 'cashier'], shift: ['supervisor', 'cashier'],
      expense: ['supervisor', 'cashier'], viewStock: ['supervisor', 'cashier'], viewCustomers: ['supervisor', 'cashier'],
      editProducts: ['supervisor'], priceChange: ['supervisor'], stocktake: ['supervisor'], transfer: ['supervisor'],
      purchases: ['supervisor'], reports: ['supervisor'], settings: [], staff: [], devices: [], import: []
    };
    return (map[what] || []).indexOf(r) >= 0;
  };
  /* بوابة موافقة المشرف: بترجع Promise<boolean> */
  A.askSupervisor = function (reason) {
    if (A.isSuper()) return Promise.resolve(true);
    return A.pinPrompt('موافقة المشرف', reason || 'الإجراء ده محتاج موافقة مشرف', 'supervisor').then(function (ok) { return ok; });
  };

  /* ---------------- hash للـ PIN ---------------- */
  A.hashPin = function (pin) {
    var enc = new TextEncoder().encode('bsh:' + pin);
    return crypto.subtle.digest('SHA-256', enc).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    });
  };

  /* ---------------- المنافذ والمخزون ---------------- */
  A.outlet = function (id) { return S.outlets.find(function (o) { return o.id === id; }) || { id: id, name: id, type: 'outlet' }; };
  A.currentOutlet = function () { return S.settings.deviceOutlet || 'main'; };
  A.stockMap = function (outletId) {
    var m = Object.create(null);
    S.moves.forEach(function (mv) {
      if (mv.outletId !== outletId) return;
      m[mv.pid] = (m[mv.pid] || 0) + mv.qty;
    });
    return m;
  };
  A.stockOf = function (outletId, pid) {
    var q = 0;
    for (var i = 0; i < S.moves.length; i++) {
      var mv = S.moves[i];
      if (mv.outletId === outletId && mv.pid === pid) q += mv.qty;
    }
    return Math.round(q * 1000) / 1000;
  };
  A.addMove = function (outletId, pid, qty, kind, refId, note) {
    var mv = {
      id: A.uid('mv'), outletId: outletId, pid: pid, qty: Math.round(qty * 1000) / 1000,
      kind: kind, refId: refId || '', note: note || '', ts: Date.now(), by: S.session ? S.session.staffId : ''
    };
    return A.save('moves', mv);
  };

  /* ---------------- المنتجات ---------------- */
  A.product = function (id) { return S.products.find(function (p) { return p.id === id; }); };
  A.byBarcode = function (code) {
    code = String(code || '').trim();
    if (!code) return null;
    var exact = S.products.find(function (p) { return p.barcode === code; });
    if (exact) return exact;
    var nz = code.replace(/^0+/, '');
    return S.products.find(function (p) { return p.barcode && p.barcode.replace(/^0+/, '') === nz; }) || null;
  };
  A.visibleProducts = function () {
    return S.products.filter(function (p) { return p.active !== false; });
  };
  A.categories = function () {
    var m = Object.create(null);
    S.products.forEach(function (p) { if (p.active !== false) m[p.cat] = (m[p.cat] || 0) + 1; });
    return Object.keys(m).map(function (k) { return { name: k, n: m[k] }; }).sort(function (a, b) { return b.n - a.n; });
  };
  A.spriteStyle = function (imgIdx) {
    var cat = window.BESHRY_CATALOG && window.BESHRY_CATALOG.sprite;
    if (imgIdx == null || !cat) return '';
    var cols = cat.cols, cell = cat.cell;
    var x = (imgIdx % cols) * cell, y = Math.floor(imgIdx / cols) * cell;
    var totalW = cols * cell, totalH = Math.ceil((window.BESHRY_CATALOG.count || 0) / cols) * cell;
    return 'background-image:url(assets/sprite.webp);background-size:' + (totalW / cell * 100) + '% auto;background-position:-' + x + 'px -' + y + 'px;background-size:' + (totalW * 1.0) + 'px ' + totalH + 'px';
  };

  /* ---------------- استيراد كتالوج بشري ---------------- */
  A.importCatalog = function (opts) {
    opts = opts || {};
    var cat = window.BESHRY_CATALOG;
    if (!cat) return Promise.reject(new Error('ملف الكتالوج مش موجود'));
    var seq = 1;
    S.products.forEach(function (p) { var n = parseInt(String(p.barcode || '').replace(/^2/, ''), 10); if (n > seq) seq = n; });
    var now = Date.now();
    var recs = cat.items.map(function (it, i) {
      var existing = S.products.find(function (p) { return p.name === it.n; });
      seq++;
      if (existing) {
        existing.cat = it.c; existing.sub = it.s; existing.unit = it.u; existing.imgIdx = it.i;
        existing.catalogPrice = A.P(it.p); existing.offerPrice = it.o ? A.P(it.o) : null;
        existing.updatedAt = now;
        return existing;
      }
      return {
        id: A.uid('pr'), name: it.n, price: A.P(it.p), offerPrice: it.o ? A.P(it.o) : null,
        catalogPrice: A.P(it.p), cost: 0, unit: it.u, cat: it.c, sub: it.s, imgIdx: it.i,
        barcode: Code128.internalCode(seq), low: S.settings.lowDefault, active: true,
        priceOpen: !(it.p > 0), sort: it.k || i, updatedAt: now, origin: S.settings.deviceId
      };
    });
    return A.saveMany('products', recs).then(function () {
      return A.saveSettings({ catalogImportedAt: now, catalogVersion: cat.readOn, nextCodeSeq: seq });
    }).then(function () { return recs.length; });
  };

  /* ---------------- المزامنة ---------------- */
  function iso(t) { return new Date(t).toISOString(); }
  A.syncNow = function (silent) {
    var st = S.settings;
    if (!st.syncEnabled || !st.syncUrl || !st.syncKey) {
      S.sync.state = 'local'; A.paintSync && A.paintSync(); return Promise.resolve({ skipped: true });
    }
    S.sync.state = 'busy'; A.paintSync && A.paintSync();
    var base = st.syncUrl.replace(/\/$/, '') + '/rest/v1/records';
    var headers = {
      'apikey': st.syncKey, 'Authorization': 'Bearer ' + st.syncKey,
      'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=minimal'
    };
    if (st.syncSecret) headers['x-shop-key'] = st.syncSecret;
    return pushAll().then(function () { return pullAll(); }).then(function () {
      S.sync.state = 'ok'; S.sync.error = ''; A.paintSync && A.paintSync(); return { ok: true };
    }).catch(function (e) {
      S.sync.state = 'error'; S.sync.error = String(e.message || e); A.paintSync && A.paintSync();
      if (!silent) A.toast('المزامنة وقعت: ' + S.sync.error, 'bad');
      return { error: S.sync.error };
    });

    function pushAll() {
      return DB.all('outbox').then(function (items) {
        if (!items.length) return;
        var payload = [];
        items.forEach(function (o) {
          var rec = null;
          if (!o.deleted) {
            var arr = S[o.entity] || [];
            rec = arr.find(function (x) { return x.id === o.recId; });
          }
          payload.push({
            id: o.entity + ':' + o.recId, shop_id: st.syncShop, entity: o.entity, rec_id: o.recId,
            data: rec || null, deleted: !!o.deleted, updated_at: iso(rec ? (rec.updatedAt || Date.now()) : Date.now())
          });
        });
        return fetch(base, { method: 'POST', headers: headers, body: JSON.stringify(payload) })
          .then(function (r) {
            if (!r.ok) return r.text().then(function (t) { throw new Error('رفع: HTTP ' + r.status + ' ' + t.slice(0, 160)); });
            return DB.open().then(function (d) {
              return new Promise(function (res) {
                var tx = d.transaction('outbox', 'readwrite'); var os = tx.objectStore('outbox');
                items.forEach(function (o) { os.delete(o.id); });
                tx.oncomplete = res; tx.onerror = res;
              });
            });
          });
      }).then(function () { return A.pendingCount().then(function (n) { S.sync.pending = n; }); });
    }

    function pullAll() {
      var since = S.sync.lastPull ? iso(S.sync.lastPull - 120000) : '1970-01-01T00:00:00Z';
      var url = base + '?shop_id=eq.' + encodeURIComponent(st.syncShop) + '&updated_at=gt.' + encodeURIComponent(since) +
        '&select=*&order=updated_at.asc&limit=1000';
      return fetch(url, { headers: { 'apikey': st.syncKey, 'Authorization': 'Bearer ' + st.syncKey } })
        .then(function (r) { if (!r.ok) return r.text().then(function (t) { throw new Error('سحب: HTTP ' + r.status + ' ' + t.slice(0, 160)); }); return r.json(); })
        .then(function (rows) {
          if (!rows || !rows.length) { S.sync.lastPull = Date.now(); return; }
          var maxT = 0, applied = [];
          rows.forEach(function (row) {
            var t = Date.parse(row.updated_at) || 0;
            if (t > maxT) maxT = t;
            if (row.shop_id !== st.syncShop) return;
            var arr = S[row.entity]; if (!arr) return;
            var i = arr.findIndex(function (x) { return x.id === row.rec_id; });
            if (row.deleted) { if (i >= 0) arr.splice(i, 1); return; }
            if (!row.data) return;
            if (i >= 0) {
              var local = arr[i];
              if ((local.updatedAt || 0) > (row.data.updatedAt || 0) && local.origin === st.deviceId) return; // المحلي أحدث ولسه مرفوع
              arr[i] = row.data;
            } else arr.push(row.data);
            applied.push({ entity: row.entity, rec: row.data });
          });
          S.sync.lastPull = maxT || Date.now();
          var byEnt = {};
          applied.forEach(function (a) { (byEnt[a.entity] = byEnt[a.entity] || []).push(a.rec); });
          return Promise.all(Object.keys(byEnt).map(function (e) { return DB.putMany(e, byEnt[e]); }))
            .then(function () { if (applied.length) A.onRemoteChange && A.onRemoteChange(applied); });
        });
    }
  };
  A.paintSync = function () {
    var el = document.getElementById('chipSync'); if (!el) return;
    var t = document.getElementById('chipSyncTxt');
    var n = S.sync.pending || 0;
    el.classList.remove('ok', 'warn', 'bad');
    if (S.sync.state === 'local') { t.textContent = 'محلي — بدون سحابة'; el.classList.add('warn'); }
    else if (S.sync.state === 'busy') { t.textContent = 'بيزامن…'; }
    else if (S.sync.state === 'error') { t.textContent = 'مشكلة مزامنة' + (n ? ' (' + n + ')' : ''); el.classList.add('bad'); }
    else { t.textContent = n ? ('متصل — ' + n + ' في الانتظار') : 'متصل — محدّث'; el.classList.add(n ? 'warn' : 'ok'); }
  };

  /* ---------------- سكانر الباركود (HID) ---------------- */
  var scanBuf = '', scanLast = 0, scanCbs = [];
  A.onScan = function (cb) { scanCbs.push(cb); return function () { scanCbs = scanCbs.filter(function (f) { return f !== cb; }); }; };
  A.initScanner = function () {
    document.addEventListener('keydown', function (e) {
      var st = S.settings || A.DEFAULTS;
      var now = performance.now();
      var gap = now - scanLast;
      scanLast = now;
      if (e.key === 'Enter') {
        if (scanBuf.length >= (st.scannerMinLen || 6)) {
          var code = scanBuf; scanBuf = '';
          e.preventDefault();
          var active = document.activeElement;
          if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') && active.value === code) active.value = '';
          A.handleScan(code);
          return;
        }
        scanBuf = ''; return;
      }
      if (e.key.length !== 1) { return; }
      if (gap > (st.scannerMaxGap || 45)) scanBuf = '';
      scanBuf += e.key;
      if (scanBuf.length > 64) scanBuf = scanBuf.slice(-64);
    }, true);
  };
  A.handleScan = function (code) {
    A.lastScan = { code: code, ts: Date.now() };
    var handled = false;
    scanCbs.forEach(function (cb) { try { if (cb(code) === true) handled = true; } catch (err) { console.error(err); } });
    if (!handled) {
      var p = A.byBarcode(code);
      if (p) A.toast('الصنف: ' + p.name, 'gold');
      else A.toast('باركود مش معروف: ' + code, 'bad');
    }
    document.dispatchEvent(new CustomEvent('scan', { detail: { code: code } }));
  };


  /* ---------------- تأكيد صوتي ووميض للسكانر ---------------- */
  var actx = null;
  A.beep = function (kind) {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      var t = actx.currentTime;
      var seq = kind === 'bad' ? [[880, 0], [660, 0.12]] : kind === 'warn' ? [[700, 0]] : [[1180, 0], [1560, 0.07]];
      seq.forEach(function (p) {
        var o = actx.createOscillator(), g = actx.createGain();
        o.type = 'square'; o.frequency.value = p[0];
        g.gain.setValueAtTime(0.06, t + p[1]);
        g.gain.exponentialRampToValueAtTime(0.0001, t + p[1] + 0.09);
        o.connect(g); g.connect(actx.destination);
        o.start(t + p[1]); o.stop(t + p[1] + 0.1);
      });
    } catch (e) { }
  };
  A.flash = function (kind) {
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;transition:opacity .45s;opacity:.30;background:' +
      (kind === 'bad' ? '#b3261e' : kind === 'warn' ? '#d9a514' : '#1c7a4b');
    document.body.appendChild(d);
    requestAnimationFrame(function () { d.style.opacity = '0'; });
    setTimeout(function () { d.remove(); }, 500);
  };
  A.scanFeedback = function (kind) { A.beep(kind); A.flash(kind); };

  /* ---------------- واجهة: توست / مودال ---------------- */
  A.toast = function (msg, kind, ms) {
    var root = document.getElementById('toasts');
    var d = document.createElement('div');
    d.className = 'toast ' + (kind || '');
    d.textContent = msg;
    root.appendChild(d);
    setTimeout(function () { d.style.opacity = '0'; d.style.transition = '.25s'; setTimeout(function () { d.remove(); }, 260); }, ms || 2600);
  };
  A.modal = function (opts) {
    var root = document.getElementById('modalRoot');
    var wrap = document.createElement('div');
    wrap.className = 'modal ' + (opts.cls || '');
    wrap.innerHTML = '<div class="mh"><b>' + A.esc(opts.title || '') + '</b>' +
      (opts.noClose ? '' : '<button class="x" data-close>×</button>') + '</div>' +
      '<div class="mb">' + (opts.body || '') + '</div>' +
      (opts.foot ? '<div class="mf">' + opts.foot + '</div>' : '');
    root.innerHTML = '';
    root.appendChild(wrap);
    root.classList.add('on');
    function close() { root.classList.remove('on'); root.innerHTML = ''; if (opts.onClose) opts.onClose(); }
    A.closeModal = close;
    wrap.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { e.preventDefault(); close(); }
    });
    root.onclick = function (e) { if (e.target === root && !opts.noClose) close(); };
    if (opts.onMount) opts.onMount(wrap, close);
    return { el: wrap, close: close };
  };
  A.confirm = function (title, msg, okLabel, danger) {
    return new Promise(function (res) {
      var m = A.modal({
        title: title, cls: 'narrow',
        body: '<div style="font-size:14px;line-height:1.8">' + msg + '</div>',
        foot: '<button class="btn ' + (danger ? 'danger' : 'primary') + '" data-ok>' + A.esc(okLabel || 'تأكيد') + '</button><button class="btn ghost" data-close>إلغاء</button>',
        onMount: function (w, close) {
          w.querySelector('[data-ok]').onclick = function () { close(); res(true); };
          w.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) res(false); });
        },
        onClose: function () { res(false); }
      });
    });
  };
  /* كيبورد PIN — بترجع Promise<boolean> */
  A.pinPrompt = function (title, msg, needRole) {
    return new Promise(function (res) {
      var pin = '';
      var m = A.modal({
        title: title, cls: 'narrow',
        body: '<div style="text-align:center"><div class="muted small" style="margin-bottom:8px">' + A.esc(msg || '') + '</div>' +
          '<div class="pindots" id="ppdots"><i></i><i></i><i></i><i></i></div><div id="ppmsg" class="small" style="color:#b3261e;height:16px"></div></div>',
        foot: '<button class="btn ghost" data-close>إلغاء</button>',
        onMount: function (w, close) {
          function paint() {
            A.els('#ppdots i', w).forEach(function (d, i) { d.classList.toggle('on', i < pin.length); });
          }
          function submit() {
            var cands = S.staff.filter(function (s) { return s.active !== false; });
            Promise.all(cands.map(function (s) {
              return A.hashPin(pin).then(function (h) { return { s: s, ok: h === s.pinHash }; });
            })).then(function (list) {
              var hit = list.find(function (x) { return x.ok; });
              var okRole = !needRole || (hit && (hit.s.role === 'admin' || hit.s.role === 'supervisor'));
              if (hit && okRole) { close(); res(true); }
              else { pin = ''; paint(); A.el('#ppmsg', w).textContent = hit ? 'الحساب ده مش مشرف' : 'كود غلط'; }
            });
          }
          w.addEventListener('keydown', function (e) {
            if (e.key >= '0' && e.key <= '9') { if (pin.length < 8) pin += e.key; paint(); }
            else if (e.key === 'Backspace') { pin = pin.slice(0, -1); paint(); }
            else if (e.key === 'Enter') { submit(); }
          });
          setTimeout(function () { w.tabIndex = -1; w.focus(); }, 30);
        },
        onClose: function () { res(false); }
      });
    });
  };

  /* ---------------- فتح/إغلاق الواجهة ---------------- */
  A.nav = function (name) {
    A.els('.rail button').forEach(function (b) { b.classList.toggle('on', b.dataset.nav === name); });
    A.els('.screen').forEach(function (s) { s.classList.toggle('on', s.id === 'screen-' + name); });
    A.current = name;
    var fn = A.screens && A.screens[name];
    if (fn) fn();
    if (name !== 'pos' && window.POS && POS.leave) POS.leave();
  };

  return A;
})();
