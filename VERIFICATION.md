# Verification

32 automated tests cover filtering, persisted settings, queued updates, mixed-account summaries, sound requests, preferences, cleanup and host-relative React resolution.

Tests execute Mailspring notification fixtures from 1.14.0 and upstream commit fd9ca589c314adc5be3707b29d69d5aac464b9ec with database and desktop boundaries replaced. See NOTICE.md for source provenance.

Version 1.0.2 was installed in a running Mailspring 2.0.2 Flatpak on Linux. Plugin activation, English settings rendering, two account checkboxes, and the theme-aware 16px sidebar icon were verified. Actual incoming-mail banner/sound delivery and a live macOS run remain untested.

Run `npm install --include=dev --ignore-scripts` followed by `npm test`.
