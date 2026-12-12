<h1 align="left">
  <img src="resources/icon.png" alt="Gitorian app icon" width="96" height="96">
  <br>
  Gitorian
</h1>

Turn your week's work into a journal you can return to.

Gitorian is a desktop journal for developers. Review your Git commits, GitHub pull requests, GitLab merge requests and code reviews, then write about what you built and learned, with links back to the work. Autosave entries locally, search previous writing, and optionally publish to Notion.

[Download for Windows](https://github.com/XII-A/gitorian/releases/latest) · [Read the user guide](docs/user-guide.md) · [Report a bug or request a feature](https://github.com/XII-A/gitorian/issues)

## Downloads

Gitorian is an early app, with installers for **Windows 10/11 x64**. Open the [latest release](https://github.com/XII-A/gitorian/releases/latest), download the `.exe` installer under **Assets**, and run it. The source code archives are for development.

Installers are currently unsigned, so Windows or your browser may display a warning.

Packaged Windows installs support in-app updates. When an update is ready, choose **Update now** to save your writing, install, and restart. Back up your journal before updating.

Developers can build packages for macOS and Linux. Published installers currently target Windows.

## Write your first entry

1. **Install Git.** Download [Git](https://git-scm.com/downloads) if you don't already have it, and make sure it's available on your `PATH`.
2. **Add repositories.** Open **Settings > Repositories**, choose the folder containing your local Git repositories, and select the ones to track.
3. **Start writing.** Open a week, review the activity and diffs, and write an entry. Drafts save locally as you work.

Connect GitHub or GitLab in **Settings > Connections** to add remote activity and complete the setup checklist. Notion publishing is optional. See the [user guide](docs/user-guide.md) for images, repository settings, and integration setup.

## Your data and connections

Your journal lives on your computer. Gitorian has no app-operated journal storage or analytics service. The local journal database is **not encrypted**, so treat it and its backups as private.

- **GitHub and GitLab are optional.** Connect GitHub.com or GitLab.com for pull requests, merge requests and reviews. GitHub sign-in requests the broad `repo` permission, which includes write access. Gitorian uses it to read activity and diffs.
- **Notion is optional.** Publishing sends your entry, images, and citations to your chosen Notion destination. A hosted OAuth helper handles sign-in and credential refresh. Journal content travels directly from the desktop to Notion.
- **Backups are manual.** Use **Settings > Backup** to export your journal. Importing a backup replaces the journal on that device. Local drafts do not sync between devices.

Read the [data storage and privacy details](docs/user-guide.md#data-storage-and-privacy), [integration permissions](docs/user-guide.md#integration-setup-and-permissions), and [known limitations](docs/user-guide.md#known-limitations) before connecting work accounts or restoring a backup.

## For developers

Install the Node version in [`.nvmrc`](.nvmrc), pnpm 10.24.0 and Git. From the checkout, run `pnpm install --frozen-lockfile`, then `pnpm dev`. Development has a separate journal profile. Notion credentials are optional.

See [development and releases](docs/development.md), [focused tests and verification](docs/testing.md), [renderer](docs/frontend.md), [main process](src/main/README.md) and [Notion OAuth setup](docs/notion-oauth.md).

## Feedback and license

[Report bugs and suggest features on GitHub Issues](https://github.com/XII-A/gitorian/issues). Remove tokens, private repository details, journal content, and personal information from reports and screenshots. Do not attach your journal backup or application data directory.

Gitorian is MIT licensed. See [LICENSE](LICENSE) and [NOTICE](NOTICE) for bundled component attribution.
