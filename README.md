<div align="center">
  <a href="https://vera-tag.com">
    <img src="docs/images/vera-tag-wordmark.svg" alt="vera[tag]" width="250">
  </a>

  <h1>AI content disclosures, seamlessly connected to ApostropheCMS.</h1>

  <p>
    The official <strong>vera[tag] ApostropheCMS integration</strong> by <strong>Kladero GmbH</strong>.<br>
    Synchronize disclosure data from vera[tag], manage your integration in ApostropheCMS,
    and deliver language-aware AI content disclosures to website visitors.
  </p>

  <p>
    <a href="https://vera-tag.com"><strong>Explore vera[tag]</strong></a>
    &nbsp;·&nbsp;
    <a href="#getting-started"><strong>Get started</strong></a>
    &nbsp;·&nbsp;
    <a href="#build-from-source"><strong>Build from source</strong></a>
    &nbsp;·&nbsp;
    <a href="#how-it-works"><strong>How it works</strong></a>
  </p>

  <p>
    <img alt="Release 1.0.0" src="https://img.shields.io/badge/release-1.0.0-0066FF?style=flat-square">
    <img alt="ApostropheCMS 4.34.0" src="https://img.shields.io/badge/ApostropheCMS-4.34.0-6516DD?style=flat-square">
    <img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white">
    <img alt="License GPL version 2 or later" src="https://img.shields.io/badge/license-GPLv2%2B-002255?style=flat-square">
    <img alt="Source available" src="https://img.shields.io/badge/source-available-10B981?style=flat-square">
  </p>
</div>

![vera[tag] ApostropheCMS integration — product overview](docs/images/veratag-apostrophecms-banner.png)

> **Disclosure data belongs in one place.** Manage your AI content disclosures in the vera[tag] platform; let the ApostropheCMS integration take care of synchronization and delivery on your website.

---

## At a glance

| Capability | Description |
| :-- | :-- |
| **Centralized disclosure management** | Connect an ApostropheCMS site to its corresponding vera[tag] channel. |
| **Automatic synchronization** | Periodically fetch current disclosure data from the platform with a scheduled ApostropheCMS task. |
| **Optional push updates** | Receive authenticated changes from vera[tag] without waiting for the next scheduled pull. |
| **Language-aware delivery** | Use the site's locale or visitors' preferred languages, according to the configured mode and available disclosure translations. |
| **Content visibility** | Review synchronized content and disclosure-related issues in ApostropheCMS. |
| **Integrated administration** | Manage connection settings, verification, synchronization, and disclosure status from a **vera[tag]** entry in the admin bar. |

### Explore the admin experience

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/apostrophecms-general.png" alt="vera[tag] General page showing the channel and connection overview" width="100%"><br>
      <strong>01 — General</strong><br>
      <sub>Connection overview, channel information, and synchronization status.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/apostrophecms-content.png" alt="vera[tag] Content page with synchronized content and disclosure information" width="100%"><br>
      <strong>02 — Content</strong><br>
      <sub>Content overview, disclosure status, and render-script information.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/apostrophecms-synchronization.png" alt="vera[tag] Synchronization page showing pull and push activity" width="100%"><br>
      <strong>03 — Synchronization</strong><br>
      <sub>Latest pull and push activity, with status and diagnostics.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/apostrophecms-settings.png" alt="vera[tag] Settings page with integration configuration" width="100%"><br>
      <strong>04 — Settings</strong><br>
      <sub>API connection, domain verification, optional push, language preferences, and setup status.</sub>
    </td>
  </tr>
</table>

---

## Getting started

### Requirements

| For an ApostropheCMS installation | Requirement |
| :-- | :-- |
| **ApostropheCMS** | **4.34.0** |
| **Node.js** | **24.x** |
| **Database** | A **MongoDB replica set** (the module needs transactions) |
| **Server** | A working HTTPS site, outbound HTTPS, a task scheduler such as cron, and shell access for one-time setup |
| **Admin account** | A user with the **admin** role |
| **vera[tag]** | A vera[tag] account, an ApostropheCMS-enabled channel, and an API key |
| **Channel verification** | Follow the domain-verification instructions in the vera[tag] platform |

### 1. Install the module

