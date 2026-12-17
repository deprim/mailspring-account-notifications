'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createPolicy, installFilter } = require('../lib/filter');

// Run the actual upstream Notifier with desktop/DB boundaries replaced. This
// catches grouping, sound and async behavior that a simplified host cannot.
function upstream(version, nativeSound = false) {
  const displayed = [], sounds = [], callbacks = [], timers = [], nativeActions = [];
  const values = { 'core.notifications.enabled': true, 'core.notifications.sounds': true };
  const config = { get: key => values[key], set: (key, value) => { values[key] = value; } };
  let lookup = null;
  const host = {
    _: { debounce: fn => fn }, // One burst per test; debounce timing is upstream's concern.
    Thread: { name: 'Thread', attributes: { id: { in: ids => ids } } },
    Message: { name: 'Message' },
    Actions: {
      ensureCategoryIsFocused: (...args) => nativeActions.push(['focusCategory', ...args]),
      setFocus: (...args) => nativeActions.push(['focus', ...args]),
      sendQuickReply: (...args) => nativeActions.push(['reply', ...args]),
    },
    AccountStore: { accountForEmail: () => null },
    SoundRegistry: { playSound: name => sounds.push(name) },
    NativeNotifications: {
      playsSoundWithNotification: nativeSound,
      doNotDisturb: () => false,
      displayNotification: options => { displayed.push(options); return { close() {} }; },
      displaySummaryNotification: options => { displayed.push(options); },
    },
    DatabaseStore: {
      listen: callback => { callbacks.push(callback); return () => {}; },
      findAll: (_type, ids) => lookup ? lookup(ids) : Promise.resolve(ids.map(id => ({ id, accountId: id.split(':')[0], categories: [{ role: 'inbox' }] }))),
    },
    localized: text => text,
  };
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'fixtures', `notifier-${version}.js`), 'utf8'), {
    host, module,
    AppEnv: { config, inSpecMode: () => true, displayWindow() {}, reportError(error) { throw error; } },
    setTimeout: fn => { timers.push(fn); },
    Date, Set, Promise,
  });
  const policy = createPolicy(config);
  const dispose = installFilter(module.exports.Notifier, policy.isAllowed);
  const notifier = new module.exports.Notifier();
  const message = (accountId, id) => ({
    id: `${accountId}:${id}`, threadId: `${accountId}:${id}`, accountId,
    unread: true, date: new Date(Date.now() + 1000), subject: `${accountId} subject`, snippet: 'Preview',
    from: [{ email: 'sender@example.com', displayName: () => `${accountId} sender` }],
  });
  return { notifier, policy, config, displayed, sounds, timers, dispose, nativeActions, message,
    setLookup(fn) { lookup = fn; },
    async receive(messages) {
      await notifier._onDatabaseChanged({ objectClass: 'Message', objects: messages,
        objectsRawJSON: messages.map(msg => ({ id: msg.id, headersSyncComplete: true })) });
      // _onDatabaseChanged deliberately does not await its downstream handler.
      await new Promise(resolve => setImmediate(resolve));
    },
  };
}

for (const version of ['1.14.0', 'current']) {
  test(`${version}: unloading restores the instance sound method and normal delivery`, async () => {
    const env = upstream(version);
    const method = version === 'current' ? '_shouldPlayNewMailSound' : '_playNewMailSound';
    const original = env.notifier[method];
    const owned = Object.prototype.hasOwnProperty.call(env.notifier, method);
    await env.receive([env.message('work', 1)]);
    assert.notEqual(env.notifier[method], original);
    env.dispose();
    assert.equal(env.notifier[method], original);
    assert.equal(Object.prototype.hasOwnProperty.call(env.notifier, method), owned);
    env.policy.setEnabled('personal', false);
    await env.receive([env.message('personal', 1)]);
    assert.equal(env.displayed.length, 2);
    assert.equal(env.displayed[1].subtitle, 'personal subject');
  });
  test(`${version}: an all-muted burst creates no notification or sound`, async () => {
    const env = upstream(version); env.policy.setEnabled('personal', false);
    await env.receive([env.message('personal', 1)]);
    assert.equal(env.displayed.length, 0); assert.equal(env.sounds.length, 0); env.dispose();
  });
  test(`${version}: a mixed burst counts only allowed mail in its summary`, async () => {
    const env = upstream(version); env.policy.setEnabled('personal', false);
    await env.receive([...Array.from({ length: 5 }, (_, i) => env.message('work', i)), ...Array.from({ length: 3 }, (_, i) => env.message('personal', i))]);
    assert.equal(env.displayed.length, 1);
    const summary = env.displayed[0];
    if (version === 'current') { assert.equal(summary.count, 5); assert.deepEqual(Array.from(summary.senders), ['work sender']); }
    else assert.equal(summary.title, '5 Unread Messages');
    assert.equal(env.sounds.length, 1); env.dispose();
  });
  test(`${version}: muted mail does not turn a single allowed notification into a summary`, async () => {
    const env = upstream(version); env.policy.setEnabled('personal', false);
    await env.receive([env.message('work', 1), ...Array.from({ length: 5 }, (_, i) => env.message('personal', i))]);
    assert.equal(env.displayed.length, 1); assert.equal(env.displayed[0].subtitle, 'work subject');
    env.displayed[0].onActivate({ activationType: 'clicked' });
    assert.equal(env.nativeActions[0][2], 'work'); env.dispose();
  });
  test(`${version}: global off still prevents all notifications`, async () => {
    const env = upstream(version); env.config.set('core.notifications.enabled', false);
    await env.receive([env.message('work', 1)]);
    assert.equal(env.displayed.length, 0); assert.equal(env.sounds.length, 0); env.dispose();
  });
  test(`${version}: toggling while thread lookup is pending also suppresses sound`, async () => {
    const env = upstream(version);
    env.setLookup(ids => {
      env.policy.setEnabled('work', false);
      return Promise.resolve(ids.map(id => ({ id, accountId: 'work', categories: [{ role: 'inbox' }] })));
    });
    await env.receive([env.message('work', 1)]);
    assert.equal(env.displayed.length, 0); assert.equal(env.sounds.length, 0); env.dispose();
  });
  test(`${version}: disabling an account removes mail from the pending native queue`, async () => {
    const env = upstream(version);
    await env.receive([env.message('work', 1), env.message('personal', 1)]);
    assert.equal(env.displayed.length, 1);
    env.policy.setEnabled('personal', false);
    const callback = env.timers.shift(); assert.equal(typeof callback, 'function');
    await callback();
    assert.equal(env.displayed.length, 1); assert.equal(env.notifier.hasScheduledNotify, false); env.dispose();
  });
}
test('current macOS native sound is requested only for allowed messages', async () => {
  const env = upstream('current', true); env.policy.setEnabled('personal', false);
  await env.receive([env.message('personal', 1)]);
  assert.equal(env.displayed.length, 0);
  await env.receive([env.message('work', 1)]);
  assert.equal(env.displayed[0].playSound, true);
  assert.equal(env.sounds.length, 0); env.dispose();
});
