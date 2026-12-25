/* ==========================================================
   reports.js — المشتريات والموردين، التقارير، الإعدادات
   ========================================================== */
(function () {
  var A = window.App;
  var R = {};

  /* ================= المشتريات والموردين ================= */
  R.purchases = function () {
    var el = document.getElementById('screen-purchases');
    var list = A.S.purchases.slice().sort(function (a, b) { return b.ts - a.ts; }).slice(0, 40);
    var owed = A.S.suppliers.reduce(function (a, s) { return a + R.supplierBalance(s.id); }, 0);
    el.innerHTML =
      '<div class="pagehead"><h1>المشتريات والموردين</h1><div class="grow"></div>' +
        '<button class="btn" id="supNew">+ مورد</button><button class="btn primary" id="purNew">+ فاتورة شراء</button></div>' +
      '<div class="grid3" style="margin-bottom:14px">' +
        '<div class="kpi"><div class="k">مستحق للموردين</div><div class="v">' + A.money(owed) + ' <small>' + A.S.settings.cur + '</small></div></div>' +
        '<div class="kpi"><div class="k">عدد الموردين</div><div class="v">' + A.S.suppliers.length + '</div></div>' +
        '<div class="kpi"><div class="k">فواتير شراء</div><div class="v">' + A.S.purchases.length + '</div></div>' +
      '</div>' +
      '<div class="grid2">' +
        '<div class="card"><h3>الموردين</h3><table class="tbl"><thead><tr><th>المورد</th><th>الموبايل</th><th class="num">المستحق</th><th></th></tr></thead><tbody>' +
        (A.S.suppliers.length ? A.S.suppliers.map(function (s) {
          return '<tr><td class="name">' + A.esc(s.name) + '</td><td class="mono small">' + A.esc(s.phone || '') + '</td>' +
            '<td class="num">' + A.money(R.supplierBalance(s.id)) + '</td>' +
            '<td><button class="btn sm ghost" data-spay="' + s.id + '">دفع</button></td></tr>';
        }).join('') : '<tr><td colspan="4" class="empty">مفيش موردين</td></tr>') + '</tbody></table></div>' +
        '<div class="card"><h3>آخر فواتير الشراء</h3><table class="tbl"><thead><tr><th>التاريخ</th><th>المورد</th><th class="num">الإجمالي</th><th class="num">مدفوع</th></tr></thead><tbody>' +
        (list.length ? list.map(function (p) {
          var s = A.S.suppliers.find(function (x) { return x.id === p.supplierId; });
          return '<tr><td class="small">' + A.fmtDate(p.ts) + '</td><td>' + A.esc(s ? s.name : '—') + '</td>' +
            '<td class="num">' + A.money(p.total) + '</td><td class="num">' + A.money(p.paid || 0) + '</td></tr>';
        }).join('') : '<tr><td colspan="4" class="empty">مفيش فواتير</td></tr>') + '</tbody></table></div>' +
      '</div>';
    A.el('#supNew', el).onclick = function () { R.newSupplier(); };
    A.el('#purNew', el).onclick = function () { R.newPurchase(); };
    el.onclick = function (e) {
      var b = e.target.closest('[data-spay]'); if (!b) return;
      R.paySupplier(b.dataset.spay);
    };
  };

  R.supplierBalance = function (sid) {
    var bal = 0;
    A.S.purchases.forEach(function (p) { if (p.supplierId === sid) bal += p.total - (p.paid || 0); });
    A.S.payments.forEach(function (p) { if (p.supplierId === sid) bal -= p.amount; });
    return bal;
  };

  R.newSupplier = function () {
    A.modal({
      title: 'مورد جديد', cls: 'narrow',
      body: '<div class="field"><label>الاسم</label><input class="inp" id="suName"></div><div class="field" style="margin-top:10px"><label>الموبايل</label><input class="inp" id="suPhone" inputmode="tel"></div>',
      foot: '<button class="btn primary" data-ok>حفظ</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        w.querySelector('#suName').focus();
        w.querySelector('[data-ok]').onclick = function () {
          var name = w.querySelector('#suName').value.trim(); if (!name) return;
          A.save('suppliers', { id: A.uid('su'), name: name, phone: w.querySelector('#suPhone').value.trim(), updatedAt: Date.now() })
            .then(function () { close(); R.purchases(); });
        };
      }
    });
  };

  R.newPurchase = function () {
    var lines = [];
    var m = A.modal({
      title: 'فاتورة شراء', cls: 'wide',
      body: '<div class="formgrid"><div class="field"><label>المورد</label><select class="inp" id="puSup">' +
        '<option value="">— بدون مورد —</option>' + A.S.suppliers.map(function (s) { return '<option value="' + s.id + '">' + A.esc(s.name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>المنفذ المستلم</label><select class="inp" id="puOut">' +
        A.S.outlets.map(function (o) { return '<option value="' + o.id + '"' + (o.id === A.currentOutlet() ? ' selected' : '') + '>' + A.esc(o.name) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="scanbox" style="margin-top:12px"><span>امسح الصنف</span><input id="puScan" placeholder="باركود أو اسم ثم Enter"></div>' +
        '<div id="puLines" style="margin-top:12px"></div>' +
        '<div class="field" style="margin-top:12px"><label>المدفوع للمورد الآن (ج.م)</label><input class="inp num" id="puPaid" inputmode="decimal" value="0"></div>',
      foot: '<button class="btn primary" data-ok>حفظ الفاتورة</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        function paint() {
          var box = w.querySelector('#puLines');
          var total = lines.reduce(function (a, l) { return a + Math.round(l.cost * l.qty); }, 0);
          box.innerHTML = lines.length ? '<table class="tbl"><thead><tr><th>الصنف</th><th class="num">الكمية</th><th class="num">التكلفة</th><th class="num">الإجمالي</th><th></th></tr></thead><tbody>' +
            lines.map(function (l, i) {
              return '<tr><td class="name">' + A.esc(l.name) + '</td>' +
                '<td class="num"><input class="inp num" data-q="' + i + '" value="' + l.qty + '" style="width:80px;padding:5px"></td>' +
                '<td class="num"><input class="inp num" data-c="' + i + '" value="' + A.money(l.cost) + '" style="width:100px;padding:5px"></td>' +
                '<td class="num">' + A.money(Math.round(l.cost * l.qty)) + '</td>' +
                '<td><button class="btn sm ghost" data-x="' + i + '">✕</button></td></tr>';
            }).join('') + '</tbody><tfoot><tr><th colspan="3">الإجمالي</th><th class="num">' + A.money(total) + '</th><th></th></tr></tfoot></table>'
            : '<div class="empty">امسح الأصناف</div>';
          A.els('[data-q]', box).forEach(function (i2) { i2.onchange = function () { lines[+i2.dataset.q].qty = Number(i2.value) || 0; paint(); }; });
          A.els('[data-c]', box).forEach(function (i2) { i2.onchange = function () { lines[+i2.dataset.c].cost = A.P(i2.value); paint(); }; });
          A.els('[data-x]', box).forEach(function (b) { b.onclick = function () { lines.splice(+b.dataset.x, 1); paint(); }; });
        }
        var scan = w.querySelector('#puScan'); scan.focus();
        scan.onkeydown = function (e) {
          if (e.key !== 'Enter') return;
          var v = scan.value.trim(); if (!v) return;
          var p = A.byBarcode(v) || A.visibleProducts().find(function (x) { return x.name.indexOf(v) >= 0; });
          if (!p) { A.toast('مفيش صنف', 'bad'); return; }
          var ex = lines.find(function (l) { return l.pid === p.id; });
          if (ex) ex.qty += 1; else lines.push({ pid: p.id, name: p.name, qty: 1, cost: p.cost || p.price || 0 });
          scan.value = ''; paint();
        };
        paint();
        w.querySelector('[data-ok]').onclick = function () {
          if (!lines.length) { close(); return; }
          var total = lines.reduce(function (a, l) { return a + Math.round(l.cost * l.qty); }, 0);
          var paid = A.P(w.querySelector('#puPaid').value);
          var out = w.querySelector('#puOut').value;
          var pur = { id: A.uid('pu'), ts: Date.now(), supplierId: w.querySelector('#puSup').value, outletId: out, total: total, paid: Math.min(paid, total), by: A.S.session.staffId, updatedAt: Date.now() };
          var moves = [], prods = [];
          lines.forEach(function (l) {
            moves.push({ id: A.uid('mv'), outletId: out, pid: l.pid, qty: Math.round(l.qty * 1000) / 1000, kind: 'purchase', refId: pur.id, note: 'فاتورة شراء', ts: pur.ts, by: A.S.session.staffId, updatedAt: Date.now() });
            var p = A.product(l.pid); if (p && l.cost) { p.cost = l.cost; p.updatedAt = Date.now(); prods.push(p); }
          });
          Promise.all([A.save('purchases', pur), A.saveMany('moves', moves), prods.length ? A.saveMany('products', prods) : Promise.resolve()]).then(function () {
            close(); R.purchases(); A.toast('تم حفظ فاتورة الشراء', 'ok');
          });
        };
      }
    });
  };

  R.paySupplier = function (sid) {
    var s = A.S.suppliers.find(function (x) { return x.id === sid; });
    A.modal({
      title: 'دفع لمورد — ' + s.name, cls: 'narrow',
      body: '<div class="kv"><span>المستحق</span><b>' + A.money(R.supplierBalance(sid)) + '</b></div>' +
        '<div class="field" style="margin-top:12px"><label>المبلغ</label><input class="inp num" id="spAmt" inputmode="decimal"></div>',
      foot: '<button class="btn primary" data-ok>تسجيل الدفع</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        w.querySelector('#spAmt').focus();
        w.querySelector('[data-ok]').onclick = function () {
          var amt = A.P(w.querySelector('#spAmt').value); if (amt <= 0) return;
          A.save('payments', { id: A.uid('pa'), ts: Date.now(), supplierId: sid, amount: amt, pay: 'cash', outletId: A.currentOutlet(), by: A.S.session.staffId, updatedAt: Date.now() })
            .then(function () { close(); R.purchases(); });
        };
      }
    });
  };

  /* ================= التقارير ================= */
  R.reports = function () {
    var el = document.getElementById('screen-reports');
    var days = R._days || 7;
    var from = A.startOfDay(Date.now()) - (days - 1) * 86400000;
    var sales = A.S.sales.filter(function (s) { return s.ts >= from; });
    var exps = A.S.expenses.filter(function (e) { return e.ts >= from; });
    var gross = 0, returns = 0, cnt = 0, discount = 0, pay = { cash: 0, visa: 0, wallet: 0, credit: 0 };
    sales.forEach(function (s) {
      if (s.kind === 'return') { returns += Math.abs(s.total); return; }
      gross += s.total; cnt++; discount += s.discount || 0; pay[s.pay] = (pay[s.pay] || 0) + s.total;
    });
    var exTotal = exps.reduce(function (a, e) { return a + e.amount; }, 0);
    var byDay = {};
    for (var i = 0; i < days; i++) { var d = from + i * 86400000; byDay[A.dayKey(d)] = 0; }
    sales.forEach(function (s) { if (s.kind === 'return') return; var k = A.dayKey(s.ts); if (k in byDay) byDay[k] += s.total; });
    var maxDay = Math.max.apply(null, Object.keys(byDay).map(function (k) { return byDay[k]; }).concat([1]));
    var items = {};
    sales.forEach(function (s) { if (s.kind === 'return') return; s.items.forEach(function (it) { var k = it.pid; items[k] = items[k] || { name: it.name, qty: 0, total: 0 }; items[k].qty += it.qty; items[k].total += Math.round(it.price * it.qty); }); });
    var top = Object.keys(items).map(function (k) { return items[k]; }).sort(function (a, b) { return b.total - a.total; }).slice(0, 12);
    var byOutlet = A.S.outlets.map(function (o) {
      var ss = sales.filter(function (s) { return s.outletId === o.id && s.kind !== 'return'; });
      return { o: o, total: ss.reduce(function (a, s) { return a + s.total; }, 0), count: ss.length };
    });

    el.innerHTML =
      '<div class="pagehead"><h1>التقارير</h1><div class="grow"></div>' +
        '<div class="seg" id="rpSeg">' + [1, 7, 30].map(function (d) { return '<button data-d="' + d + '" class="' + (days === d ? 'on' : '') + '">' + (d === 1 ? 'اليوم' : d + ' أيام') + '</button>'; }).join('') + '</div></div>' +
      '<div class="grid4" style="margin-bottom:14px">' +
        '<div class="kpi"><div class="k">صافي المبيعات</div><div class="v">' + A.money(gross - returns) + ' <small>' + A.S.settings.cur + '</small></div></div>' +
        '<div class="kpi"><div class="k">عدد الفواتير</div><div class="v">' + cnt + '</div></div>' +
        '<div class="kpi"><div class="k">متوسط الفاتورة</div><div class="v">' + A.money(cnt ? Math.round((gross - returns) / cnt) : 0) + '</div></div>' +
        '<div class="kpi ' + (gross - returns - exTotal >= 0 ? 'ok' : 'bad') + '"><div class="k">صافي بعد المصروفات</div><div class="v">' + A.money(gross - returns - exTotal) + '</div></div>' +
      '</div>' +
      '<div class="grid2">' +
        '<div class="card"><h3>المبيعات يوم بيوم</h3><div class="chart">' +
          Object.keys(byDay).map(function (k) {
            var v = byDay[k];
            return '<div class="col"><b>' + (v ? A.money(v).replace('.00', '') : '') + '</b><i style="height:' + Math.max(2, Math.round(v / maxDay * 100)) + '%"></i><span>' + k.slice(5) + '</span></div>';
          }).join('') + '</div></div>' +
        '<div class="card"><h3>طرق الدفع</h3>' +
          ['cash', 'visa', 'wallet', 'credit'].map(function (k) {
            var v = pay[k] || 0, pct = gross ? Math.round(v / gross * 100) : 0;
            var label = { cash: 'كاش', visa: 'فيزا', wallet: 'محفظة', credit: 'آجل' }[k];
            return '<div style="margin-bottom:10px"><div class="split" style="justify-content:space-between;margin-bottom:4px"><span class="small">' + label + '</span><b class="small">' + A.money(v) + ' (' + pct + '%)</b></div><div class="bar"><i style="width:' + pct + '%"></i></div></div>';
          }).join('') +
          '<div class="kv" style="margin-top:12px"><span>مرتجعات</span><b style="color:#b3261e">' + A.money(returns) + '</b></div>' +
          '<div class="kv"><span>خصومات</span><b>' + A.money(discount) + '</b></div>' +
          '<div class="kv"><span>مصروفات</span><b style="color:#b3261e">' + A.money(exTotal) + '</b></div></div>' +
      '</div>' +
      '<div class="grid2" style="margin-top:14px">' +
        '<div class="card"><h3>أكتر الأصناف مبيعًا</h3><table class="tbl"><thead><tr><th>الصنف</th><th class="num">الكمية</th><th class="num">القيمة</th></tr></thead><tbody>' +
        (top.length ? top.map(function (t) { return '<tr><td>' + A.esc(t.name) + '</td><td class="num">' + A.num(Math.round(t.qty * 100) / 100) + '</td><td class="num">' + A.money(t.total) + '</td></tr>'; }).join('') : '<tr><td colspan="3" class="empty">مفيش مبيعات في الفترة</td></tr>') +
        '</tbody></table></div>' +
        '<div class="card"><h3>المنافذ</h3><table class="tbl"><thead><tr><th>المنفذ</th><th class="num">فواتير</th><th class="num">المبيعات</th></tr></thead><tbody>' +
        byOutlet.map(function (x) { return '<tr><td class="name">' + A.esc(x.o.name) + '</td><td class="num">' + x.count + '</td><td class="num">' + A.money(x.total) + '</td></tr>'; }).join('') +
        '</tbody></table>' +
        '<h3 style="margin-top:16px">نواقص</h3>' +
        (function () {
          var stock = A.stockMap(A.currentOutlet());
          var low = A.visibleProducts().filter(function (p) { return (stock[p.id] || 0) <= (p.low || 3); }).slice(0, 8);
          return low.length ? low.map(function (p) { return '<div class="kv"><span>' + A.esc(p.name) + '</span><b style="color:#b3261e">' + A.num(stock[p.id] || 0) + '</b></div>'; }).join('') : '<div class="small muted">كله تمام</div>';
        })() +
        '</div>' +
      '</div>';
    A.el('#rpSeg', el).onclick = function (e) {
      var b = e.target.closest('[data-d]'); if (!b) return;
      R._days = +b.dataset.d; R.reports();
    };
  };

  /* ================= الإعدادات ================= */
  R.settings = function () {
    var el = document.getElementById('screen-settings');
    var st = A.S.settings;
    var isAdmin = A.isAdmin();
    el.innerHTML =
      '<div class="pagehead"><h1>الإعدادات</h1><div class="grow"></div><span class="small muted">الجهاز: ' + A.esc(st.deviceName || st.deviceId.slice(0, 10)) + '</span></div>' +

      '<div class="grid2">' +
      '<div class="card"><h3>بيانات المحل (تظهر على الفاتورة)</h3>' +
        '<div class="formgrid">' +
          '<div class="field full"><label>اسم المحل</label><input class="inp" data-s="shopName" value="' + A.esc(st.shopName) + '"></div>' +
          '<div class="field full"><label>العنوان</label><input class="inp" data-s="shopAddress" value="' + A.esc(st.shopAddress) + '"></div>' +
          '<div class="field"><label>التليفون</label><input class="inp" data-s="shopPhone" value="' + A.esc(st.shopPhone) + '"></div>' +
          '<div class="field"><label>الرقم الضريبي (اختياري)</label><input class="inp" data-s="taxNo" value="' + A.esc(st.taxNo || '') + '"></div>' +
          '<div class="field full"><label>عبارة أسفل الفاتورة</label><input class="inp" data-s="receiptFooter" value="' + A.esc(st.receiptFooter) + '"></div>' +
          '<div class="field"><label>العملة</label><input class="inp" data-s="cur" value="' + A.esc(st.cur) + '"></div>' +
          '<div class="field"><label>أقصى خصم للكاشير %</label><input class="inp num" data-s="maxDiscountPct" type="number" value="' + st.maxDiscountPct + '"></div>' +
        '</div></div>' +

      '<div class="card"><h3>الطابعة</h3>' +
        '<div class="formgrid">' +
          '<div class="field"><label>طريقة الطباعة</label><select class="inp" data-s="printerMode">' +
            '<option value="browser"' + (st.printerMode === 'browser' ? ' selected' : '') + '>طباعة من المتصفح (أي طابعة مثبتة)</option>' +
            '<option value="escpos"' + (st.printerMode === 'escpos' ? ' selected' : '') + '>ESC/POS مباشر (USB / Serial)</option>' +
          '</select></div>' +
          '<div class="field"><label>عرض الورق</label><select class="inp" data-s="paperWidth">' +
            '<option value="80"' + (st.paperWidth == 80 ? ' selected' : '') + '>80 مم</option>' +
            '<option value="58"' + (st.paperWidth == 58 ? ' selected' : '') + '>58 مم</option></select></div>' +
          '<div class="field"><label><input type="checkbox" data-s="printLogo" ' + (st.printLogo !== false ? 'checked' : '') + '> طبع لوجو بشري</label></div>' +
          '<div class="field"><label><input type="checkbox" data-s="autoPrint" ' + (st.autoPrint !== false ? 'checked' : '') + '> طباعة تلقائية بعد كل بيعة</label></div>' +
        '</div>' +
        '<div class="btnrow" style="margin-top:12px">' +
          '<button class="btn" id="prTest">طباعة تجريبية</button>' +
          '<button class="btn" id="prConnect">توصيل طابعة ESC/POS</button>' +
          '<button class="btn ghost" id="prStatus">حالة الطابعة</button></div>' +
        '<div class="hint" style="margin-top:10px" id="prHint">طباعة المتصفح بتشتغل مع أي طابعة حرارية مثبتة على ويندوز (اختر مقاس 80 مم في نافذة الطباعة، والهوامش صفر).</div>' +
      '</div>' +
      '</div>' +

      '<div class="grid2" style="margin-top:14px">' +
      '<div class="card"><h3>السكانر</h3>' +
        '<div class="formgrid">' +
          '<div class="field"><label><input type="checkbox" data-s="scannerEnter" ' + (st.scannerEnter !== false ? 'checked' : '') + '> السكانر بيبعت Enter في الآخر</label></div>' +
          '<div class="field"><label>أقل طول للباركود</label><input class="inp num" data-s="scannerMinLen" type="number" value="' + st.scannerMinLen + '"></div>' +
          '<div class="field"><label>أقصى فرق بين الضغطات (ملي ثانية)</label><input class="inp num" data-s="scannerMaxGap" type="number" value="' + st.scannerMaxGap + '"></div>' +
        '</div>' +
        '<div class="scanbox" style="margin-top:12px"><span>جرّب السكانر</span><input id="scTest" placeholder="امسح أي حاجة هنا…" autocomplete="off"></div>' +
        '<div class="hint" style="margin-top:10px">السكانر شغال في أي مكان في البرنامج — حتى لو المؤشر في أي خانة تانية. <b id="scLast">آخر كود: —</b></div>' +
      '</div>' +

      '<div class="card"><h3>المستخدمين والصلاحيات</h3>' +
        '<table class="tbl"><thead><tr><th>الاسم</th><th>الدور</th><th>المنافذ</th><th></th></tr></thead><tbody>' +
        A.S.staff.map(function (s) {
          return '<tr><td class="name">' + A.esc(s.name) + '</td><td>' + ({ admin: 'مدير النظام', supervisor: 'مشرف', cashier: 'كاشير' }[s.role] || s.role) + '</td>' +
            '<td class="small">' + A.esc((s.outlets || []).map(function (o) { return A.outlet(o).name; }).join('، ') || 'الكل') + '</td>' +
            '<td><button class="btn sm ghost" data-staff="' + s.id + '">تعديل</button></td></tr>';
        }).join('') + '</tbody></table>' +
        '<div class="btnrow" style="margin-top:10px"><button class="btn" id="stAdd">+ مستخدم</button></div>' +
      '</div>' +
      '</div>' +

      '<div class="grid2" style="margin-top:14px">' +
      '<div class="card"><h3>المنافذ والأجهزة</h3>' +
        '<table class="tbl"><thead><tr><th>المنفذ</th><th>النوع</th><th></th></tr></thead><tbody>' +
        A.S.outlets.map(function (o) {
          return '<tr><td class="name">' + A.esc(o.name) + '</td><td>' + (o.type === 'store' ? 'مخزن مركزي' : 'منفذ بيع') + '</td>' +
            '<td>' + (o.id === st.deviceOutlet ? '<span class="tag ok">الجهاز ده عليه</span>' : (isAdmin ? '<button class="btn sm" data-setout="' + o.id + '">تحويل الجهاز هنا</button>' : '')) + '</td></tr>';
        }).join('') + '</tbody></table>' +
        (isAdmin ? '<div class="btnrow" style="margin-top:10px"><button class="btn" id="outAdd">+ منفذ جديد</button></div>' : '') +
        '<div class="hint" style="margin-top:10px">جهاز المستر بيشوف كل المنافذ. جهاز المنفذ بيشتغل على منفذه بس.</div>' +
      '</div>' +

      '<div class="card"><h3>المزامنة السحابية (Supabase)</h3>' +
        '<div class="formgrid">' +
          '<div class="field full"><label>Supabase URL</label><input class="inp mono" data-s="syncUrl" value="' + A.esc(st.syncUrl || '') + '" placeholder="https://xxxx.supabase.co"></div>' +
          '<div class="field full"><label>المفتاح العام (anon key)</label><input class="inp mono" data-s="syncKey" value="' + A.esc(st.syncKey || '') + '"></div>' +
          '<div class="field"><label>كود المحل</label><input class="inp mono" data-s="syncShop" value="' + A.esc(st.syncShop || 'beshry') + '"></div>' +
          '<div class="field"><label><input type="checkbox" data-s="syncEnabled" ' + (st.syncEnabled ? 'checked' : '') + '> تشغيل المزامنة</label></div>' +
        '</div>' +
        '<div class="btnrow" style="margin-top:10px"><button class="btn primary" id="syNow">مزامنة الآن</button><button class="btn" id="syTest">اختبار الاتصال</button><button class="btn ghost" id="sySql">جداول قاعدة البيانات</button></div>' +
        '<div class="hint" style="margin-top:10px" id="syState">' + (st.syncEnabled ? 'المزامنة مفعّلة' : 'المزامنة مقفولة — التطبيق بيشتغل محلي بالكامل') + '</div>' +
      '</div>' +
      '</div>' +

      '<div class="grid2" style="margin-top:14px">' +
      '<div class="card"><h3>النسخ الاحتياطي</h3>' +
        '<div class="btnrow"><button class="btn primary" id="bkExport">تنزيل نسخة كاملة (JSON)</button>' +
        '<button class="btn" id="bkImport">استرجاع نسخة</button></div>' +
        '<div class="hint" style="margin-top:10px">النسخة فيها كل حاجة: المنتجات، الأرصدة، الفواتير، المصروفات، العملاء. نزّلها كل يوم آخر الشغل.</div>' +
        '<div class="small muted" id="bkInfo" style="margin-top:8px"></div>' +
      '</div>' +
      '<div class="card"><h3>منطقة الخطر</h3>' +
        '<div class="btnrow"><button class="btn danger" id="dangerReset">مسح كل البيانات</button></div>' +
        '<div class="hint bad" style="margin-top:10px">بيمسح كل حاجة على الجهاز ده نهائي. اعمل نسخة احتياطية الأول.</div>' +
      '</div>' +
      '</div>';

    // ربط الإعدادات
    A.els('[data-s]', el).forEach(function (inp) {
      inp.onchange = function () {
        var key = inp.dataset.s;
        var val;
        if (inp.type === 'checkbox') val = inp.checked;
        else if (inp.classList.contains('num')) val = Number(inp.value) || 0;
        else val = inp.value;
        var patch = {}; patch[key] = val;
        A.saveSettings(patch).then(function () {
          if (key === 'printerMode' || key === 'paperWidth') R.settings();
        });
      };
    });
    A.el('#prTest', el).onclick = function () {
      var demo = {
        no: 'TEST-0001', ts: Date.now(), items: [{ name: 'صنف تجريبي', price: 2500, qty: 2, unit: 'قطعة' }, { name: 'صنف تاني', price: 1075, qty: 1, unit: 'قطعة' }],
        subtotal: 6075, discount: 0, total: 6075, pay: 'cash', received: 10000, change: 3925,
        cashierName: A.S.session.name, outletId: A.currentOutlet(), kind: 'sale'
      };
      A.printDoc(A.receiptHTML(demo), demo);
    };
    A.el('#prConnect', el).onclick = function () {
      if (!window.ESCPOS) return;
      ESCPOS.connect().then(function (name) { A.toast('اتوصل: ' + name, 'ok'); R.settings(); })
        .catch(function (e) { A.toast('التوصيل فشل: ' + e.message, 'bad', 4000); });
    };
    A.el('#prStatus', el).onclick = function () {
      A.toast(window.ESCPOS && ESCPOS.status() || 'مش متوصل', 'gold', 3500);
    };
    A.el('#stAdd', el).onclick = function () { R.editStaff(null); };
    el.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.staff) R.editStaff(b.dataset.staff);
      if (b.dataset.setout) {
        A.confirm('تحويل الجهاز', 'الجهاز ده هيشتغل على <b>' + A.esc(A.outlet(b.dataset.setout).name) + '</b>.', 'تحويل').then(function (ok) {
          if (!ok) return;
          A.saveSettings({ deviceOutlet: b.dataset.setout }).then(function () { location.reload(); });
        });
      }
    };
    if (A.el('#outAdd', el)) A.el('#outAdd', el).onclick = function () { R.addOutlet(); };
    A.el('#syNow', el).onclick = function () { A.syncNow().then(function (r) { R.settings(); A.toast(r.ok ? 'تمت المزامنة' : 'المزامنة لم تكتمل', r.ok ? 'ok' : 'bad'); }); };
    A.el('#syTest', el).onclick = function () {
      var url = (A.S.settings.syncUrl || '').replace(/\/$/, '');
      if (!url) { A.toast('اكتب عنوان Supabase الأول', 'bad'); return; }
      fetch(url + '/rest/v1/records?select=id&limit=1', { headers: { apikey: A.S.settings.syncKey, Authorization: 'Bearer ' + A.S.settings.syncKey } })
        .then(function (r) { A.toast(r.ok ? 'الاتصال شغال والجدول موجود' : 'الاتصال رجع ' + r.status, r.ok ? 'ok' : 'bad', 4000); })
        .catch(function (e) { A.toast('فشل: ' + e.message, 'bad', 4000); });
    };
    A.el('#sySql', el).onclick = function () {
      A.modal({
        title: 'SQL — جداول المزامنة', cls: 'wide',
        body: '<div class="hint">شغّل الكود ده مرة واحدة في Supabase → SQL Editor.</div>' +
          '<pre style="background:#0c1e28;color:#d8f0ff;padding:14px;border-radius:10px;overflow:auto;font-size:12px;direction:ltr;text-align:left;max-height:46vh">' + A.esc(R.SYNC_SQL) + '</pre>',
        foot: '<button class="btn primary" id="sqlCopy">نسخ</button><button class="btn ghost" data-close>إغلاق</button>',
        onMount: function (w) {
          w.querySelector('#sqlCopy').onclick = function () { navigator.clipboard.writeText(R.SYNC_SQL).then(function () { A.toast('اتنسخ', 'ok'); }); };
        }
      });
    };
    A.el('#bkExport', el).onclick = function () { R.exportBackup(); };
    A.el('#bkImport', el).onclick = function () { R.importBackup(); };
    A.el('#dangerReset', el).onclick = function () {
      A.askSupervisor('مسح كل البيانات').then(function (ok) {
        if (!ok) return;
        A.confirm('مسح كل البيانات', 'كل الفواتير والأرصدة والإعدادات هتتمسح من الجهاز ده. متأكد؟', 'امسح', true).then(function (y) {
          if (!y) return;
          DB.clearAll().then(function () { location.reload(); });
        });
      });
    };
    DB.usage().then(function (u) {
      var info = A.el('#bkInfo', el);
      if (info && u) info.textContent = 'مساحة مستخدمة: ' + (u.used / 1048576).toFixed(1) + ' ميجا من ' + (u.quota / 1048576).toFixed(0) + ' ميجا';
    });
    A.onScan(function (code) {
      var last = document.getElementById('scLast');
      if (last) last.textContent = 'آخر كود: ' + code;
      return false;
    });
  };

  R.SYNC_SQL = "create table if not exists records (\n  id text primary key,\n  shop_id text not null,\n  entity text not null,\n  rec_id text not null,\n  data jsonb,\n  deleted boolean not null default false,\n  updated_at timestamptz not null default now()\n);\ncreate index if not exists records_shop_updated on records (shop_id, updated_at);\nalter table records enable row level security;\ncreate policy \"shop read\" on records for select using (true);\ncreate policy \"shop write\" on records for insert with check (true);\ncreate policy \"shop update\" on records for update using (true);";

  R.editStaff = function (id) {
    var s = id ? A.S.staff.find(function (x) { return x.id === id; }) : null;
    A.modal({
      title: s ? 'تعديل مستخدم' : 'مستخدم جديد', cls: 'narrow',
      body: '<div class="field"><label>الاسم</label><input class="inp" id="sfName" value="' + A.esc(s ? s.name : '') + '"></div>' +
        '<div class="field" style="margin-top:10px"><label>الدور</label><select class="inp" id="sfRole">' +
          '<option value="cashier"' + (s && s.role === 'cashier' ? ' selected' : '') + '>كاشير</option>' +
          '<option value="supervisor"' + (s && s.role === 'supervisor' ? ' selected' : '') + '>مشرف</option>' +
          '<option value="admin"' + (s && s.role === 'admin' ? ' selected' : '') + '>مدير النظام</option></select></div>' +
        '<div class="field" style="margin-top:10px"><label>كود الدخول (4–8 أرقام)' + (s ? ' — سيبه فاضي لو مش هتغيره' : '') + '</label><input class="inp num" id="sfPin" inputmode="numeric" maxlength="8"></div>' +
        '<div class="field" style="margin-top:10px"><label>المنافذ المسموحة</label><div style="display:flex;gap:10px;flex-wrap:wrap">' +
          A.S.outlets.map(function (o) { return '<label class="small"><input type="checkbox" data-so="' + o.id + '" ' + (!s || !s.outlets || s.outlets.indexOf(o.id) >= 0 ? 'checked' : '') + '> ' + A.esc(o.name) + '</label>'; }).join('') +
        '</div></div>',
      foot: '<button class="btn primary" data-ok>حفظ</button>' + (s && A.S.staff.length > 1 ? '<button class="btn danger" data-del>حذف</button>' : '') + '<button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        w.querySelector('#sfName').focus();
        w.querySelector('[data-ok]').onclick = function () {
          var name = w.querySelector('#sfName').value.trim();
          var pin = w.querySelector('#sfPin').value.trim();
          if (!name) { A.toast('اكتب الاسم', 'bad'); return; }
          if (!s && !pin) { A.toast('لازم كود دخول', 'bad'); return; }
          var outlets = A.els('[data-so]', w).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.so; });
          var rec = s || { id: A.uid('st'), active: true, updatedAt: Date.now() };
          rec.name = name; rec.role = w.querySelector('#sfRole').value; rec.outlets = outlets; rec.updatedAt = Date.now();
          var p = pin ? A.hashPin(pin).then(function (h) { rec.pinHash = h; }) : Promise.resolve();
          p.then(function () { return A.save('staff', rec); }).then(function () { close(); R.settings(); A.toast('تم الحفظ', 'ok'); });
        };
        if (s) w.querySelector('[data-del]').onclick = function () {
          A.del('staff', s.id).then(function () { close(); R.settings(); });
        };
      }
    });
  };

  R.addOutlet = function () {
    A.modal({
      title: 'منفذ جديد', cls: 'narrow',
      body: '<div class="field"><label>اسم المنفذ</label><input class="inp" id="noName" placeholder="مثلاً: محل ثلاثة"></div>' +
        '<div class="field" style="margin-top:10px"><label>كود قصير (بيظهر في رقم الفاتورة)</label><input class="inp mono" id="noCode" placeholder="مثلاً: S3" maxlength="3"></div>',
      foot: '<button class="btn primary" data-ok>إضافة</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        w.querySelector('#noName').focus();
        w.querySelector('[data-ok]').onclick = function () {
          var name = w.querySelector('#noName').value.trim(); if (!name) return;
          var code = (w.querySelector('#noCode').value.trim() || 'S' + (A.S.outlets.length + 1)).toUpperCase();
          A.save('outlets', { id: A.uid('ol'), name: name, code: code, type: 'outlet', active: true, updatedAt: Date.now() })
            .then(function () { close(); R.settings(); A.toast('اتضاف المنفذ', 'ok'); });
        };
      }
    });
  };

  R.exportBackup = function () {
    var dump = { v: 3, exportedAt: Date.now(), settings: A.S.settings, data: {} };
    ['staff', 'outlets', 'products', 'moves', 'sales', 'expenses', 'customers', 'payments', 'suppliers', 'purchases', 'shifts', 'stocktakes', 'transfers'].forEach(function (k) { dump.data[k] = A.S[k]; });
    var blob = new Blob([JSON.stringify(dump)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'beshry-pos-backup-' + A.dayKey(Date.now()) + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    A.toast('تم تنزيل النسخة', 'ok');
  };

  R.importBackup = function () {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'application/json';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var d = JSON.parse(fr.result);
          if (!d.data) throw new Error('ملف غير صالح');
          A.confirm('استرجاع نسخة', 'هيتم استبدال البيانات الحالية بالنسخة (من ' + A.fmtDate(d.exportedAt) + ').', 'استرجاع').then(function (ok) {
            if (!ok) return;
            var keys = Object.keys(d.data);
            Promise.all(keys.map(function (k) { return DB.clear(k).then(function () { return DB.putMany(k, d.data[k] || []); }); }))
              .then(function () { return A.saveSettings(d.settings || {}); })
              .then(function () { location.reload(); });
          });
        } catch (e) { A.toast('الملف مش صالح: ' + e.message, 'bad'); }
      };
      fr.readAsText(f);
    };
    inp.click();
  };

  A.screens = A.screens || {};
  A.screens.purchases = function () { R.purchases(); };
  A.screens.reports = function () { R.reports(); };
  A.screens.settings = function () { R.settings(); };
  window.RPT = R;
})();
