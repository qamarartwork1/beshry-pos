/* ==========================================================
   pos.js — شاشة الكاشير: السلة، الدفع، الفاتورة، الطباعة
   ========================================================== */
window.POS = (function () {
  var A = window.App;
  var cart = { lines: [], discount: 0, discountType: 'amount', customerId: '' };
  var filter = { cat: '', q: '' };
  var P = {};

  /* ---------------- الوردية ---------------- */
  P.openShift = function (openingCash) {
    var outletId = A.currentOutlet();
    var sh = {
      id: A.uid('sh'), outletId: outletId, deviceId: A.S.settings.deviceId,
      openedAt: Date.now(), openedBy: A.S.session.staffId, openedByName: A.S.session.name,
      openingCash: openingCash || 0, status: 'open', closedAt: null
    };
    return A.save('shifts', sh).then(function () { P.paintShiftChip(); return sh; });
  };
  P.currentShift = function () {
    var outletId = A.currentOutlet(), dev = A.S.settings.deviceId;
    var open = A.S.shifts.filter(function (s) { return s.status === 'open' && s.outletId === outletId && s.deviceId === dev; });
    return open.length ? open[open.length - 1] : null;
  };
  P.ensureShift = function () {
    var s = P.currentShift();
    if (s) return Promise.resolve(s);
    return P.openShift(0).then(function (sh) {
      A.toast('اتفتحت وردية جديدة — تقدر تحدد النقدية الافتتاحية من شاشة الوردية', 'gold', 3600);
      return sh;
    });
  };
  P.paintShiftChip = function () {
    var el = document.getElementById('chipShift'), t = document.getElementById('chipShiftTxt');
    if (!el) return;
    var s = P.currentShift();
    el.classList.remove('ok', 'warn');
    if (s) { t.textContent = 'وردية مفتوحة ' + A.fmtTime(s.openedAt); el.classList.add('ok'); }
    else { t.textContent = 'لا توجد وردية'; el.classList.add('warn'); }
  };

  /* ---------------- الشاشة ---------------- */
  P.render = function () {
    var el = document.getElementById('screen-pos');
    var cats = A.categories();
    el.innerHTML =
      '<div class="pos-left">' +
        '<div class="pos-search">' +
          '<div class="searchbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
          '<input id="posSearch" placeholder="ابحث بالاسم أو امسح الباركود… (F2)" autocomplete="off"></div>' +
          '<button class="btn" id="posCam" title="مسح بالكاميرا">📷</button>' +
        '</div>' +
        '<div class="cats" id="posCats"></div>' +
        '<div class="pgrid" id="posGrid"></div>' +
      '</div>' +
      '<aside class="pos-cart">' +
        '<div class="carthead"><b>الفاتورة</b><span class="cnt" id="cartCnt">0</span>' +
          '<div style="flex:1"></div><button class="btn sm ghost" id="cartClear">تفريغ</button></div>' +
        '<div class="cartitems" id="cartItems"></div>' +
        '<div class="cartfoot">' +
          '<div class="discrow"><span class="small muted">خصم</span>' +
            '<input id="discVal" class="num" inputmode="decimal" value="0">' +
            '<select id="discType"><option value="amount">ج.م</option><option value="pct">%</option></select>' +
            '<span style="flex:1"></span><span class="small muted" id="discNote"></span></div>' +
          '<div class="crow"><span>الإجمالي قبل الخصم</span><b id="cartSub">0.00</b></div>' +
          '<div class="crow" id="cartDiscRow" style="display:none"><span>الخصم</span><b class="neg" id="cartDisc">0.00</b></div>' +
          '<div class="crow total"><span>المطلوب</span><b id="cartTotal">0.00</b></div>' +
          '<div class="cartbtns">' +
            '<button class="btn" id="btnReturnQuick">مرتجع</button>' +
            '<button class="btn" id="btnLastInv">آخر فاتورة</button>' +
            '<button class="btn gold pay lg" id="btnPay">الدفع (F4)</button>' +
          '</div>' +
        '</div>' +
      '</aside>';

    // أقسام
    var catsEl = A.el('#posCats', el);
    catsEl.innerHTML = '<button data-cat="" class="' + (filter.cat ? '' : 'on') + '">الكل <b>' + A.visibleProducts().length + '</b></button>' +
      cats.map(function (c) { return '<button data-cat="' + A.esc(c.name) + '" class="' + (filter.cat === c.name ? 'on' : '') + '">' + A.esc(c.name) + ' <b>' + c.n + '</b></button>'; }).join('');
    catsEl.onclick = function (e) {
      var b = e.target.closest('button[data-cat]'); if (!b) return;
      filter.cat = b.dataset.cat; P.render(); P.focusSearch();
    };

    var search = A.el('#posSearch', el);
    search.value = filter.q;
    search.oninput = function () { filter.q = this.value; P.paintGrid(); };
    search.onkeydown = function (e) {
      if (e.key === 'Enter') {
        var v = this.value.trim(); if (!v) return;
        var p = A.byBarcode(v) || A.visibleProducts().find(function (x) { return x.name.indexOf(v) >= 0; });
        if (p) { P.add(p); this.value = ''; filter.q = ''; P.paintGrid(); }
        else A.toast('مفيش صنف بالاسم أو الباركود ده', 'bad');
      }
    };
    A.el('#posCam', el).onclick = function () { P.cameraScan(); };
    A.el('#cartClear', el).onclick = function () { if (!cart.lines.length) return; P.clearCart(); };
    A.el('#btnPay', el).onclick = function () { P.payModal(); };
    A.el('#btnReturnQuick', el).onclick = function () { A.nav('returns'); };
    A.el('#btnLastInv', el).onclick = function () { P.lastInvoice(); };
    A.el('#discVal', el).oninput = P.readDiscount;
    A.el('#discType', el).onchange = P.readDiscount;

    P.paintGrid();
    P.paintCart();
    P.paintShiftChip();
    setTimeout(function () { P.focusSearch(); }, 60);
  };

  P.focusSearch = function () {
    var s = document.getElementById('posSearch');
    if (s && document.getElementById('screen-pos').classList.contains('on')) { s.focus(); s.select(); }
  };

  P.paintGrid = function () {
    var grid = document.getElementById('posGrid'); if (!grid) return;
    var q = filter.q.trim().toLowerCase();
    var list = A.visibleProducts().filter(function (p) {
      if (filter.cat && p.cat !== filter.cat) return false;
      if (!q) return true;
      return p.name.toLowerCase().indexOf(q) >= 0 || (p.barcode || '').indexOf(q) >= 0 || (p.sub || '').toLowerCase().indexOf(q) >= 0;
    }).slice(0, 400);
    var stock = A.stockMap(A.currentOutlet());
    var tracked = Object.create(null);
    A.S.moves.forEach(function (mv) { if (mv.outletId === A.currentOutlet()) tracked[mv.pid] = 1; });
    grid.innerHTML = list.map(function (p) {
      var st = stock[p.id] || 0;
      var badge = '';
      if (!tracked[p.id]) badge = '';
      else if (st <= 0) badge = '<span class="stk">نفد</span>';
      else if (st <= (p.low || 3)) badge = '<span class="stk low">' + A.num(st) + '</span>';
      return '<button class="pcard" data-pid="' + p.id + '">' + badge +
        '<div class="thumb" style="' + A.spriteStyle(p.imgIdx) + '"></div>' +
        '<div class="nm">' + A.esc(p.name) + '</div>' +
        '<div class="pr">' + (p.priceOpen || !p.price ? '<span class="ask">سعر عند البيع</span>' : '<b>' + A.money(p.price) + '</b><span>' + A.esc(p.unit || '') + '</span>') + '</div>' +
        '</button>';
    }).join('') || '<div class="empty">مفيش نتائج</div>';
    grid.onclick = function (e) {
      var b = e.target.closest('[data-pid]'); if (!b) return;
      var p = A.product(b.dataset.pid); if (p) P.add(p);
    };
  };

  /* ---------------- السلة ---------------- */
  P.add = function (p, qty, priceOverride) {
    qty = qty == null ? 1 : qty;
    if (p.priceOpen || !p.price) {
      if (priceOverride == null) { P.askPrice(p); return; }
    }
    var price = priceOverride != null ? priceOverride : p.price;
    var line = cart.lines.find(function (l) { return l.pid === p.id && l.price === price; });
    if (line) line.qty = Math.round((line.qty + qty) * 1000) / 1000;
    else cart.lines.push({ pid: p.id, name: p.name, price: price, qty: qty, unit: p.unit || '', cost: p.cost || 0, open: !!(p.priceOpen || !p.price) });
    var st = A.stockOf(A.currentOutlet(), p.id);
    if (st <= 0 && !A.S.settings.allowNegStock) A.toast('تنبيه: ' + p.name + ' رصيده ' + A.num(st), 'gold');
    P.paintCart();
  };

  P.askPrice = function (p) {
    A.modal({
      title: 'سعر البيع — ' + p.name, cls: 'narrow',
      body: '<div class="field"><label>السعر (ج.م)</label><input class="inp num" id="openPrice" inputmode="decimal" placeholder="0.00" autofocus></div>' +
        '<div class="hint" style="margin-top:10px">الصنف ده متسجل «السعر عند الطلب». اكتب سعر البيع هنا.</div>',
      foot: '<button class="btn primary" data-ok>إضافة للسلة</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        var inp = w.querySelector('#openPrice');
        setTimeout(function () { inp.focus(); }, 40);
        function ok() { var v = A.P(inp.value); if (v > 0) { close(); P.add(p, 1, v); } else inp.focus(); }
        w.querySelector('[data-ok]').onclick = ok;
        inp.onkeydown = function (e) { if (e.key === 'Enter') ok(); };
      }
    });
  };

  P.changeQty = function (idx, delta) {
    var l = cart.lines[idx]; if (!l) return;
    var q = Math.round((l.qty + delta) * 1000) / 1000;
    if (q <= 0) cart.lines.splice(idx, 1); else l.qty = q;
    P.paintCart();
  };
  P.setQty = function (idx, q) {
    var l = cart.lines[idx]; if (!l) return;
    q = Math.round((Number(q) || 0) * 1000) / 1000;
    if (q <= 0) cart.lines.splice(idx, 1); else l.qty = q;
    P.paintCart();
  };
  P.clearCart = function () { cart = { lines: [], discount: 0, discountType: 'amount', customerId: '' }; P.paintCart(); };

  P.readDiscount = function () {
    var v = document.getElementById('discVal'), t = document.getElementById('discType');
    cart.discountType = t.value;
    var raw = Number(String(v.value).replace(/[^\d.]/g, '')) || 0;
    cart.discount = cart.discountType === 'pct' ? Math.min(100, raw) : A.P(raw);
    P.paintCart(true);
  };

  P.totals = function () {
    var sub = 0;
    cart.lines.forEach(function (l) { sub += Math.round(l.price * l.qty); });
    var disc = 0;
    if (cart.discountType === 'pct') disc = Math.round(sub * (cart.discount || 0) / 100);
    else disc = Math.min(sub, Math.round(cart.discount || 0));
    return { sub: sub, disc: disc, total: Math.max(0, sub - disc) };
  };

  P.paintCart = function (keepDiscountFocus) {
    var box = document.getElementById('cartItems'); if (!box) return;
    var t = P.totals();
    box.innerHTML = cart.lines.map(function (l, i) {
      return '<div class="ci">' +
        '<div><div class="nm">' + A.esc(l.name) + (l.open ? ' <span class="tag warn">سعر مفتوح</span>' : '') + '</div>' +
        '<div class="meta">' + A.money(l.price) + ' × ' + A.num(l.qty) + ' ' + A.esc(l.unit) + '</div>' +
        '<div class="qty"><button data-dec="' + i + '">−</button>' +
        '<input data-qty="' + i + '" value="' + A.num(l.qty) + '" inputmode="decimal">' +
        '<button data-inc="' + i + '">+</button>' +
        '<button data-del="' + i + '" class="del" title="حذف">✕</button></div></div>' +
        '<div class="tot">' + A.money(Math.round(l.price * l.qty)) + '</div>' +
        '</div>';
    }).join('') || '<div class="empty">السلة فاضية<br><span class="small">امسح باركود أو اضغط على صنف</span></div>';

    box.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.inc != null) P.changeQty(+b.dataset.inc, 1);
      else if (b.dataset.dec != null) P.changeQty(+b.dataset.dec, -1);
      else if (b.dataset.del != null) { cart.lines.splice(+b.dataset.del, 1); P.paintCart(); }
    };
    A.els('[data-qty]', box).forEach(function (inp) {
      inp.onchange = function () { P.setQty(+inp.dataset.qty, inp.value); };
    });

    var cnt = cart.lines.reduce(function (a, l) { return a + l.qty; }, 0);
    document.getElementById('cartCnt').textContent = A.num(cnt);
    document.getElementById('cartSub').textContent = A.money(t.sub);
    document.getElementById('cartTotal').textContent = A.money(t.total);
    var dr = document.getElementById('cartDiscRow');
    dr.style.display = t.disc ? 'flex' : 'none';
    document.getElementById('cartDisc').textContent = A.money(t.disc);
    var pctLimit = A.S.settings.maxDiscountPct;
    var note = document.getElementById('discNote');
    if (cart.discountType === 'pct' && cart.discount > pctLimit) note.textContent = 'أعلى من المسموح (' + pctLimit + '%) — يحتاج مشرف';
    else note.textContent = '';
    if (!keepDiscountFocus) {
      var dv = document.getElementById('discVal');
      if (dv && document.activeElement !== dv) {
        dv.value = cart.discountType === 'pct' ? (cart.discount || 0) : (cart.discount ? A.money(cart.discount) : '0');
      }
    }
  };

  /* ---------------- الدفع ---------------- */
  P.payModal = function () {
    if (!cart.lines.length) { A.toast('السلة فاضية', 'bad'); return; }
    var t = P.totals();
    var methods = [
      { id: 'cash', label: 'كاش', icon: '💵' }, { id: 'visa', label: 'فيزا', icon: '💳' },
      { id: 'wallet', label: 'محفظة', icon: '📱' }, { id: 'credit', label: 'آجل', icon: '📝' }
    ];
    var quick = [50, 100, 200, 500];
    var m = A.modal({
      title: 'الدفع — ' + A.money(t.total) + ' ' + A.S.settings.cur, cls: 'narrow',
      body: '<div class="seg" id="paySeg" style="width:100%;display:flex">' +
          methods.map(function (x) { return '<button data-m="' + x.id + '" class="' + (x.id === 'cash' ? 'on' : '') + '" style="flex:1">' + x.icon + ' ' + x.label + '</button>'; }).join('') + '</div>' +
        '<div id="cashArea" style="margin-top:14px">' +
          '<div class="field"><label>المبلغ المستلم</label><input class="inp num" id="payRecv" inputmode="decimal" style="font-size:22px;padding:12px" value="' + A.money(t.total) + '"></div>' +
          '<div class="btnrow" style="margin-top:8px">' + quick.map(function (q) { return '<button class="btn sm" data-q="' + q + '">' + q + '</button>'; }).join('') +
          '<button class="btn sm" data-q="exact">المبلغ بالظبط</button></div>' +
          '<div class="crow total" style="margin-top:10px"><span>الباقي</span><b id="payChange">0.00</b></div>' +
        '</div>' +
        '<div id="creditArea" style="display:none;margin-top:14px">' +
          '<div class="field"><label>العميل</label><select class="inp" id="payCustomer"><option value="">— اختر عميل —</option></select></div>' +
          '<button class="btn sm" id="newCustBtn" style="margin-top:8px">+ عميل جديد</button>' +
        '</div>' +
        '<div class="hint" style="margin-top:12px" id="payHint">الفاتورة هتتطبع بعد الحفظ.</div>',
      foot: '<button class="btn gold lg" data-ok style="flex:1">تأكيد البيع</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        var method = 'cash';
        var recv = w.querySelector('#payRecv');
        var changeEl = w.querySelector('#payChange');
        var custSel = w.querySelector('#payCustomer');
        A.S.customers.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); }).forEach(function (c) {
          var o = document.createElement('option'); o.value = c.id; o.textContent = c.name + (c.phone ? ' — ' + c.phone : ''); custSel.appendChild(o);
        });
        function paintChange() {
          var r = A.P(recv.value);
          var ch = r - t.total;
          changeEl.textContent = A.money(Math.max(0, ch));
          changeEl.style.color = ch < 0 ? '#b3261e' : '#0d1f29';
          w.querySelector('[data-ok]').disabled = (method === 'cash' && ch < 0) || (method === 'credit' && !custSel.value);
        }
        recv.oninput = paintChange;
        w.querySelector('#paySeg').onclick = function (e) {
          var b = e.target.closest('button[data-m]'); if (!b) return;
          method = b.dataset.m;
          A.els('#paySeg button', w).forEach(function (x) { x.classList.toggle('on', x === b); });
          w.querySelector('#cashArea').style.display = (method === 'cash' || method === 'visa' || method === 'wallet') ? 'block' : 'none';
          w.querySelector('#creditArea').style.display = method === 'credit' ? 'block' : 'none';
          w.querySelector('#payHint').textContent = method === 'credit' ? 'الفاتورة هتتسجل على حساب العميل (آجل).' : 'الفاتورة هتتطبع بعد الحفظ.';
          paintChange();
        };
        custSel.onchange = paintChange;
        w.querySelector('#newCustBtn').onclick = function () {
          P.quickCustomer(function (c) { var o = document.createElement('option'); o.value = c.id; o.textContent = c.name; custSel.appendChild(o); custSel.value = c.id; paintChange(); });
        };
        w.querySelectorAll('[data-q]').forEach(function (b) {
          b.onclick = function () { recv.value = b.dataset.q === 'exact' ? A.money(t.total) : b.dataset.q; paintChange(); };
        });
        recv.focus(); recv.select(); paintChange();
        w.querySelector('[data-ok]').onclick = function () {
          var received = A.P(recv.value);
          if (method === 'cash' && received < t.total) { A.toast('المبلغ المستلم أقل من المطلوب', 'bad'); return; }
          if (method === 'credit' && !custSel.value) { A.toast('اختر عميل للآجل', 'bad'); return; }
          if (t.disc && cart.discountType === 'pct' && cart.discount > A.S.settings.maxDiscountPct) {
            A.askSupervisor('الخصم ' + cart.discount + '% أعلى من المسموح').then(function (ok) { if (ok) { close(); P.finish(method, received, custSel.value); } });
            return;
          }
          close();
          P.finish(method, received, custSel.value);
        };
      }
    });
  };

  P.quickCustomer = function (cb) {
    A.modal({
      title: 'عميل جديد', cls: 'narrow',
      body: '<div class="formgrid"><div class="field full"><label>الاسم</label><input class="inp" id="qcName"></div>' +
        '<div class="field full"><label>الموبايل</label><input class="inp" id="qcPhone" inputmode="tel"></div></div>',
      foot: '<button class="btn primary" data-ok>حفظ</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        w.querySelector('#qcName').focus();
        w.querySelector('[data-ok]').onclick = function () {
          var name = w.querySelector('#qcName').value.trim();
          if (!name) { A.toast('اكتب الاسم', 'bad'); return; }
          var c = { id: A.uid('cu'), name: name, phone: w.querySelector('#qcPhone').value.trim(), note: '', updatedAt: Date.now() };
          A.save('customers', c).then(function () { close(); A.toast('تم إضافة العميل', 'ok'); cb && cb(c); });
        };
      }
    });
  };

  P.finish = function (method, received, customerId) {
    var t = P.totals();
    P.ensureShift().then(function (shift) {
      var outletId = A.currentOutlet();
      var seq = (A.S.settings.counters && A.S.settings.counters[outletId]) || 1000;
      seq += 1;
      var counters = Object.assign({}, A.S.settings.counters || {}); counters[outletId] = seq;
      A.saveSettings({ counters: counters });
      var code = (A.outlet(outletId).code || 'M');
      var sale = {
        id: A.uid('sa'), kind: 'sale', no: code + '-' + seq, seq: seq,
        ts: Date.now(), outletId: outletId, deviceId: A.S.settings.deviceId, shiftId: shift.id,
        items: cart.lines.map(function (l) { return { pid: l.pid, name: l.name, price: l.price, qty: l.qty, unit: l.unit, cost: l.cost || 0, open: l.open }; }),
        subtotal: t.sub, discount: t.disc, discountType: cart.discountType, discountValue: cart.discount,
        total: t.total, pay: method, received: method === 'cash' ? received : t.total,
        change: method === 'cash' ? Math.max(0, received - t.total) : 0,
        customerId: customerId || '', cashierId: A.S.session.staffId, cashierName: A.S.session.name,
        updatedAt: Date.now(), origin: A.S.settings.deviceId
      };
      var moves = cart.lines.map(function (l) {
        return {
          id: A.uid('mv'), outletId: outletId, pid: l.pid, qty: -Math.round(l.qty * 1000) / 1000,
          kind: 'sale', refId: sale.id, note: sale.no, ts: sale.ts, by: A.S.session.staffId, updatedAt: Date.now(), origin: A.S.settings.deviceId
        };
      });
      return Promise.all([A.save('sales', sale), A.saveMany('moves', moves)]).then(function () {
        P.clearCart();
        P.paintGrid();
        P.afterSale(sale);
      });
    });
  };

  P.afterSale = function (sale) {
    A.lastSale = sale;
    var printed = A.S.settings.autoPrint !== false;
    A.modal({
      title: 'تم البيع — فاتورة ' + sale.no, cls: 'narrow',
      body: '<div style="display:grid;place-items:center;background:#f4f6f6;border-radius:12px;padding:10px">' + A.receiptHTML(sale) + '</div>' +
        '<div class="crow total" style="margin-top:10px"><span>الإجمالي</span><b>' + A.money(sale.total) + ' ' + A.S.settings.cur + '</b></div>' +
        (sale.pay === 'cash' ? '<div class="crow"><span>الباقي</span><b>' + A.money(sale.change) + '</b></div>' : ''),
      foot: '<button class="btn primary" data-print>طباعة</button><button class="btn gold" data-next>بيع جديد</button>',
      onMount: function (w, close) {
        w.querySelector('[data-print]').onclick = function () { A.printDoc(A.receiptHTML(sale), sale); };
        w.querySelector('[data-next]').onclick = function () { close(); P.focusSearch(); };
      },
      onClose: function () { P.focusSearch(); }
    });
    if (printed) setTimeout(function () { A.printDoc(A.receiptHTML(sale), sale); }, 250);
  };

  P.lastInvoice = function () {
    var list = A.S.sales.filter(function (s) { return s.outletId === A.currentOutlet(); }).sort(function (a, b) { return b.ts - a.ts; });
    if (!list.length) { A.toast('مفيش فواتير بعد', 'bad'); return; }
    var s = list[0];
    A.modal({
      title: 'آخر فاتورة — ' + s.no,
      body: '<div style="display:grid;place-items:center;background:#f4f6f6;border-radius:12px;padding:10px">' + A.receiptHTML(s) + '</div>',
      foot: '<button class="btn primary" data-print>طباعة تاني</button><button class="btn" data-ret>مرتجع من الفاتورة</button><button class="btn ghost" data-close>إغلاق</button>',
      onMount: function (w, close) {
        w.querySelector('[data-print]').onclick = function () { A.printDoc(A.receiptHTML(s), s); };
        w.querySelector('[data-ret]').onclick = function () { close(); A.nav('returns'); window.OPS.openReturn(s.id); };
      }
    });
  };

  /* ---------------- الفاتورة ---------------- */
  A.receiptHTML = function (sale, opts) {
    opts = opts || {};
    var st = A.S.settings;
    var outlet = A.outlet(sale.outletId);
    var rows = sale.items.map(function (it) {
      return '<tr><td>' + A.esc(it.name) + '</td><td class="c">' + A.num(it.qty) + '</td>' +
        '<td class="l">' + A.money(it.price) + '</td><td class="l">' + A.money(Math.round(it.price * it.qty)) + '</td></tr>';
    }).join('');
    var payLabel = { cash: 'كاش', visa: 'فيزا', wallet: 'محفظة', credit: 'آجل' }[sale.pay] || sale.pay;
    var cust = sale.customerId ? A.S.customers.find(function (c) { return c.id === sale.customerId; }) : null;
    var isRet = sale.kind === 'return';
    return '<div class="receipt" dir="rtl">' +
      '<div class="rh">' + (st.printLogo !== false ? '<img src="assets/eagle.png" alt="">' : '') +
        '<b>' + A.esc(st.shopName || 'بشري ماركت') + '</b>' +
        (st.shopAddress ? '<span>' + A.esc(st.shopAddress) + '</span>' : '') +
        (st.shopPhone ? '<span>ت: ' + A.esc(st.shopPhone) + '</span>' : '') +
        (outlet && outlet.type === 'outlet' ? '<span>' + A.esc(outlet.name) + '</span>' : '') + '</div>' +
      '<div class="rsep"></div>' +
      (isRet ? '<div style="text-align:center;font-weight:800;font-size:13px">إيصال مرتجع</div>' : '') +
      '<div class="rline"><span>فاتورة رقم</span><span>' + A.esc(sale.no) + '</span></div>' +
      '<div class="rline"><span>' + A.fmtDate(sale.ts) + '</span><span>' + A.fmtTime(sale.ts) + '</span></div>' +
      '<div class="rline"><span>الكاشير</span><span>' + A.esc(sale.cashierName || '') + '</span></div>' +
      '<div class="rsep"></div>' +
      '<table><thead><tr><th>الصنف</th><th class="c">كمية</th><th class="l">سعر</th><th class="l">إجمالي</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="rsep"></div>' +
      (sale.discount ? '<div class="rline"><span>الإجمالي قبل الخصم</span><span>' + A.money(sale.subtotal) + '</span></div>' +
        '<div class="rline"><span>الخصم</span><span>-' + A.money(sale.discount) + '</span></div>' : '') +
      '<div class="rtot"><span>' + (isRet ? 'المبلغ المرتجع' : 'الإجمالي') + '</span><span>' + A.money(sale.total) + ' ' + A.esc(st.cur) + '</span></div>' +
      '<div class="rline"><span>طريقة الدفع</span><span>' + payLabel + '</span></div>' +
      (cust ? '<div class="rline"><span>العميل</span><span>' + A.esc(cust.name) + '</span></div>' : '') +
      (sale.pay === 'cash' && !isRet ? '<div class="rline"><span>المستلم</span><span>' + A.money(sale.received) + '</span></div>' +
        '<div class="rline"><span>الباقي</span><span>' + A.money(sale.change) + '</span></div>' : '') +
      (sale.pay === 'cash' && isRet ? '<div class="rline"><span>المبلغ المسلّم للعميل</span><span>' + A.money(Math.abs(sale.total)) + '</span></div>' : '') +
      (sale.refNo ? '<div class="rline"><span>مرتجع من فاتورة</span><span>' + A.esc(sale.refNo) + '</span></div>' : '') +
      '<div class="rsep"></div>' +
      '<div class="rf">' + A.esc(st.receiptFooter || '') + '</div>' +
      '<div class="barcode-wrap">' + Code128.svg(sale.no, { height: 30, module: 1.3, fontSize: 8 }) + '</div>' +
      '</div>';
  };

  A.printDoc = function (html, sale) {
    var st = A.S.settings;
    if (st.printerMode === 'escpos' && window.ESCPOS && ESCPOS.available()) {
      return ESCPOS.printSale(sale).catch(function (e) {
        A.toast('طباعة ESC/POS فشلت: ' + e.message + ' — بنطبع من المتصفح', 'bad', 4000);
        return browserPrint(html);
      });
    }
    return browserPrint(html);
  };
  function browserPrint(html) {
    var root = document.getElementById('printRoot');
    root.innerHTML = html;
    setTimeout(function () {
      window.print();
      setTimeout(function () { root.innerHTML = ''; }, 800);
    }, 60);
  }
  A.browserPrint = browserPrint;
  A.printHTML = function (html) { return browserPrint(html); };

  /* ---------------- مسح بالكاميرا ---------------- */
  P.cameraScan = function () {
    if (!('BarcodeDetector' in window) && !window.ZXingBrowser) { A.toast('المتصفح ده مش بيدعم مسح الكاميرا — استخدم سكانر الباركود', 'bad', 3500); return; }
    A.modal({
      title: 'مسح بالكاميرا', cls: 'narrow',
      body: '<div id="camWrap" style="position:relative;background:#000;border-radius:12px;overflow:hidden;aspect-ratio:4/3"><video id="camVideo" style="width:100%;height:100%;object-fit:cover" playsinline muted></video></div>' +
        '<div class="hint" style="margin-top:10px" id="camMsg">وجّه الكاميرا ناحية الباركود…</div>',
      foot: '<button class="btn ghost" data-close>إغلاق</button>',
      onClose: function () { stopCam(); }
    });
    var stream = null, timer = null, stopped = false;
    function stopCam() { stopped = true; if (timer) clearInterval(timer); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); }
    var video = document.getElementById('camVideo');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (s) {
      stream = s; video.srcObject = s; return video.play();
    }).then(function () {
      if ('BarcodeDetector' in window) {
        var det = new BarcodeDetector({ formats: ['code_128', 'ean_13', 'ean_8', 'code_39', 'upc_a', 'qr_code'] });
        timer = setInterval(function () {
          if (stopped) return;
          det.detect(video).then(function (codes) {
            if (codes && codes.length) {
              var code = codes[0].rawValue;
              stopCam(); A.closeModal && A.closeModal(); P.addByCode(code);
            }
          }).catch(function () { });
        }, 350);
      } else {
        var msg = document.getElementById('camMsg');
        if (msg) msg.textContent = 'المتصفح بيدعم الكاميرا بس مش فيه قارئ مدمج — امسح بالسكانر.';
      }
    }).catch(function (e) {
      var msg = document.getElementById('camMsg');
      if (msg) msg.textContent = 'مش قادر أفتح الكاميرا: ' + e.message;
    });
  };

  P.addByCode = function (code) {
    var p = A.byBarcode(code);
    if (p) { P.add(p); A.scanFeedback('ok'); A.toast('اتضاف: ' + p.name, 'ok'); }
    else { A.scanFeedback('bad'); P.unknownCode(code); }
  };

  /* باركود مش في الكتالوج → إضافة سريعة */
  P.unknownCode = function (code) {
    A.modal({
      title: 'صنف غير معروف', cls: 'narrow',
      body: '<div class="hint bad">الباركود <b class="mono">' + A.esc(code) + '</b> مش موجود في الكتالوج.</div>' +
        '<div class="field" style="margin-top:12px"><label>اسم الصنف</label><input class="inp" id="ukName" autofocus></div>' +
        '<div class="grid2" style="margin-top:10px">' +
          '<div class="field"><label>السعر (ج.م)</label><input class="inp num" id="ukPrice" inputmode="decimal"></div>' +
          '<div class="field"><label>الوحدة</label><input class="inp" id="ukUnit" value="قطعة"></div>' +
        '</div>' +
        '<div class="field" style="margin-top:10px"><label>القسم</label><input class="inp" id="ukCat" value="غير مصنف"></div>',
      foot: '<button class="btn primary" data-ok>أضف للسلة</button><button class="btn ghost" data-close>إلغاء</button>',
      onMount: function (w, close) {
        w.querySelector('#ukName').focus();
        w.querySelector('[data-ok]').onclick = function () {
          var name = w.querySelector('#ukName').value.trim();
          if (!name) { A.toast('اكتب الاسم', 'bad'); return; }
          var pr = A.P(w.querySelector('#ukPrice').value);
          var rec = {
            id: A.uid('pr'), name: name, price: pr, priceOpen: !pr, cost: 0,
            unit: w.querySelector('#ukUnit').value.trim() || 'قطعة', cat: w.querySelector('#ukCat').value.trim() || 'غير مصنف',
            barcode: code, low: A.S.settings.lowDefault, active: true, updatedAt: Date.now()
          };
          A.save('products', rec).then(function () {
            close(); A.scanFeedback('ok'); P.add(rec, 1, pr || undefined); P.paintGrid();
            A.toast('اتضاف للكتالوج والسلة', 'ok');
          });
        };
      }
    });
  };

  /* ---------------- ربط السكانر بالكاشير ---------------- */
  P.leave = function () { };
  P.init = function () {
    A.onScan(function (code) {
      if (A.current !== 'pos') return false;
      var p = A.byBarcode(code);
      if (p) { P.add(p); A.scanFeedback('ok'); return true; }
      A.scanFeedback('bad'); P.unknownCode(code); return true;
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'F2') { e.preventDefault(); A.nav('pos'); P.focusSearch(); }
      if (e.key === 'F4' && A.current === 'pos') { e.preventDefault(); P.payModal(); }
    });
  };

  P.cart = function () { return cart; };
  return P;
})();
