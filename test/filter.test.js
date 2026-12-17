'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { installFilter, createPolicy, SETTINGS_KEY } = require('../lib/filter');

function configStore(initial = {}) {
  const values = { ...initial };
  return { get: key => values[key], set: (key, value) => { values[key] = value; } };
}
function notifierClass() {
  return class Notifier {
    constructor() { this.unnotifiedQueue = []; this.hasScheduledNotify = false; this.received = []; this.shown = []; }
    _onNewMessagesReceived(messages) {
      this.received.push(...messages);
      this.unnotifiedQueue.push(...messages.map(message => ({ message, thread: {} })));
      return Promise.resolve('received');
    }
    _notifyMessages(sound = false) {
      this.shown.push({ ids: this.unnotifiedQueue.map(item => item.message.id), sound });
      this.unnotifiedQueue = [];
      return Promise.resolve('shown');
    }
  };
}

test('new accounts default to enabled; changes survive a policy reload', () => {
  const config = configStore();
  const policy = createPolicy(config);
  assert.equal(policy.isAllowed('work'), true);
  policy.setEnabled('personal', false);
  assert.equal(createPolicy(config).isAllowed('personal'), false);
  assert.equal(policy.isAllowed('work'), true);
  assert.equal(policy.isAllowed('new-account'), true);
  policy.setEnabled('personal', true);
  assert.equal(createPolicy(config).isAllowed('personal'), true);
});
test('settings edits preserve other disabled accounts and ignore malformed storage', () => {
  const config = configStore({ [SETTINGS_KEY]: ['work'] });
  const policy = createPolicy(config);
  policy.setEnabled('personal', false);
  policy.setEnabled('work', true);
  assert.equal(policy.isAllowed('personal'), false);
  assert.equal(policy.isAllowed('work'), true);
  config.set(SETTINGS_KEY, { invalid: true });
  assert.equal(policy.isAllowed('work'), true);
  assert.throws(() => policy.setEnabled('', false), /account/i);
});
test('mixed accounts are filtered before processing; native return and receiver are preserved', async () => {
  const Notifier = notifierClass();
  const dispose = installFilter(Notifier, id => id !== 'personal');
  const notifier = new Notifier();
  const input = [{ id: 'a', accountId: 'personal' }, { id: 'b', accountId: 'work' }];
  assert.equal(await notifier._onNewMessagesReceived(input), 'received');
  assert.deepEqual(notifier.received.map(x => x.id), ['b']);
  assert.equal(input.length, 2);
  dispose();
});
test('a fully muted burst never invokes the native processing path', async () => {
  const Notifier = notifierClass();
  const dispose = installFilter(Notifier, () => false);
  const notifier = new Notifier();
  await notifier._onNewMessagesReceived([{ id: 'a', accountId: 'personal' }]);
  assert.deepEqual(notifier.received, []);
  dispose();
});
test('queued messages are filtered again after preferences change', async () => {
  const config = configStore();
  const policy = createPolicy(config);
  const Notifier = notifierClass();
  const dispose = installFilter(Notifier, policy.isAllowed);
  const notifier = new Notifier();
  await notifier._onNewMessagesReceived([{ id: 'a', accountId: 'personal' }, { id: 'b', accountId: 'work' }]);
  policy.setEnabled('personal', false);
  assert.equal(await notifier._notifyMessages(true), 'shown');
  assert.deepEqual(notifier.shown, [{ ids: ['b'], sound: true }]);
  dispose();
});
test('an entirely muted queue resets the native scheduling guard without notification', async () => {
  const Notifier = notifierClass();
  const dispose = installFilter(Notifier, () => false);
  const notifier = new Notifier();
  notifier.hasScheduledNotify = true;
  notifier.unnotifiedQueue = [{ message: { accountId: 'personal' } }];
  await notifier._notifyMessages(true);
  assert.equal(notifier.hasScheduledNotify, false);
  assert.deepEqual(notifier.shown, []);
  dispose();
});
test('disable restores originals and leaves later third-party wrappers intact', async () => {
  const Notifier = notifierClass();
  const original = Notifier.prototype._onNewMessagesReceived;
  const dispose = installFilter(Notifier, () => false);
  const installed = Notifier.prototype._onNewMessagesReceived;
  Notifier.prototype._onNewMessagesReceived = function (messages) { return installed.call(this, messages); };
  dispose(); dispose();
  const notifier = new Notifier();
  await notifier._onNewMessagesReceived([{ id: 'a', accountId: 'personal' }]);
  assert.deepEqual(notifier.received.map(x => x.id), ['a']);
  const Clean = notifierClass();
  const cleanOriginal = Clean.prototype._onNewMessagesReceived;
  installFilter(Clean, () => true)();
  assert.equal(Clean.prototype._onNewMessagesReceived, cleanOriginal);
  assert.notEqual(Notifier.prototype._onNewMessagesReceived, original);
});
test('unsupported internal API is rejected before modification', () => {
  class Unsupported { _onNewMessagesReceived() {} }
  const original = Unsupported.prototype._onNewMessagesReceived;
  assert.throws(() => installFilter(Unsupported, () => true), /compatib/i);
  assert.equal(Unsupported.prototype._onNewMessagesReceived, original);
});
