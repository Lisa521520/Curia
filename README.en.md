<!-- Modified for Curia; see MODIFICATIONS.md. -->
<div align="center">

<img src="docs/branding/curia-icon-app.png" alt="Curia" width="72" />

# Curia

### Give different AI models a job in the same conversation

Use the CLIs and models you already have to split a job across agents. Ask one to review code and another to design tests. Their findings come back to the original chat, where you can turn the decision into a task and review the changes.

[![Release](https://img.shields.io/github/v/release/Lisa521520/Curia)](https://github.com/Lisa521520/Curia/releases/latest) [![Windows x64](https://img.shields.io/badge/Windows-x64-356579)](https://github.com/Lisa521520/Curia/releases/latest) [![Apache License 2.0](https://img.shields.io/badge/license-Apache--2.0-647268)](LICENSE)

[Download](#download) · [Quick start](#quick-start) · [Multi-provider chat](#models-from-multiple-providers-in-one-chat) · [Team workflows](#team-workflows) · [Agent connections](#agent-connections) · [FAQ](#faq)

[简体中文](README.md) · **English**

</div>

Curia is an independently maintained Windows desktop workbench based on [Antumi](https://github.com/flyhero/antumi) v0.22.3.

[![Full-window recording of assigning work to multiple models and receiving their results in one Curia chat](docs/assets/curia-multi-model-demo.webp)](docs/assets/curia-multi-model-demo.webp)

In this recording, DeepSeek checks CSV quoting, Kimi proposes a line-break test, and Qwen checks zero values. The results return to the same chat. Waiting time is shortened. [View the full-size recording](docs/assets/curia-multi-model-demo.webp)

<a id="two-agents-in-one-chat"></a>
<a id="four-model-families-in-one-chat"></a>

## Models from multiple providers in one chat

Before shipping a CSV export, give one model the numeric and empty-field cases, another the quoting rules, and a third the line endings. In the chat composer, choose **+ → Delegate work** and select an agent, provider, model and permission level. The cards show which assignments are running, which need your input and which have returned results.

Choose a combination that fits your task and accounts. In another run, we also used Codex to delegate numeric checks to GPT. [Full-window screenshot of the completed assignments](docs/assets/curia-multi-model.png)

## Team workflows

When the same people or roles keep working together, save them as a team. Start a discussion when the decision is open, or assign a task when you know what to deliver. Click a screenshot to see the full window.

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
2. **Connect a model.** Restart Curia and enable the CLI in Settings → External agents. Use its local configuration, or add your endpoint and key in Settings → Model providers, select the model and choose **Save and test**.
3. **Send a first message.** Click **+** in the conversation sidebar, open a single chat and check the provider and model shown in the composer. Send “Reply with CONNECTED.” Once the reply arrives, try delegating a small assignment.

```powershell
npm install -g pnpm@12.5.1
npm install -g @deepseek-ai/dsh@0.2.2-rc.5
```

[Setup walkthrough](docs/GETTING-STARTED.en.md) · [DSH troubleshooting (Chinese)](docs/DEEPSEEK.md)

## Agent connections

Curia launches agents through local CLIs. This version includes adapters for Codex, DeepSeek Harness, Claude Code, Cursor, OpenCode, Pi, Antigravity, ZCode, Kimi Code, Gemini CLI, CodeBuddy, CodeArts, TRAE CLI and omp. Install and authorize the CLI you want, then check its status in Settings → External agents. Models, tools and permission modes depend on that CLI and its provider.

<details>
<summary>Other models tested in this setup</summary>

In a Windows verification run, 14 model IDs completed read-only assignments. Other successful calls in that setup included the following models.

- **Codex** — `gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `gpt-6-sol`, `gpt-6-luna`, `gpt-5.6-luna`
- **DeepSeek Harness** — `deepseek-v4-pro`, `qwen3.8-max`, `qwen4-max`

Codex rejected three additional catalog entries at dispatch: `gpt-5.6-sol`, `gpt-5.6-terra` and `gpt-5.5`. Model availability depends on the local CLI, provider and account. The IDs above are the values reported by the runners during this test.

</details>

## More you can do

| When you want to… | In Curia |
| --- | --- |
| Pick up an earlier idea | Browse chats by project or search session history. Branch from a reply to explore another approach. |
| Give an agent context | Type `@` to reference a file, project, chat, agent or team. Open a delivered file from the end of a reply. |
| Check the work yourself | Inspect files and Git diffs, run tests in the terminal, find a development service in Ports and preview it in the built-in browser. The project picker accepts Windows and WSL folders. |
| Manage runs and usage | Set concurrency and notifications, handle approval requests in the conversation and inspect usage and reset times for accounts that report them. |
| Make the workspace comfortable | Remap shortcuts, import or export a theme and set separate interface, reading and code font sizes. Windows 11 supports a translucent Mica sidebar. |

<details>
<summary>View appearance settings</summary>

![Color mode, theme, font and sidebar preferences](docs/assets/curia-appearance.png)

</details>

## FAQ

**Which models can share a chat?**

Choose an agent in the composer or delegation dialog to see its available providers and models. You can combine different CLIs, or use one CLI with multiple providers. The recorded model IDs above describe one tested setup.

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
