/* ==========================================================
   closing.js — «الجهاز الرئيسي»: كود المنفذ → تقارير لحظية، جرد فوري،
   تقفير شامل، مرجوعات. + «نظرة عامة» على كل المنافذ.
   ========================================================== */
(function () {
  var A = window.App;
  var C = { tabs: 'live', _code: '' };

  /* آخر لحظة وصلت فيها بيانات من المنفذ */
  C.lastSeen = function (outletId) {
    var max = 0;
    function scan(arr) { arr.forEach(function (r) { if (r.outletId === outletId && (r.updatedAt || r.ts || 0) > max) max = r.updatedAt || r.ts; }); }
    scan(A.S.sales); scan(A.S.moves); scan(A.S.shifts); scan(A.S.expenses); scan(A.S.payments);
    return max;
  };
  C.fresh = function (outletId) {
    var t = C.lastSeen(outletId);
    if (!t) return { label: 'مفيش بيانات', cls: 'bad', ms: Infinity };
    var ms = Date.now() - t;
    if (ms < 5 * 60000) return { label: 'لحظي — ' + A.fmtTime(t), cls: 'ok', ms: ms };
    if (ms < 60 * 60000) return { label: 'آخر تحديث ' + A.fmtTime(t), cls: 'warn', ms: ms };
    return { label: 'متأخر — ' + A.fmtDT(t), cls: 'bad', ms: ms };
  };

  C.closing = function () {
    var el = document.getElementById('screen-closing');
    var code = (C._code || '').trim();
    var outlet = A.S.outlets.find(function (o) { return (o.code || '').toUpperCase() === code.toUpperCase(); });

    var head =
      '<div class="pagehead"><h1>الجهاز الرئيسي — كود المنفذ</h1>' +
        '<span class="sub">اكتب كود المنفذ يطلع لك تقاريره وجرده وتقفيره فورًا</span><div class="grow"></div></div>' +
      '<div class="card" style="margin-bottom:14px"><div class="split">' +
        '<input class="inp mono" id="clCode" placeholder="كود المنفذ" value="' + A.esc(code) + '" style="max-width:200px;font-size:20px;text-align:center;letter-spacing:3px;font-weight:800">' +
        '<button class="btn primary lg" id="clGo">افتح المنفذ</button>' +
        '<div style="flex:1"></div>' +
        '<div class="btnrow">' + A.S.outlets.filter(function (o) { return o.type === 'outlet'; }).map(function (o) {
          return '<button class="btn sm" data-pick="' + A.esc(o.code) + '"><b>' + A.esc(o.code) + '</b> · ' + A.esc(o.name) + '</button>';
        }).join('') + '</div></div></div>';

    if (!outlet) {
      el.innerHTML = head + '<div class="card"><div class="empty">اكتب كود المنفذ (مثلاً S1) أو اضغط على المنفذ من فوق.<div class="small" style="margin-top:8px">الجهاز الرئيسي شايف كل المنافذ — البيانات بتوصله لحظيًا من كل منفذ.</div></div></div>';
      bindHead(el);
      return;
    }

    var fresh = C.fresh(outlet.id);
    var today = A.startOfDay(Date.now());
    var t = OPS.dayStats(today, outlet.id);
    var shifts = A.S.shifts.filter(function (s) { return s.outletId === outlet.id && s.status === 'open'; });
    var tabs = [
      { id: 'live', label: 'تقارير لحظية' },
      { id: 'stock', label: 'جرد فوري' },
      { id: 'close', label: 'تقفير شامل' },
      { id: 'ret', label: 'مرجوعات' }
    ];

    el.innerHTML = head +
      '<div class="card" style="margin-bottom:14px"><div class="split">' +
        '<div><div class="small muted">المنفذ</div><div style="font-size:19px;font-weight:800;color:var(--navy)">' + A.esc(outlet.name) + ' <span class="tag navy">' + A.esc(outlet.code) + '</span></div></div>' +
        '<div style="flex:1"></div>' +
        '<span class="tag ' + fresh.cls + '">' + A.esc(fresh.label) + '</span>' +
        '<span class="tag ' + (shifts.length ? 'warn' : 'ok') + '">' + (shifts.length ? shifts.length + ' وردية مفتوحة' : 'مفيش وردية مفتوحة') + '</span>' +
        '<div class="seg">' + tabs.map(function (x) { return '<button data-tab="' + x.id + '" class="' + (C.tabs === x.id ? 'on' : '') + '">' + x.label + '</button>'; }).join('') + '</div>' +
      '</div></div>' +
      '<div id="clBody"></div>';

    bindHead(el);
    el.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { C.tabs = b.dataset.tab; C.closing(); }; });
    var body = A.el('#clBody', el);
    if (C.tabs === 'live') body.innerHTML = liveHTML(outlet, t, shifts, fresh);
    if (C.tabs === 'stock') body.innerHTML = stockHTML(outlet);
    if (C.tabs === 'close') body.innerHTML = closeHTML(outlet, shifts);
    if (C.tabs === 'ret') body.innerHTML = retHTML(outlet, today);
    wire(el, outlet);
  };

  function bindHead(el) {
    var inp = A.el('#clCode', el);
    if (inp) {
      inp.onkeydown = function (e) { if (e.key === 'Enter') { C._code = inp.value.trim(); C.closing(); } };
    }
    var go = A.el('#clGo', el);
    if (go) go.onclick = function () { C._code = A.el('#clCode', el).value.trim(); C.closing(); };
    el.querySelectorAll('[data-pick]').forEach(function (b) { b.onclick = function () { C._code = b.dataset.pick; C.closing(); }; });
  }

  function liveHTML(outlet, t, shifts, fresh) {
    var cur = A.S.settings.cur;
    var sales = A.S.sales.filter(function (s) { return s.outletId === outlet.id && s.ts >= A.startOfDay(Date.now()) && s.kind !== 'return'; });
    var items = {};
    sales.forEach(function (s) { s.items.forEach(function (it) { items[it.pid] = items[it.pid] || { name: it.name, qty: 0, total: 0 }; items[it.pid].qty += it.qty; items[it.pid].total += Math.round(it.price * it.qty); }); });
    var top = Object.keys(items).map(function (k) { return items[k]; }).sort(function (a, b) { return b.total - a.total; }).slice(0, 8);
    var stock = A.stockMap(outlet.id);
    var lowN = A.visibleProducts().filter(function (p) { return (stock[p.id] || 0) <= (p.low || 3); }).length;
    return '<div class="grid4" style="margin-bottom:14px">' +
      '<div class="kpi"><div class="k">مبيعات اليوم</div><div class="v">' + A.money(t.gross) + ' <small>' + cur + '</small></div></div>' +
      '<div class="kpi"><div class="k">عدد الفواتير</div><div class="v">' + t.count + '</div></div>' +
      '<div class="kpi gold"><div class="k">متوسط الفاتورة</div><div class="v">' + A.money(t.count ? Math.round(t.gross / t.count) : 0) + '</div></div>' +
      '<div class="kpi ' + (lowN ? 'bad' : 'ok') + '"><div class="k">أصناف ناقصة</div><div class="v">' + lowN + '</div></div>' +
    '</div>' +
    '<div class="grid2">' +
      '<div class="card"><h3>طرق الدفع</h3>' +
        [['cash', 'كاش'], ['visa', 'فيزا'], ['wallet', 'محفظة'], ['credit', 'آجل']].map(function (x) {
          var v = t[x[0]] || 0, pct = t.gross ? Math.round(v / t.gross * 100) : 0;
          return '<div style="margin-bottom:9px"><div class="split" style="justify-content:space-between;margin-bottom:3px"><span class="small">' + x[1] + '</span><b class="small">' + A.money(v) + ' (' + pct + '%)</b></div><div class="bar"><i style="width:' + pct + '%"></i></div></div>';
        }).join('') +
        '<div class="kv"><span>مرتجعات</span><b style="color:#b3261e">' + A.money(t.returns) + '</b></div>' +
        '<div class="kv"><span>مصروفات</span><b style="color:#b3261e">' + A.money(t.exCash + t.exCard) + '</b></div>' +
        '<div class="kv"><span><b>صافي اليوم</b></span><b>' + A.money(t.net) + '</b></div></div>' +
      '<div class="card"><h3>أكتر الأصناف مبيعًا النهاردة</h3><table class="tbl"><thead><tr><th>الصنف</th><th class="num">كمية</th><th class="num">قيمة</th></tr></thead><tbody>' +
        (top.length ? top.map(function (x) { return '<tr><td>' + A.esc(x.name) + '</td><td class="num">' + A.num(Math.round(x.qty * 100) / 100) + '</td><td class="num">' + A.money(x.total) + '</td></tr>'; }).join('') : '<tr><td colspan="3" class="empty">مفيش مبيعات النهاردة</td></tr>') +
      '</tbody></table></div>' +
    '</div>';
  }

  function stockHTML(outlet) {
    var stock = A.stockMap(outlet.id);
    var q = (C._sq || '').toLowerCase();
    var list = A.visibleProducts().filter(function (p) { return !q || p.name.toLowerCase().indexOf(q) >= 0 || (p.barcode || '').indexOf(q) >= 0; });
    var units = 0, value = 0, low = 0;
    A.visibleProducts().forEach(function (p) { var s = stock[p.id] || 0; units += s; value += Math.max(0, s) * (p.cost || 0); if (s <= (p.low || 3)) low++; });
    return '<div class="grid4" style="margin-bottom:14px">' +
      '<div class="kpi"><div class="k">وحدات في المنفذ</div><div class="v">' + A.num(Math.round(units * 100) / 100) + '</div></div>' +
      '<div class="kpi gold"><div class="k">قيمة المخزون</div><div class="v">' + A.money(value) + '</div></div>' +
      '<div class="kpi ' + (low ? 'bad' : 'ok') + '"><div class="k">تحت حد التنبيه</div><div class="v">' + low + '</div></div>' +
      '<div class="kpi"><div class="k">أصناف في الكتالوج</div><div class="v">' + A.visibleProducts().length + '</div></div>' +
    '</div>' +
    '<div class="card"><div class="split" style="margin-bottom:10px">' +
      '<input class="inp" id="clSq" placeholder="بحث…" value="' + A.esc(C._sq || '') + '" style="max-width:320px">' +
      '<div style="flex:1"></div>' +
      '<button class="btn" id="clStk">جرد المنفذ</button>' +
      '<button class="btn" id="clTrIn">تحويل للمنفذ</button>' +
      '<button class="btn ghost" id="clTrOut">تحويل من المنفذ</button></div>' +
      '<div class="scroll" style="max-height:52vh"><table class="tbl"><thead><tr><th>الصنف</th><th>القسم</th><th class="num">السعر</th><th class="num">الرصيد</th><th class="num">حد التنبيه</th></tr></thead><tbody>' +
      list.slice(0, 400).map(function (p) {
        var s = stock[p.id] || 0;
        var cls = s <= 0 ? 'bad' : (s <= (p.low || 3) ? 'warn' : 'ok');
        return '<tr><td class="name">' + A.esc(p.name) + '<div class="small muted mono">' + A.esc(p.barcode || '') + '</div></td>' +
          '<td class="small">' + A.esc(p.cat) + '</td><td class="num">' + (p.priceOpen ? '—' : A.money(p.price)) + '</td>' +
          '<td class="num"><span class="tag ' + cls + '">' + A.num(s) + '</span></td><td class="num muted">' + A.num(p.low || 0) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function closeHTML(outlet, shifts) {
    if (!shifts.length) {
      return '<div class="card"><div class="empty">مفيش ورديات مفتوحة للمنفذ ده دلوقتي.' +
        '<div class="small" style="margin-top:8px">لو المنفذ شغال على جهاز تاني، لازم تكون المزامنة شغالة عشان بياناته توصل للرئيسي.</div></div></div>';
    }
    return '<div class="card"><h3>ورديات مفتوحة — ' + A.esc(outlet.name) + '</h3>' +
      shifts.map(function (s) {
        var t = OPS.shiftStats(s.id);
        var exp = (s.openingCash || 0) + t.drawer;
        return '<div class="row" style="margin-bottom:8px"><div class="grow"><b>وردية ' + A.fmtTime(s.openedAt) + '</b>' +
          '<div class="s">' + A.esc(s.openedByName || '') + ' · مبيعات ' + A.money(t.gross) + ' · فواتير ' + t.count + ' · درج متوقع ' + A.money(exp) + '</div></div>' +
          '<button class="btn sm" data-cs="' + s.id + '">تقفيل</button></div>';
      }).join('') +
      '<button class="btn gold lg" id="clAll" style="width:100%;margin-top:8px">تقفير شامل للمنفذ (' + shifts.length + ')</button>' +
      '<div class="hint" style="margin-top:10px">التقفير الشامل بيقفل كل ورديات المنفذ ويطبع تقرير مجمّع بالمتوقع والمعدود والفرق.</div></div>';
  }

  function retHTML(outlet, today) {
    var sales = A.S.sales.filter(function (s) { return s.outletId === outlet.id && s.ts >= today && s.kind !== 'return'; }).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 30);
    return '<div class="card"><h3>فواتير النهاردة — ' + A.esc(outlet.name) + '</h3>' +
      '<div class="scroll" style="max-height:56vh"><table class="tbl"><thead><tr><th>الفاتورة</th><th>الوقت</th><th class="num">الإجمالي</th><th>الدفع</th><th></th></tr></thead><tbody>' +
      (sales.length ? sales.map(function (s) {
        var ret = A.S.sales.filter(function (r) { return r.kind === 'return' && r.refSaleId === s.id; }).reduce(function (a, r) { return a + Math.abs(r.total); }, 0);
        return '<tr><td class="name mono">' + A.esc(s.no) + '</td><td class="small">' + A.fmtTime(s.ts) + '</td><td class="num">' + A.money(s.total) + '</td>' +
          '<td class="small">' + ({ cash: 'كاش', visa: 'فيزا', wallet: 'محفظة', credit: 'آجل' }[s.pay] || '') + '</td>' +
          '<td>' + (ret >= s.total ? '<span class="tag bad">مرتجع</span>' : '<button class="btn sm" data-ret="' + s.id + '">مرتجع</button>') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="empty">مفيش فواتير النهاردة</td></tr>') + '</tbody></table></div></div>';
  }

  function wire(el, outlet) {
    el.querySelectorAll('[data-ret]').forEach(function (b) { b.onclick = function () { OPS.openReturn(b.dataset.ret); }; });
    el.querySelectorAll('[data-cs]').forEach(function (b) { b.onclick = function () { C.closeOne(b.dataset.cs); }; });
    var all = A.el('#clAll', el); if (all) all.onclick = function () { C.closeAll(outlet); };
    var sq = A.el('#clSq', el); if (sq) sq.oninput = function () { C._sq = this.value; C.closing(); };
    var stk = A.el('#clStk', el); if (stk) stk.onclick = function () { Inv.stocktake(outlet.id); };
    var trIn = A.el('#clTrIn', el); if (trIn) trIn.onclick = function () { Inv.transfer('main'); };
    var trOut = A.el('#clTrOut', el); if (trOut) trOut.onclick = function () { Inv.transfer(outlet.id); };
  }

  C.closeOne = function (shiftId) {
    var sh = A.S.shifts.find(function (s) { return s.id === shiftId; });
    if (!sh) return;
    var t = OPS.shiftStats(sh.id);
    var expected = (sh.openingCash || 0) + t.drawer;
    A.modal({
      title: 'تقفيل وردية ' + A.fmtTime(sh.openedAt) + ' — ' + A.outlet(sh.outletId).name, cls: 'narrow',
      body: '<div class="kv"><span>المبيعات</span><b>' + A.money(t.gross) + '</b></div>' +
        '<div class="kv"><span>عدد الفواتير</span><b>' + t.count + '</b></div>' +
        '<div class="kv"><span>مرتجعات</span><b>' + A.money(t.returns) + '</b></div>' +
        '<div class="kv"><span>مصروفات</span><b>' + A.money(t.exCash + t.exCard) + '</b></div>' +
        '<div class="kv"><span><b>المتوقع في الدرج</b></span><b>' + A.money(expected) + '</b></div>' +
        '<div class="field" style="margin-top:12px"><label>المعدود فعليًا</label><input class="inp num" id="ccCash" value="' + A.money(expected).replace(/,/g, '') + '" style="font-size:19px;padding:11px"></div>',
      foot: '<button class="btn primary" data-ok>تقفيل</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        var inp = w.querySelector('#ccCash'); inp.focus(); inp.select();
        w.querySelector('[data-ok]').onclick = function () {
          var counted = A.P(inp.value);
          var rec = Object.assign({}, sh, {
            status: 'closed', closedAt: Date.now(), closedBy: A.S.session.staffId, closedByName: A.S.session.name,
            expectedCash: expected, countedCash: counted, variance: counted - expected, totals: t, closedFrom: 'master', updatedAt: Date.now()
          });
          A.save('shifts', rec).then(function () {
            close(); C.closing();
            A.printHTML(OPS.shiftReportHTML(rec, t));
            A.toast('اتقفلت — الفرق ' + A.money(rec.variance), Math.abs(rec.variance) < 1 ? 'ok' : 'bad', 3200);
          });
        };
      }
    });
  };

  C.closeAll = function (outlet) {
    var shifts = A.S.shifts.filter(function (s) { return s.outletId === outlet.id && s.status === 'open'; });
    if (!shifts.length) return;
    var expected = shifts.reduce(function (a, s) { return a + (s.openingCash || 0) + OPS.shiftStats(s.id).drawer; }, 0);
    A.modal({
      title: 'تقفير شامل — ' + outlet.name, cls: 'narrow',
      body: '<div class="kv"><span>عدد الورديات</span><b>' + shifts.length + '</b></div>' +
        '<div class="kv"><span><b>المتوقع في الدرج</b></span><b>' + A.money(expected) + '</b></div>' +
        '<div class="field" style="margin-top:12px"><label>المعدود فعليًا (إجمالي المنفذ)</label><input class="inp num" id="caCash" value="' + A.money(expected).replace(/,/g, '') + '" style="font-size:19px;padding:11px"></div>' +
        '<div class="hint" style="margin-top:10px">لو فيه أكتر من وردية مفتوحة، الفرق بيتحسب على آخر وردية.</div>',
      foot: '<button class="btn gold" data-ok>تقفير شامل</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        var inp = w.querySelector('#caCash'); inp.focus(); inp.select();
        w.querySelector('[data-ok]').onclick = function () {
          var counted = A.P(inp.value), remaining = counted, updates = [];
          shifts.forEach(function (s, i) {
            var t = OPS.shiftStats(s.id);
            var exp = (s.openingCash || 0) + t.drawer;
            var last = i === shifts.length - 1;
            var c = last ? remaining : exp;
            remaining -= c;
            updates.push(Object.assign({}, s, {
              status: 'closed', closedAt: Date.now(), closedBy: A.S.session.staffId, closedByName: A.S.session.name,
              expectedCash: exp, countedCash: c, variance: c - exp, totals: t, closedFrom: 'master', updatedAt: Date.now()
            }));
          });
          Promise.all(updates.map(function (u) { return A.save('shifts', u); })).then(function () {
            close(); C.closing();
            A.printHTML(C.dailyHTML(A.startOfDay(Date.now()), outlet.id));
            A.toast('تم التقفير الشامل', 'ok');
          });
        };
      }
    });
  };

  /* ---------------- نظرة عامة على كل المنافذ ---------------- */
  C.overview = function () {
    var el = document.getElementById('screen-outlets');
    var day = A.startOfDay(Date.now());
    var rows = A.S.outlets.map(function (o) {
      var t = OPS.dayStats(day, o.id);
      var shifts = A.S.shifts.filter(function (s) { return s.outletId === o.id && s.status === 'open'; });
      var stock = A.stockMap(o.id);
      var low = A.visibleProducts().filter(function (p) { return (stock[p.id] || 0) <= (p.low || 3); }).length;
      return { o: o, t: t, shifts: shifts.length, low: low, fresh: C.fresh(o.id) };
    });
    el.innerHTML =
      '<div class="pagehead"><h1>نظرة عامة على المنافذ</h1><span class="sub">كل المنافذ في شاشة واحدة — لحظي</span><div class="grow"></div>' +
        '<button class="btn" id="ovDaily">تقرير يومية</button></div>' +
      '<div class="grid3">' + rows.map(function (r) {
        return '<div class="card"><div class="split" style="margin-bottom:10px">' +
          '<div><div style="font-size:17px;font-weight:800;color:var(--navy)">' + A.esc(r.o.name) + '</div>' +
          '<div class="small muted">كود: ' + A.esc(r.o.code || '—') + '</div></div><div style="flex:1"></div>' +
          '<span class="tag ' + r.fresh.cls + '">' + A.esc(r.fresh.label) + '</span></div>' +
          '<div class="kv"><span>مبيعات اليوم</span><b>' + A.money(r.t.net) + '</b></div>' +
          '<div class="kv"><span>فواتير</span><b>' + r.t.count + '</b></div>' +
          '<div class="kv"><span>مرتجعات</span><b>' + A.money(r.t.returns) + '</b></div>' +
          '<div class="kv"><span>ورديات مفتوحة</span><b>' + r.shifts + '</b></div>' +
          '<div class="kv"><span>أصناف ناقصة</span><b style="color:' + (r.low ? '#b3261e' : '#1c7a4b') + '">' + r.low + '</b></div>' +
          '<button class="btn primary" style="width:100%;margin-top:10px" data-open="' + A.esc(r.o.code) + '">فتح المنفذ</button></div>';
      }).join('') + '</div>' +
      '<div class="hint" style="margin-top:14px">لو منفذ لسه مش متزامن، هيظهر عليه «متأخر» — الأرقام اللي فوق بتتحسب من اللي وصل فعلاً.</div>';
    A.el('#ovDaily', el).onclick = function () { A.nav('daily'); };
    el.querySelectorAll('[data-open]').forEach(function (b) {
      b.onclick = function () { C._code = b.dataset.open; C.tabs = 'live'; A.nav('closing'); };
    });
  };

  /* ---------------- تقرير يومية ---------------- */
  C.daily = function () {
    var el = document.getElementById('screen-daily');
    var day = C._day || A.startOfDay(Date.now());
    var rows = A.S.outlets.map(function (o) {
      var t = OPS.dayStats(day, o.id);
      var pays = A.S.payments.filter(function (p) { return p.outletId === o.id && p.ts >= day && p.ts < day + 86400000 && !p.supplierId; });
      var shifts = A.S.shifts.filter(function (s) { return s.outletId === o.id && s.openedAt >= day && s.openedAt < day + 86400000; });
      return { o: o, t: t, collected: pays.reduce(function (a, p) { return a + p.amount; }, 0), shifts: shifts };
    });
    var sum = rows.reduce(function (a, r) {
      a.gross += r.t.gross; a.ret += r.t.returns; a.cnt += r.t.count; a.ex += r.t.exCash + r.t.exCard;
      a.cash += r.t.cash; a.visa += r.t.visa; a.wallet += r.t.wallet; a.credit += r.t.credit; a.col += r.collected;
      return a;
    }, { gross: 0, ret: 0, cnt: 0, ex: 0, cash: 0, visa: 0, wallet: 0, credit: 0, col: 0 });
    var dstr = (function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })(new Date(day));

    el.innerHTML =
      '<div class="pagehead"><h1>تقرير يومية</h1><span class="sub">' + A.fmtDate(day) + '</span><div class="grow"></div>' +
        '<input type="date" class="inp" id="dlDate" value="' + dstr + '" style="max-width:180px">' +
        '<button class="btn primary" id="dlPrint">طباعة</button></div>' +
      '<div class="grid4" style="margin-bottom:14px">' +
        '<div class="kpi dark"><div class="k">صافي مبيعات اليوم (كل المنافذ)</div><div class="v">' + A.money(sum.gross - sum.ret) + ' <small>' + A.S.settings.cur + '</small></div></div>' +
        '<div class="kpi"><div class="k">عدد الفواتير</div><div class="v">' + sum.cnt + '</div></div>' +
        '<div class="kpi"><div class="k">مرتجعات</div><div class="v">' + A.money(sum.ret) + '</div></div>' +
        '<div class="kpi ' + (sum.gross - sum.ret - sum.ex >= 0 ? 'ok' : 'bad') + '"><div class="k">صافي بعد المصروفات</div><div class="v">' + A.money(sum.gross - sum.ret - sum.ex) + '</div></div>' +
      '</div>' +
      '<div class="card" style="margin-bottom:14px"><h3>المنافذ</h3><div class="scroll"><table class="tbl"><thead><tr>' +
        '<th>المنفذ</th><th class="num">فواتير</th><th class="num">مبيعات</th><th class="num">مرتجعات</th><th class="num">كاش</th><th class="num">فيزا</th><th class="num">محفظة</th><th class="num">آجل</th><th class="num">تحصيل آجل</th><th class="num">مصروفات</th><th class="num">الصافي</th>' +
        '</tr></thead><tbody>' + rows.map(function (r) {
          return '<tr><td class="name">' + A.esc(r.o.name) + '</td><td class="num">' + r.t.count + '</td><td class="num">' + A.money(r.t.gross) + '</td>' +
            '<td class="num">' + A.money(r.t.returns) + '</td><td class="num">' + A.money(r.t.cash) + '</td><td class="num">' + A.money(r.t.visa) + '</td>' +
            '<td class="num">' + A.money(r.t.wallet) + '</td><td class="num">' + A.money(r.t.credit) + '</td><td class="num">' + A.money(r.collected) + '</td>' +
            '<td class="num">' + A.money(r.t.exCash + r.t.exCard) + '</td><td class="num"><b>' + A.money(r.t.net) + '</b></td></tr>';
        }).join('') +
        '<tr style="background:#fbf7ea"><td class="name"><b>الإجمالي</b></td><td class="num"><b>' + sum.cnt + '</b></td><td class="num"><b>' + A.money(sum.gross) + '</b></td>' +
        '<td class="num"><b>' + A.money(sum.ret) + '</b></td><td class="num"><b>' + A.money(sum.cash) + '</b></td><td class="num"><b>' + A.money(sum.visa) + '</b></td>' +
        '<td class="num"><b>' + A.money(sum.wallet) + '</b></td><td class="num"><b>' + A.money(sum.credit) + '</b></td><td class="num"><b>' + A.money(sum.col) + '</b></td>' +
        '<td class="num"><b>' + A.money(sum.ex) + '</b></td><td class="num"><b>' + A.money(sum.gross - sum.ret - sum.ex) + '</b></td></tr>' +
        '</tbody></table></div></div>' +
      '<div class="card"><h3>الورديات</h3><table class="tbl"><thead><tr><th>المنفذ</th><th>بدأت</th><th>اتقفلت</th><th class="num">متوقع</th><th class="num">معدود</th><th class="num">الفرق</th></tr></thead><tbody>' +
      (rows.reduce(function (a, r) { return a.concat(r.shifts); }, []).length ? rows.reduce(function (a, r) {
        return a.concat(r.shifts.map(function (s) {
          return '<tr><td>' + A.esc(r.o.name) + '</td><td class="small">' + A.fmtTime(s.openedAt) + '</td>' +
            '<td class="small">' + (s.closedAt ? A.fmtTime(s.closedAt) : '<span class="tag ok">مفتوحة</span>') + '</td>' +
            '<td class="num">' + (s.status === 'closed' ? A.money(s.expectedCash) : '—') + '</td>' +
            '<td class="num">' + (s.status === 'closed' ? A.money(s.countedCash) : '—') + '</td>' +
            '<td class="num" style="color:' + (s.status === 'closed' && Math.abs(s.variance) >= 1 ? '#b3261e' : '#1c7a4b') + '">' + (s.status === 'closed' ? A.money(s.variance) : '—') + '</td></tr>';
        }));
      }, []).join('') : '<tr><td colspan="6" class="empty">مفيش ورديات اليوم ده</td></tr>') +
      '</tbody></table></div>';

    A.el('#dlDate', el).onchange = function () { C._day = new Date(this.value + 'T00:00:00').getTime(); C.daily(); };
    A.el('#dlPrint', el).onclick = function () { A.printHTML(C.dailyHTML(day, null)); };
  };

  C.dailyHTML = function (day, outletId) {
    var rows = A.S.outlets.filter(function (o) { return !outletId || o.id === outletId; });
    var line = function (k, v) { return '<div class="rline"><span>' + k + '</span><span>' + v + '</span></div>'; };
    var html = '<div class="receipt" dir="rtl"><div class="rh"><b>' + A.esc(A.S.settings.shopName) + '</b><span>تقرير يومية — ' + A.fmtDate(day) + '</span>' +
      '<span>' + (outletId ? A.esc(A.outlet(outletId).name) : 'كل المنافذ') + '</span></div><div class="rsep"></div>';
    var total = 0, cnt = 0, ret = 0, ex = 0;
    rows.forEach(function (o) {
      var t = OPS.dayStats(day, o.id);
      total += t.gross; cnt += t.count; ret += t.returns; ex += t.exCash + t.exCard;
      html += '<div style="margin-bottom:4px"><b>' + A.esc(o.name) + '</b></div>' +
        line('مبيعات', A.money(t.gross)) + line('فواتير', String(t.count)) +
        (t.returns ? line('مرتجعات', A.money(t.returns)) : '') +
        line('كاش/فيزا/محفظة', A.money(t.cash) + ' / ' + A.money(t.visa) + ' / ' + A.money(t.wallet)) +
        line('آجل', A.money(t.credit)) + line('مصروفات', A.money(t.exCash + t.exCard)) + '<div class="rsep"></div>';
    });
    html += '<div class="rtot"><span>إجمالي المبيعات</span><span>' + A.money(total) + '</span></div>' +
      line('عدد الفواتير', String(cnt)) + line('مرتجعات', A.money(ret)) + line('مصروفات', A.money(ex)) +
      '<div class="rtot"><span>الصافي</span><span>' + A.money(total - ret - ex) + ' ' + A.esc(A.S.settings.cur) + '</span></div>' +
      '<div class="rf">توقيع المشرف: ____________</div></div>';
    return html;
  };

  A.screens = A.screens || {};
  A.screens.closing = function () { C.closing(); };
  A.screens.daily = function () { C.daily(); };
  A.screens.outlets = function () { C.overview(); };
  window.CLOSE = C;
})();
