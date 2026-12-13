<!-- Modified for Curia; see MODIFICATIONS.md. -->
<div align="center">

<img src="docs/branding/curia-icon-app.png" alt="Curia" width="72" />

# Curia

### A harness for AI agents to call each other and cross-check results

Use your configured CLIs and models to assign research, code review and test design to the right agents. Results come back to the original chat. Once you have a plan, you can turn it into a task, inspect the changes and approve the work.

[![Release](https://img.shields.io/github/v/release/Lisa521520/Curia)](https://github.com/Lisa521520/Curia/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Lisa521520/Curia/total?color=356579)](https://github.com/Lisa521520/Curia/releases)
[![Stars](https://img.shields.io/github/stars/Lisa521520/Curia?style=flat&color=8b7139)](https://github.com/Lisa521520/Curia/stargazers)
[![Build](https://img.shields.io/github/actions/workflow/status/Lisa521520/Curia/release.yml?branch=main&label=build)](https://github.com/Lisa521520/Curia/actions/workflows/release.yml)
[![Windows x64](https://img.shields.io/badge/Windows-x64-356579)](https://github.com/Lisa521520/Curia/releases/latest)
[![Linux backend](https://img.shields.io/badge/Linux%20backend-x64%20%7C%20ARM64-356579)](docs/REMOTE.md)
[![Apache License 2.0](https://img.shields.io/badge/license-Apache--2.0-647268)](LICENSE)

[Download](#download) · [Quick start](#quick-start) · [Multi-provider chat](#models-from-multiple-providers-in-one-chat) · [Team workflows](#team-workflows) · [Agent connections](#agent-connections) · [FAQ](#faq)

[简体中文](README.md) · **English**

</div>

Curia is a lightweight edition based on [Antumi](https://github.com/flyhero/antumi) v0.22.3. It keeps Antumi’s core features and makes them easier to get started with.

[![Full Curia window with a chat, delegation cards and the assignment history](docs/assets/curia-multi-model.png)](docs/assets/curia-multi-model.png)

<a id="two-agents-in-one-chat"></a>
<a id="four-model-families-in-one-chat"></a>

## Models from multiple providers in one chat

Give each model a different job, such as implementing a change and checking edge cases. Open a delegation card’s details to see its instructions, reported model and permissions. Filter by status or search for a member, model, instruction or result.

## Ask several models independently

Right-click selected text in a chat to ask in parallel, or press **Ctrl+K**, type `> parallel` and press Enter to start a new question. Choose 2 to 5 respondents. Set each provider, model, reasoning effort and perspective. Reusing a recent group copies only the member settings. Its topic, projects and shared instructions stay behind.

Each respondent answers once by default. **Then summarize** requests an additional turn in which the summarizer sees the replies. Charges may apply. You can replace recognizable credentials before sending. Check the question, shared instructions and roles yourself as well. Only share information with providers authorized to receive it.

If a respondent fails, automatic summarization pauses. Retry an individual answer or explicitly summarize the replies you have. With at least two successful replies, choose **Blind review** to shuffle the answers and hide the labels until you pick one. The wording can still reveal an author.

Clip two replies, press **Ctrl+K**, type `> clips` and select both replies to compare them line by line. Clips stay in this window until you disconnect or quit. The **Actions** tab in search also opens the work queue, command library and usage insights directly.

## Team workflows

AI agents can work as a team and check each other’s results. For recurring work, save their roles as a team, then choose whether to discuss the task or start working on it.

<table>
<tr>
<td width="42%" valign="middle"><strong>Save agents and teams</strong><p>Save a reviewer with a model, review instructions and read-only access. Group it with a developer, assign a chair and reuse those roles on the next job. Agents and teams have separate icon libraries.</p></td>
<td width="58%"><a href="docs/assets/curia-team.png"><img src="docs/assets/curia-team.png" alt="Save agents and teams" width="100%" /></a></td>
</tr>
<tr>
<td width="42%" valign="middle"><strong>Discuss the options</strong><p>Compare proposals in a roundtable, send a draft through review, or split a research question among members. Attach files, follow up with one member or request a summary. Create a task from the conclusion with the same team.</p></td>
<td width="58%"><a href="docs/assets/curia-workspace.png"><img src="docs/assets/curia-workspace.png" alt="Discuss the options" width="100%" /></a></td>
</tr>
<tr>
<td width="42%" valign="middle"><strong>Take a task through review</strong><p>Arrange work in a list or board and record dependencies and acceptance criteria. Run a Git task in its own worktree. At review time, inspect the conversation, files, commits and diff before marking it complete.</p></td>
<td width="58%"><a href="docs/assets/curia-tasks.png"><img src="docs/assets/curia-tasks.png" alt="Take a task through review" width="100%" /></a></td>
</tr>
</table>

## Download

On Windows 11 x64, download `Curia-<version>-windows-x64.exe` and `SHA256SUMS` from the latest release. The installer is unsigned. Use PowerShell’s `Get-FileHash -Algorithm SHA256` to check it against the matching entry before opening it. [Download for Windows x64](https://github.com/Lisa521520/Curia/releases/latest)

## Quick start

1. **Prepare an agent.** Codex CLI users can keep their existing sign-in. To start with DeepSeek Harness (DSH), install Node.js 24.x (at least 24.9.0) and run the PowerShell commands below.
2. **Connect a model.** Restart Curia and enable the CLI in Settings → Agents. Use its local configuration, or add your endpoint and key in Settings → Providers, select the model and choose **Save and test**.
3. **Send a first message.** Click **+** in the conversation sidebar, open a single chat and check the provider and model shown in the composer. Send “Reply with CONNECTED.” Once the reply arrives, try delegating a small assignment.

```powershell
npm install -g pnpm@12.5.1
npm install -g @deepseek-ai/dsh@0.2.2-rc.5
```

[Setup walkthrough](docs/GETTING-STARTED.en.md) · [DSH troubleshooting (Chinese)](docs/DEEPSEEK.md)

## Agent connections

Curia launches agents through local CLIs. This version includes adapters for Codex, DeepSeek Harness, Claude Code, Cursor, OpenCode, Pi, Antigravity, ZCode, Kimi Code, Gemini CLI, CodeBuddy, CodeArts, TRAE CLI and omp. Install and authorize the CLI you want, then check its status in Settings → Agents. Models, tools and permission modes depend on that CLI and its provider.

## More you can do

| Task | In Curia |
| --- | --- |
| Chat history | Browse chats by project or search session history. Branch from a reply to explore another approach. |
| Give an agent context | Type `@` to reference a file, project, chat, agent or team. Open a delivered file from the end of a reply. |
| Check the work yourself | Inspect files and Git diffs, run tests in the terminal, find a development service in Ports and preview it in the built-in browser. The project picker accepts Windows and WSL folders. |
| Manage runs and usage | Set concurrency and notifications, handle approval requests in the conversation and inspect usage and reset times for accounts that report them. |
| Remote Linux backend | Connect over SSH to run projects, agents and tasks on a Linux host. [Setup](docs/REMOTE.md) |
| Phone and WeChat access | Pair a phone to view chats, handle approvals and send messages or files. WeChat can operate authorized conversations. [Setup](docs/MOBILE.md) |
| Desktop appearance | Remap shortcuts, import or export a theme and set separate interface, reading and code font sizes. |

## FAQ

**Which models can share a chat?**

Choose an agent in the composer or delegation dialog to see its available providers and models. You can combine different CLIs, or use one CLI with multiple providers. The example above shows one such configuration.

**Where does model access come from?**

Connect a CLI with your existing account, or add a compatible endpoint with your own credentials. Model calls use that account’s billing terms.

**Where does Curia store my chats?**

The default directory for conversations and configuration is `%USERPROFILE%\.antumi-lite`. DSH uses a dedicated `antumi-lite` profile. The selected model service receives the context needed for each request.

## Development and contributions

To build the installer on Windows x64, install Git, Node.js 24.x and pnpm 12.5.1, then run the following commands.

```powershell
git clone https://github.com/Lisa521520/Curia.git
cd Curia
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm dist:win
```

The installer is written to `packages/desktop/dist/`. [Architecture](docs/ARCHITECTURE.md) · [Release workflow](docs/RELEASING.md) · [Changelog](CHANGELOG.md) · [Report an issue](https://github.com/Lisa521520/Curia/issues)

Curia is an independently maintained derivative of Antumi v0.22.3, distributed under Apache License 2.0. [Upstream project](https://github.com/flyhero/antumi) · [License](LICENSE) · [Modifications](MODIFICATIONS.md) · [Attribution](NOTICE-Lite.txt) · [Third-party notices](docs/THIRD_PARTY_NOTICES.md)
