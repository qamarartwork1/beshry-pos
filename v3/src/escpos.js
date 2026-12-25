window.ESCPOS=(function(){
var CP={"€":128,"پ":129,"‚":130,"ƒ":131,"„":132,"…":133,"†":134,"‡":135,"ˆ":136,"‰":137,"ٹ":138,"‹":139,"Œ":140,"چ":141,"ژ":142,"ڈ":143,"گ":144,"‘":145,"’":146,"“":147,"”":148,"•":149,"–":150,"—":151,"ک":152,"™":153,"ڑ":154,"›":155,"œ":156,"‌":157,"‍":158,"ں":159," ":160,"،":161,"¢":162,"£":163,"¤":164,"¥":165,"¦":166,"§":167,"¨":168,"©":169,"ھ":170,"«":171,"¬":172,"­":173,"®":174,"¯":175,"°":176,"±":177,"²":178,"³":179,"´":180,"µ":181,"¶":182,"·":183,"¸":184,"¹":185,"؛":186,"»":187,"¼":188,"½":189,"¾":190,"؟":191,"ہ":192,"ء":193,"آ":194,"أ":195,"ؤ":196,"إ":197,"ئ":198,"ا":199,"ب":200,"ة":201,"ت":202,"ث":203,"ج":204,"ح":205,"خ":206,"د":207,"ذ":208,"ر":209,"ز":210,"س":211,"ش":212,"ص":213,"ض":214,"×":215,"ط":216,"ظ":217,"ع":218,"غ":219,"ـ":220,"ف":221,"ق":222,"ك":223,"à":224,"ل":225,"â":226,"م":227,"ن":228,"ه":229,"و":230,"ç":231,"è":232,"é":233,"ê":234,"ë":235,"ى":236,"ي":237,"î":238,"ï":239,"ً":240,"ٌ":241,"ٍ":242,"َ":243,"ô":244,"ُ":245,"ِ":246,"÷":247,"ّ":248,"ù":249,"ْ":250,"û":251,"ü":252,"‎":253,"‏":254,"ے":255," ":32,"!":33,"\"":34,"#":35,"$":36,"%":37,"&":38,"'":39,"(":40,")":41,"*":42,"+":43,",":44,"-":45,".":46,"/":47,"0":48,"1":49,"2":50,"3":51,"4":52,"5":53,"6":54,"7":55,"8":56,"9":57,":":58,";":59,"<":60,"=":61,">":62,"?":63,"@":64,"A":65,"B":66,"C":67,"D":68,"E":69,"F":70,"G":71,"H":72,"I":73,"J":74,"K":75,"L":76,"M":77,"N":78,"O":79,"P":80,"Q":81,"R":82,"S":83,"T":84,"U":85,"V":86,"W":87,"X":88,"Y":89,"Z":90,"[":91,"\\":92,"]":93,"^":94,"_":95,"`":96,"a":97,"b":98,"c":99,"d":100,"e":101,"f":102,"g":103,"h":104,"i":105,"j":106,"k":107,"l":108,"m":109,"n":110,"o":111,"p":112,"q":113,"r":114,"s":115,"t":116,"u":117,"v":118,"w":119,"x":120,"y":121,"z":122,"{":123,"|":124,"}":125,"~":126};

  var dev = null, kind = '', devName = '';

  function bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var ch = str[i], cp = CP[ch];
      if (cp != null) out.push(cp);
      else if (ch.charCodeAt(0) < 128) out.push(ch.charCodeAt(0));
      else out.push(63);
    }
    return out;
  }
  function esc() { return [27, 64]; }               // init
  function align(n) { return [27, 97, n]; }          // 0 left 1 center 2 right
  function bold(on) { return [27, 69, on ? 1 : 0]; }
  function size(w, h) { return [29, 33, ((w - 1) << 4) | (h - 1)]; }
  function feed(n) { return [27, 100, n || 1]; }
  function cut() { return [29, 86, 66, 0]; }
  function codepage(n) { return [27, 116, n]; }      // 22 = CP1256 on most printers

  function line(t) { return bytes(t).concat([10]); }
  function pad(s, w) {
    // padding بصري: الأرقام لليسار والنص لليمين — نستخدم مسافات بسيطة
    var len = s.length;
    if (len >= w) return s.slice(0, w);
    return s + ' '.repeat(w - len);
  }
  function twoCol(a, b, w) {
    var space = w - a.length - b.length;
    if (space < 1) { a = a.slice(0, Math.max(1, w - b.length - 1)); space = 1; }
    return a + ' '.repeat(space) + b;
  }

  function buildReceipt(sale, st) {
    var W = (st.paperWidth == 58) ? 32 : 42;
    var out = [];
    out = out.concat(esc(), codepage(22), align(1));
    if (st.shopName) out = out.concat(bold(1), line(st.shopName), bold(0));
    if (st.shopAddress) out = out.concat(line(st.shopAddress));
    if (st.shopPhone) out = out.concat(line('ت: ' + st.shopPhone));
    out = out.concat(line('--------------------------------'));
    out = out.concat(align(0));
    out = out.concat(line(twoCol('فاتورة: ' + sale.no, sale.ts ? new Date(sale.ts).toLocaleTimeString('ar-EG', {hour:'2-digit',minute:'2-digit'}) : '', W)));
    out = out.concat(line('الكاشير: ' + (sale.cashierName || '')));
    out = out.concat(line('--------------------------------'));
    (sale.items || []).forEach(function (it) {
      var q = (Math.round(it.qty * 1000) / 1000);
      out = out.concat(line(it.name));
      out = out.concat(line(twoCol('  ' + q + ' x ' + (it.price / 100).toFixed(2), ((it.price * it.qty) / 100).toFixed(2), W)));
    });
    out = out.concat(line('--------------------------------'));
    if (sale.discount) out = out.concat(line(twoCol('خصم', '-' + (sale.discount / 100).toFixed(2), W)));
    out = out.concat(bold(1), size(1, 2), line(twoCol('الإجمالي', (sale.total / 100).toFixed(2) + ' ' + (st.cur || ''), W)), size(1, 1), bold(0));
    var payLabel = { cash: 'كاش', visa: 'فيزا', wallet: 'محفظة', credit: 'آجل' }[sale.pay] || sale.pay || '';
    out = out.concat(line(twoCol('الدفع', payLabel, W)));
    if (sale.pay === 'cash' && sale.kind !== 'return') {
      out = out.concat(line(twoCol('المستلم', (sale.received / 100).toFixed(2), W)));
      out = out.concat(line(twoCol('الباقي', (sale.change / 100).toFixed(2), W)));
    }
    out = out.concat(line('--------------------------------'), align(1), line(st.receiptFooter || ''), feed(3), cut());
    return new Uint8Array(out);
  }

  async function connectUSB() {
    var device = await navigator.usb.requestDevice({ filters: [] });
    await device.open();
    if (device.configuration === null) await device.selectConfiguration(1);
    var iface = device.configuration.interfaces[0];
    await device.claimInterface(iface.interfaceNumber);
    var ep = iface.alternate.endpoints.find(function (e) { return e.direction === 'out' && e.type === 'bulk'; });
    if (!ep) throw new Error('الطابعة ملهاش منفذ إرسال (bulk OUT)');
    dev = { type: 'usb', device: device, endpoint: ep.endpointNumber };
    kind = 'usb';
    devName = (device.productName || 'USB Printer') + ' (' + device.vendorId + ':' + device.productId + ')';
    return devName;
  }
  async function connectSerial() {
    var port = await navigator.serial.requestPort();
    await port.open({ baudRate: 9600 });
    dev = { type: 'serial', port: port, writer: port.writable.getWriter() };
    kind = 'serial';
    devName = 'Serial 9600';
    return devName;
  }
  async function connect() {
    if (navigator.usb && navigator.usb.requestDevice) {
      try { return await connectUSB(); }
      catch (e) {
        if (e && e.name === 'NotFoundError') throw new Error('مفيش طابعة اتاختارت');
        if (navigator.serial && navigator.serial.requestPort) return await connectSerial();
        throw e;
      }
    }
    if (navigator.serial && navigator.serial.requestPort) return await connectSerial();
    throw new Error('المتصفح ده مش بيدعم WebUSB ولا Web Serial');
  }
  async function send(u8) {
    if (!dev) throw new Error('مفيش طابعة متوصلة');
    if (dev.type === 'usb') {
      await dev.device.transferOut(dev.endpoint, u8);
    } else {
      await dev.writer.write(u8);
    }
  }
  function available() { return !!dev; }
  function status() { return dev ? ('متوصلة: ' + devName) : 'مفيش طابعة ESC/POS متوصلة'; }

  function printSale(sale) {
    var st = (window.App && App.S.settings) || {};
    if (!dev) return Promise.reject(new Error('لازم توصّل الطابعة من الإعدادات'));
    return send(buildReceipt(sale, st)).then(function () { return true; });
  }
  function printRaw(text) { return send(new Uint8Array(bytes(text).concat([10]))); }

  return { connect: connect, printSale: printSale, printRaw: printRaw, available: available, status: status, buildReceipt: buildReceipt, _bytes: bytes };
})();
