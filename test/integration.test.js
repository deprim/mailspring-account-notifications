'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const Renderer = require('react-test-renderer');
const { createPlugin } = require('../lib/plugin');
const { SETTINGS_KEY } = require('../lib/filter');

function host(Notifier) {
  const values = {};
  const listeners = new Map();
  const tabs = [];
  const errors = [];
  let accounts = [{ id: 'personal', emailAddress: 'personal@example.com', name: 'Personal' }];
  const accountListeners = new Set();
  const config = {
    get: key => values[key],
    set(key, value) { values[key] = value; for (const fn of listeners.get(key) || []) fn({ newValue: value }); },
    onDidChange(key, fn) {
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key).add(fn);
      return { dispose() { listeners.get(key).delete(fn); } };
    },
  };
  const PreferencesUIStore = {
    TabItem: class { constructor(opts) { Object.assign(this, opts); } },
    registerPreferencesTab(tab) { tabs.push(tab); },
    unregisterPreferencesTab(tab) { const i = tabs.indexOf(tab); if (i !== -1) tabs.splice(i, 1); },
  };
  const AccountStore = {
    accounts: () => accounts,
    listen(fn) { accountListeners.add(fn); return () => accountListeners.delete(fn); },
  };
  return {
    React, config, AccountStore, PreferencesUIStore, tabs, errors, listeners, accountListeners,
    AppEnv: { config, isMainWindow: () => true },
    loadNotifier: () => Notifier,
    setAccounts(next) { accounts = next; for (const fn of accountListeners) fn(); },
  };
}
function notifierClass() {
  return class {
    _onNewMessagesReceived(messages) { return messages; }
    _notifyMessages() {}
  };
}
function mount(h) { return Renderer.create(React.createElement(h.tabs[0].componentClassFn())); }
function visible(renderer) { return JSON.stringify(renderer.toJSON()); }

test('activation is idempotent and deactivation removes the tab and filter', () => {
  const N = notifierClass();
  const original = N.prototype._onNewMessagesReceived;
  const h = host(N);
  const plugin = createPlugin(h);
  plugin.activate(); plugin.activate();
  assert.equal(h.tabs.length, 1);
  h.config.set(SETTINGS_KEY, ['personal']);
  assert.deepEqual(new N()._onNewMessagesReceived([{ accountId: 'work' }, { accountId: 'personal' }]), [{ accountId: 'work' }]);
  plugin.deactivate(); plugin.deactivate();
  assert.equal(h.tabs.length, 0);
  assert.equal(N.prototype._onNewMessagesReceived, original);
  plugin.activate();
  assert.equal(h.tabs.length, 1);
  plugin.deactivate();
});
test('English account checkbox persists changes and reflects external config changes', () => {
  const h = host(notifierClass());
  const plugin = createPlugin(h); plugin.activate();
  let view;
  Renderer.act(() => { view = mount(h); });
  assert.match(visible(view), /Account Notifications/);
  assert.match(visible(view), /personal@example.com/);
  assert.equal(view.root.findByType('input').props.checked, true);
  Renderer.act(() => view.root.findByType('input').props.onChange({ target: { checked: false } }));
  assert.deepEqual(h.config.get(SETTINGS_KEY), ['personal']);
  assert.equal(view.root.findByType('input').props.checked, false);
  Renderer.act(() => h.config.set(SETTINGS_KEY, []));
  assert.equal(view.root.findByType('input').props.checked, true);
  Renderer.act(() => { view.unmount(); }); plugin.deactivate();
  assert.equal(h.accountListeners.size, 0);
  for (const set of h.listeners.values()) assert.equal(set.size, 0);
});
test('account additions and removals update the UI; global off gets an explanation', () => {
  const h = host(notifierClass());
  const plugin = createPlugin(h); plugin.activate();
  let view; Renderer.act(() => { view = mount(h); });
  Renderer.act(() => h.setAccounts([{ id: 'work', emailAddress: 'work@example.com' }]));
  assert.match(visible(view), /work@example.com/);
  assert.doesNotMatch(visible(view), /personal@example.com/);
  assert.equal(view.root.findByType('input').props.checked, true);
  Renderer.act(() => h.config.set('core.notifications.enabled', false));
  assert.match(visible(view), /turned off in Mailspring/);
  Renderer.act(() => h.setAccounts([]));
  assert.match(visible(view), /No accounts/);
  Renderer.act(() => view.unmount()); plugin.deactivate();
});
test('unsupported Mailspring displays an actionable warning and allows clean unload', () => {
  const h = host(class Unsupported {});
  const plugin = createPlugin(h); plugin.activate();
  let view; Renderer.act(() => { view = mount(h); });
  assert.match(visible(view), /Filtering is not active/);
  assert.match(visible(view), /compatib/i);
  Renderer.act(() => view.unmount()); plugin.deactivate();
  assert.equal(h.tabs.length, 0);
});
test('a failed settings write is shown without falsely changing the checkbox', () => {
  const h = host(notifierClass());
  const plugin = createPlugin(h); plugin.activate();
  let view; Renderer.act(() => { view = mount(h); });
  h.config.set = () => { throw new Error('Storage unavailable'); };
  Renderer.act(() => view.root.findByType('input').props.onChange({ target: { checked: false } }));
  assert.match(visible(view), /Storage unavailable/);
  assert.equal(view.root.findByType('input').props.checked, true);
  Renderer.act(() => view.unmount()); plugin.deactivate();
});
test('the plugin does not attach inside a secondary window', () => {
  const h = host(notifierClass()); h.AppEnv.isMainWindow = () => false;
  const plugin = createPlugin(h); plugin.activate();
  assert.equal(h.tabs.length, 0); plugin.deactivate();
});
