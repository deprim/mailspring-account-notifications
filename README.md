# Account Notifications for Mailspring

[![Tests](https://github.com/deprim/mailspring-account-notifications/actions/workflows/tests.yml/badge.svg)](https://github.com/deprim/mailspring-account-notifications/actions/workflows/tests.yml)
[![Release](https://img.shields.io/github/v/release/deprim/mailspring-account-notifications)](https://github.com/deprim/mailspring-account-notifications/releases/latest)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE.md)

[Download the latest release](https://github.com/deprim/mailspring-account-notifications/releases/latest) · [Report an issue](https://github.com/deprim/mailspring-account-notifications/issues)

Choose which mail accounts can show **new-mail desktop notifications and play new-mail sounds**. The plugin UI is entirely in English.

Designed for **Linux and macOS**, with no platform-specific executables, background server, network requests or MCP connection. Uses Mailspring's own native notifications, click handling, summaries and supported notification actions.

## Install

### Recommended: install from Mailspring

1. Download `account-notifications-1.0.2.zip` from the [latest release](https://github.com/deprim/mailspring-account-notifications/releases/latest).
2. Extract the ZIP to a normal folder.
3. In Mailspring, choose **Developer → Install Plugin** (if available in your version).
4. Confirm Mailspring's trusted-plugin prompt, then select the extracted **`account-notifications` folder containing `package.json`**. Select the folder, not the ZIP or its parent directory.
5. Mailspring copies the folder into the active profile's `packages` directory and activates the plugin. Open **Preferences → Account Notifications** and choose your accounts.

When updating an already loaded copy, fully quit and restart Mailspring after installation so the new code is loaded. A restart is also a useful first step if the new tab does not appear.

This directory-based installer was verified in the installed Mailspring 2.0.2 source (`installPackageManually` / `installPackageFromPath`). If your build does not expose the menu item, use the manual method below. For Flatpak, select an extracted folder accessible through its file chooser; if installation fails because of sandbox access, use the Flatpak profile path below.

### Alternative: copy into the profile manually

1. Extract `account-notifications-1.0.2.zip`. It contains a folder named `account-notifications`.
2. Fully quit Mailspring, including its system tray / menu bar process.
3. Copy that entire folder to your Mailspring `packages` directory. Create `packages` if it does not exist:

   | Platform | Standard destination |
   | --- | --- |
   | Linux | `~/.config/Mailspring/packages/account-notifications/` |
   | Linux (Flatpak) | `~/.var/app/com.getmailspring.Mailspring/config/Mailspring/packages/account-notifications/` |
   | macOS | `~/Library/Application Support/Mailspring/packages/account-notifications/` |

   The resulting layout must be `packages/account-notifications/package.json` and `packages/account-notifications/lib/main.js`, without a second nested `account-notifications` folder. If updating an earlier copy, replace its folder while Mailspring is closed.

   Sandboxed installations (for example Flatpak or Snap) and custom profiles can use different configuration directories. Use the directory containing **your active Mailspring profile**, then its `packages` subdirectory. Mailspring's Developer menu → Show Mailsync Logs can help locate that profile. Do not copy the plugin into the application's installation files.

4. Start Mailspring. If your version has a Plugins settings page and the package is disabled there, enable **Account Notifications**. User packages are not loaded in safe mode.
5. Open **Preferences → Account Notifications**.
6. Leave checked the accounts you want to notify you; uncheck the others.

**No `npm install`, build step or MCP token is required to use the plugin.** Its production files use React already provided by Mailspring. Development dependencies are only for running tests outside Mailspring.

## Version 1.0.2

Replaces the sidebar fallback gear with a bell-and-check icon, matching Mailspring's 16px line icons and inheriting the theme color.

## Version 1.0.1

Fixes startup failure (`Cannot find module 'react'`) when the plugin is installed outside Mailspring's application directory, including Flatpak profiles. React is now resolved relative to Mailspring's own module tree, using the same copy as its renderer.

## Behavior

- Every current or newly added account starts enabled.
- Your choices are saved in the current Mailspring profile and apply immediately.
- Disabled accounts are removed before processing and again before a queued notification or grouped summary is displayed. The new-mail sound request is guarded as well.
- Mailspring's global notification and sound switches, Inbox-only rules, and OS permissions / Focus / Do Not Disturb still apply. Enabling an account here does not override them.
- Already displayed notifications or a sound already handed to the OS cannot be recalled.
- Synchronization, unread counts, badges, message contents, calendar alerts and tracking notifications are unaffected.
- This controls connected **accounts**, not Gmail labels, folders, senders or aliases within the same account.
- Removing and reconnecting an account may give it a new ID; it then defaults to enabled again.

## Compatibility and status

Mailspring **1.14.0 or later is the intended baseline**. Automated integration tests execute the actual notification code from 1.14.0 and upstream commit `fd9ca589c314adc5be3707b29d69d5aac464b9ec` (2026-12-17), replacing desktop and database boundaries. This does **not** certify every release between them or actual desktop delivery on either OS.

Mailspring has no public notification-filter API. This plugin wraps internal Notifier methods reversibly. A future Mailspring release, fork, or conflicting notification plugin may require an update. On a missing or unsupported API, the preferences tab displays **“Filtering is not active”** with an explanation. The “filter is installed” status indicates successful hook installation, not an end-to-end desktop delivery test.

Version 1.0.1 was installed and checked in a running Mailspring 2.0.2 Flatpak on Linux: the plugin activated, its English settings tab rendered, and both connected accounts appeared as checkboxes. Actual incoming-mail banner/sound delivery and a live macOS run remain untested. The plugin does not require an MCP server.

## Quick desktop check

After installation:

1. Keep Mailspring's normal new-mail notifications enabled. Allow OS notifications for Mailspring.
2. Enable account A in this plugin and disable account B.
3. Receive a new Inbox message in A **from a different account**. Confirm its normal banner and, if enabled globally, sound.
4. Receive a new Inbox message in B. Confirm no new-mail banner or sound. Self-sent mail may be suppressed by Mailspring independently, so use another sender.
5. Receive several messages in both accounts. Any summary should count only A's mail.
6. Swap the switches and repeat. Restart Mailspring and check the switches remain saved.
7. Disable/remove the plugin, restart and verify normal Mailspring behavior returns.

Repeat on each target OS. Banner placement and supported actions are controlled by Mailspring and the OS.

## Uninstall

Fully quit Mailspring, remove `account-notifications` from its `packages` directory, then restart. Alternatively, disable it using the Plugins settings page if your version exposes it. Unloading restores the original notification methods; a restart also clears queued callbacks and any interactions with other plugins.

Preferences remain saved under `account-notifications.disabledAccountIds` in Mailspring's configuration. They are harmless without the plugin and reused if you reinstall. Do not edit your profile configuration while Mailspring is running.

## Development / verification

Use Node.js 18 or newer:

```sh
npm install --include=dev --ignore-scripts
npm test
```

Tests use Node's test runner and React 16's test renderer. They check filtering, persistence, mixed summaries, global settings, async sound requests, queue changes, native click routing, English preferences, config errors and cleanup. The expected unsupported-host tests print a diagnostic warning.

Production files: `lib/`, `styles/`, `package.json`. Tests and documentation can be left in the installed package; nothing in `test/` is loaded by the plugin.

Released under GPL-3.0-only. See `LICENSE.md` and `NOTICE.md`.
