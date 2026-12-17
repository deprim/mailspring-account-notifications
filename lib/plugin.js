'use strict';
const { createPolicy, installFilter } = require('./filter');
const { createPreferences } = require('./preferences');

function createPlugin({ AppEnv, React, AccountStore, PreferencesUIStore, loadNotifier }) {
  let active = false;
  let tab = null;
  let disposeFilter = null;
  const status = { error: null };

  function deactivate() {
    if (disposeFilter) disposeFilter();
    disposeFilter = null;
    if (tab) PreferencesUIStore.unregisterPreferencesTab(tab);
    tab = null;
    active = false;
  }

  function activate() {
    if (active || !AppEnv.isMainWindow()) return;
    const policy = createPolicy(AppEnv.config);
    status.error = null;
    try {
      disposeFilter = installFilter(loadNotifier(), policy.isAllowed);
    } catch (error) {
      status.error = `${error.message} Disable this plugin or install a compatible Mailspring version.`;
      console.warn(`[Account Notifications] ${status.error}`);
    }
    try {
      const Preferences = createPreferences({
        React, AccountStore, config: AppEnv.config, policy, getStatus: () => status,
      });
      tab = new PreferencesUIStore.TabItem({
        tabId: 'Account Notifications',
        displayName: 'Account Notifications',
        componentClassFn: () => Preferences,
        order: 3.5,
      });
      PreferencesUIStore.registerPreferencesTab(tab);
      active = true;
    } catch (error) {
      deactivate();
      throw error;
    }
  }

  return { activate, deactivate };
}

module.exports = { createPlugin };
