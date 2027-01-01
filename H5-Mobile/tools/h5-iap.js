// 233DS owns the authenticated session and the native checkout.
(function () {
  'use strict';
  const ds = window.park233;
  let busy = false;
  function status() {
    if (ds.status !== 'ready') return ds.status;
    const a = ds.getAccount();
    if (a.platform !== 'inside') return 'no_client';
    if (typeof ds.getSdk()?.pay !== 'function') return 'missing_sdk';
    if (!a.signedIn || a.uid == null) return 'not_logged_in';
    return ds.getPlayStatus().allowed === true ? 'ready' : 'restricted';
  }
  async function pay(o) {
    const orderId = o?.cpOrderId;
    const skipped = reason => ({code: -1, orderId, started: false, reason});
    if (busy) return skipped('PAY_IN_PROGRESS');
    if (status() !== 'ready') return skipped(status());
    if (!orderId || !o.productCode || !o.productName || !Number.isSafeInteger(o.price) || o.price <= 0) {
      return skipped('invalid_pay_info');
    }
    if (String(ds.getAccount().uid) !== o.expectedUid || !o.canStart?.()) return skipped('account_mismatch');
    busy = true;
    try {
      const result = await ds.getSdk().pay({
        cpOrderId: orderId, productCode: o.productCode, productName: o.productName,
        price: o.price, cpExtra: String(o.cpExtra || '').slice(0, 128)
      });
      const code = typeof result === 'number' ? result : result?.code;
      return code === 0 || code === 8 || code === 10
        ? {code, orderId} : {code: -1, reason: 'unknown_code', orderId};
    } catch (err) {
      const reason = err?.code || err?.message;
      if (['PAY_IN_PROGRESS', 'PAY_NOT_SUPPORTED', 'NO_SESSION', 'NOT_INITIALIZED'].includes(reason)) {
        return skipped(reason);
      }
      return {code: -1, reason: 'sdk_error', orderId};
    } finally {
      busy = false;
    }
  }
  window.parkIap = {
    get ready() { return status() === 'ready'; },
    get busy() { return busy; },
    get status() { return status(); },
    refresh: async () => { await ds.refresh(); return status() === 'ready'; },
    pay
  };
})();
