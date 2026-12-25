/* ==========================================================
   inventory.js — المخزون، المنتجات، الجرد، التحويلات، الملصقات
   ========================================================== */
(function () {
  var A = window.App;
  var Inv = {};

  function outletCols() {
    return A.S.outlets.filter(function (o) { return o.type === 'outlet' || o.id === 'main'; });
  }

  /* ================= المخزون ================= */
  Inv.stock = function () {
    var el = document.getElementById('screen-stock');
    var oid = A.currentOutlet();
    var stock = A.stockMap(oid);
    var q = (Inv._stockQ || '').trim().toLowerCase();
    var onlyLow = !!Inv._onlyLow;
    var list = A.visibleProducts().filter(function (p) {
      var st = stock[p.id] || 0;
      if (onlyLow && st > (p.low || 3)) return false;
      if (!q) return true;
      return p.name.toLowerCase().indexOf(q) >= 0 || (p.barcode || '').indexOf(q) >= 0 || (p.cat || '').indexOf(q) >= 0;
    });
    var lowCount = A.visibleProducts().filter(function (p) { var st = stock[p.id] || 0; return st <= (p.low || 3); }).length;
    var totalValue = A.visibleProducts().reduce(function (a, p) { return a + Math.max(0, stock[p.id] || 0) * (p.cost || 0); }, 0);
    var totalUnits = A.visibleProducts().reduce(function (a, p) { return a + Math.max(0, stock[p.id] || 0); }, 0);

    el.innerHTML =
      '<div class="pagehead"><h1>المخزون — ' + A.esc(A.outlet(oid).name) + '</h1><span class="sub">الرصيد بيتحسب من حركات البيع والشراء والتحويل والجرد</span>' +
        '<div class="grow"></div>' +
        '<button class="btn" id="stStocktake">جرد</button>' +
        '<button class="btn" id="stTransfer">تحويل</button>' +
        '<button class="btn primary" id="stIn">إضافة بضاعة</button></div>' +
      '<div class="grid4" style="margin-bottom:14px">' +
        '<div class="kpi"><div class="k">أصناف في الكتالوج</div><div class="v">' + A.visibleProducts().length + '</div></div>' +
        '<div class="kpi"><div class="k">إجمالي الوحدات</div><div class="v">' + A.num(Math.round(totalUnits * 100) / 100) + '</div></div>' +
        '<div class="kpi gold"><div class="k">قيمة المخزون (بالتكلفة)</div><div class="v">' + A.money(totalValue) + ' <small>' + A.S.settings.cur + '</small></div></div>' +
        '<div class="kpi ' + (lowCount ? 'bad' : 'ok') + '"><div class="k">أصناف تحت حد التنبيه</div><div class="v">' + lowCount + '</div></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="split" style="margin-bottom:10px">' +
          '<input class="inp" id="stQ" placeholder="بحث بالاسم أو الباركود…" value="' + A.esc(Inv._stockQ || '') + '" style="max-width:340px">' +
          '<button class="btn ' + (onlyLow ? 'gold' : '') + '" id="stLow">النواقص بس</button>' +
          '<div class="grow" style="flex:1"></div><span class="small muted">' + list.length + ' صنف</span>' +
        '</div>' +
        '<div class="scroll" style="max-height:calc(100vh - 380px)">' +
        '<table class="tbl"><thead><tr><th>الصنف</th><th>القسم</th><th class="num">السعر</th>' +
          (A.isSuper() ? '<th class="num">التكلفة</th>' : '') +
          '<th class="num">الرصيد</th><th class="num">حد التنبيه</th><th></th></tr></thead><tbody>' +
        list.slice(0, 500).map(function (p) {
          var st = stock[p.id] || 0;
          var cls = st <= 0 ? 'bad' : (st <= (p.low || 3) ? 'warn' : 'ok');
          return '<tr><td class="name">' + A.esc(p.name) + '<div class="small muted mono">' + A.esc(p.barcode || '') + '</div></td>' +
            '<td>' + A.esc(p.cat) + '</td>' +
            '<td class="num">' + (p.priceOpen ? '—' : A.money(p.price)) + '</td>' +
            (A.isSuper() ? '<td class="num">' + (p.cost ? A.money(p.cost) : '—') + '</td>' : '') +
            '<td class="num"><span class="tag ' + cls + '">' + A.num(st) + '</span></td>' +
            '<td class="num muted">' + A.num(p.low || 0) + '</td>' +
            '<td style="white-space:nowrap"><button class="btn sm" data-adj="' + p.id + '">تعديل</button>' +
            '<button class="btn sm ghost" data-hist="' + p.id + '">الحركة</button></td></tr>';
        }).join('') + '</tbody></table></div>' +
      '</div>';

    var qEl = A.el('#stQ', el);
    qEl.oninput = function () { Inv._stockQ = this.value; Inv.stock(); };
    A.el('#stLow', el).onclick = function () { Inv._onlyLow = !Inv._onlyLow; Inv.stock(); };
    A.el('#stStocktake', el).onclick = function () { Inv.stocktake(oid); };
    A.el('#stTransfer', el).onclick = function () { Inv.transfer(oid); };
    A.el('#stIn', el).onclick = function () { Inv.stockIn(); };
    el.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.adj) Inv.adjust(b.dataset.adj);
      if (b.dataset.hist) Inv.history(b.dataset.hist);
    };
  };

  Inv.adjust = function (pid) {
    var p = A.product(pid); if (!p) return;
    var oid = A.currentOutlet();
    var cur = A.stockOf(oid, pid);
    A.modal({
      title: 'تعديل رصيد — ' + p.name, cls: 'narrow',
      body: '<div class="kv"><span>الرصيد الحالي</span><b>' + A.num(cur) + ' ' + A.esc(p.unit) + '</b></div>' +
        '<div class="field" style="margin-top:12px"><label>الرصيد الجديد (بعد التعديل)</label><input class="inp num" id="adjQty" inputmode="decimal" value="' + cur + '"></div>' +
        '<div class="field" style="margin-top:10px"><label>السبب</label><select class="inp" id="adjReason"><option value="adjust">تسوية يدوية</option><option value="damage">تالف</option><option value="expiry">منتهي الصلاحية</option><option value="count">تصحيح جرد</option></select></div>',
      foot: '<button class="btn primary" data-ok>حفظ</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        var inp = w.querySelector('#adjQty'); inp.focus(); inp.select();
        w.querySelector('[data-ok]').onclick = function () {
          var nv = Number(inp.value); if (isNaN(nv)) { A.toast('رقم غلط', 'bad'); return; }
          var delta = Math.round((nv - cur) * 1000) / 1000;
          if (!delta) { close(); return; }
          A.addMove(oid, pid, delta, w.querySelector('#adjReason').value, '', 'تعديل يدوي').then(function () {
            close(); Inv.stock(); A.toast('تم تعديل الرصيد', 'ok');
          });
        };
      }
    });
  };

  Inv.history = function (pid) {
    var p = A.product(pid);
    var moves = A.S.moves.filter(function (m) { return m.pid === pid; }).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 80);
    var kinds = { sale: 'بيع', return: 'مرتجع', purchase: 'شراء', transfer_in: 'تحويل داخل', transfer_out: 'تحويل خارج', stocktake: 'جرد', adjust: 'تسوية', damage: 'تالف', expiry: 'منتهي' };
    A.modal({
      title: 'حركة الصنف — ' + p.name, cls: 'wide',
      body: '<table class="tbl"><thead><tr><th>التاريخ</th><th>المنفذ</th><th>النوع</th><th class="num">الكمية</th><th>المرجع</th></tr></thead><tbody>' +
        moves.map(function (m) {
          return '<tr><td>' + A.fmtDT(m.ts) + '</td><td>' + A.esc(A.outlet(m.outletId).name) + '</td><td>' + (kinds[m.kind] || m.kind) + '</td>' +
            '<td class="num" style="color:' + (m.qty < 0 ? '#b3261e' : '#1c7a4b') + ';font-weight:700">' + (m.qty > 0 ? '+' : '') + A.num(m.qty) + '</td><td class="mono small">' + A.esc(m.note || '') + '</td></tr>';
        }).join('') + '</tbody></table>',
      foot: '<button class="btn ghost" data-close>إغلاق</button>'
    });
  };

  /* ================= جرد ================= */
  Inv.stocktake = function (oidArg) {
    var oid = oidArg || A.currentOutlet();
    var stock = A.stockMap(oid);
    var q = '';
    A.modal({
      title: 'جرد — ' + A.outlet(oid).name, cls: 'wide',
      body: '<div class="hint gold">اكتب الكمية الفعلية اللي عدّيتها. أي صنف تسيبه فاضي بيتجاهل (رصيده ما بيتغيرش). الفرق بيتسجل كحركة جرد.</div>' +
        '<div class="split" style="margin:12px 0"><input class="inp" id="stkQ" placeholder="بحث سريع…" style="max-width:300px">' +
        '<button class="btn sm" id="stkFill">املأ الكل بالرصيد الحالي</button><div style="flex:1"></div>' +
        '<span class="small muted" id="stkCount">0 اتعدّ</span></div>' +
        '<div class="scroll" style="max-height:52vh"><table class="tbl"><thead><tr><th>الصنف</th><th class="num">النظام</th><th class="num">الفعلي</th><th class="num">الفرق</th></tr></thead><tbody id="stkBody"></tbody></table></div>',
      foot: '<button class="btn primary" data-ok>حفظ الجرد</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        var counts = {};
        function rows() {
          return A.visibleProducts().filter(function (p) { return !q || p.name.toLowerCase().indexOf(q) >= 0 || (p.barcode || '').indexOf(q) >= 0; });
        }
        function paint() {
          var body = w.querySelector('#stkBody');
          body.innerHTML = rows().map(function (p) {
            var sys = stock[p.id] || 0;
            var c = counts[p.id];
            var diff = (c == null) ? '' : (Math.round((c - sys) * 1000) / 1000);
            return '<tr><td class="name">' + A.esc(p.name) + '<div class="small muted mono">' + A.esc(p.barcode || '') + '</div></td>' +
              '<td class="num">' + A.num(sys) + '</td>' +
              '<td class="num"><input class="inp num" data-c="' + p.id + '" value="' + (c == null ? '' : c) + '" inputmode="decimal" style="width:90px;padding:5px"></td>' +
              '<td class="num" style="font-weight:700;color:' + (diff > 0 ? '#1c7a4b' : (diff < 0 ? '#b3261e' : '#6b7f8a')) + '">' + (diff === '' ? '—' : (diff > 0 ? '+' : '') + A.num(diff)) + '</td></tr>';
          }).join('');
          w.querySelector('#stkCount').textContent = Object.keys(counts).length + ' اتعدّ';
          A.els('[data-c]', body).forEach(function (inp) {
            inp.oninput = function () {
              var v = inp.value.trim();
              if (v === '') delete counts[inp.dataset.c];
              else counts[inp.dataset.c] = Number(v);
              var tr = inp.closest('tr'); var p = A.product(inp.dataset.c);
              var sys = stock[p.id] || 0; var c = counts[p.id];
              var diff = (c == null) ? '' : Math.round((c - sys) * 1000) / 1000;
              var cell = tr.children[3];
              cell.textContent = diff === '' ? '—' : (diff > 0 ? '+' : '') + A.num(diff);
              cell.style.color = diff > 0 ? '#1c7a4b' : (diff < 0 ? '#b3261e' : '#6b7f8a');
              w.querySelector('#stkCount').textContent = Object.keys(counts).length + ' اتعدّ';
            };
          });
        }
        paint();
        w.querySelector('#stkQ').oninput = function () { q = this.value.trim().toLowerCase(); paint(); };
        w.querySelector('#stkFill').onclick = function () { A.visibleProducts().forEach(function (p) { counts[p.id] = stock[p.id] || 0; }); paint(); };
        w.querySelector('[data-ok]').onclick = function () {
          var ids = Object.keys(counts);
          if (!ids.length) { A.toast('مفيش أصناف اتعدّت', 'bad'); return; }
          var stk = { id: A.uid('st'), ts: Date.now(), outletId: oid, by: A.S.session.staffId, byName: A.S.session.name, lines: [], updatedAt: Date.now() };
          var moves = [];
          ids.forEach(function (pid) {
            var sys = stock[pid] || 0; var c = counts[pid];
            var delta = Math.round((c - sys) * 1000) / 1000;
            stk.lines.push({ pid: pid, system: sys, counted: c, diff: delta });
            if (delta) moves.push({ id: A.uid('mv'), outletId: oid, pid: pid, qty: delta, kind: 'stocktake', refId: stk.id, note: 'جرد', ts: Date.now(), by: A.S.session.staffId, updatedAt: Date.now() });
          });
          Promise.all([A.save('stocktakes', stk), moves.length ? A.saveMany('moves', moves) : Promise.resolve()]).then(function () {
            close(); Inv.stock(); A.toast('تم حفظ الجرد — ' + moves.length + ' صنف اختلف', 'ok', 3200);
          });
        };
      }
    });
  };

  /* ================= إضافة بضاعة (شراء سريع) ================= */
  Inv.stockIn = function () {
    var oid = A.currentOutlet();
    var lines = [];
    var m = A.modal({
      title: 'إضافة بضاعة — ' + A.outlet(oid).name, cls: 'wide',
      body: '<div class="scanbox"><span>امسح الباركود</span><input id="sinScan" placeholder="أو اكتب الباركود/الاسم ثم Enter" autocomplete="off"></div>' +
        '<div id="sinLines" style="margin-top:12px"></div>' +
        '<div class="hint" style="margin-top:10px">التكلفة اختيارية — لو كتبتها بتتحدّث تكلفة الصنف.</div>',
      foot: '<button class="btn primary" data-ok>حفظ الإضافة</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        function paint() {
          var box = w.querySelector('#sinLines');
          box.innerHTML = lines.length ? '<table class="tbl"><thead><tr><th>الصنف</th><th class="num">الكمية</th><th class="num">التكلفة/وحدة</th><th></th></tr></thead><tbody>' +
            lines.map(function (l, i) {
              return '<tr><td class="name">' + A.esc(l.name) + '</td>' +
                '<td class="num"><input class="inp num" data-q="' + i + '" value="' + l.qty + '" style="width:90px;padding:5px"></td>' +
                '<td class="num"><input class="inp num" data-c="' + i + '" value="' + (l.cost ? A.money(l.cost) : '') + '" placeholder="0.00" style="width:110px;padding:5px"></td>' +
                '<td><button class="btn sm ghost" data-x="' + i + '">✕</button></td></tr>';
            }).join('') + '</tbody></table>' : '<div class="empty">لسه مفيش أصناف</div>';
          A.els('[data-q]', box).forEach(function (i2) { i2.onchange = function () { lines[+i2.dataset.q].qty = Number(i2.value) || 0; }; });
          A.els('[data-c]', box).forEach(function (i2) { i2.onchange = function () { lines[+i2.dataset.c].cost = A.P(i2.value); }; });
          A.els('[data-x]', box).forEach(function (b) { b.onclick = function () { lines.splice(+b.dataset.x, 1); paint(); }; });
        }
        var scan = w.querySelector('#sinScan');
        scan.focus();
        scan.onkeydown = function (e) {
          if (e.key !== 'Enter') return;
          var v = scan.value.trim(); if (!v) return;
          var p = A.byBarcode(v) || A.visibleProducts().find(function (x) { return x.name.indexOf(v) >= 0; });
          if (!p) { A.toast('مفيش صنف بالكود ده', 'bad'); return; }
          var ex = lines.find(function (l) { return l.pid === p.id; });
          if (ex) ex.qty += 1; else lines.push({ pid: p.id, name: p.name, qty: 1, cost: p.cost || 0 });
          scan.value = ''; paint();
        };
        paint();
        w.querySelector('[data-ok]').onclick = function () {
          if (!lines.length) { close(); return; }
          var moves = [];
          var prods = [];
          lines.forEach(function (l) {
            if (!(l.qty > 0)) return;
            moves.push({ id: A.uid('mv'), outletId: oid, pid: l.pid, qty: Math.round(l.qty * 1000) / 1000, kind: 'purchase', refId: '', note: 'إضافة بضاعة', ts: Date.now(), by: A.S.session.staffId, updatedAt: Date.now() });
            if (l.cost) { var p = A.product(l.pid); p.cost = l.cost; p.updatedAt = Date.now(); prods.push(p); }
          });
          Promise.all([A.saveMany('moves', moves), prods.length ? A.saveMany('products', prods) : Promise.resolve()]).then(function () {
            close(); Inv.stock(); A.toast('تمت إضافة البضاعة', 'ok');
          });
        };
      }
    });
  };

  /* ================= تحويل بين المنافذ ================= */
  Inv.transfer = function (fromArg) {
    var outlets = A.S.outlets;
    var lines = [];
    var m = A.modal({
      title: 'تحويل بضاعة', cls: 'wide',
      body: '<div class="formgrid"><div class="field"><label>من</label><select class="inp" id="trFrom">' +
        outlets.map(function (o) { return '<option value="' + o.id + '"' + (o.id === (fromArg || A.currentOutlet()) ? ' selected' : '') + '>' + A.esc(o.name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>إلى</label><select class="inp" id="trTo">' +
        outlets.map(function (o) { return '<option value="' + o.id + '"' + (o.id !== (fromArg || A.currentOutlet()) ? ' selected' : '') + '>' + A.esc(o.name) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="scanbox" style="margin-top:12px"><span>امسح الصنف</span><input id="trScan" placeholder="باركود أو اسم ثم Enter" autocomplete="off"></div>' +
        '<div id="trLines" style="margin-top:12px"></div>',
      foot: '<button class="btn primary" data-ok>تنفيذ التحويل</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        var from = w.querySelector('#trFrom'), to = w.querySelector('#trTo');
        function paint() {
          var box = w.querySelector('#trLines');
          box.innerHTML = lines.length ? '<table class="tbl"><thead><tr><th>الصنف</th><th class="num">الكمية</th><th class="num">المتاح في المصدر</th><th></th></tr></thead><tbody>' +
            lines.map(function (l, i) {
              return '<tr><td class="name">' + A.esc(l.name) + '</td><td class="num"><input class="inp num" data-q="' + i + '" value="' + l.qty + '" style="width:90px;padding:5px"></td>' +
                '<td class="num">' + A.num(A.stockOf(from.value, l.pid)) + '</td>' +
                '<td><button class="btn sm ghost" data-x="' + i + '">✕</button></td></tr>';
            }).join('') + '</tbody></table>' : '<div class="empty">امسح الأصناف اللي هتتحول</div>';
          A.els('[data-q]', box).forEach(function (inp) { inp.onchange = function () { lines[+inp.dataset.q].qty = Number(inp.value) || 0; }; });
          A.els('[data-x]', box).forEach(function (b) { b.onclick = function () { lines.splice(+b.dataset.x, 1); paint(); }; });
        }
        from.onchange = paint; to.onchange = paint;
        var scan = w.querySelector('#trScan'); scan.focus();
        scan.onkeydown = function (e) {
          if (e.key !== 'Enter') return;
          var v = scan.value.trim(); if (!v) return;
          var p = A.byBarcode(v) || A.visibleProducts().find(function (x) { return x.name.indexOf(v) >= 0; });
          if (!p) { A.toast('مفيش صنف', 'bad'); return; }
          var ex = lines.find(function (l) { return l.pid === p.id; });
          if (ex) ex.qty += 1; else lines.push({ pid: p.id, name: p.name, qty: 1 });
          scan.value = ''; paint();
        };
        paint();
        w.querySelector('[data-ok]').onclick = function () {
          if (from.value === to.value) { A.toast('لازم منفذين مختلفين', 'bad'); return; }
          if (!lines.length) { close(); return; }
          var seq = (A.S.settings.nextTransferNo || 1);
          var tr = {
            id: A.uid('tr'), no: 'TR-' + String(seq).padStart(4, '0'), ts: Date.now(), from: from.value, to: to.value,
            items: lines.map(function (l) { return { pid: l.pid, name: l.name, qty: l.qty }; }),
            by: A.S.session.staffId, byName: A.S.session.name, updatedAt: Date.now()
          };
          var moves = [];
          lines.forEach(function (l) {
            moves.push({ id: A.uid('mv'), outletId: from.value, pid: l.pid, qty: -Math.round(l.qty * 1000) / 1000, kind: 'transfer_out', refId: tr.id, note: tr.no, ts: tr.ts, by: A.S.session.staffId, updatedAt: Date.now() });
            moves.push({ id: A.uid('mv'), outletId: to.value, pid: l.pid, qty: Math.round(l.qty * 1000) / 1000, kind: 'transfer_in', refId: tr.id, note: tr.no, ts: tr.ts, by: A.S.session.staffId, updatedAt: Date.now() });
          });
          Promise.all([A.save('transfers', tr), A.saveMany('moves', moves), A.saveSettings({ nextTransferNo: seq + 1 })]).then(function () {
            close(); Inv.stock(); A.toast('تم التحويل ' + tr.no, 'ok');
          });
        };
      }
    });
  };

  /* ================= المنتجات ================= */
  Inv.products = function () {
    var el = document.getElementById('screen-products');
    var q = (Inv._prodQ || '').trim().toLowerCase();
    var list = A.S.products.filter(function (p) {
      if (!q) return true;
      return p.name.toLowerCase().indexOf(q) >= 0 || (p.barcode || '').indexOf(q) >= 0 || (p.cat || '').indexOf(q) >= 0;
    });
    el.innerHTML =
      '<div class="pagehead"><h1>المنتجات</h1><span class="sub">' + A.S.products.length + ' صنف — الأسعار بالقروش دقيقة</span><div class="grow"></div>' +
        (A.isAdmin() ? '<button class="btn" id="prImport">استيراد كتالوج بشري</button>' : '') +
        '<button class="btn primary" id="prNew">+ صنف جديد</button></div>' +
      (A.S.settings.catalogImportedAt ? '' : '<div class="hint gold" style="margin-bottom:12px">لسه الكتالوج ما اتحمّلش. اضغط «استيراد كتالوج بشري» عشان تجيب الـ٢٨٨ صنف بأسعارهم وصورهم مرة واحدة.</div>') +
      '<div class="card"><div class="split" style="margin-bottom:10px"><input class="inp" id="prQ" placeholder="بحث…" value="' + A.esc(Inv._prodQ || '') + '" style="max-width:340px">' +
        '<div style="flex:1"></div><span class="small muted">' + list.length + ' نتيجة</span></div>' +
        '<div class="scroll" style="max-height:calc(100vh - 300px)"><table class="tbl"><thead><tr><th>الصنف</th><th>القسم</th><th class="num">السعر</th><th class="num">التكلفة</th><th>الوحدة</th><th>الباركود</th><th></th></tr></thead><tbody>' +
        list.slice(0, 400).map(function (p) {
          return '<tr><td class="name">' + A.esc(p.name) + (p.active === false ? ' <span class="tag bad">موقوف</span>' : '') + '</td>' +
            '<td class="small">' + A.esc(p.cat) + '</td>' +
            '<td class="num">' + (p.priceOpen ? '<span class="tag warn">عند البيع</span>' : A.money(p.price)) + '</td>' +
            '<td class="num">' + (p.cost ? A.money(p.cost) : '—') + '</td>' +
            '<td class="small">' + A.esc(p.unit) + '</td>' +
            '<td class="mono small">' + A.esc(p.barcode || '') + '</td>' +
            '<td style="white-space:nowrap"><button class="btn sm" data-edit="' + p.id + '">تعديل</button>' +
            '<button class="btn sm ghost" data-label="' + p.id + '">ملصق</button></td></tr>';
        }).join('') + '</tbody></table></div></div>';

    var qEl = A.el('#prQ', el); qEl.oninput = function () { Inv._prodQ = this.value; Inv.products(); };
    A.el('#prNew', el).onclick = function () { Inv.editProduct(null); };
    if (A.isAdmin()) A.el('#prImport', el).onclick = function () {
      A.confirm('استيراد كتالوج بشري', 'هيتم استيراد <b>٢٨٨ صنف</b> بأسعارهم وصورهم من كتالوج المتجر. الأصناف الموجودة بنفس الاسم هتتحدّث أسعارها ومش هتتكرر. الأرصدة الحالية مش هتتغير.', 'استيراد').then(function (ok) {
        if (!ok) return;
        A.importCatalog().then(function (n) { A.toast('تم استيراد ' + n + ' صنف', 'ok', 3200); Inv.products(); });
      });
    };
    el.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.edit) Inv.editProduct(b.dataset.edit);
      if (b.dataset.label) Inv.labelFor(b.dataset.label);
    };
  };

  Inv.editProduct = function (pid) {
    var p = pid ? A.product(pid) : null;
    var cats = A.categories().map(function (c) { return c.name; });
    var body = '<div class="formgrid">' +
      '<div class="field full"><label>الاسم</label><input class="inp" id="epName" value="' + A.esc(p ? p.name : '') + '"></div>' +
      '<div class="field"><label>السعر (ج.م)</label><input class="inp num" id="epPrice" inputmode="decimal" value="' + (p && !p.priceOpen ? A.money(p.price) : '') + '" placeholder="اتركه فاضي = سعر عند البيع"></div>' +
      '<div class="field"><label>التكلفة (ج.م)</label><input class="inp num" id="epCost" inputmode="decimal" value="' + (p && p.cost ? A.money(p.cost) : '') + '"></div>' +
      '<div class="field"><label>الوحدة</label><input class="inp" id="epUnit" value="' + A.esc(p ? p.unit : 'قطعة') + '"></div>' +
      '<div class="field"><label>القسم</label><input class="inp" id="epCat" list="catList" value="' + A.esc(p ? p.cat : '') + '"><datalist id="catList">' + cats.map(function (c) { return '<option value="' + A.esc(c) + '">'; }).join('') + '</datalist></div>' +
      '<div class="field"><label>الباركود</label><input class="inp mono" id="epBar" value="' + A.esc(p ? (p.barcode || '') : '') + '" placeholder="امسح هنا أو سيبه فاضي"></div>' +
      '<div class="field"><label>حد التنبيه</label><input class="inp num" id="epLow" inputmode="numeric" value="' + (p ? (p.low || 3) : A.S.settings.lowDefault) + '"></div>' +
      '<div class="field full"><label><input type="checkbox" id="epActive" ' + (!p || p.active !== false ? 'checked' : '') + '> مفعّل في الكاشير</label></div>' +
      '</div>' + (p ? '<div class="hint" style="margin-top:10px">الرصيد الحالي: <b>' + A.num(A.stockOf(A.currentOutlet(), p.id)) + '</b> ' + A.esc(p.unit) + ' — يتعدل من شاشة المخزون.</div>' : '');
    A.modal({
      title: p ? 'تعديل صنف' : 'صنف جديد', cls: 'wide', body: body,
      foot: '<button class="btn primary" data-ok>حفظ</button>' + (p ? '<button class="btn danger" data-del>حذف</button>' : '') + '<button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        var bar = w.querySelector('#epBar');
        bar.focus();
        w.querySelector('[data-ok]').onclick = function () {
          var name = w.querySelector('#epName').value.trim();
          if (!name) { A.toast('اكتب اسم الصنف', 'bad'); return; }
          var priceRaw = w.querySelector('#epPrice').value.trim();
          var rec = p || { id: A.uid('pr'), active: true, sort: 9999, updatedAt: Date.now() };
          var changedPrice = !p || (p.price !== A.P(priceRaw));
          function doSave() {
            rec.name = name;
            rec.price = priceRaw ? A.P(priceRaw) : 0;
            rec.priceOpen = !priceRaw;
            rec.cost = A.P(w.querySelector('#epCost').value);
            rec.unit = w.querySelector('#epUnit').value.trim() || 'قطعة';
            rec.cat = w.querySelector('#epCat').value.trim() || 'غير مصنف';
            rec.low = Number(w.querySelector('#epLow').value) || 0;
            rec.active = w.querySelector('#epActive').checked;
            var bc = bar.value.trim();
            rec.barcode = bc || rec.barcode || Code128.internalCode(Date.now() % 1000000);
            rec.updatedAt = Date.now();
            A.save('products', rec).then(function () { close(); Inv.products(); A.toast('تم الحفظ', 'ok'); });
          }
          if (changedPrice && !A.isSuper()) A.askSupervisor('تغيير سعر ' + name).then(function (ok) { if (ok) doSave(); });
          else doSave();
        };
        if (p) w.querySelector('[data-del]').onclick = function () {
          A.askSupervisor('حذف صنف').then(function (ok) {
            if (!ok) return;
            A.confirm('حذف الصنف', 'هيتشال من الكتالوج. حركاته القديمة بتفضل في التقارير.', 'حذف', true).then(function (y) {
              if (!y) return;
              A.del('products', p.id).then(function () { close(); Inv.products(); });
            });
          });
        };
      }
    });
  };

  /* ================= الملصقات ================= */
  Inv.labelFor = function (pid) {
    var p = A.product(pid);
    Inv.labels(null, [p]);
  };
  Inv.labels = function (_, preset) {
    var el = document.getElementById('screen-labels');
    var cats = A.categories();
    var sel = Inv._labelSel || (preset ? preset.map(function (p) { return p.id; }) : []);
    var copies = Inv._labelCopies || 1;
    el.innerHTML =
      '<div class="pagehead"><h1>ملصقات الباركود</h1><span class="sub">40×30 مم — اسم وسعر وباركود</span><div class="grow"></div>' +
        '<button class="btn primary" id="lbPrint">طباعة الملصقات</button></div>' +
      '<div class="split">' +
        '<div class="card" style="flex:1;min-width:320px">' +
          '<h3>اختار الأصناف</h3>' +
          '<div class="split" style="margin-bottom:10px"><select class="inp" id="lbCat" style="max-width:220px"><option value="">كل الأقسام</option>' +
            cats.map(function (c) { return '<option value="' + A.esc(c.name) + '">' + A.esc(c.name) + '</option>'; }).join('') + '</select>' +
            '<input class="inp" id="lbQ" placeholder="بحث…" style="max-width:240px">' +
            '<button class="btn sm" id="lbAll">تحديد الظاهر</button><button class="btn sm ghost" id="lbNone">إلغاء التحديد</button></div>' +
          '<div class="field" style="max-width:220px;margin-bottom:10px"><label>عدد النسخ لكل صنف</label><input class="inp num" id="lbCopies" type="number" min="1" max="20" value="' + copies + '"></div>' +
          '<div class="scroll" style="max-height:52vh"><table class="tbl"><thead><tr><th></th><th>الصنف</th><th class="num">السعر</th><th>الباركود</th></tr></thead><tbody id="lbBody"></tbody></table></div>' +
        '</div>' +
        '<div class="card" style="width:300px;flex:0 0 auto"><h3>معاينة</h3><div id="lbPreview" style="background:#f4f6f6;padding:10px;border-radius:12px;display:grid;place-items:center"></div></div>' +
      '</div>';
    function paint() {
      var cat = A.el('#lbCat', el).value, q = A.el('#lbQ', el).value.trim().toLowerCase();
      var list = A.visibleProducts().filter(function (p) {
        if (cat && p.cat !== cat) return false;
        if (q && p.name.toLowerCase().indexOf(q) < 0 && (p.barcode || '').indexOf(q) < 0) return false;
        return true;
      }).slice(0, 300);
      A.el('#lbBody', el).innerHTML = list.map(function (p) {
        return '<tr><td><input type="checkbox" data-lb="' + p.id + '" ' + (sel.indexOf(p.id) >= 0 ? 'checked' : '') + '></td>' +
          '<td class="name">' + A.esc(p.name) + '</td><td class="num">' + (p.priceOpen ? '—' : A.money(p.price)) + '</td>' +
          '<td class="mono small">' + A.esc(p.barcode || '') + '</td></tr>';
      }).join('');
      A.els('[data-lb]', el).forEach(function (c) {
        c.onchange = function () {
          var id = c.dataset.lb;
          if (c.checked) { if (sel.indexOf(id) < 0) sel.push(id); } else sel = sel.filter(function (x) { return x !== id; });
          Inv._labelSel = sel; preview();
        };
      });
      preview();
    }
    function preview() {
      var p = A.product(sel[sel.length - 1]) || A.visibleProducts()[0];
      A.el('#lbPreview', el).innerHTML = p ? Inv.labelHTML(p) + '<div class="small muted" style="margin-top:8px">' + sel.length + ' صنف محدد × ' + copies + '</div>' : '';
    }
    A.el('#lbCat', el).onchange = paint;
    A.el('#lbQ', el).oninput = paint;
    A.el('#lbAll', el).onclick = function () {
      var cat = A.el('#lbCat', el).value, q = A.el('#lbQ', el).value.trim().toLowerCase();
      A.visibleProducts().forEach(function (p) {
        if (cat && p.cat !== cat) return; if (q && p.name.toLowerCase().indexOf(q) < 0) return;
        if (sel.indexOf(p.id) < 0) sel.push(p.id);
      });
      Inv._labelSel = sel; paint();
    };
    A.el('#lbNone', el).onclick = function () { sel = []; Inv._labelSel = sel; paint(); };
    A.el('#lbCopies', el).onchange = function () { copies = Math.max(1, +this.value || 1); Inv._labelCopies = copies; preview(); };
    A.el('#lbPrint', el).onclick = function () {
      if (!sel.length) { A.toast('اختار صنف واحد على الأقل', 'bad'); return; }
      var items = [];
      sel.forEach(function (id) { var p = A.product(id); if (p) for (var i = 0; i < copies; i++) items.push(p); });
      var html = '<div class="receipt sheet" style="width:auto;padding:0"><div class="labelsheet" style="grid-template-columns:repeat(5,40mm);justify-content:center">' +
        items.map(function (p) { return Inv.labelHTML(p); }).join('') + '</div></div>';
      A.printHTML(html);
    };
    paint();
  };

  Inv.labelHTML = function (p) {
    return '<div class="label"><div class="ln">' + A.esc(p.name) + '</div>' +
      (p.priceOpen ? '' : '<div class="lp">' + A.money(p.price) + ' ' + A.esc(A.S.settings.cur) + '</div>') +
      Code128.svg(p.barcode || '', { height: 26, module: 1.05, fontSize: 7, showText: true }) + '</div>';
  };

  /* ================= ربط الشاشات ================= */
  A.screens = A.screens || {};
  A.screens.stock = function () { Inv.stock(); };
  A.screens.products = function () { Inv.products(); };
  A.screens.labels = function () { Inv.labels(); };
  window.Inv = Inv;
})();
