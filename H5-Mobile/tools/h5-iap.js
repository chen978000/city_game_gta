// 233 H5 IAP SDK bridge (official mta-h5-api.js), injected only into the 233 platform build (web-233/).
// Never bundles the SDK, never fakes login or payment success, and strictly handles numeric codes:
// 0 = success, 8 = failure, 10 = cancelled, everything else = unknown.
(function () {
  'use strict';
  if (window.parkIap) return;

  var CONFIG = /*@platform-config*/null;
  var initialized = false;
  var account = null;
  var loginUid = null;
  var authEpoch = 0;
  var loginPromise = null;
  var readyPromise = null;
  var status = 'loading';

  function emitIapStatus() {
    try {
      if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('park233-iap', {
          detail: { ready: initialized && !!(window.H5MetaApi && typeof window.H5MetaApi.pay === 'function'), status: status }
        }));
      }
    } catch (e) {}
  }

  function randomHex(len) {
    var out = '';
    try {
      var arr = new Uint8Array(Math.ceil(len / 2));
      crypto.getRandomValues(arr);
      for (var i = 0; i < arr.length; i++) out += arr[i].toString(16).padStart(2, '0');
      return out.slice(0, len);
    } catch (e) {
      while (out.length < len) out += Math.floor(Math.random() * 16).toString(16);
      return out.slice(0, len);
    }
  }

  function extractCode(result) {
    return typeof result === 'number' ? result : result && result.code;
  }

  function clearAccount() {
    authEpoch++;
    account = null;
    loginUid = null;
    loginPromise = null;
  }

  if (typeof window.addEventListener === 'function') {
    window.addEventListener('park233-account', function (ev) {
      var detail = ev && ev.detail;
      var nextUid = detail && detail.signedIn && detail.uid != null ? String(detail.uid) : null;
      var curUid = account && account.uid != null ? String(account.uid) : loginUid;
      if (!nextUid || (curUid && nextUid !== curUid)) {
        clearAccount();
      }
    });
  }

  function waitForSdk(timeoutMs) {
    return new Promise(function (resolve) {
      if (window.H5MetaApi && typeof window.H5MetaApi.init === 'function') {
        resolve(window.H5MetaApi);
        return;
      }
      var deadline = Date.now() + (timeoutMs || 12000);
      var timer = setInterval(function () {
        if (window.H5MetaApi && typeof window.H5MetaApi.init === 'function') {
          clearInterval(timer);
          resolve(window.H5MetaApi);
        } else if (Date.now() >= deadline) {
          clearInterval(timer);
          resolve(null);
        }
      }, 150);
    });
  }

  function initSdk() {
    if (readyPromise) return readyPromise;
    status = 'loading';
    readyPromise = waitForSdk(12000).then(function (api) {
      if (!CONFIG || !CONFIG.appKey || !CONFIG.cpId) {
        status = 'missing_config';
        emitIapStatus();
        return false;
      }
      if (!api) {
        status = 'missing_sdk';
        emitIapStatus();
        return false;
      }
      return Promise.resolve().then(function () { return api.init(CONFIG.appKey, CONFIG.cpId); }).then(function () {
        initialized = true;
        status = 'ready';
        emitIapStatus();
        return true;
      }).catch(function (err) {
        initialized = false;
        var code = err && err.code;
        var msg = err && err.msg ? String(err.msg) : (err && err.message ? String(err.message) : '');
        status = (code === 6002 || /not executing on the client/i.test(msg)) ? 'no_client' : 'init_failed';
        emitIapStatus();
        return false;
      });
    });
    return readyPromise;
  }

  function refresh() {
    if (initialized && window.H5MetaApi && typeof window.H5MetaApi.pay === 'function') {
      status = 'ready';
      return Promise.resolve(true);
    }
    readyPromise = null;
    var p = initSdk();
    if (window.parkIap) window.parkIap.readyPromise = p;
    return p;
  }

  function gameUid() {
    var ds = window.park233;
    if (!ds) return null;
    var a = typeof ds.getAccount === 'function' ? ds.getAccount() : ds.account;
    return a && a.signedIn !== false && a.uid != null ? String(a.uid) : '';
  }
  function ensureLogin() {
    var uid = gameUid();
    if (loginUid !== uid) clearAccount();
    if (uid === '') return Promise.resolve(null);
    if (account && account.uid != null) return Promise.resolve(Object.assign({}, account));
    if (loginPromise) return loginPromise;
    loginUid = uid;
    var epoch = authEpoch;
    var p = initSdk().then(function (ok) {
      if (!ok || !window.H5MetaApi || typeof window.H5MetaApi.login !== 'function') return null;
      return Promise.resolve(window.H5MetaApi.login()).then(function (info) {
        if (epoch !== authEpoch || gameUid() !== uid || !info || info.uid == null ||
            (uid !== null && uid !== String(info.uid))) return null;
        account = {
          uid: String(info.uid),
          signedIn: true,
          userName: info.userName == null ? null : String(info.userName),
          userIcon: info.userIcon == null ? null : String(info.userIcon)
        };
        return Object.assign({}, account);
      }).catch(function () {
        return null;
      });
    }).catch(function () { return null; }).then(function (res) {
      if (epoch === authEpoch) loginPromise = null;
      return res;
    });
    loginPromise = p;
    return p;
  }

  function pay(opts) {
    if (!initialized || !window.H5MetaApi || typeof window.H5MetaApi.pay !== 'function') {
      return Promise.resolve({ code: -1, reason: 'sdk_unavailable', started: false });
    }
    var o = opts || {};
    var price = Number(o.price != null ? o.price : o.amount);
    if (!o.productCode || !o.productName || !Number.isInteger(price) || price <= 0) {
      return Promise.resolve({ code: -1, reason: 'invalid_pay_info', started: false });
    }
    var cpOrderId = String(o.cpOrderId || ('p233_' + Date.now() + '_' + randomHex(8)));
    var cpExtra = String(o.cpExtra || '').slice(0, 128);
    var expectedUid = o.expectedUid != null ? String(o.expectedUid) : (o.uid != null && o.uid !== '' ? String(o.uid) : null);
    var payInfo = {
      cpOrderId: cpOrderId,
      productCode: String(o.productCode),
      productName: String(o.productName),
      price: price,
      cpExtra: cpExtra
    };
    return ensureLogin().then(function (acct) {
      if (!acct || acct.uid == null) return { code: -1, reason: 'not_logged_in', started: false, orderId: cpOrderId };
      if ((expectedUid && String(acct.uid) !== expectedUid) || gameUid() !== loginUid ||
          !account || account.uid !== acct.uid || (o.canStart && !o.canStart())) {
        return { code: -1, reason: 'account_mismatch', started: false, orderId: cpOrderId };
      }
      // Once pay is called, a rejected promise is ambiguous and must keep the order.
      return Promise.resolve(window.H5MetaApi.pay(payInfo)).then(function (result) {
        var code = extractCode(result);
        if (typeof code !== 'number' || (code !== 0 && code !== 8 && code !== 10)) {
          return { code: -1, reason: 'unknown_code', orderId: payInfo.cpOrderId };
        }
        return { code: code, orderId: payInfo.cpOrderId };
      }).catch(function () {
        return { code: -1, reason: 'sdk_error', orderId: payInfo.cpOrderId };
      });
    });
  }

  window.parkIap = {
    get ready() { return initialized && !!(window.H5MetaApi && typeof window.H5MetaApi.pay === 'function'); },
    get status() { return status; },
    get signedIn() { return !!(account && account.uid != null); },
    readyPromise: null,
    getAccount: function () { return account ? Object.assign({}, account) : null; },
    clearAccount: clearAccount,
    ensureLogin: ensureLogin,
    refresh: refresh,
    pay: pay
  };
  window.parkIap.readyPromise = initSdk();
})();
