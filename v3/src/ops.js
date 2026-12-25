/* ==========================================================
   ops.js — الوردية والتقفيل، المرتجعات، المصروفات، العملاء والآجل
   ========================================================== */
(function () {
  var A = window.App;
  var OPS = {};

  /* ---------------- حسابات الوردية ---------------- */
  OPS.shiftStats = function (shiftId) {
    var sales = A.S.sales.filter(function (s) { return s.shiftId === shiftId; });
    var exps = A.S.expenses.filter(function (e) { return e.shiftId === shiftId; });
    var pays = A.S.payments.filter(function (p) { return p.shiftId === shiftId; });
    var t = {
      count: 0, gross: 0, discount: 0, returns: 0, net: 0,
      cash: 0, visa: 0, wallet: 0, credit: 0, refundCash: 0, refundCard: 0, refundCredit: 0,
      exCash: 0, exCard: 0, colCash: 0, colCard: 0, items: 0
    };
    sales.forEach(function (s) {
      if (s.kind === 'return') {
        t.returns += Math.abs(s.total);
        var rm = s.refundMethod || 'cash';
        if (rm === 'cash') t.refundCash += Math.abs(s.total);
        else if (rm === 'credit') t.refundCredit += Math.abs(s.total);
        else t.refundCard += Math.abs(s.total);
        return;
      }
      t.count++; t.gross += s.total; t.discount += (s.discount || 0);
      t.items += s.items.reduce(function (a, i) { return a + i.qty; }, 0);
      if (s.pay === 'cash') t.cash += s.total;
      else if (s.pay === 'visa') t.visa += s.total;
      else if (s.pay === 'wallet') t.wallet += s.total;
      else if (s.pay === 'credit') t.credit += s.total;
    });
    exps.forEach(function (e) {
      if (e.pay === 'cash') t.exCash += e.amount; else t.exCard += e.amount;
    });
    pays.forEach(function (p) {
      if (p.pay === 'cash') t.colCash += p.amount; else t.colCard += p.amount;
    });
    t.netSales = t.gross - t.returns;
    t.cashIn = t.cash + t.colCash;
    t.cashOut = t.exCash + t.refundCash;
    t.drawer = t.cashIn - t.cashOut;
    t.net = t.netSales - (t.exCash + t.exCard);
    return t;
  };
  OPS.dayStats = function (dayStart, outletId) {
    var from = dayStart, to = dayStart + 86400000;
    var sales = A.S.sales.filter(function (s) { return s.ts >= from && s.ts < to && (!outletId || s.outletId === outletId); });
    var exps = A.S.expenses.filter(function (e) { return e.ts >= from && e.ts < to && (!outletId || e.outletId === outletId); });
    var t = { count: 0, gross: 0, returns: 0, netSales: 0, cash: 0, visa: 0, wallet: 0, credit: 0, exCash: 0, exCard: 0, net: 0, refundCash: 0, discount: 0 };
    sales.forEach(function (s) {
      if (s.kind === 'return') { t.returns += Math.abs(s.total); if ((s.refundMethod || 'cash') === 'cash') t.refundCash += Math.abs(s.total); return; }
      t.count++; t.gross += s.total; t.discount += s.discount || 0;
      if (s.pay === 'cash') t.cash += s.total; else if (s.pay === 'visa') t.visa += s.total;
      else if (s.pay === 'wallet') t.wallet += s.total; else t.credit += s.total;
    });
    exps.forEach(function (e) { if (e.pay === 'cash') t.exCash += e.amount; else t.exCard += e.amount; });
    t.netSales = t.gross - t.returns;
    t.net = t.netSales - (t.exCash + t.exCard);
    return t;
  };

  /* ---------------- شاشة الوردية ---------------- */
  OPS.shift = function () {
    var el = document.getElementById('screen-shift');
    var oid = A.currentOutlet();
    var sh = window.POS.currentShift();
    var t = sh ? OPS.shiftStats(sh.id) : null;
    var today = OPS.dayStats(A.startOfDay(Date.now()), oid);
    var closed = A.S.shifts.filter(function (s) { return s.outletId === oid && s.status === 'closed'; }).sort(function (a, b) { return b.closedAt - a.closedAt; }).slice(0, 12);
    var cur = A.S.settings.cur;

    el.innerHTML =
      '<div class="pagehead"><h1>الوردية والتقفيل — ' + A.esc(A.outlet(oid).name) + '</h1><div class="grow"></div>' +
        '<button class="btn" id="shDayPrint">طباعة تقفيل اليوم</button>' +
        (sh ? '<button class="btn primary" id="shClose">تقفيل الوردية</button>' : '<button class="btn primary" id="shOpen">فتح وردية</button>') + '</div>' +

      (sh ? '<div class="grid4" style="margin-bottom:14px">' +
        '<div class="kpi"><div class="k">إجمالي المبيعات</div><div class="v">' + A.money(t.gross) + ' <small>' + cur + '</small></div></div>' +
        '<div class="kpi"><div class="k">عدد الفواتير</div><div class="v">' + t.count + '</div></div>' +
        '<div class="kpi gold"><div class="k">النقدية المتوقعة في الدرج</div><div class="v">' + A.money(t.drawer) + ' <small>' + cur + '</small></div></div>' +
        '<div class="kpi ' + (t.net >= 0 ? 'ok' : 'bad') + '"><div class="k">صافي الوردية</div><div class="v">' + A.money(t.net) + ' <small>' + cur + '</small></div></div>' +
      '</div>' +
      '<div class="grid2">' +
        '<div class="card"><h3>الوردية الحالية</h3>' +
          '<div class="kv"><span>بدأت</span><b>' + A.fmtDT(sh.openedAt) + '</b></div>' +
          '<div class="kv"><span>الكاشير</span><b>' + A.esc(sh.openedByName || '') + '</b></div>' +
          '<div class="kv"><span>النقدية الافتتاحية</span><b>' + A.money(sh.openingCash || 0) + '</b></div>' +
          '<div class="kv"><span>مبيعات كاش</span><b>' + A.money(t.cash) + '</b></div>' +
          '<div class="kv"><span>فيزا</span><b>' + A.money(t.visa) + '</b></div>' +
          '<div class="kv"><span>محفظة</span><b>' + A.money(t.wallet) + '</b></div>' +
          '<div class="kv"><span>آجل</span><b>' + A.money(t.credit) + '</b></div>' +
          '<div class="kv"><span>تحصيل آجل (كاش)</span><b>' + A.money(t.colCash) + '</b></div>' +
          '<div class="kv"><span>مرتجعات كاش</span><b style="color:#b3261e">' + A.money(t.refundCash) + '</b></div>' +
          '<div class="kv"><span>مصروفات كاش (من الدرج)</span><b style="color:#b3261e">' + A.money(t.exCash) + '</b></div>' +
          '<div class="kv"><span>مصروفات كارت/محفظة</span><b style="color:#b3261e">' + A.money(t.exCard) + '</b></div>' +
          '<div class="kv" style="font-size:16px;padding-top:10px"><span><b>المتوقع في الدرج</b></span><b>' + A.money((sh.openingCash || 0) + t.drawer) + '</b></div>' +
          '<div class="hint" style="margin-top:10px">الدرج = النقدية الافتتاحية + مبيعات كاش + تحصيل آجل كاش − مرتجعات كاش − مصروفات كاش. الفيزا والمحفظة والآجل مش بتدخل الدرج.</div>' +
        '</div>' +
        '<div class="card"><h3>اليوم كله (كل الورديات)</h3>' +
          '<div class="kv"><span>مبيعات اليوم</span><b>' + A.money(today.netSales) + '</b></div>' +
          '<div class="kv"><span>عدد الفواتير</span><b>' + today.count + '</b></div>' +
          '<div class="kv"><span>مرتجعات</span><b style="color:#b3261e">' + A.money(today.returns) + '</b></div>' +
          '<div class="kv"><span>خصومات</span><b>' + A.money(today.discount) + '</b></div>' +
          '<div class="kv"><span>مصروفات</span><b style="color:#b3261e">' + A.money(today.exCash + today.exCard) + '</b></div>' +
          '<div class="kv" style="font-size:16px;padding-top:10px"><span><b>صافي اليوم</b></span><b>' + A.money(today.net) + '</b></div>' +
          '<h3 style="margin-top:16px">ورديات مقفولة</h3>' +
          (closed.length ? closed.map(function (s) {
            return '<div class="row" style="margin-bottom:6px"><div class="grow"><b>' + A.fmtDT(s.closedAt) + '</b><div class="s">' + A.esc(s.closedByName || '') +
              ' — متوقع ' + A.money(s.expectedCash) + ' / عدّ ' + A.money(s.countedCash) + '</div></div>' +
              '<span class="tag ' + (Math.abs(s.variance) < 1 ? 'ok' : 'warn') + '">' + (s.variance > 0 ? '+' : '') + A.money(s.variance) + '</span></div>';
          }).join('') : '<div class="empty">مفيش ورديات مقفولة</div>') +
        '</div>' +
      '</div>'
      : '<div class="card"><div class="empty">مفيش وردية مفتوحة على الجهاز ده.<br><button class="btn primary" id="shOpen2" style="margin-top:12px">فتح وردية جديدة</button></div>' +
        '<div class="kv"><span>مبيعات اليوم</span><b>' + A.money(today.netSales) + '</b></div>' +
        '<div class="kv"><span>عدد الفواتير</span><b>' + today.count + '</b></div></div>');

    var openFn = function () { OPS.openShiftModal(); };
    if (A.el('#shOpen', el)) A.el('#shOpen', el).onclick = openFn;
    if (A.el('#shOpen2', el)) A.el('#shOpen2', el).onclick = openFn;
    if (A.el('#shClose', el)) A.el('#shClose', el).onclick = function () { OPS.closeShift(sh); };
    A.el('#shDayPrint', el).onclick = function () { OPS.printDay(); };
  };

  OPS.openShiftModal = function () {
    A.modal({
      title: 'فتح وردية', cls: 'narrow',
      body: '<div class="field"><label>النقدية الافتتاحية في الدرج (ج.م)</label><input class="inp num" id="opCash" inputmode="decimal" value="0"></div>' +
        '<div class="hint" style="margin-top:10px">اكتب الفكة اللي بدأت بيها الوردية. لو مش عارف سيبها صفر.</div>',
      foot: '<button class="btn primary" data-ok>فتح</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        var inp = w.querySelector('#opCash'); inp.focus(); inp.select();
        w.querySelector('[data-ok]').onclick = function () {
          window.POS.openShift(A.P(inp.value)).then(function () { close(); OPS.shift(); A.toast('اتفتحت الوردية', 'ok'); });
        };
      }
    });
  };

  OPS.closeShift = function (sh) {
    var t = OPS.shiftStats(sh.id);
    var expected = (sh.openingCash || 0) + t.drawer;
    A.modal({
      title: 'تقفيل الوردية', cls: 'narrow',
      body: '<div class="kv"><span>إجمالي المبيعات</span><b>' + A.money(t.gross) + '</b></div>' +
        '<div class="kv"><span>عدد الفواتير</span><b>' + t.count + '</b></div>' +
        '<div class="kv"><span>مرتجعات</span><b>' + A.money(t.returns) + '</b></div>' +
        '<div class="kv"><span>مصروفات</span><b>' + A.money(t.exCash + t.exCard) + '</b></div>' +
        '<div class="kv"><span><b>المتوقع في الدرج</b></span><b>' + A.money(expected) + '</b></div>' +
        '<div class="field" style="margin-top:14px"><label>النقدية الفعلية المعدودة (ج.م)</label><input class="inp num" id="clCash" inputmode="decimal" style="font-size:20px;padding:12px" value="' + A.money(expected).replace(/,/g, '') + '"></div>' +
        '<div class="crow total" style="margin-top:8px"><span>الفرق</span><b id="clVar">0.00</b></div>' +
        '<div class="field" style="margin-top:10px"><label>ملاحظة</label><input class="inp" id="clNote" placeholder="اختياري"></div>',
      foot: '<button class="btn primary" data-ok>تقفيل وطباعة</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        var inp = w.querySelector('#clCash'), varEl = w.querySelector('#clVar');
        function calc() { var v = A.P(inp.value) - expected; varEl.textContent = (v > 0 ? '+' : '') + A.money(v); varEl.style.color = Math.abs(v) < 1 ? '#1c7a4b' : '#b3261e'; }
        inp.oninput = calc; calc(); inp.focus(); inp.select();
        w.querySelector('[data-ok]').onclick = function () {
          var counted = A.P(inp.value);
          var rec = Object.assign({}, sh, {
            status: 'closed', closedAt: Date.now(), closedBy: A.S.session.staffId, closedByName: A.S.session.name,
            expectedCash: expected, countedCash: counted, variance: counted - expected, note: w.querySelector('#clNote').value.trim(),
            totals: t, updatedAt: Date.now()
          });
          A.save('shifts', rec).then(function () {
            close(); OPS.shift(); window.POS.paintShiftChip();
            A.printHTML(OPS.shiftReportHTML(rec, t));
            A.toast('اتقفلت الوردية — الفرق ' + A.money(rec.variance), Math.abs(rec.variance) < 1 ? 'ok' : 'bad', 3500);
          });
        };
      }
    });
  };

  OPS.shiftReportHTML = function (sh, t) {
    var cur = A.S.settings.cur;
    var line = function (k, v) { return '<div class="rline"><span>' + k + '</span><span>' + v + '</span></div>'; };
    return '<div class="receipt" dir="rtl"><div class="rh"><b>' + A.esc(A.S.settings.shopName) + '</b><span>تقفيل وردية — ' + A.esc(A.outlet(sh.outletId).name) + '</span>' +
      '<span>' + A.fmtDT(sh.closedAt) + '</span><span>الكاشير: ' + A.esc(sh.closedByName || '') + '</span></div><div class="rsep"></div>' +
      line('إجمالي المبيعات', A.money(t.gross)) +
      line('عدد الفواتير', String(t.count)) +
      line('مرتجعات', A.money(t.returns)) +
      '<div class="rsep"></div>' +
      line('كاش', A.money(t.cash)) + line('فيزا', A.money(t.visa)) + line('محفظة', A.money(t.wallet)) + line('آجل', A.money(t.credit)) +
      '<div class="rsep"></div>' +
      line('نقدية افتتاحية', A.money(sh.openingCash || 0)) +
      line('تحصيل آجل كاش', A.money(t.colCash)) +
      line('مرتجعات كاش', A.money(t.refundCash)) +
      line('مصروفات كاش', A.money(t.exCash)) +
      line('مصروفات كارت', A.money(t.exCard)) +
      '<div class="rsep"></div>' +
      '<div class="rtot"><span>المتوقع</span><span>' + A.money(sh.expectedCash) + '</span></div>' +
      '<div class="rtot"><span>المعدود</span><span>' + A.money(sh.countedCash) + '</span></div>' +
      '<div class="rtot"><span>الفرق</span><span>' + (sh.variance > 0 ? '+' : '') + A.money(sh.variance) + ' ' + cur + '</span></div>' +
      '<div class="rsep"></div><div class="rf">توقيع الكاشير: ____________<br>توقيع المشرف: ____________</div></div>';
  };

  OPS.printDay = function () {
    var oid = A.currentOutlet();
    var day = A.startOfDay(Date.now());
    var t = OPS.dayStats(day, oid);
    var shifts = A.S.shifts.filter(function (s) { return s.outletId === oid && s.openedAt >= day; });
    var cur = A.S.settings.cur;
    var line = function (k, v) { return '<div class="rline"><span>' + k + '</span><span>' + v + '</span></div>'; };
    var html = '<div class="receipt" dir="rtl"><div class="rh"><b>' + A.esc(A.S.settings.shopName) + '</b><span>تقفيل يوم — ' + A.fmtDate(day) + '</span>' +
      '<span>' + A.esc(A.outlet(oid).name) + '</span></div><div class="rsep"></div>' +
      line('مبيعات', A.money(t.gross)) + line('مرتجعات', A.money(t.returns)) + line('صافي المبيعات', A.money(t.netSales)) +
      line('عدد الفواتير', String(t.count)) + line('خصومات', A.money(t.discount)) +
      '<div class="rsep"></div>' + line('كاش', A.money(t.cash)) + line('فيزا', A.money(t.visa)) + line('محفظة', A.money(t.wallet)) + line('آجل', A.money(t.credit)) +
      '<div class="rsep"></div>' + line('مصروفات', A.money(t.exCash + t.exCard)) +
      '<div class="rtot"><span>صافي اليوم</span><span>' + A.money(t.net) + ' ' + cur + '</span></div>' +
      '<div class="rsep"></div>' + line('عدد الورديات', String(shifts.length)) +
      '<div class="rf">توقيع المشرف: ____________</div></div>';
    A.printHTML(html);
  };

  /* ---------------- المرتجعات ---------------- */
  OPS.returns = function () {
    var el = document.getElementById('screen-returns');
    var oid = A.currentOutlet();
    var recent = A.S.sales.filter(function (s) { return s.outletId === oid && s.kind !== 'return'; }).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 25);
    el.innerHTML =
      '<div class="pagehead"><h1>المرتجعات</h1><span class="sub">مرتجع كامل أو جزئي — بيرجّع المخزون ويخصم من الدرج حسب طريقة الاسترداد</span></div>' +
      '<div class="card" style="margin-bottom:14px"><h3>ابحث عن الفاتورة</h3>' +
        '<div class="split"><input class="inp" id="retQ" placeholder="رقم الفاتورة أو باركود الصنف…" style="max-width:360px">' +
        '<button class="btn primary" id="retFind">بحث</button></div></div>' +
      '<div class="card"><h3>آخر الفواتير</h3><table class="tbl"><thead><tr><th>الفاتورة</th><th>التاريخ</th><th class="num">الإجمالي</th><th>الدفع</th><th></th></tr></thead><tbody>' +
        recent.map(function (s) {
          var ret = A.S.sales.filter(function (r) { return r.kind === 'return' && r.refSaleId === s.id; });
          var retTotal = ret.reduce(function (a, r) { return a + Math.abs(r.total); }, 0);
          return '<tr><td class="name mono">' + A.esc(s.no) + '</td><td>' + A.fmtDT(s.ts) + '</td><td class="num">' + A.money(s.total) + '</td>' +
            '<td class="small">' + ({ cash: 'كاش', visa: 'فيزا', wallet: 'محفظة', credit: 'آجل' }[s.pay] || s.pay) + '</td>' +
            '<td>' + (retTotal >= s.total ? '<span class="tag bad">مرتجع بالكامل</span>' : '<button class="btn sm" data-ret="' + s.id + '">مرتجع</button>') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    A.el('#retFind', el).onclick = function () {
      var q = A.el('#retQ', el).value.trim();
      var s = A.S.sales.find(function (x) { return x.no === q && x.kind !== 'return'; });
      if (s) OPS.openReturn(s.id);
      else {
        var p = A.byBarcode(q);
        if (p) {
          var found = A.S.sales.filter(function (x) { return x.kind !== 'return' && x.items.some(function (i) { return i.pid === p.id; }); }).sort(function (a, b) { return b.ts - a.ts; })[0];
          if (found) OPS.openReturn(found.id);
          else A.toast('مفيش فاتورة فيها الصنف ده', 'bad');
        } else A.toast('مفيش فاتورة بالرقم ده', 'bad');
      }
    };
    el.onclick = function (e) {
      var b = e.target.closest('[data-ret]'); if (!b) return;
      OPS.openReturn(b.dataset.ret);
    };
  };

  OPS.openReturn = function (saleId) {
    var sale = A.S.sales.find(function (s) { return s.id === saleId; });
    if (!sale) return;
    var prev = A.S.sales.filter(function (r) { return r.kind === 'return' && r.refSaleId === saleId; });
    var already = {};
    prev.forEach(function (r) { r.items.forEach(function (i) { already[i.pid] = (already[i.pid] || 0) + i.qty; }); });
    var qty = {};
    A.modal({
      title: 'مرتجع — فاتورة ' + sale.no, cls: 'wide',
      body: '<div class="hint">الفاتورة ' + A.fmtDT(sale.ts) + ' — ' + A.money(sale.total) + ' ' + A.S.settings.cur + (prev.length ? ' — فيه مرتجع سابق بقيمة ' + A.money(prev.reduce(function (a, r) { return a + Math.abs(r.total); }, 0)) : '') + '</div>' +
        '<div class="scroll" style="max-height:46vh;margin-top:12px"><table class="tbl"><thead><tr><th>الصنف</th><th class="num">السعر</th><th class="num">اتباع</th><th class="num">اترجّع</th><th class="num">يرجع دلوقتي</th></tr></thead><tbody>' +
        sale.items.map(function (it, i) {
          var max = Math.round((it.qty - (already[it.pid] || 0)) * 1000) / 1000;
          return '<tr><td class="name">' + A.esc(it.name) + '</td><td class="num">' + A.money(it.price) + '</td><td class="num">' + A.num(it.qty) + '</td>' +
            '<td class="num muted">' + A.num(already[it.pid] || 0) + '</td>' +
            '<td class="num"><input class="inp num" data-rq="' + i + '" value="0" max="' + max + '" inputmode="decimal" style="width:90px;padding:5px"' + (max <= 0 ? ' disabled' : '') + '></td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="grid2" style="margin-top:12px">' +
          '<div class="field"><label>طريقة الاسترداد</label><select class="inp" id="retMethod">' +
            '<option value="cash">كاش من الدرج</option><option value="card">إرجاع على الكارت/المحفظة</option>' +
            (sale.pay === 'credit' ? '<option value="credit">خصم من حساب العميل (آجل)</option>' : '') + '</select></div>' +
          '<div class="field"><label>إجمالي المرتجع</label><div class="inp num" id="retTotal" style="background:#f4f6f6">0.00</div></div>' +
        '</div>',
      foot: '<button class="btn primary" data-ok>تنفيذ المرتجع</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        function total() {
          var sum = 0;
          sale.items.forEach(function (it, i) {
            var inp = w.querySelector('[data-rq="' + i + '"]');
            var q = Math.min(Number(inp.value) || 0, Number(inp.max) || 0);
            sum += Math.round(it.price * q);
          });
          w.querySelector('#retTotal').textContent = A.money(sum);
          return sum;
        }
        A.els('[data-rq]', w).forEach(function (i) { i.oninput = total; });
        if (sale.pay === 'credit') w.querySelector('#retMethod').value = 'credit';
        w.querySelector('[data-ok]').onclick = function () {
          var items = [], sum = 0;
          sale.items.forEach(function (it, i) {
            var inp = w.querySelector('[data-rq="' + i + '"]');
            var q = Math.min(Number(inp.value) || 0, Number(inp.max) || 0);
            if (q > 0) { items.push({ pid: it.pid, name: it.name, price: it.price, qty: q, unit: it.unit, cost: it.cost || 0 }); sum += Math.round(it.price * q); }
          });
          if (!items.length) { A.toast('حدد كمية ترجع', 'bad'); return; }
          var method = w.querySelector('#retMethod').value;
          var seq = (A.S.settings.counters && A.S.settings.counters[A.currentOutlet()]) || 1000;
          seq += 1;
          var counters = Object.assign({}, A.S.settings.counters || {}); counters[A.currentOutlet()] = seq;
          A.saveSettings({ counters: counters });
          var ret = {
            id: A.uid('sa'), kind: 'return', no: (A.outlet(A.currentOutlet()).code || 'M') + '-R' + seq, seq: seq,
            ts: Date.now(), outletId: A.currentOutlet(), deviceId: A.S.settings.deviceId,
            shiftId: (window.POS.currentShift() || {}).id || '',
            items: items, subtotal: sum, discount: 0, total: -sum,
            pay: sale.pay, refundMethod: method, received: 0, change: 0,
            refSaleId: sale.id, refNo: sale.no, customerId: sale.customerId || '',
            cashierId: A.S.session.staffId, cashierName: A.S.session.name, updatedAt: Date.now()
          };
          var moves = items.map(function (it) {
            return { id: A.uid('mv'), outletId: A.currentOutlet(), pid: it.pid, qty: Math.round(it.qty * 1000) / 1000, kind: 'return', refId: ret.id, note: ret.no, ts: ret.ts, by: A.S.session.staffId, updatedAt: Date.now() };
          });
          Promise.all([A.save('sales', ret), A.saveMany('moves', moves)]).then(function () {
            close(); A.toast('تم المرتجع — ' + A.money(sum), 'ok');
            OPS.returns();
            A.modal({
              title: 'مرتجع ' + ret.no, cls: 'narrow',
              body: '<div style="display:grid;place-items:center;background:#f4f6f6;border-radius:12px;padding:10px">' + A.receiptHTML(ret) + '</div>',
              foot: '<button class="btn primary" data-print>طباعة</button><button class="btn ghost" data-close>إغلاق</button>',
              onMount: function (w2) { w2.querySelector('[data-print]').onclick = function () { A.printDoc(A.receiptHTML(ret), ret); }; }
            });
          });
        };
      }
    });
  };

  /* ---------------- المصروفات ---------------- */
  OPS.expenses = function () {
    var el = document.getElementById('screen-expenses');
    var oid = A.currentOutlet();
    var today = A.startOfDay(Date.now());
    var list = A.S.expenses.filter(function (e) { return e.ts >= today && (!oid || e.outletId === oid); }).sort(function (a, b) { return b.ts - a.ts; });
    var total = list.reduce(function (a, e) { return a + e.amount; }, 0);
    el.innerHTML =
      '<div class="pagehead"><h1>المصروفات</h1><div class="grow"></div><button class="btn primary" id="exAdd">+ مصروف</button></div>' +
      '<div class="grid3" style="margin-bottom:14px">' +
        '<div class="kpi"><div class="k">مصروفات اليوم</div><div class="v">' + A.money(total) + ' <small>' + A.S.settings.cur + '</small></div></div>' +
        '<div class="kpi"><div class="k">كاش (من الدرج)</div><div class="v">' + A.money(list.filter(function (e) { return e.pay === 'cash'; }).reduce(function (a, e) { return a + e.amount; }, 0)) + '</div></div>' +
        '<div class="kpi"><div class="k">عدد الحركات</div><div class="v">' + list.length + '</div></div>' +
      '</div>' +
      '<div class="card"><table class="tbl"><thead><tr><th>الوقت</th><th>البند</th><th>البيان</th><th>الدفع</th><th class="num">المبلغ</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(function (e) {
        return '<tr><td class="small">' + A.fmtTime(e.ts) + '</td><td class="name">' + A.esc(e.cat) + '</td><td class="small">' + A.esc(e.note || '') + '</td>' +
          '<td class="small">' + (e.pay === 'cash' ? 'كاش' : 'كارت/محفظة') + '</td><td class="num">' + A.money(e.amount) + '</td>' +
          '<td><button class="btn sm ghost" data-del="' + e.id + '">حذف</button></td></tr>';
      }).join('') : '<tr><td colspan="6" class="empty">مفيش مصروفات النهاردة</td></tr>') + '</tbody></table></div>';
    A.el('#exAdd', el).onclick = function () { OPS.addExpense(); };
    el.onclick = function (e) {
      var b = e.target.closest('[data-del]'); if (!b) return;
      A.askSupervisor('حذف مصروف').then(function (ok) {
        if (!ok) return;
        A.del('expenses', b.dataset.del).then(function () { OPS.expenses(); });
      });
    };
  };

  OPS.addExpense = function () {
    var cats = ['بضاعة', 'فواتير', 'مرتبات', 'إيجار', 'نقل', 'صيانة', 'نظافة', 'أخرى'];
    A.modal({
      title: 'مصروف جديد', cls: 'narrow',
      body: '<div class="field"><label>المبلغ (ج.م)</label><input class="inp num" id="exAmt" inputmode="decimal" style="font-size:20px;padding:12px"></div>' +
        '<div class="field" style="margin-top:10px"><label>البند</label><select class="inp" id="exCat">' + cats.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select></div>' +
        '<div class="field" style="margin-top:10px"><label>البيان</label><input class="inp" id="exNote" placeholder="مثلاً: بضاعة من المخزن"></div>' +
        '<div class="field" style="margin-top:10px"><label>طريقة الدفع</label><select class="inp" id="exPay"><option value="cash">كاش من الدرج</option><option value="card">كارت/محفظة/تحويل</option></select></div>',
      foot: '<button class="btn primary" data-ok>حفظ</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        var inp = w.querySelector('#exAmt'); inp.focus();
        w.querySelector('[data-ok]').onclick = function () {
          var amt = A.P(inp.value);
          if (amt <= 0) { A.toast('اكتب مبلغ', 'bad'); return; }
          var sh = window.POS.currentShift();
          var e = {
            id: A.uid('ex'), ts: Date.now(), outletId: A.currentOutlet(), amount: amt,
            cat: w.querySelector('#exCat').value, note: w.querySelector('#exNote').value.trim(),
            pay: w.querySelector('#exPay').value, shiftId: sh ? sh.id : '',
            by: A.S.session.staffId, byName: A.S.session.name, updatedAt: Date.now()
          };
          A.save('expenses', e).then(function () { close(); OPS.expenses(); A.toast('تم تسجيل المصروف', 'ok'); });
        };
      }
    });
  };

  /* ---------------- العملاء والآجل ---------------- */
  OPS.customerBalance = function (cid) {
    var bal = 0;
    A.S.sales.forEach(function (s) {
      if (s.customerId !== cid) return;
      if (s.kind === 'return') { if ((s.refundMethod || 'cash') === 'credit') bal -= Math.abs(s.total); return; }
      if (s.pay === 'credit') bal += s.total;
    });
    A.S.payments.forEach(function (p) { if (p.customerId === cid) bal -= p.amount; });
    return bal;
  };
  OPS.customers = function () {
    var el = document.getElementById('screen-customers');
    var q = (OPS._custQ || '').trim().toLowerCase();
    var list = A.S.customers.filter(function (c) { return !q || c.name.toLowerCase().indexOf(q) >= 0 || (c.phone || '').indexOf(q) >= 0; })
      .map(function (c) { return Object.assign({}, c, { bal: OPS.customerBalance(c.id) }); })
      .sort(function (a, b) { return b.bal - a.bal; });
    var total = list.reduce(function (a, c) { return a + Math.max(0, c.bal); }, 0);
    el.innerHTML =
      '<div class="pagehead"><h1>العملاء والآجل</h1><div class="grow"></div>' +
        '<button class="btn" id="cuPay">تحصيل دفعة</button><button class="btn primary" id="cuNew">+ عميل</button></div>' +
      '<div class="grid3" style="margin-bottom:14px">' +
        '<div class="kpi"><div class="k">إجمالي المديونية</div><div class="v">' + A.money(total) + ' <small>' + A.S.settings.cur + '</small></div></div>' +
        '<div class="kpi"><div class="k">عدد العملاء</div><div class="v">' + A.S.customers.length + '</div></div>' +
        '<div class="kpi"><div class="k">عليهم فلوس</div><div class="v">' + list.filter(function (c) { return c.bal > 0; }).length + '</div></div>' +
      '</div>' +
      '<div class="card"><div class="split" style="margin-bottom:10px"><input class="inp" id="cuQ" placeholder="بحث بالاسم أو الموبايل…" value="' + A.esc(OPS._custQ || '') + '" style="max-width:340px"></div>' +
      '<table class="tbl"><thead><tr><th>العميل</th><th>الموبايل</th><th class="num">الرصيد</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(function (c) {
        return '<tr><td class="name">' + A.esc(c.name) + '</td><td class="mono small">' + A.esc(c.phone || '') + '</td>' +
          '<td class="num" style="font-weight:700;color:' + (c.bal > 0 ? '#b3261e' : '#1c7a4b') + '">' + A.money(c.bal) + '</td>' +
          '<td style="white-space:nowrap"><button class="btn sm" data-stmt="' + c.id + '">كشف حساب</button>' +
          '<button class="btn sm ghost" data-pay="' + c.id + '">تحصيل</button></td></tr>';
      }).join('') : '<tr><td colspan="4" class="empty">مفيش عملاء</td></tr>') + '</tbody></table></div>';
    A.el('#cuQ', el).oninput = function () { OPS._custQ = this.value; OPS.customers(); };
    A.el('#cuNew', el).onclick = function () { window.POS.quickCustomer(function () { OPS.customers(); }); };
    A.el('#cuPay', el).onclick = function () { OPS.payModal(''); };
    el.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.stmt) OPS.statement(b.dataset.stmt);
      if (b.dataset.pay) OPS.payModal(b.dataset.pay);
    };
  };

  OPS.payModal = function (cid) {
    var opts = A.S.customers.map(function (c) { return '<option value="' + c.id + '"' + (c.id === cid ? ' selected' : '') + '>' + A.esc(c.name) + ' — ' + A.money(OPS.customerBalance(c.id)) + '</option>'; }).join('');
    A.modal({
      title: 'تحصيل من عميل', cls: 'narrow',
      body: '<div class="field"><label>العميل</label><select class="inp" id="cpCust">' + opts + '</select></div>' +
        '<div class="field" style="margin-top:10px"><label>المبلغ (ج.م)</label><input class="inp num" id="cpAmt" inputmode="decimal"></div>' +
        '<div class="field" style="margin-top:10px"><label>الطريقة</label><select class="inp" id="cpPay"><option value="cash">كاش (يدخل الدرج)</option><option value="card">كارت/محفظة</option></select></div>',
      foot: '<button class="btn primary" data-ok>تسجيل التحصيل</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        w.querySelector('#cpAmt').focus();
        w.querySelector('[data-ok]').onclick = function () {
          var amt = A.P(w.querySelector('#cpAmt').value);
          var id = w.querySelector('#cpCust').value;
          if (!id || amt <= 0) { A.toast('اختار عميل ومبلغ', 'bad'); return; }
          var sh = window.POS.currentShift();
          var p = { id: A.uid('pa'), ts: Date.now(), customerId: id, amount: amt, pay: w.querySelector('#cpPay').value, outletId: A.currentOutlet(), shiftId: sh ? sh.id : '', by: A.S.session.staffId, updatedAt: Date.now() };
          A.save('payments', p).then(function () { close(); OPS.customers(); A.toast('تم التحصيل', 'ok'); });
        };
      }
    });
  };

  OPS.statement = function (cid) {
    var c = A.S.customers.find(function (x) { return x.id === cid; });
    var rows = [];
    A.S.sales.forEach(function (s) {
      if (s.customerId !== cid) return;
      if (s.kind === 'return') { if ((s.refundMethod || 'cash') === 'credit') rows.push({ ts: s.ts, t: 'مرتجع ' + s.no, d: Math.abs(s.total) }); return; }
      if (s.pay === 'credit') rows.push({ ts: s.ts, t: 'فاتورة ' + s.no, d: s.total });
    });
    A.S.payments.forEach(function (p) { if (p.customerId === cid) rows.push({ ts: p.ts, t: 'تحصيل', d: -p.amount }); });
    rows.sort(function (a, b) { return a.ts - b.ts; });
    var bal = 0;
    A.modal({
      title: 'كشف حساب — ' + c.name, cls: 'wide',
      body: '<table class="tbl"><thead><tr><th>التاريخ</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th><th class="num">الرصيد</th></tr></thead><tbody>' +
        rows.map(function (r) {
          bal += r.d;
          return '<tr><td class="small">' + A.fmtDT(r.ts) + '</td><td>' + A.esc(r.t) + '</td>' +
            '<td class="num">' + (r.d > 0 ? A.money(r.d) : '') + '</td><td class="num">' + (r.d < 0 ? A.money(-r.d) : '') + '</td>' +
            '<td class="num" style="font-weight:700">' + A.money(bal) + '</td></tr>';
        }).join('') + '</tbody></table>',
      foot: '<button class="btn primary" data-print>طباعة</button><button class="btn ghost" data-close>إغلاق</button>',
      onMount: function (w) {
        w.querySelector('[data-print]').onclick = function () {
          var html = '<div class="receipt" dir="rtl"><div class="rh"><b>' + A.esc(A.S.settings.shopName) + '</b><span>كشف حساب — ' + A.esc(c.name) + '</span><span>' + A.fmtDate(Date.now()) + '</span></div><div class="rsep"></div>' +
            rows.map(function (r) { return '<div class="rline"><span>' + A.fmtDate(r.ts) + ' ' + A.esc(r.t) + '</span><span>' + A.money(r.d) + '</span></div>'; }).join('') +
            '<div class="rsep"></div><div class="rtot"><span>الرصيد</span><span>' + A.money(OPS.customerBalance(cid)) + '</span></div></div>';
          A.printHTML(html);
        };
      }
    });
  };

  A.screens = A.screens || {};
  A.screens.shift = function () { OPS.shift(); };
  A.screens.returns = function () { OPS.returns(); };
  A.screens.expenses = function () { OPS.expenses(); };
  A.screens.customers = function () { OPS.customers(); };
  window.OPS = OPS;
})();
