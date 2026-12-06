# Changelog

All notable changes to the vera[tag] ApostropheCMS module are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-06

Initial release of the vera[tag] module for ApostropheCMS.

### Added

- A **vera[tag]** entry in the ApostropheCMS admin bar, with General, Content, Synchronization and Settings pages.
- Domain verification through a verification file served by the module.
- Pull synchronization when the API key is saved, on request, and every 45 minutes through the `veratag-apostrophecms-module:sync-due` task.
- Optional authenticated push synchronization.
- Language-aware disclosures on public pages, following either the site locale or the visitor's preferred language, with a configured fallback.
- Render scripts stored in the module's own MongoDB collections and served from your own site.
- An **Extension setup** checklist for the encryption key, MongoDB transaction support, scheduled synchronization and the public site URL.
- Removal of the connection, which deletes the locally stored disclosures, credentials, settings and render scripts.
- Encrypted storage of the API key and the push credential.

It requires ApostropheCMS 4.34.0, Node.js 24 and a MongoDB replica set.
