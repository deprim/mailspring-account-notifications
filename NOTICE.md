# Third-party notices and source provenance

The notification test fixtures derive from **Mailspring**, Copyright (c) Foundry 376 and contributors, distributed under GNU GPL version 3. See LICENSE.md.

- Current source: https://github.com/Foundry376/Mailspring/blob/fd9ca589c314adc5be3707b29d69d5aac464b9ec/app/internal_packages/unread-notifications/lib/main.ts
- Older source: https://github.com/Foundry376/Mailspring/blob/1.14.0/app/internal_packages/unread-notifications/lib/main.ts

Original TypeScript is included in `test/fixtures/source/`. The runnable `.js` fixtures strip TypeScript annotations, replace imports with an injected `host` object, remove module export keywords, and export Notifier/activate/deactivate for the test harness. Notification algorithms are unchanged. These fixtures run only in tests and are not shipped into Mailspring's running notification module.

Development dependencies React and react-test-renderer are MIT-licensed and downloaded separately by npm. No copies of their packages are embedded in this release archive.

Plugin integration was checked against these additional official Mailspring source files:

- https://github.com/Foundry376/Mailspring/blob/fd9ca589c314adc5be3707b29d69d5aac464b9ec/app/src/package.ts
- https://github.com/Foundry376/Mailspring/blob/fd9ca589c314adc5be3707b29d69d5aac464b9ec/app/src/package-manager.ts
- https://github.com/Foundry376/Mailspring/blob/fd9ca589c314adc5be3707b29d69d5aac464b9ec/app/src/flux/stores/preferences-ui-store.ts
