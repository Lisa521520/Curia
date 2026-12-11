<!-- Modified for Curia; see MODIFICATIONS.md. -->
<div align="center">

<img src="docs/branding/curia-icon-app.png" alt="Curia logo" width="96" />

# Curia

A desktop workbench for locally installed AI coding agents.

[简体中文](README.md) · English

[Download for Windows x64](https://github.com/Lisa521520/Curia/releases) · [Getting started](docs/GETTING-STARTED.en.md) · [Report an issue](https://github.com/Lisa521520/Curia/issues)

[![Release](https://img.shields.io/github/v/release/Lisa521520/Curia?style=flat-square)](https://github.com/Lisa521520/Curia/releases/latest) [![Windows x64](https://img.shields.io/badge/Windows-x64-52616b?style=flat-square)](https://github.com/Lisa521520/Curia/releases) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-52616b?style=flat-square)](LICENSE)

</div>

Curia brings installed agent CLIs into one desktop application for conversations, group discussions, saved agents, teams and tasks. It is an independently maintained derivative of [Antumi](https://github.com/flyhero/antumi), not an official product of Antumi, DeepSeek or OpenAI.

The current distribution targets **Windows x64**. Windows 11 x64 is the environment used for release validation; Windows 10, ARM64, macOS, Linux and other platforms are not presented as independently validated, supported releases.

![Curia group chat workspace](docs/assets/curia-workspace.png)

<sub>A demonstration conversation from a fresh installation, with a demonstration team; no maintainer conversations, accounts or projects are shown.</sub>

## What it does

- **Chat:** individual and group conversations, session history, message references, plans, approvals and progress.
- **Agents and teams:** save your own agent and team configurations, delegate work as needed, and choose from independent avatar collections.
- **Tasks:** list and board management, project and worktree integration, execution and acceptance.
- **Model access:** detect external CLIs, configure compatible model providers, choose models, and view available account or quota information, subject to the agent, provider and account.
- **Desktop experience:** themes, interface and reading fonts, keyboard shortcuts, conversation notifications, sidebars and in-window tools.

Curia does not include model credits, subscriptions or API keys. Users install or configure each external CLI and compatible provider themselves. A fresh installation does not include the maintainer's conversations, saved teams, project files or accounts.

<details>
<summary>More screenshots: task board and appearance settings</summary>

![Curia task board](docs/assets/curia-tasks.png)

![Curia appearance settings](docs/assets/curia-appearance.png)

</details>

## Download and install

1. Open [Releases](https://github.com/Lisa521520/Curia/releases).
2. Choose the matching `Curia-<version>-windows-x64.exe` installer (not GitHub's automatically generated Source code ZIP).
3. Download the release's `SHA256SUMS` and calculate the installer hash in PowerShell:
   ```powershell
   Get-Content .\SHA256SUMS
   Get-FileHash -Algorithm SHA256 -Path ".\Curia-*-windows-x64.exe"
   ```
   The checksum file has no extension and can also be opened in Notepad. Compare with its matching entry. Do not install the file if the hashes differ.
4. Run the installer and open Curia from the Start menu. A fresh data environment does not import the maintainer's data; upgrading may keep existing data on your own computer.

The desktop application includes its application runtime. **External CLIs such as DSH and Codex are separate dependencies**, not part of the installer. Follow [Getting started](docs/GETTING-STARTED.en.md) for the complete user flow.

> Safety: AI agents may run commands and read or modify project files. Choose directories you are permitted to access, review approvals and permission prompts, and start in a temporary project. Do not put personal API keys, account tokens or real project data in public issues, screenshots or repositories.

## Quick setup: DeepSeek Harness (DSH)

The currently validated DSH version is `0.2.2-rc.5`. Install Node.js 24.x (24.9.0 or newer) from the [official Node.js website](https://nodejs.org/), then run in PowerShell:

```powershell
node --version
npm --version
npm install -g pnpm@12.5.1
npm install -g @deepseek-ai/dsh@0.2.2-rc.5
pnpm --version
dsh --version
```

Restart Curia, open Settings → External agents, detect and enable DeepSeek Harness. Check local models to list models and prepare the runtime. Use an existing DSH local configuration, or add a legitimately compatible endpoint and your own API key in Settings → Model providers, then start a chat.

See the [DSH integration notes](docs/DEEPSEEK.md) (Chinese) for additional troubleshooting. [Official DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) is still in developer preview; newer prereleases are not presumed to be validated here.

## Connect Codex

Codex is installed and signed in separately. Run in PowerShell:

```powershell
npm install -g @openai/codex
codex --version
codex login
```

Complete Codex's own authorization flow, restart Curia, and detect and enable Codex in Settings → External agents. Existing compatible local provider configurations can also be used. Refer to the [official Codex project](https://github.com/openai/codex) for its authentication and supported configurations.

## Build from source

Install Node.js 24.x, Git, and the pnpm version declared in [package.json](package.json). On a Windows x64 development environment:

```powershell
git clone https://github.com/Lisa521520/Curia.git
cd Curia
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm dist:win
```

Windows build outputs are in `packages/desktop/dist/`. The desktop package version in `packages/desktop/package.json` and release tag identify the installer version. Source builds download build dependencies; users who only want to run Curia should download the installer from Releases.

## Local data and privacy

- Curia defaults to a separate data directory, `%USERPROFILE%\.antumi-lite`. Personal session records, settings and credentials are created during use, not source files to commit.
- DSH uses the dedicated `antumi-lite` profile, normally `%USERPROFILE%\.dsh\profiles\antumi-lite`. Do not publish a populated profile.
- Requests and necessary context may be sent to configured model providers, external CLIs or other services. Their authentication, billing and data handling are governed by their own terms and your configuration.
- Downloads from the same release use the same application code and default appearance. Personal data, customized settings, installed CLI versions, OS display behavior and account quotas can differ; distributing personal files is not a way to make environments identical.

## Community and license

Report problems via [Curia Issues](https://github.com/Lisa521520/Curia/issues), with the version, OS, reproduction steps and redacted screenshots.

Curia derives from [flyhero/antumi v0.22.3 (pinned source revision)](https://github.com/flyhero/antumi/commit/0e8f6737feb6c807ee729710136512e792ac267b) and is distributed under the [Apache License 2.0](LICENSE). See the [modifications](MODIFICATIONS.md), [attribution notice](NOTICE-Lite.txt), and [third-party notices](docs/THIRD_PARTY_NOTICES.md). Third-party names and logos identify compatible agents or acknowledge sources; they do not imply sponsorship or endorsement.
