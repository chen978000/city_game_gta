// 233 H5 IAP SDK bridge (official mta-h5-api.js), injected only into the 233 platform build (web-233/).
// Never bundles the SDK, never fakes login or payment success, and strictly handles numeric codes:
// 0 = success, 8 = failure, 10 = cancelled, everything else = unknown.
(function () {
  'use strict';
  if (window.parkIap) return;

  var CONFIG = /*@platform-config*/null;
  var initialized = false;
  var account = null;
  var loginPromise = null;
  var readyPromise = null;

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
    readyPromise = waitForSdk(12000).then(function (api) {
      if (!api || !CONFIG || !CONFIG.appKey || !CONFIG.cpId) return false;
      return Promise.resolve(api.init(CONFIG.appKey, CONFIG.cpId)).then(function () {
        initialized = true;
        return true;
      }).catch(function () {
        initialized = false;
        return false;
      });
    });
    return readyPromise;
  }

  function ensureLogin() {
    if (account && account.uid != null) return Promise.resolve(Object.assign({}, account));
    if (loginPromise) return loginPromise;
    loginPromise = initSdk().then(function (ok) {
      if (!ok || !window.H5MetaApi || typeof window.H5MetaApi.login !== 'function') return null;
      return Promise.resolve(window.H5MetaApi.login()).then(function (info) {
        if (!info || info.uid == null) return null;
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
    }).then(function (res) {
      loginPromise = null;
      return res;
    });
    return loginPromise;
  }

  function pay(opts) {
    if (!initialized || !window.H5MetaApi || typeof window.H5MetaApi.pay !== 'function') {
      return Promise.resolve({ code: -1, reason: 'sdk_unavailable' });
    }
    var o = opts || {};
    var price = Number(o.price != null ? o.price : o.amount);
    if (!o.productCode || !o.productName || !Number.isInteger(price) || price <= 0) {
      return Promise.resolve({ code: -1, reason: 'invalid_pay_info' });
    }
    var cpOrderId = o.cpOrderId || ('p233_' + Date.now() + '_' + randomHex(8));
    var cpExtra = String(o.cpExtra || '').slice(0, 128);
    var payInfo = {
      cpOrderId: String(cpOrderId),
      productCode: String(o.productCode),
      productName: String(o.productName),
      price: price,
      cpExtra: cpExtra
    };
    return ensureLogin().then(function (acct) {
      if (!acct || acct.uid == null) return { code: -1, reason: 'not_logged_in', orderId: payInfo.cpOrderId };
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
    get signedIn() { return !!(account && account.uid != null); },
    readyPromise: initSdk(),
    getAccount: function () { return account ? Object.assign({}, account) : null; },
    ensureLogin: ensureLogin,
    pay: pay
  };
})();
