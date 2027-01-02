// 233DS H5 SDK bridge, injected only into the 233 platform build (web-233/).
// Loaded from the official online URL at runtime; never bundled into the game.
// Official limitation (233DS skill): cloud save is NOT supported yet
// (CLOUD_SAVE_UNSUPPORTED). UID-scoped local storage is a transition layer.
(function () {
  'use strict';
  if (window.park233) return;

  var SDK_URL = 'https://wstatic-01-ali.233leyuan.com/common/skills/233-ds/sdk.js?v=20270101';
  var CONFIG = /*@platform-config*/null;
  var LAST_UID_KEY = 'park233-last-uid';
  var SAVE_PREFIX = 'park233-save:';
  var playBlockReasons = new Set([
    'REAL_NAME_REQUIRED',
    'REAL_NAME_NOT_CONFIRMED',
    'PLAY_TIME_LIMIT',
    'PLAY_TIME_CHECK_PENDING',
    'PLAY_TIME_CHECK_FAILED'
  ]);

  var sdk = null;
  var observedSdk = null;
  var status = 'loading';
  var setupPromise = null;
  var loginPromise = null;
  var listeners = { account: [], playstatus: [] };
  var account = {
    uid: null, signedIn: false, userName: null, userIcon: null,
    platform: 'outside', allowed: false
  };
  var blockedByLoginResult = false;
  var blocked = false;
  var memorySave = {};
  var overlay = null;
  var dialog = null;

  function emit(type, detail) {
    listeners[type].forEach(function (fn) {
      try { fn(detail); } catch (e) { console.error('park233 listener', e); }
    });
    try {
      window.dispatchEvent(new CustomEvent('park233-' + type, { detail: detail }));
    } catch (e) {}
  }
  function on(type, fn) {
    if (listeners[type] && typeof fn === 'function') listeners[type].push(fn);
  }
  function safeStore() {
    try { return window.localStorage; } catch (e) { return null; }
  }
  function lastUid() {
    var s = safeStore();
    if (!s) return null;
    try { return s.getItem(LAST_UID_KEY); } catch (e) { return null; }
  }
  function rememberUid(uid) {
    var s = safeStore();
    if (!s) return;
    try {
      if (uid) s.setItem(LAST_UID_KEY, String(uid));
      else s.removeItem(LAST_UID_KEY);
    } catch (e) {}
  }
  function saveKey() {
    return SAVE_PREFIX + (account.uid != null ? 'u:' + account.uid : 'guest');
  }
  function saveGet(key) {
    var full = saveKey() + ':' + key;
    var s = safeStore();
    if (s) {
      try {
        var raw = s.getItem(full);
        if (raw != null) return JSON.parse(raw);
      } catch (e) {}
    }
    return Object.prototype.hasOwnProperty.call(memorySave, full) ? memorySave[full] : null;
  }
  function saveSet(key, value) {
    var full = saveKey() + ':' + key;
    memorySave[full] = value;
    var s = safeStore();
    if (s) {
      try { s.setItem(full, JSON.stringify(value)); } catch (e) {}
    }
  }
  function saveRemove(key) {
    var full = saveKey() + ':' + key;
    delete memorySave[full];
    var s = safeStore();
    if (s) {
      try { s.removeItem(full); } catch (e) {}
    }
  }

  function setAccount(patch) {
    account = Object.assign({}, account, patch);
    emit('account', Object.assign({}, account));
  }
  function playStatus() {
    if (!sdk) return { allowed: false };
    try { return sdk.getPlayStatus() || { allowed: false }; } catch (e) { return { allowed: false }; }
  }
  function blockInput(e) {
    if (!blocked) return;
    e.preventDefault();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  }
  function listenInput(add) {
    var method = add ? 'addEventListener' : 'removeEventListener';
    ['keydown', 'pointerdown', 'wheel'].forEach(function (type) {
      window[method](type, blockInput, true);
    });
  }
  function showBlockOverlay(reason) {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'park233Block';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;' +
        'align-items:center;justify-content:center;padding:24px;box-sizing:border-box;' +
        'background:rgba(6,11,20,.94);color:#fff6e4;font:16px/1.6 system-ui,sans-serif;text-align:center';
      overlay.innerHTML = '<div style="max-width:340px"><h2 style="margin:0 0 10px;font-size:20px;color:#ffdfa0">' +
        '暂不能继续游玩</h2><p id="park233BlockMsg" style="margin:0;opacity:.86"></p></div>';
      document.body.appendChild(overlay);
    }
    var msg = reason === 'REAL_NAME_REQUIRED' || reason === 'REAL_NAME_NOT_CONFIRMED'
      ? '请先完成实名认证后继续游戏。'
      : reason === 'SESSION_EXPIRED'
        ? '登录状态已过期，请重新登录。'
        : '当前游玩时段或时长已受限，请稍后再来。';
    var node = document.getElementById('park233BlockMsg');
    if (node) node.textContent = msg;
    overlay.hidden = false;
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
    blocked = true;
    listenInput(true);
    emit('playstatus', { allowed: false, reason: reason });
  }
  function hideBlockOverlay() {
    if (overlay) overlay.hidden = true;
    blocked = false;
    listenInput(false);
    emit('playstatus', { allowed: true });
  }
  function applyPlayStatus(status) {
    status = status || {};
    if (status.reason === 'SESSION_EXPIRED') {
      rememberUid(null);
      setAccount({ uid: null, signedIn: false, userName: null, userIcon: null, allowed: false });
    }
    if (playBlockReasons.has(status.reason)) {
      showBlockOverlay(status.reason);
    } else if (status.allowed) {
      blockedByLoginResult = false;
      if (blocked) hideBlockOverlay();
      setAccount({ allowed: true });
    }
  }
  function loadSdk() {
    if (window['233DS']) return Promise.resolve(window['233DS']);
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      var timer = setTimeout(function () { reject(new Error('233DS SDK 加载超时')); }, 12000);
      script.src = SDK_URL;
      script.async = true;
      script.onload = function () {
        clearTimeout(timer);
        if (window['233DS']) resolve(window['233DS']);
        else reject(new Error('233DS SDK 实例不可用'));
      };
      script.onerror = function () { clearTimeout(timer); reject(new Error('233DS SDK 加载失败')); };
      document.head.appendChild(script);
    });
  }
  function loginAndCheckPlay(mode) {
    if (!sdk || status !== 'ready') return Promise.resolve(false);
    if (loginPromise) return loginPromise;
    loginPromise = Promise.resolve().then(function () {
      return account.platform === 'inside' ? sdk.login() : sdk.login({mode: mode || 'interactive'});
    }).then(function (result) {
      if (!result || result.status === 'cancel') return false;
      if (result.status === 'failure') {
        if (playBlockReasons.has(result.code)) {
          blockedByLoginResult = true;
          showBlockOverlay(result.code);
        }
        return false;
      }
      if (result.status !== 'success' || result.userInfo?.uid == null || !playStatus().allowed) return false;
      var info = result.userInfo || {};
      rememberUid(info.uid);
      setAccount({
        uid: info.uid == null ? null : String(info.uid),
        signedIn: true,
        userName: info.userName == null ? null : info.userName,
        userIcon: info.userIcon == null ? null : info.userIcon,
        allowed: true
      });
      return true;
    }).catch(function (error) {
      console.warn('233DS login failed', error && error.message);
      return false;
    }).finally(function () { loginPromise = null; });
    return loginPromise;
  }
  function logout() {
    if (!sdk) return Promise.resolve(false);
    return sdk.logout().then(function () {
      rememberUid(null);
      setAccount({ uid: null, signedIn: false, userName: null, userIcon: null, allowed: false });
      return true;
    }).catch(function () { return false; });
  }
  function closeDialog() {
    if (dialog && dialog.parentNode) dialog.parentNode.removeChild(dialog);
    dialog = null;
  }
  function openDialog(html) {
    closeDialog();
    dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.style.cssText = 'position:fixed;inset:0;z-index:2147482999;display:flex;' +
      'align-items:center;justify-content:center;padding:18px;box-sizing:border-box;' +
      'background:rgba(6,11,20,.72);color:#fff6e4;font:15px/1.5 system-ui,sans-serif';
    dialog.innerHTML = '<div style="width:min(340px,100%);padding:20px;border-radius:16px;' +
      'background:#142033;border:1px solid #ffdfa055;box-shadow:0 16px 48px #0009">' + html + '</div>';
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) closeDialog();
    });
    document.body.appendChild(dialog);
    return dialog.firstElementChild;
  }
  function confirmOutsideLogin() {
    return new Promise(function (resolve) {
      var panel = openDialog(
        '<h2 style="margin:0 0 10px;font-size:18px;color:#ffdfa0">登录 233 账号</h2>' +
        '<p style="margin:0 0 16px;opacity:.88">登录后可用 233 账号身份游玩，本设备的游戏进度按账号独立保存；' +
        '不登录也可以继续游玩全部单人玩法。</p>' +
        '<div style="display:flex;gap:10px;justify-content:flex-end">' +
        '<button type="button" data-a="cancel" style="padding:8px 14px;border-radius:10px;border:1px solid #ffffff44;background:transparent;color:inherit">取消</button>' +
        '<button type="button" data-a="go" style="padding:8px 14px;border-radius:10px;border:0;background:#ffcf29;color:#132038;font-weight:600">前往登录</button>' +
        '</div>'
      );
      panel.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-a]');
        if (!btn) return;
        var yes = btn.dataset.a === 'go';
        closeDialog();
        resolve(yes);
      });
    });
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function openAccountPanel() {
    if (status !== 'ready') return refresh().then(function () { return account.signedIn; });
    if (account.signedIn && account.uid != null) {
      var icon = account.userIcon
        ? '<img src="' + escapeHtml(account.userIcon) + '" alt="" style="width:40px;height:40px;border-radius:50%;object-fit:cover">'
        : '';
      var name = account.userName ? '<b>' + escapeHtml(account.userName) + '</b>' : '';
      var panel = openDialog(
        '<h2 style="margin:0 0 12px;font-size:18px;color:#ffdfa0">233 账号</h2>' +
        '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">' + icon +
        '<div>' + name + '<small style="display:block;opacity:.65">ID ' + escapeHtml(account.uid) + '</small></div></div>' +
        '<p style="margin:0 0 16px;opacity:.8">本设备进度已按此账号独立保存。云存档暂未开放。</p>' +
        '<div style="display:flex;gap:10px;justify-content:flex-end">' +
        '<button type="button" data-a="close" style="padding:8px 14px;border-radius:10px;border:1px solid #ffffff44;background:transparent;color:inherit">关闭</button>' +
        '<button type="button" data-a="logout" style="padding:8px 14px;border-radius:10px;border:0;background:#ffcf29;color:#132038;font-weight:600">退出登录</button>' +
        '</div>'
      );
      panel.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-a]');
        if (!btn) return;
        var leave = btn.dataset.a === 'logout';
        closeDialog();
        if (leave) logout();
      });
      return Promise.resolve(true);
    }
    var autoConfirm = account.platform === 'inside';
    return (autoConfirm ? Promise.resolve(true) : confirmOutsideLogin()).then(function (ok) {
      if (!ok) return false;
      return loginAndCheckPlay();
    });
  }
  // The SDK chooses the host at init and rejects a second init. Allow a
  // late native bridge to attach, but leave detection to the SDK.
  function waitForHost(instance) {
    if (typeof navigator === 'undefined' || !/android|iphone|ipad|harmony|paradise|MetaH5Game/i.test(navigator.userAgent)) return instance;
    const present=()=>typeof window.MetaX?.exec==='function'||!!window.webkit?.messageHandlers?.MetaX;
    if (present()) return instance;
    return new Promise(resolve=>{
      let attempts=0;
      function check(){
        if(present()||++attempts>=16)resolve(instance);
        else setTimeout(check,100)
      }
      check()
    })
  }
  function setup() {
    return loadSdk().then(waitForHost).then(function (instance) {
      // Session restoration may report play restrictions during init. Subscribe only once on retry.
      if (observedSdk !== instance) {
        try { instance.onPlayStatusChange(applyPlayStatus); observedSdk = instance; } catch (e) {}
      }
      return instance.init(CONFIG).then(function (initResult) {
        sdk = instance;
        status = 'ready';
        var info = initResult || {};
        var platform = info.platform || (sdk.getPlatform && sdk.getPlatform()) || 'outside';
        setAccount({
          platform: platform,
          uid: null,
          signedIn: false,
          userName: null,
          userIcon: null,
          allowed: false
        });
        // Cached uid is only used for save selection; the session remains authoritative.
        lastUid();
        applyPlayStatus(playStatus());
        if (platform === 'outside') {
          if (info.canAutoLogin === true || playStatus().allowed) return loginAndCheckPlay('silent');
          return false;
        }
        if (info.canAutoLogin === true) {
          return loginAndCheckPlay().then(function (ok) {
            var status = playStatus();
            if (ok || blockedByLoginResult || playBlockReasons.has(status.reason)) return ok;
            setAccount({ uid: null, signedIn: false, userName: null, userIcon: null });
            return false;
          });
        }
        return false;
      });
    }).catch(function (error) {
      status = 'init_failed';
      console.warn('233DS SDK unavailable, continuing offline', error && error.message);
      return false;
    }).then(function (ok) {
      setAccount({ allowed: !!ok || playStatus().allowed });
      return account;
    });
  }

  function refresh() {
    if (setupPromise) return setupPromise;
    if (status === 'ready') return Promise.resolve(account);
    status = 'loading';
    setupPromise = setup().finally(function () { setupPromise = null; });
    return setupPromise;
  }

  window.park233 = {
    ready: refresh(),
    get status() { return status; },
    refresh: refresh,
    on: on,
    getSdk: function () { return sdk; },
    getAccount: function () { return Object.assign({}, account); },
    getPlayStatus: playStatus,
    login: loginAndCheckPlay,
    logout: logout,
    openAccountPanel: openAccountPanel,
    getLastUid: lastUid,
    saveGet: saveGet,
    saveSet: saveSet,
    saveRemove: saveRemove,
    pay: function (opts) {
      if (window.parkIap && typeof window.parkIap.pay === 'function') return window.parkIap.pay(opts);
      return Promise.resolve({ code: -1, reason: 'iap_unavailable' });
    }
  };
})();
