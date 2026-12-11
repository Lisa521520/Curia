<!-- Modified for Curia; see MODIFICATIONS.md. -->
<div align="center">

<img src="docs/branding/curia-icon-app.png" alt="Curia" width="80" />

# Curia

**Put multiple AI agents to work in one chat, a group discussion or a project task on Windows.**

[Download for Windows x64](https://github.com/Lisa521520/Curia/releases/latest) · [Getting started](docs/GETTING-STARTED.en.md) · [简体中文](README.md)

</div>

Curia is an independently maintained Windows desktop derivative of [Antumi](https://github.com/flyhero/antumi), based on Antumi v0.22.3. [Upstream revision and Curia changes](MODIFICATIONS.md)

Curia brings locally installed agent CLIs such as DeepSeek Harness (DSH) and Codex into one desktop workspace. Ask one agent to read the code, have a team compare approaches, then give the agreed change to the same team as a task. Open the task to see its conversation, Git changes and review status together.

![Four completed assignments in one chat, showing model IDs and returned results](docs/assets/curia-multi-model.png)

[Single-chat demo](#four-model-families-in-one-chat) · [Quick start](#quick-start) · [Chat and references](#chat-and-references) · [Agents and teams](#agents-and-teams) · [Group discussions](#group-discussions) · [Tasks and review](#tasks-and-review) · [Project tools](#project-tools) · [Providers and settings](#providers-and-settings)

<a id="two-agents-in-one-chat"></a>

## Four model families in one chat

We asked four models to review different parts of a CSV export. Each assignment started in the same single chat. Codex ran the GPT assignment, and DeepSeek Harness ran the other three using the selected providers. The screenshot above shows all four results returned.

| Model reported by the runner | Assignment | What came back |
| --- | --- | --- |
| OpenAI · `gpt-6.2-astra` | Numbers and missing values | Compare a zero and a missing value in the same column. They should export as `0` and an empty field respectively. |
| DeepSeek · `deepseek-flash` | Escaping | Try commas, quotes and line breaks. Check that embedded quotes are doubled and fields stay in their columns. |
| Moonshot AI · `kimi-k3.1-pro` | Line breaks | Check record endings and confirm a quoted multiline field stays in a single record. |
| Alibaba Qwen · `qwen3.8-flash` | Column order | Compare the exported header with the columns on screen, in order. |

To try it, open a single chat and select **+ → Delegate work**. Choose an enabled agent, provider and model, then give it a specific question. Repeat for each assignment. Open a card for details or continue the conversation using the returned results.

<details>
<summary>Other models tested in this setup</summary>

In the same Windows setup, 14 distinct model IDs completed read-only assignments. In addition to the four above, the successful IDs were:

- **Codex** — `gpt-6.2-sol`, `gpt-6.1-terra`, `gpt-6.1-sol`, `gpt-6-astra`, `gpt-6-sol`, `gpt-6-luna`, `gpt-5.6-luna`
- **DeepSeek Harness** — `deepseek-v4-pro`, `qwen3.8-max`, `qwen4-max`

Codex rejected three additional catalog entries at dispatch: `gpt-5.6-sol`, `gpt-5.6-terra` and `gpt-5.5`. Model availability depends on the local CLI, provider and account. The IDs above are the values reported by the runners during this test.

</details>

<details>
<summary>Earlier two-agent run, from dispatch to completion</summary>

![Codex and DeepSeek Harness working on two assignments in the same chat](docs/assets/curia-delegation-running.png)

![The same chat after both real calls completed, with model names and returned results](docs/assets/curia-delegation-complete.png)

</details>

## Quick start

1. On Windows 11 x64, download the installer and its matching `SHA256SUMS`. Compare the installer hash using `Get-FileHash -Algorithm SHA256` in PowerShell before running it. [Latest release](https://github.com/Lisa521520/Curia/releases/latest)
2. Set up one agent CLI with access to a model. Existing Codex users can use their CLI login. For the tested DSH setup, install Node.js 24.x (24.9.0 or later) and run the two commands below.
3. Restart Curia and enable the detected CLI in Settings → External agents. Choose the provider and model in the new chat composer. To use your own API key, add the endpoint in Settings → Model providers and select **Save and test** first.
4. Click **+** in the conversation sidebar, choose a single chat and send “Reply with CONNECTED.” You can chat without adding a project. Add a Git repository when you want to try a worktree task.

```powershell
npm install -g pnpm@12.5.1
npm install -g @deepseek-ai/dsh@0.2.2-rc.5
```

DSH prepares a dedicated runtime on first use. See the [setup walkthrough](docs/GETTING-STARTED.en.md) and [DSH troubleshooting notes (Chinese)](docs/DEEPSEEK.md).

## Chat and references

- **Pick up work by project.** The sidebar groups conversations by project. Collapse it to an icon rail, search your session history or branch from a reply to explore a different approach.
- **Bring context into a message.** Type `@` to choose an agent, team, file, project or conversation. Use the **+** menu in the composer to delegate part of the work.
- **Inspect what a turn produced.** Review tool activity, approvals and change summaries. Open files listed as deliverables at the end of a reply. Available execution modes, models and usage details depend on the agent.

## Agents and teams

Save a recurring role under **My agents**. For example, give a code reviewer read-only capabilities, a model and review instructions, then start a chat from the agent list. Each agent can use one of 100 selectable icons.

A team can include saved agents and independently configured members, each with a provider, model and responsibilities. Assign a chair and reuse the team for discussions or project tasks. Team icons come in ten group designs and ten color variants.

![A saved team with a chair responsible for development and testing and a read-only analyst](docs/assets/curia-team.png)

## Group discussions

![Two agents in a roundtable discussion with the chair and analyst listed on the right](docs/assets/curia-workspace.png)

| Format | When to use it |
| --- | --- |
| Roundtable | Collect independent views and have the chair summarize agreements and differences. |
| Draft and review | Produce a draft and ask other members to review it. |
| Parallel research | Split a question into investigations and combine the findings into a report. |

Choose **Group chat** when starting a conversation, then select the team, format and round limit. Attach images or files, follow each member’s progress or request an early summary. From the report, follow up with a member, start a draft or create a task with the same team.

## Tasks and review

Suppose a team agrees to change an export feature. Create a task from the conclusion, choose the project and executor, and give the reviewer a concrete acceptance criterion such as “The exported column names match the example.”

1. **Plan the work.** Describe the task and add dependencies where needed. Search, filter or sort the list, or switch to the board to see pending, running, in-review and completed work.
2. **Start a run.** Choose an agent or team, provider and permission mode. Start with a plan or execute with approval prompts. A Git task can make changes in its own worktree.
3. **Review the result.** Open the task conversation to inspect replies and deliverables. Submit it for review, check commits and changes against the starting point, then mark it complete.

![The four-column task board with a completed example task](docs/assets/curia-tasks.png)

## Project tools

| Toolbar entry | Use it to |
| --- | --- |
| Files | Browse project files and inspect source or deliverables mentioned in a reply. |
| Git | Inspect repository status and diffs, including changes in a task worktree. |
| Browser | Open documentation or a local preview alongside a conversation. |
| Terminal | Run project commands and check the test results an agent reported. |
| Ports | Find listening development services across sessions or narrow the list to the current task or chat. |

The project picker supports Windows and WSL folders. The development service runner can also use a configured DSH Desktop plugin when available.

## Providers and settings

- **Model access.** Use a CLI’s local configuration or add a compatible provider, choose its API protocol, fetch models and test the connection. Model choices, reasoning levels and image support depend on the agent and provider.
- **Permissions and usage.** Set concurrency limits and select an available permission mode at launch. For accounts that report usage, open the status bar to inspect quota periods and reset times.
- **Desktop preferences.** Configure notifications, remap keyboard shortcuts and set interface, reading and code font sizes independently. Import or export a theme and enable a translucent Mica sidebar on Windows 11.

<details>
<summary>View appearance settings</summary>

![Color mode, theme, font and sidebar preferences](docs/assets/curia-appearance.png)

</details>

## Local data and model services

Curia stores conversations and configuration under `%USERPROFILE%\.antumi-lite` by default. DSH uses a dedicated `antumi-lite` profile. The installer supplies the application and its default interface. Each user connects their own accounts, projects and provider credentials. Model calls send the necessary request context to the chosen service and use that account’s billing terms.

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
