/* ==========================================================
   db.js — طبقة التخزين على الجهاز (IndexedDB)
   كل حاجة بتتحفظ هنا أول حاجة، فالتطبيق بيشتغل والنت مقطوع.
   ومعه "صندوق صادر" (outbox) بيسجل كل حركة عشان تترفع للسحابة
   لما النت يرجع (لو فيه عنوان مزامنة مضبوط في الإعدادات).
   ========================================================== */
(function () {
  var NAME = 'beshry_pos_v3';
  var VER = 2;
  var STORES = ['meta', 'products', 'sales', 'expenses', 'customers', 'payments',
    'suppliers', 'purchases', 'shifts', 'stocktakes', 'staff', 'outbox',
    'outlets', 'moves', 'transfers'];
  var _db = null;

  function open() {
    if (_db) return Promise.resolve(_db);
    return new Promise(function (res, rej) {
      var rq = indexedDB.open(NAME, VER);
      rq.onupgradeneeded = function (e) {
        var d = e.target.result;
        STORES.forEach(function (s) {
          if (!d.objectStoreNames.contains(s)) {
            var os = d.createObjectStore(s, { keyPath: 'id' });
            if (s === 'sales') { os.createIndex('ts', 'ts'); os.createIndex('shift', 'shiftId'); }
            if (s === 'expenses') { os.createIndex('ts', 'ts'); }
            if (s === 'payments') { os.createIndex('ts', 'ts'); }
            if (s === 'purchases') { os.createIndex('ts', 'ts'); }
            if (s === 'outbox') { os.createIndex('seq', 'seq'); }
          }
        });
      };
      rq.onsuccess = function () { _db = rq.result; res(_db); };
      rq.onerror = function () { rej(rq.error); };
      rq.onblocked = function () { rej(new Error('قاعدة البيانات مفتوحة في تاب تاني')); };
    });
  }

  function tx(store, mode, fn) {
    return open().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode);
        var os = t.objectStore(store);
        var out = fn(os);
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error || new Error('aborted')); };
      });
    });
  }

  var DB = {
    open: open,
    all: function (store) {
      return open().then(function (d) {
        return new Promise(function (res, rej) {
          var r = d.transaction(store, 'readonly').objectStore(store).getAll();
          r.onsuccess = function () { res(r.result || []); };
          r.onerror = function () { rej(r.error); };
        });
      });
    },
    get: function (store, id) {
      return open().then(function (d) {
        return new Promise(function (res, rej) {
          var r = d.transaction(store, 'readonly').objectStore(store).get(id);
          r.onsuccess = function () { res(r.result); };
          r.onerror = function () { rej(r.error); };
        });
      });
    },
    put: function (store, rec) { return tx(store, 'readwrite', function (os) { os.put(rec); }); },
    putMany: function (store, recs) {
      return tx(store, 'readwrite', function (os) { recs.forEach(function (r) { os.put(r); }); });
    },
    del: function (store, id) { return tx(store, 'readwrite', function (os) { os.delete(id); }); },
    clear: function (store) { return tx(store, 'readwrite', function (os) { os.clear(); }); },
    clearAll: function () {
      return open().then(function (d) {
        return Promise.all(STORES.map(function (s) {
          return new Promise(function (res) {
            var t = d.transaction(s, 'readwrite'); t.objectStore(s).clear();
            t.oncomplete = res; t.onerror = res;
          });
        }));
      });
    },
    count: function (store) {
      return open().then(function (d) {
        return new Promise(function (res, rej) {
          var r = d.transaction(store, 'readonly').objectStore(store).count();
          r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
        });
      });
    },
    /* تقدير المساحة المستخدمة (للعرض في الإعدادات) */
    usage: function () {
      if (!navigator.storage || !navigator.storage.estimate) return Promise.resolve(null);
      return navigator.storage.estimate().then(function (e) {
        return { used: e.usage || 0, quota: e.quota || 0 };
      }).catch(function () { return null; });
    }
  };
  window.DB = DB;
})();
