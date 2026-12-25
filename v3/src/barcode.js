/* ==========================================================
   barcode.js — توليد باركود Code128 (SVG) + ملصقات
   الجدول والترميز مطابق لمعيار Code128 (107 رمز).
   ========================================================== */
(function () {
  var BARS = [
    '11011001100', '11001101100', '11001100110', '10010011000', '10010001100',
    '10001001100', '10011001000', '10011000100', '10001100100', '11001001000',
    '11001000100', '11000100100', '10110011100', '10011011100', '10011001110',
    '10111001100', '10011101100', '10011100110', '11001110010', '11001011100',
    '11001001110', '11011100100', '11001110100', '11101101110', '11101001100',
    '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
    '11011011000', '11011000110', '11000110110', '10100011000', '10001011000',
    '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
    '11000101000', '11000100010', '10110111000', '10110001110', '10001101110',
    '10111011000', '10111000110', '10001110110', '11101110110', '11010001110',
    '11000101110', '11011101000', '11011100010', '11011101110', '11101011000',
    '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
    '11101111010', '11001000010', '11110001010', '10100110000', '10100001100',
    '10010110000', '10010000110', '10000101100', '10000100110', '10110010000',
    '10110000100', '10011010000', '10011000010', '10000110100', '10000110010',
    '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
    '10100111100', '10010111100', '10010011110', '10111100100', '10011110100',
    '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
    '11011110110', '11110110110', '10101111000', '10100011110', '10001011110',
    '10111101000', '10111100010', '11110101000', '11110100010', '10111011110',
    '10111101110', '11101011110', '11110101110', '11010000100', '11010010000',
    '11010011100', '1100011101011'
  ];
  var START_A = 103, START_B = 104, START_C = 105, STOP = 106, SWITCH_B = 100, SWITCH_C = 99;

  function isDigits(s) { return /^[0-9]+$/.test(s); }

  /* يرجّع مصفوفة أكواد Code128 + سلسلة البتات */
  function encode(text) {
    text = String(text == null ? '' : text);
    if (!text.length) return null;
    var codes = [], i = 0, n = text.length;

    // اختيار مجموعة البداية
    var allDigits = isDigits(text);
    var startC = allDigits && n >= 4 && n % 2 === 0;
    var run = 0;
    if (startC) { codes.push(START_C); }
    else { codes.push(START_B); }

    while (i < n) {
      // طول سلسلة الأرقام من الموضع الحالي
      var d = 0; while (i + d < n && text.charCodeAt(i + d) >= 48 && text.charCodeAt(i + d) <= 57) d++;
      var inC = (codes[0] === START_C || codes[codes.length - 1] === SWITCH_C);
      if (inC) {
        if (d >= 2) {
          var take = d - (d % 2);
          for (var k = 0; k < take; k += 2) codes.push(parseInt(text.substr(i + k, 2), 10));
          i += take;
        } else {
          codes.push(SWITCH_B); // رجوع لـ B
        }
        continue;
      }
      // في B: لو فيه سلسلة أرقام طويلة (٤ على الأقل) نبدّل لـ C
      if (d >= 4) {
        // لازم زوجي عشان C؛ لو فردي ناخد أول رقم في B بعدين C
        codes.push(SWITCH_C);
        var takeC = d - (d % 2);
        for (var j = 0; j < takeC; j += 2) codes.push(parseInt(text.substr(i + j, 2), 10));
        i += takeC;
        if (i < n) codes.push(SWITCH_B);
        continue;
      }
      var ch = text.charCodeAt(i);
      if (ch < 32 || ch > 126) ch = 63; // أي حرف خارج النطاق يتحول لـ ?
      codes.push(ch - 32);
      i++;
    }

    // checksum
    var sum = codes[0];
    for (var p = 1; p < codes.length; p++) sum += codes[p] * p;
    codes.push(sum % 103);
    codes.push(STOP);

    var bits = codes.map(function (c) { return BARS[c]; }).join('');
    return { codes: codes, bits: bits, text: text };
  }

  /* SVG: عرض كل وحدة بكسل قابل للتكبير */
  function svg(text, opts) {
    opts = opts || {};
    var enc = encode(text);
    if (!enc) return '';
    var mod = opts.module || 1.6;         // عرض الوحدة
    var h = opts.height || 46;            // ارتفاع البار
    var quiet = 10 * mod;                 // هامش أمان
    var w = enc.bits.length * mod + quiet * 2;
    var x = quiet, rects = '', i = 0;
    while (i < enc.bits.length) {
      if (enc.bits[i] === '1') {
        var len = 1; while (i + len < enc.bits.length && enc.bits[i + len] === '1') len++;
        rects += '<rect x="' + (x + i * mod).toFixed(2) + '" y="0" width="' + (len * mod).toFixed(2) + '" height="' + h + '"/>';
        i += len;
      } else i++;
    }
    var showText = opts.showText !== false;
    var textH = showText ? 14 : 0;
    var fs = opts.fontSize || 11;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w.toFixed(1) + ' ' + (h + textH) + '" preserveAspectRatio="none" role="img" aria-label="' + escAttr(text) + '">' +
      '<rect width="100%" height="100%" fill="#fff"/><g fill="#000">' + rects + '</g>' +
      (showText ? '<text x="' + (w / 2).toFixed(1) + '" y="' + (h + fs) + '" text-anchor="middle" font-family="monospace" font-size="' + fs + '" fill="#000" letter-spacing="1">' + escAttr(text) + '</text>' : '') +
      '</svg>';
  }

  function escAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* كود داخلي للمنتج اللي ملوش باركود: 2 + ٦ أرقام (بادئة محجوزة للمحل) */
  function internalCode(seq) {
    return '2' + String(seq).padStart(6, '0');
  }
  function isValidCode(c) { return /^[0-9A-Za-z\-\.\/\+]{4,32}$/.test(String(c || '')); }

  window.Code128 = { encode: encode, svg: svg, internalCode: internalCode, isValidCode: isValidCode, BARS: BARS };
})();
