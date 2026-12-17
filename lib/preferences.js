'use strict';
const { SETTINGS_KEY } = require('./filter');

function createPreferences({ React, AccountStore, config, policy, getStatus }) {
  const h = React.createElement;
  return class AccountNotificationsPreferences extends React.Component {
    constructor(props) {
      super(props);
      this.state = { revision: 0, error: null };
      this.refresh = () => this.setState(state => ({ revision: state.revision + 1 }));
      this.disposers = [];
    }

    componentDidMount() {
      this.disposers.push(AccountStore.listen(this.refresh));
      for (const key of [SETTINGS_KEY, 'core.notifications.enabled']) {
        const subscription = config.onDidChange(key, this.refresh);
        this.disposers.push(() => subscription.dispose());
      }
      // Catch changes between the initial render and subscription setup.
      this.refresh();
    }

    componentWillUnmount() {
      for (const dispose of this.disposers) dispose();
      this.disposers = [];
    }

    setEnabled(id, enabled) {
      try {
        policy.setEnabled(id, enabled);
        this.setState({ error: null });
        this.refresh();
      } catch (error) {
        this.setState({ error: `Could not save your preference: ${error.message}` });
      }
    }

    render() {
      const status = getStatus();
      const accounts = AccountStore.accounts();
      return h('div', { className: 'account-notifications' },
        h('h2', null, 'Account Notifications'),
        h('p', null, 'Choose which accounts can show desktop notifications for new mail.'),
        h('p', { className: 'account-notifications-status', role: status.error ? 'alert' : 'status' },
          status.error ? `Filtering is not active. ${status.error}` : 'The account filter is installed.'),
        config.get('core.notifications.enabled') === false &&
          h('p', { className: 'account-notifications-warning', role: 'status' },
            'Desktop notifications are turned off in Mailspring. Enable them in the standard notification settings.'),
        this.state.error && h('p', { role: 'alert' }, this.state.error),
        h('fieldset', null,
          h('legend', null, 'Allow new-mail notifications'),
          accounts.length === 0 && h('p', null, 'No accounts connected. Add an account in Mailspring settings.'),
          accounts.map(account => h('label', { className: 'account-notifications-row', key: account.id },
            h('input', {
              type: 'checkbox',
              checked: policy.isAllowed(account.id),
              onChange: event => this.setEnabled(account.id, event.target.checked),
            }),
            h('span', null,
              h('strong', null, account.emailAddress),
              account.name && h('span', { className: 'account-notifications-name' }, account.name))))),
        h('p', { className: 'account-notifications-help' },
          'Changes are saved automatically and apply to future notifications, including queued mail. ',
          'New accounts are enabled by default.'),
        h('p', { className: 'account-notifications-help' },
          'These switches control new-mail banners and sounds. Mailspring and system notification settings still apply. ',
          'Notifications already displayed are not removed. Calendar alerts and other notifications are unaffected.'));
    }
  };
}

module.exports = { createPreferences };
