'use strict';

const SETTINGS_KEY = 'account-notifications.disabledAccountIds';

function createPolicy(config) {
  function disabledIds() {
    const value = config.get(SETTINGS_KEY);
    return Array.isArray(value) ? value.filter(id => typeof id === 'string') : [];
  }
  return {
    isAllowed: accountId => !disabledIds().includes(accountId),
    setEnabled(accountId, enabled) {
      if (typeof accountId !== 'string' || !accountId) {
        throw new Error('A valid account ID is required.');
      }
      const disabled = new Set(disabledIds());
      if (enabled) disabled.delete(accountId);
      else disabled.add(accountId);
      config.set(SETTINGS_KEY, Array.from(disabled));
    },
  };
}

// There is no public notification filter registry in Mailspring. Keep the
// internal adaptation here; leave native rendering, sound and actions upstream.
function installFilter(Notifier, isAllowed) {
  const prototype = Notifier && Notifier.prototype;
  const names = ['_onNewMessagesReceived', '_notifyMessages'];
  if (!prototype || names.some(name => typeof prototype[name] !== 'function')) {
    throw new Error('This Mailspring notification API is not compatible with Account Notifications.');
  }
  const receive = prototype._onNewMessagesReceived;
  const flush = prototype._notifyMessages;
  let enabled = true;
  const soundPatches = new Map();

  function filterQueue(notifier) {
    const queue = notifier.unnotifiedQueue;
    if (!Array.isArray(queue)) {
      throw new Error('Incompatible Mailspring notification queue. Disable Account Notifications.');
    }
    // Preserve the array: the native notifier may hold it across async work.
    for (let i = queue.length - 1; i >= 0; i--) {
      if (!isAllowed(queue[i].message.accountId)) queue.splice(i, 1);
    }
    return queue.length;
  }

  function guardSound(notifier) {
    if (soundPatches.has(notifier)) return;
    const patches = [];
    // Older Mailspring defines _playNewMailSound as an instance field; newer
    // versions use _shouldPlayNewMailSound on the prototype. Guard either at
    // the actual request, after asynchronous thread lookup has finished.
    for (const name of ['_playNewMailSound', '_shouldPlayNewMailSound']) {
      const original = notifier[name];
      if (typeof original !== 'function') continue;
      const own = Object.prototype.hasOwnProperty.call(notifier, name);
      function guarded(...args) {
        if (enabled && !filterQueue(this)) return false;
        return original.apply(this, args);
      }
      notifier[name] = guarded;
      patches.push({ name, original, own, guarded });
    }
    soundPatches.set(notifier, patches);
  }

  function receiveFiltered(messages, ...args) {
    if (!enabled) return receive.call(this, messages, ...args);
    const allowed = messages.filter(message => isAllowed(message.accountId));
    if (!allowed.length) return Promise.resolve();
    guardSound(this);
    return receive.call(this, allowed, ...args);
  }

  function flushFiltered(...args) {
    if (!enabled) return flush.apply(this, args);
    if (!filterQueue(this)) {
      this.hasScheduledNotify = false;
      return Promise.resolve();
    }
    return flush.apply(this, args);
  }

  prototype._onNewMessagesReceived = receiveFiltered;
  prototype._notifyMessages = flushFiltered;
  return function dispose() {
    // A wrapper installed later may still reference ours. Make ours transparent
    // rather than removing another plugin's changes.
    enabled = false;
    for (const [notifier, patches] of soundPatches) {
      for (const { name, original, own, guarded } of patches) {
        if (notifier[name] !== guarded) continue;
        if (own) notifier[name] = original;
        else delete notifier[name];
      }
    }
    soundPatches.clear();
    if (prototype._onNewMessagesReceived === receiveFiltered) {
      prototype._onNewMessagesReceived = receive;
    }
    if (prototype._notifyMessages === flushFiltered) prototype._notifyMessages = flush;
  };
}

module.exports = { createPolicy, installFilter, SETTINGS_KEY };
