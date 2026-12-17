'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const os = require('node:os');
const React = require('react');
const Renderer = require('react-test-renderer');

// Model the real Flatpak layout: React belongs to the application, while the
// external plugin can resolve only mailspring-exports through the host's global
// module path. Use Node's real createRequire for application-relative loading.
const hostRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'account-notifications-host-'));
const exportsPath = path.join(hostRoot, 'src/global/mailspring-exports.js');
fs.mkdirSync(path.dirname(exportsPath), { recursive: true });
fs.mkdirSync(path.join(hostRoot, 'node_modules/react'), { recursive: true });
fs.writeFileSync(exportsPath, 'module.exports = {};');
fs.writeFileSync(path.join(hostRoot, 'node_modules/react/index.js'),
  'module.exports = require(' + JSON.stringify(require.resolve('react')) + ');');
require('node:test').after(() => fs.rmSync(hostRoot, { recursive: true, force: true }));

function entrypoint(directory = '/virtual/unread-notifications') {
  const values = {};
  const tabs = [];
  const module = { exports: {} };
  class Notifier {
    _onNewMessagesReceived(messages) { return messages; }
    _notifyMessages() {}
  }
  const original = Notifier.prototype._onNewMessagesReceived;
  const config = {
    get: key => values[key], set: (key, value) => { values[key] = value; },
    onDidChange: () => ({ dispose() {} }),
  };
  const AppEnv = {
    config, isMainWindow: () => true,
    packages: { getPackageNamed(name) {
      assert.equal(name, 'unread-notifications');
      return directory ? { directory } : undefined;
    } },
  };
  const exports = {
    AccountStore: { accounts: () => [], listen: () => () => {} },
    PreferencesUIStore: {
      TabItem: class { constructor(opts) { Object.assign(this, opts); } },
      registerPreferencesTab: tab => tabs.push(tab),
      unregisterPreferencesTab: tab => tabs.splice(tabs.indexOf(tab), 1),
    },
  };
  function pluginRequire(name) {
    if (name === './plugin') return require('../lib/plugin');
    if (name === 'react') throw new Error("Cannot find module 'react' from the external plugin directory");
    if (name === 'module' || name === 'node:module') return require('node:module');
    if (name === 'mailspring-exports') return exports;
    if (name === directory) return { Notifier };
    throw new Error(`Unexpected dependency: ${name}`);
  }
  pluginRequire.resolve = name => {
    assert.equal(name, 'mailspring-exports');
    return exportsPath;
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../lib/main.js'), 'utf8'), {
    module, exports: module.exports, AppEnv,
    require: pluginRequire,
  });
  return { entry: module.exports, Notifier, original, tabs, config };
}

test('real entrypoint patches the discovered built-in module before its notifier starts', () => {
  const h = entrypoint();
  h.entry.activate(); h.entry.activate();
  h.config.set('account-notifications.disabledAccountIds', ['personal']);
  const notifier = new h.Notifier();
  assert.deepEqual(notifier._onNewMessagesReceived([{ accountId: 'personal' }, { accountId: 'work' }]), [{ accountId: 'work' }]);
  assert.equal(h.tabs.length, 1);
  h.entry.deactivate();
  assert.equal(h.Notifier.prototype._onNewMessagesReceived, h.original);
  assert.equal(h.tabs.length, 0);
});
test('missing built-in package produces a visible diagnostic in the preferences tab', () => {
  const h = entrypoint(null); h.entry.activate();
  let view;
  Renderer.act(() => { view = Renderer.create(React.createElement(h.tabs[0].componentClassFn())); });
  assert.match(JSON.stringify(view.toJSON()), /could not be found/);
  Renderer.act(() => view.unmount()); h.entry.deactivate();
});

test('external plugin resolves React from the host application rather than its own folder', () => {
  const h = entrypoint();
  assert.doesNotThrow(() => h.entry.activate());
  let view;
  Renderer.act(() => { view = Renderer.create(React.createElement(h.tabs[0].componentClassFn())); });
  assert.match(JSON.stringify(view.toJSON()), /Account Notifications/);
  Renderer.act(() => view.unmount()); h.entry.deactivate();
});