The release ZIP `veratag-apostrophecms-module-1.0.0.zip` from the [GitHub releases page](https://github.com/kladero-official/veratag-apostrophecms-module/releases) contains the module in a `veratag-apostrophecms-module/` folder, with its compiled files.

1. Extract the ZIP to a folder that stays available to your builds, for example `packages/` next to your application.
2. Install the module from your application directory:

   ```bash
   npm install ./packages/veratag-apostrophecms-module
   ```

3. Add the module to the `modules` object in `app.js`:

   ```js
   modules: {
     'veratag-apostrophecms-module': {}
   }
   ```

4. Rebuild the assets and restart your application:

   ```bash
   node app @apostrophecms/asset:build
   ```

The module creates its own database collections and indexes when ApostropheCMS runs its migrations, so build tasks do not need a database.

### 2. Prepare the server (one-time)

The module cannot change your environment, scheduler or proxy configuration itself. Some steps are automatic and some need an administrator with server access:

| Step | Automatic? | What to do |
| :-- | :-- | :-- |
| Database collections | **On migration** | Nothing. |
| Encryption key | **Manual** | Provide `VERATAG_ENCRYPTION_KEY` (base64 of 32 random bytes) in the application environment of **every** process. Credentials are encrypted with it, and it must never be committed. |
| MongoDB replica set | **Manual** | Connect to a replica set. Standalone servers are not supported. |
| Scheduler | **Manual, once** | Run `node app veratag-apostrophecms-module:sync-due` every minute from the application directory, with the application environment. Without it, the scheduled pull never runs. |
| Public site URL | **Manual** | Set `APOS_BASE_URL` to the public HTTPS origin of the site. |
| `Authorization` header for push | **Manual** | Only needed for push. See [step 4](#4-choose-your-synchronization-setup). |
| Verification file | **Manual** | Allow `/.well-known/veratag-verify-*.txt` through your proxy. |
| Page caching | **Manual** | Do not serve disclosed pages from a proxy or CDN cache that ignores updates or the visitor's language. |

Generate the encryption key once:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Store it in your secret manager or a restricted service environment, and back it up. Don't change it while encrypted credentials exist.

The **Extension setup** panel in **Settings** shows the encryption key, the MongoDB transaction support, the scheduled synchronization and the public site URL. While something needs action, select **Check setup** after fixing it. The scheduled synchronization shows *Done* once the task has run within the last three minutes.

The module also needs the native `head` and `body` slots of ApostropheCMS. If you use custom layouts, keep them, because the module inserts the disclosure data and the render script there.

### 3. Connect your vera[tag] channel

1. Open **vera[tag]** in the ApostropheCMS admin bar.
2. Follow the connection instructions in the [vera[tag] platform](https://vera-tag.com) to obtain the API key for your channel.
3. Complete domain verification under **Settings**: enter the verification token as instructed by the platform. The module serves the verification file at `/.well-known/veratag-verify-{token}.txt`.
4. Save the API key under **Settings**. Saving a changed key starts the first pull synchronization.
5. Check **General** or **Synchronization** to confirm that the first pull succeeded.

### 4. Choose your synchronization setup

**Pull synchronization is the standard connection mechanism.** It runs when you save the API key, when you start it manually in the admin, and every 45 minutes through the scheduled task from step 2.

For more immediate updates, you can **optionally configure push synchronization** under **Settings**. The module generates the push credential and registers your receiving address with the platform. The address, `/veratag/v1/push-api/receive`, must use HTTPS, be reachable from the platform, and not redirect. Push does not need the scheduled task, and the scheduled pull then acts as a regular catch-up.

<details>
<summary><strong>Push returns 401 Unauthorized? The <code>Authorization</code> header must reach the application</strong></summary>

The platform authenticates each push with `Authorization: Bearer <secret>`. Make sure that reverse proxies, firewalls and CDNs in front of your site pass this header on unchanged and never cache push responses. ApostropheCMS would otherwise treat the header as one of its own login tokens, so the module sets it aside on the receiving route only.

Behind a proxy that terminates HTTPS, set `APOS_BASE_URL` to the public `https` address so that your site knows it.

</details>

### 5. Configure disclosure language

After the first successful synchronization, **Settings** offers the visitor disclosure language:

- **Site-preferred:** Use the locale of the page being viewed.
- **Visitor-preferred:** Follow the languages of the visitor's browser.

In both cases the configured fallback language is used when no suitable translation is available. A disclosure is shown only when its texts are complete in the fallback language.

### 6. Review the result

Use the **Content** page to review synchronized content and disclosure state. On your site, the module supplies the disclosure data registered for a page's address, and the vera[tag] render script draws the disclosures for visitors.

![Example of a vera[tag] disclosure displayed on an ApostropheCMS site](docs/images/apostrophecms-frontend.png)

If nothing appears, check on the **Content** page that the page URL matches, including `https` and the host name, and that the render script was fetched successfully.

---

## How it works

The module connects your site to the matching vera[tag] channel. Disclosure information is managed in the vera[tag] platform, synchronized into MongoDB, and used to render the relevant disclosures for visitors.

```mermaid
flowchart TD
    A["vera[tag] platform<br/>Channel & disclosure configuration"]
    B["Scheduled pull<br/>ApostropheCMS → vera[tag]"]
    C["Optional authenticated push<br/>vera[tag] → ApostropheCMS"]
    D["ApostropheCMS module<br/>Disclosure records in MongoDB"]
    E["Page request<br/>Match address & language"]
    F["Frontend renderer<br/>Visitor-facing disclosures"]

    A --> B
    A --> C
    B --> D
    C --> D
    D --> E
    E --> F

    classDef platform fill:#002255,color:#fff,stroke:#002255;
    classDef process fill:#F0F6FF,color:#002255,stroke:#99C2FF;
    classDef output fill:#0066FF,color:#fff,stroke:#0066FF;
    class A platform;
    class B,C,D,E process;
    class F output;
```

**Behind the scenes:**

1. **Connect** — An administrator configures domain verification and saves the channel API key.
2. **Synchronize** — A scheduled task fetches disclosure data when it is due; an optional authenticated push endpoint accepts platform-originated changes.
3. **Store** — The module keeps disclosure and synchronization records, and the render scripts, in its own MongoDB collections. No writable renderer folder is needed.
4. **Resolve** — On a page request, the module selects the disclosure data for the page address and determines the language according to the configured mode.
5. **Render** — It adds the disclosure data to the page's head and the render script to its body; the script is served from your own site.

**Removing the connection** under **Settings** asks the platform to remove the push configuration, then deletes the locally stored disclosures, credentials, settings and render scripts. Remote disclosure content is not deleted.

For further implementation detail, inspect [`src/server/sync/`](src/server/sync/), [`src/server/serving/`](src/server/serving/) and [`src/server/persistence/`](src/server/persistence/).

---

## Built for transparency

This repository contains the **readable TypeScript implementation**, the **React/TypeScript admin UI source**, the **public release builder**, and a **version-locked npm dependency graph**.

| What you can inspect | Where |
| :-- | :-- |
| Module entry point, routes and tasks | [`index.js`](index.js) · [`src/server/admin/`](src/server/admin/) |
| Synchronization and push receiver | [`src/server/sync/`](src/server/sync/) |
| Page output, language selection and render scripts | [`src/server/serving/`](src/server/serving/) |
| Persistence, credential encryption and schema | [`src/server/persistence/`](src/server/persistence/) |
| Communication with vera[tag] and payload decoding | [`src/server/backend/`](src/server/backend/) · [`src/server/core/`](src/server/core/) |
| Admin bar entry and page integration | [`ui/apos/`](ui/apos/) · [`views/`](views/) |
| React admin UI and styles | [`src/ui/admin/`](src/ui/admin/) |
| Public, standalone ZIP builder | [`scripts/build-zip-release.mjs`](scripts/build-zip-release.mjs) |
| Third-party dependencies and licenses | [`package-lock.json`](package-lock.json) · [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt) |

### Security and service boundaries

- The module communicates with the vera[tag] backend over **HTTPS**, only with the fixed service addresses built into the release.
- The API key and the push credential are stored **encrypted** with a deployment key, `VERATAG_ENCRYPTION_KEY`, that is not stored in the repository or the database.
- Administration requests require a signed-in user with the **admin** role and ApostropheCMS's own cross-site request forgery protection. The push receiver uses a separate credential check and an explicit enable switch.
- The module can serve a **publicly reachable verification file** so the platform can verify continued site control.
- Render scripts are checked before they are stored, and are served from your own site.
- An active connection requires the external vera[tag] service. It is **not** a standalone disclosure-management platform.

> **Handling credentials:** Never put real API keys, push secrets, verification tokens, or personal information in screenshots, GitHub issues, pull requests, or example configuration files.

Before deploying, also review the applicable vera[tag] service terms and privacy documentation provided by Kladero GmbH.

---

## Build from source

Want to verify the public source or create your own release ZIP? The repository includes everything needed for the **public release build**.

### Prerequisites

- **Node.js 24** with npm, and **Docker**, running Linux containers
- An internet connection for the initial npm and container image downloads

The ZIP is built in a container with Node.js 24, so the result does not depend on your local toolchain.

### Build commands

```bash
# Install the exact dependencies from package-lock.json
npm ci

# Optional: lint the React/TypeScript admin UI
npm run lint:ui

# Compile the admin UI and the server code, and create the release ZIP
npm run zip:release
```

**Output**

```text
dist/
└── veratag-apostrophecms-module-<version>.zip
```

<details>
<summary><strong>What's inside the generated ZIP?</strong></summary>

```text
veratag-apostrophecms-module/
├── index.js                       # Module entry point
├── package.json
├── lib/                           # Compiled server code
├── assets/                        # Compiled admin UI and brand assets
├── views/                         # Page integration
├── ui/apos/                       # Admin bar icon
├── LICENSE
├── TRADEMARKS.md
└── THIRD_PARTY_NOTICES.txt
```

</details>

<details>
<summary><strong>How reproducible is the release build?</strong></summary>

- `npm ci` installs dependency versions locked in `package-lock.json`.
- The container pins the Node.js version.
- The Node.js ZIP writer sorts entries, normalizes text line endings, and uses fixed ZIP timestamps, so identical packaged inputs yield identical ZIP bytes.

</details>

### Repository map

```text
.
├── index.js                     # Module entry point
├── src/
│   ├── server/                  # Module implementation (TypeScript)
│   │   ├── admin/
│   │   ├── backend/
│   │   ├── config/
│   │   ├── core/
│   │   ├── persistence/
│   │   ├── serving/
│   │   └── sync/
│   └── ui/admin/                # React + TypeScript + Vite
├── lib/                         # Compiled server code
├── ui/apos/                     # Admin bar icon
├── views/                       # Page integration
├── assets/                      # Brand assets, icons, fonts and compiled admin UI
├── scripts/                     # Standalone public release builder
├── docs/                        # Changelog and README images
├── package.json                 # Build scripts and module version
├── package-lock.json            # Locked npm dependency graph
├── LICENSE
├── TRADEMARKS.md
└── THIRD_PARTY_NOTICES.txt
```

---

## FAQ

<details>
<summary><strong>Is a vera[tag] account required?</strong></summary>

Yes. The module connects an ApostropheCMS site to a channel on the external vera[tag] platform. You need the relevant channel and API key to synchronize disclosures.

</details>

<details>
<summary><strong>Do I need to enable push synchronization?</strong></summary>

No. Pull synchronization runs independently. Push synchronization is an optional mechanism for receiving platform changes more directly.

</details>

<details>
<summary><strong>Do disclosures update automatically?</strong></summary>

Yes, once the one-time setup is done. The scheduled task runs every minute and pulls the disclosures every 45 minutes. Without that task, no scheduled pull happens. Push updates arrive without it, once push is enabled and configured.

</details>

<details>
<summary><strong>Why does the module need a MongoDB replica set?</strong></summary>

The module updates several collections at once and relies on transactions to keep them consistent, and MongoDB supports transactions only on replica sets. A single-node replica set is enough.

</details>

<details>
<summary><strong>Why are some disclosures not shown?</strong></summary>

A disclosure appears only when it is mapped to the current page address, has a usable configuration and render script, and its texts are complete in the fallback language. Custom layouts must also keep the native `head` and `body` slots. The **Content** page shows the state of each item.

</details>

<details>
<summary><strong>Does my server need Node.js?</strong></summary>

Yes. The module runs inside your existing ApostropheCMS application, which is a Node.js application. Docker is needed only to rebuild the public release.

</details>

<details>
<summary><strong>What happens if my module version is no longer supported?</strong></summary>

The admin UI checks compatibility with the vera[tag] backend. When the backend reports an unsupported version, the module shows an update-required screen instead of the normal pages.

</details>

---

## Contributing and reporting issues

Source transparency is an important part of vera[tag]. You can inspect the implementation, reproduce the release build, and use this repository to discuss code-level issues or potential improvements. Please [open an issue](https://github.com/kladero-official/veratag-apostrophecms-module/issues) for bug reports. See [`docs/CHANGELOG.md`](docs/CHANGELOG.md) for release notes.

For a useful report, include your ApostropheCMS and Node.js versions, the vera[tag] module version, the affected admin page or feature, and steps to reproduce the problem. **Redact all credentials and personal data.**

**Security issues:** Please report suspected vulnerabilities privately to Kladero GmbH through the [official company website](https://kladero.com), rather than publicly disclosing exploit details in an issue.

## Licensing and trademarks

The module is published under the **GNU General Public License, version 2 or later**. See [`LICENSE`](LICENSE) for the complete license text. ApostropheCMS itself is a separate product with its own license.

Additional details:

- [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt) lists relevant third-party components and their licenses.
- [`TRADEMARKS.md`](TRADEMARKS.md) explains the trademark and branding status of **vera[tag]** and **Kladero**.
- The module is an integration with the separately operated vera[tag] service. Publishing the module source does not mean that the service itself is part of this repository.

---

<div align="center">
  <img src="docs/images/vera-tag-wordmark.svg" alt="vera[tag]" width="155">
  <p><strong>Content transparency, connected.</strong></p>
  <p>
    Developed and maintained by <a href="https://kladero.com"><strong>Kladero GmbH</strong></a>.<br>
    <a href="https://vera-tag.com">vera-tag.com</a>
  </p>
</div>
