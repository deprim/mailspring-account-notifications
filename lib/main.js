'use strict';
const { createPlugin } = require('./plugin');
let plugin = null;

exports.config = {
  disabledAccountIds: {
    type: 'array',
    default: [],
    items: { type: 'string' },
    description: 'Account IDs whose new-mail desktop notifications are disabled.',
  },
};

exports.activate = function activate() {
  if (plugin) return;
  const { AccountStore, PreferencesUIStore } = require('mailspring-exports');
  // User packages live outside the application tree (notably in Flatpak).
  // Resolve the host's React so it is both reachable and the same instance used
  // by Mailspring's renderer, without shipping a second copy of React.
  const hostRequire = require('module').createRequire(require.resolve('mailspring-exports'));
  plugin = createPlugin({
    AppEnv,
    React: hostRequire('react'),
    AccountStore,
    PreferencesUIStore,
    loadNotifier() {
      const pkg = AppEnv.packages.getPackageNamed('unread-notifications');
      if (!pkg || !pkg.directory) {
        throw new Error('The built-in unread-notifications package could not be found.');
      }
      return require(pkg.directory).Notifier;
    },
  });
  try {
    plugin.activate();
  } catch (error) {
    plugin = null;
    throw error;
  }
};

exports.deactivate = function deactivate() {
  if (plugin) plugin.deactivate();
  plugin = null;
};
