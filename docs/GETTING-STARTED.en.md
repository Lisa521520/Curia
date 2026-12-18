<!-- Modified for Curia; see MODIFICATIONS.md. -->
# Getting started with Curia

[Home](../README.en.md) · [简体中文](GETTING-STARTED.md)

This guide starts with a fresh Windows x64 installation. Windows 11 x64 is the current release-validation environment. You do not need an existing chat, team, project or maintainer configuration. Get the application and at least one external CLI working before trying collaborative discussions and tasks.

## 1. Download and install

1. Open [Curia Releases](https://github.com/Lisa521520/Curia/releases).
2. Download the `Curia-<version>-windows-x64.exe` installer and `SHA256SUMS`. The automatically generated source ZIP is not an installer.
3. Open PowerShell in the download directory and compare the calculated hash with the checksum file's matching entry (it is plain text and can also be opened in Notepad):

   ```powershell
   Get-Content .\SHA256SUMS
   Get-FileHash -Algorithm SHA256 -Path ".\Curia-*-windows-x64.exe"
   ```

4. If the hashes agree, run the installer and open Curia from the Start menu. If Windows displays a signing or source warning, verify the origin and checksum before deciding whether to proceed. Do not disable system protections.
5. Open Settings (bottom-left), then External agents. Installing Curia does not install, sign in to, or authorize any model.

## 2. Install an external CLI

Curia bundles its application runtime, not the external agents. Install Node.js 24.x, version 24.9.0 or newer, from the [official Node.js website](https://nodejs.org/). Restart PowerShell after changing Node or PATH. For Git projects and worktrees, install [Git for Windows](https://git-scm.com/download/win).

```powershell
node --version
npm --version
git --version
```

Git is needed for relevant project and worktree operations; an initial chat can be started without a project.

### 2.1 DeepSeek Harness (DSH)

The currently validated DSH version is `0.2.2-rc.5`. Install the pinned CLI:

```powershell
npm install -g pnpm@12.5.1
npm install -g @deepseek-ai/dsh@0.2.2-rc.5
pnpm --version
dsh --version
```

Restart Curia. In Settings → Agents, detect and enable DeepSeek Harness. Click Check local models to list local models; the first check may prepare the runtime and download dependencies. It does not send a chat message.

Detecting the CLI does not prove that an account is signed in, a provider is authorized or a model actually responds. If no models are listed, check your own DSH provider configuration or configure a compatible provider in Curia. DSH desktop 0.2.2-rc.5 and newer can be used directly on Windows; older desktop versions need the standalone npm CLI above. Do not assume an unvalidated alpha release is compatible.

See [the DSH integration notes](DEEPSEEK.md) (Chinese) and the [official DeepSeek Harness repository](https://github.com/deepseek-ai/deepseek-harness). Curia prepares its dedicated profile when needed; do not copy a maintainer's populated profile, credentials or caches.

### 2.2 Codex (optional)

```powershell
npm install -g @openai/codex
codex --version
codex login
```

Complete Codex's own authorization, restart Curia, then detect and enable Codex under Settings → Agents. An existing supported local configuration may also be used. DSH can be used without Codex and vice versa. See [OpenAI Codex](https://github.com/openai/codex).

## 3. Configure model access

**Use an existing CLI configuration:** if a CLI already has suitable credentials and models, use Local configuration when creating a chat. The provider selector may be absent if the local configuration is the only applicable option.

**Manage a separate provider in Curia:**

1. Open Settings → Providers → Add provider.
2. Choose a matching preset or Custom. Follow the provider's official instructions for the endpoint, your own API key, model ID, applicable agents, default model and required parameters. For a DeepSeek API key, use the [official DeepSeek platform](https://platform.deepseek.com/).
3. Select an applicable protocol (such as OpenAI Chat Completions, Responses, or Anthropic Messages). Not every external agent supports every protocol; do not force unsupported configurations.
4. Save and test. Connection testing can issue real model requests and incur charges. Read the results and correct any invalid endpoint, key, model or authorization.
5. Open a new conversation and choose the actually tested provider and model.

Presets offer convenience, not a guarantee of model availability. Verify against current provider documentation and a real response. Never paste keys or tokens into public issues, screenshots or chat messages.

## 4. Basic preferences

In Settings, adjust Appearance (mode, theme, accent, fonts, sizes and translucent sidebar), conversation notifications, Run & permissions, accounts and proxy settings if needed, session history and keyboard shortcuts.

For learning, start with an isolated directory and an approval-based, read-only or planning mode where supported by the selected agent. Review each approval rather than granting broad access. There is no need to fill every setting: at least one enabled agent, a valid provider and a successful real response is the minimum setup.

## 5. First individual chat

Use the conversation area's plus button to create an individual chat. Choose the enabled CLI, provider and model, and leave the project blank for a simple connectivity check. Send:

> This is a connection check. Reply only CURIA_OK. Do not call tools or modify files.

Wait for the actual reply. If sending fails, inspect the details, check the CLI, network, credentials, provider and selected model, and retry after fixing the cause. Opening a saved conversation, viewing session history, and opening the reference selector with `@` are useful UI checks; press Esc to close the selector when no reference is wanted.

## 6. Agents, teams and group discussions

Open Agents → My agents and create your own saved agent with a name, avatar, compatible external CLI, model, role and permissions. In Teams, create a simple analysis team with at least two configured members and a chair.

Create a new conversation in group mode. Choose the team and review discussion settings, rounds and discussion format. Try a non-sensitive topic, checking each participating member and the chair's summary. The installer deliberately does not include any maintainer team configurations or identities.

## 7. First task in a disposable project

After installing Git, create a new temporary Git repository. This example uses a new directory name; do not use a real work repository for the initial test:

```powershell
$demo = Join-Path $env:TEMP ("curia-demo-" + (Get-Date -Format yyyyMMddHHmmss))
New-Item -ItemType Directory -Path $demo
Set-Location $demo
git init
Set-Content -LiteralPath README.md -Value "# Curia demo"
git add README.md
git -c user.name="Curia Demo" -c user.email="demo@example.invalid" commit -m "Initial demo"
```

In Curia's Tasks page, create a small task for that repository. Select an enabled agent or team, valid provider/model and safe permission mode. Confirm the task before starting, and observe its project/worktree, execution status and approvals. A first test task can ask for the literal response TASK_OK and no file changes. Inspect the resulting changes and acceptance controls. Switch between the list and board to check navigation. After the test, delete only your own disposable records and repository if no valuable work remains.

Success is established by real replies and completed operations, not by a green installation indicator alone.

## 8. Troubleshooting and local data

- CLI not detected after installing: restart PowerShell and Curia, check PATH and the required Node version. DSH also needs pnpm.
- Provider configured but sending fails: verify the actual protocol, model ID, endpoint, key, balance and network. Check error details and retry after correcting the configuration.
- Initial runtime preparation may take a while; if it fails, check npm connectivity and pnpm and retry. Do not copy a maintainer's configuration.
- Curia defaults to `%USERPROFILE%\.antumi-lite` and uses DSH's dedicated `profiles/antumi-lite` in its DSH home. These are runtime data, not source to publish or casually delete.
- Report issues with the application version, CLI version, operating system, steps and redacted errors: [Curia Issues](https://github.com/Lisa521520/Curia/issues). No account tokens, private project contents or personal chat records should be published.

See [DSH notes](DEEPSEEK.md) and [third-party notices](THIRD_PARTY_NOTICES.md) for more.
