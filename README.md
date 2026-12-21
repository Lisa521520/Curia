<!-- Modified for Curia; see MODIFICATIONS.md. -->
<div align="center">

<img src="docs/branding/curia-icon-app.png" alt="Curia" width="72" />

# Curia

### 把已装好的 CLI，变成能协作、能验收的智能体工作台。

给 Codex、DeepSeek Harness 这些你已经登录的 CLI 一个统一的工作台：一条消息同时问多家模型，<br>把活委派给别的智能体、编成团队交叉验证，结论落成可验收的任务，每个任务一个独立 worktree。<br>主功能保留、上手更轻，Windows x64 一键安装，十四种 Agent 都能当底座。

[![Release](https://img.shields.io/github/v/release/Lisa521520/Curia)](https://github.com/Lisa521520/Curia/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Lisa521520/Curia/total?color=356579)](https://github.com/Lisa521520/Curia/releases)
[![Stars](https://img.shields.io/github/stars/Lisa521520/Curia?style=flat&color=8b7139)](https://github.com/Lisa521520/Curia/stargazers)
[![Build](https://img.shields.io/github/actions/workflow/status/Lisa521520/Curia/release.yml?branch=main&label=build)](https://github.com/Lisa521520/Curia/actions/workflows/release.yml)
[![Windows x64](https://img.shields.io/badge/Windows-x64-356579)](https://github.com/Lisa521520/Curia/releases/latest)
[![Linux backend](https://img.shields.io/badge/Linux%20backend-x64%20%7C%20ARM64-356579)](docs/REMOTE.md)
[![Apache License 2.0](https://img.shields.io/badge/license-Apache--2.0-647268)](LICENSE)

**[下载最新版](#下载) · [三分钟开始](#三分钟开始)** · [单聊与委派](#单聊与委派一条消息多家模型) · [它替你做什么](#它替你做什么) · [支持的 Agent](#支持的-agent) · [技能](#技能给智能体装上可复用的工作法) · [还能做什么](#还能做什么) · [常见问题](#常见问题)

**简体中文** · [English](README.en.md)

<p align="center">
  <a href="#支持的-agent" title="Codex"><img src="docs/assets/agents/codex.svg" alt="Codex" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="DeepSeek Harness"><img src="docs/assets/agents/dsh.svg" alt="DeepSeek Harness" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="Claude Code"><img src="docs/assets/agents/claude.svg" alt="Claude Code" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="Cursor"><img src="docs/assets/agents/cursor.svg" alt="Cursor" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="OpenCode"><img src="docs/assets/agents/opencode.svg" alt="OpenCode" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="Pi"><img src="docs/assets/agents/pi.svg" alt="Pi" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="Antigravity"><img src="docs/assets/agents/antigravity.svg" alt="Antigravity" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="ZCode"><img src="docs/assets/agents/zcode.svg" alt="ZCode" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="Kimi Code"><img src="docs/assets/agents/kimi.svg" alt="Kimi Code" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="Gemini CLI"><img src="docs/assets/agents/gemini.svg" alt="Gemini CLI" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="CodeBuddy"><img src="docs/assets/agents/codebuddy.svg" alt="CodeBuddy" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="CodeArts"><img src="docs/assets/agents/codearts.svg" alt="CodeArts" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="TRAE CLI"><img src="docs/assets/agents/trae.svg" alt="TRAE CLI" width="32" height="32" /></a>&nbsp;&nbsp;
  <a href="#支持的-agent" title="omp"><img src="docs/assets/agents/omp.svg" alt="omp" width="32" height="32" /></a>
</p>

<img src="docs/assets/curia-multi-model.png" alt="Curia 完整窗口：左侧会话栏、中间单聊委派卡片、右侧委派记录和底部输入框" />

**一句话看完：** 一条单聊同时调 GPT、DeepSeek、Kimi、Qwen，各派各的活，结果回到同一个会话；拿不准的交给团队交叉验证，定了方案就建任务验收。

</div>

Curia 源自 [Antumi](https://github.com/flyhero/antumi) v0.22.3，是保留主功能、更易上手的轻量版：去掉重度值班与平台接入的复杂度，留下单聊多模型、委派、团队、群聊和任务验收这条主线。

## 单聊与委派：一条消息，多家模型

终端里的 CLI 是你问一句它答一句。Curia 把多家模型放进同一个会话：按任务挑服务商和模型，一次派发、各自作答，结果自动回到原会话，不用在几个终端之间来回切。

| | |
|---|---|
| **单聊多模型** | 输入栏或委派窗口选智能体后列出可用服务商和模型；可以让不同 CLI 协作，也可以让同一个 CLI 走不同服务商。 |
| **保存为智能体** | 聊得顺手的会话右键「保存为智能体」，固定模型、审查要点和只读权限，下次直接复用；智能体有自己的头像库。 |
| **委派与团队** | 打 `@` 把一块活交给另一个智能体，结果回主会话；活大了编成团队，指定主持人，开发成员在独立 worktree 里做完交回验收。 |
| **群聊讨论** | 动手前先开群聊比较方案：各自作答、互相回应，主持人总结，可以从结论直接新建任务并沿用团队。 |
| **任务验收** | 列表或看板安排工作，写清依赖与验收条件；提交验收时核对文件、提交和差异，再标记完成。 |

<a href="docs/assets/curia-chat.png"><img src="docs/assets/curia-chat.png" alt="单聊实测：向 DeepSeek Harness 发送请回复连接成功，模型两秒回复连接成功，并显示用量" width="100%" /></a>

上图是一次真实单聊：选 DeepSeek Harness 与模型，发一句「请回复连接成功」，回复、耗时和用量都回到同一个会话。

会话右键还能复制 Session ID、导出完整会话或当前会话、移交给了另一个 Agent；菜单一次展开，不藏在滚动条后面。

<a href="docs/assets/curia-menu.png"><img src="docs/assets/curia-menu.png" alt="会话右键菜单：置顶、重命名、复制 Session ID、导出会话子菜单、保存为智能体、移交、归档、删除" width="100%" /></a>

聊得顺手的会话右键「保存为智能体」，就得到一个固定底座、模型与职责的智能体；在配置页继续写工作指令、调权限：

<a href="docs/assets/curia-agent-editor.png"><img src="docs/assets/curia-agent-editor.png" alt="配置智能体页：名称、擅长的工作与调用时机、工作指令" width="100%" /></a>

## 它替你做什么

下面四件事最常用，点图看大图。其余见[还能做什么](#还能做什么)，配置步骤都在[使用指南](docs/GETTING-STARTED.md)。

<table>
<tr>
<td width="38%" valign="middle">

### 一条单聊，调多家模型

按账号和任务挑组合：查资料给一家、审代码给另一家、设计用例再给一家。示例用了 GPT、DeepSeek、Kimi 和 Qwen，结果都回到同一个会话。

[单聊与委派](docs/GETTING-STARTED.md) · [模型服务商](docs/GETTING-STARTED.md#3-选择模型服务商)

</td>
<td width="62%">
<a href="docs/assets/curia-multi-model.png"><img src="docs/assets/curia-multi-model.png" alt="单聊多模型演示：一个会话里同时向多家模型派发任务，委派卡片显示各自进度" width="100%" /></a>
</td>
</tr>
<tr>
<td width="38%" valign="middle">

### 保存角色，编成团队

给代码审查员选好模型、写下审查要点、设为只读；再把审查员和开发成员编成团队、指定主持人，下次直接复用这套分工。

[团队](docs/ARCHITECTURE.md#团队) · [智能体](docs/ARCHITECTURE.md#智能体与委派)

</td>
<td width="62%">
<a href="docs/assets/curia-team.png"><img src="docs/assets/curia-team.png" alt="团队页面：审查员只读、开发成员可改，主持人负责拆分与把关" width="100%" /></a>
</td>
</tr>
<tr>
<td width="38%" valign="middle">

### 先讨论，再决定怎么做

圆桌讨论比较方案、起草评审打磨文稿、分工调研把问题拆开。可以附文件、追问指定成员、提前要求总结，再从结论建任务。

[群聊](docs/ARCHITECTURE.md#群聊) · [移交](docs/ARCHITECTURE.md#智能体与委派)

</td>
<td width="62%">
<a href="docs/assets/curia-workspace.png"><img src="docs/assets/curia-workspace.png" alt="群聊讨论演示：多个智能体各自作答互相回应，主持人给出总结" width="100%" /></a>
</td>
</tr>
<tr>
<td width="38%" valign="middle">

### 把结论交付为可验收的任务

看板或列表安排工作，写清依赖与验收条件；Git 任务在独立 worktree 中执行，验收时核对文件、提交和差异再合并。

[任务](docs/ARCHITECTURE.md#2-任务模型) · [工作树](docs/ARCHITECTURE.md#3-worktree-与-git)

</td>
<td width="62%">
<a href="docs/assets/curia-tasks.png"><img src="docs/assets/curia-tasks.png" alt="任务看板演示：任务带依赖与验收条件，提交验收时查看差异" width="100%" /></a>
</td>
</tr>
</table>

<details>
<summary><b>委派、团队、群聊怎么选</b></summary>

| | 委派 | 团队 | 群聊 |
|---|---|---|---|
| **适合** | 交出一块独立的活：审查、补测试、查根因 | 一件要拆开做的事 | 动手之前，先把方案聊清楚 |
| **开始** | 输入框打 `@`，选一个已就绪的 Agent 或存好的智能体 | 把任务交给一个团队 | 新建群聊，选 2–5 个 Agent 或智能体 |
| **改代码** | 只读分析，或在独立 worktree 里开发 | 开发成员改，主持人拆分、评审把关 | 都不改，只讨论 |
| **结果** | 自动回到主会话 | 都在同一个 worktree 里，等你验收 | 主持人总结，可以从结论新建任务 |

</details>

## 下载

安装包在[最新版本](https://github.com/Lisa521520/Curia/releases/latest)里，当前正式构建目标为 Windows 11 x64，自带运行环境，不需要 Node。

<details>
<summary><b>下载哪个文件、第一次打开要做什么</b></summary>

| 系统 | 下载以它结尾的文件 | 第一次打开 |
|---|---|---|
| Windows · x64 | `windows-x64.exe` | SmartScreen 拦一下，点「更多信息 → 仍要运行」 |

安装程序未签名。下载 `Curia-<版本>-windows-x64.exe` 和 `SHA256SUMS`，先核对再运行：

```powershell
Get-FileHash -Algorithm SHA256 .\Curia-<版本>-windows-x64.exe
```

把输出和 `SHA256SUMS` 里同名那行对照。按用户安装，不需要管理员权限；安装或升级后可用 `packages/desktop/scripts/verify-windows-install.ps1` 校验注册表与载荷，检出半安装。

</details>

## 三分钟开始

先装好并登录至少一个 Agent CLI。第一次打开时，Curia 会检查它们装没装、能不能用。

1. **准备一个智能体。** 已登录 Codex CLI 的用户可以沿用本机登录。首次使用 DeepSeek Harness（DSH），先装 Node.js 24.x（至少 24.9.0），再运行下面的命令。
2. **接通模型。** 重新打开 Curia，在「设置 → 智能体」检测并启用 CLI；或在「设置 → 服务商」添加自己的接口和 Key，选择模型点「保存并测试」。
3. **发第一条消息。** 点会话栏「＋」选「单聊」，确认输入栏显示所需服务商和模型，发送“请回复连接成功”。收到回复后就可以尝试委派。
4. **交一个小任务。** 侧栏「任务」点 +，选项目和执行者，写一句要改什么。Curia 建好独立 worktree，先出计划，你批准后它才改代码；做完在检查器看 diff 验收。

```powershell
npm install -g pnpm@12.5.1
npm install -g @deepseek-ai/dsh@0.2.2-rc.5
```

[完整上手指南](docs/GETTING-STARTED.md) · [DSH 接入与排障](docs/DEEPSEEK.md) · [配多个账号](docs/ARCHITECTURE.md#账号) · [连手机](docs/MOBILE.md#手机配对)

## 支持的 Agent

十四种：Codex、DeepSeek Harness、Claude Code、Cursor、OpenCode、Pi、Antigravity、ZCode、Kimi Code、Gemini CLI、CodeBuddy、CodeArts、TRAE CLI、omp。装了哪个用哪个，都能当底座，彼此能相互移交，也都能被 `@` 委派。

<details>
<summary><b>权限模式与模型从哪来</b></summary>

- 具体模型、工具和权限模式取决于该 CLI 及服务商；安装并授权所需 CLI 后，在「设置 → 智能体」查看检测结果。
- 权限模式统一为「计划模式 / 请求批准 / 自动批准 / 完全访问」；你自己聊的会话里「完全访问」不会默认选中，无人值守运行才一律放行。
- 也可以不走官方账号：在设置 → 服务商接入兼容接口或自定义接口，用自己的 Key；调用费用按该账号规则计算。
- 每种 Agent 怎么接进来，见[技术架构](docs/ARCHITECTURE.md)和[接入新的 Agent](docs/ARCHITECTURE.md#新增-agent)。

</details>

## 技能：给智能体装上可复用的工作法

技能是一份份 `SKILL.md` 工作指令包：把「怎么做代码审查」「怎么查专利」「怎么写 SOP」这类流程写成技能，智能体接到活时按技能办事，不用每次重新交代。

| | |
|---|---|
| **技能库与市场** | 从配置的技能仓库搜索、安装、更新技能；同名冲突、过大文件都会提示，更新会先给预览并停用已启用项等你确认。 |
| **按智能体装配** | 在智能体「能力与协作」里勾选附加技能与 MCP；默认沿用外部 CLI 自己的配置，也可改由 Curia 指定。只读智能体只拿声明为只读的 MCP 工具。 |
| **启用范围** | 技能的启用范围按智能体/会话设置，Agent 自己也能用「查看 / 搜索 / 安装技能、设置启用范围」这些工具自助管理。 |
| **存在本地** | 技能放在 `%USERPROFILE%\.antumi-lite\skills`，不读写 CLI 自带的记忆与配置。 |

<table>
<tr>
<td width="50%" valign="top">
<p><strong>我的智能体</strong><br /><sub>每个智能体固定底座、模型与职责，可开始会话、固定、归档</sub></p>
<a href="docs/assets/curia-agents.png"><img src="docs/assets/curia-agents.png" alt="我的智能体页：多个保存的智能体，各自绑定不同模型" width="100%" /></a>
</td>
<td width="50%" valign="top">
<p><strong>能力与协作</strong><br /><sub>装配技能、MCP、可委派对象与团队；默认沿用外部配置</sub></p>
<a href="docs/assets/curia-agent-capabilities.png"><img src="docs/assets/curia-agent-capabilities.png" alt="智能体能力与协作页：允许调用的智能体、团队、技能与 MCP 配置" width="100%" /></a>
</td>
</tr>
</table>

## 还能做什么

| | |
|---|---|
| **历史会话** | 侧栏按项目组织会话，支持搜索和日期范围检索；从一条回复创建分支，保留原思路再试另一条路。 |
| **交代上下文** | 输入框打 `@` 引用文件、项目、会话、智能体或团队；从回复末尾打开本轮交付的文件。 |
| **文件、终端、浏览器** | 顶部打开文件和 Git 看改动、开终端跑测试、用端口面板找开发服务、在内置浏览器预览；项目选择器支持 Windows 和 WSL 文件夹。 |
| **分屏** | 把另一个会话开在右侧并排，一边实现一边看另一个 Agent 的建议。 |
| **管理运行与用量** | 设置里调并发和通知，会话中处理审批；支持额度上报的账号在状态栏看用量和重置时间。 |
| **远程 Linux 后端** | 通过 SSH 或 WSL 把后端挪到 Linux，项目、智能体和任务在远端运行，界面留在本机。[说明](docs/REMOTE.md) |
| **手机与微信远程** | 手机配对后看会话、处理审批、发消息和文件；微信可操作已授权的会话。[说明](docs/MOBILE.md) |
| **待办与聊天命令** | Agent 记下要你之后做的事，在检查器勾掉；常用指令存成命令固定在输入框上方。 |
| **调整桌面外观** | 自定义快捷键、导入导出主题，分别设置界面、阅读和代码字号。 |

<a href="docs/assets/curia-appearance.png"><img src="docs/assets/curia-appearance.png" alt="设置常规外观页：颜色模式、主题、强调色、半透明侧边栏与不透明度" width="100%" /></a>

## 数据在哪

- **都在你的电脑上。** 任务、会话和设置存在 `%USERPROFILE%\.antumi-lite`。后端只监听 `127.0.0.1`，连它要带本机 token；打开手机连接后才另开给已配对手机用的端口。
- **密钥单独放。** 凭据存在权限受限的文件里，只交给对应服务商，不会返回给界面，也不会交给 Agent。
- **手机和电脑之间端到端加密。** 经自己的服务器中转时，服务器只转发它看不懂的密文。
- **智能体能做到哪一步，你来定。** 权限模式按会话/智能体设，要你确认的事只有你能答，委派出去的成员也一样。

细节见[技术架构](docs/ARCHITECTURE.md)、[手机端](docs/MOBILE.md)和[聊天平台接入](docs/CHANNELS.md#信任模型)。

## 常见问题

<details>
<summary><b>装好 Curia 后，模型从哪里来？</b></summary>

模型访问由外部 CLI 和你自己的账号提供，Curia 本身没有账号要注册。已有配置可直接使用；新增兼容服务商时需要自己的接口和凭据，调用费用按该账号规则计算。

</details>

<details>
<summary><b>Curia 和 Antumi 是什么关系？</b></summary>

Curia 是基于 Antumi v0.22.3 独立维护的轻量衍生项目：保留单聊多模型、委派、团队、群聊和任务验收这条主线，去掉重度值班与平台接入的复杂度，当前正式构建目标为 Windows x64。修改路径见[修改记录](MODIFICATIONS.md)，归属见[声明](NOTICE-Lite.txt)。

</details>

<details>
<summary><b>会改我 CLI 的配置吗？终端里还能照常用吗？</b></summary>

能照常用。多账号和服务商都是在每次启动 Agent 时注入环境变量，不改 Agent 自己的配置。终端里聊到一半的会话可以导进 Curia 接着聊。

</details>

<details>
<summary><b>关掉窗口，Agent 会停吗？</b></summary>

不会。Agent 在后台进程里运行，关掉窗口不打断它；界面崩溃也会自动重载而后台不受影响。电脑睡眠时不行：定时和预约这类运行要电脑醒着，状态栏可以保持唤醒。

</details>

<details>
<summary><b>WSL、远程 Linux 能用吗？</b></summary>

能。在设置 → 工作区 → 运行位置把后端挪到 WSL 发行版或一台 Linux 服务器上，任务、会话和 Agent 都在那边运行，界面留在本机。远程服务器经 SSH 连接。详见[远程后端](docs/REMOTE.md)。

</details>

<details>
<summary><b>怎么从源码运行？</b></summary>

需要 Node ≥ 22.13 和 pnpm 12.5.1，Windows x64 原生环境。

```powershell
git clone https://github.com/Lisa521520/Curia.git
cd Curia
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm dist:win
```

`ANTUMI_HOME` 指到一个测试目录可避免碰到真实数据。打包与发布见[维护与发布](docs/RELEASING.md)。

</details>

## 开发与贡献

安装包输出到 `packages/desktop/dist/`。[架构说明](docs/ARCHITECTURE.md) · [维护与发布](docs/RELEASING.md) · [更新日志](CHANGELOG.md) · [报告问题](https://github.com/Lisa521520/Curia/issues)

欢迎你一起来改进它，哪怕只是提一个 [issue](https://github.com/Lisa521520/Curia/issues)、改一处文档，动手之前可以先看一眼[参与贡献](CONTRIBUTING.md)。

<a href="https://github.com/Lisa521520/Curia/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=Lisa521520/Curia" alt="Curia 的贡献者" />
</a>

## 许可

Curia 以 [Apache License 2.0](LICENSE) 开源，是基于 Antumi v0.22.3 独立维护的衍生项目。[上游项目](https://github.com/flyhero/antumi) · [修改记录](MODIFICATIONS.md) · [归属声明](NOTICE-Lite.txt) · [第三方许可](docs/THIRD_PARTY_NOTICES.md)

## Star 趋势

<a href="https://www.star-history.com/?repos=Lisa521520%2FCuria&amp;type=date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=Lisa521520/Curia&amp;type=date&amp;theme=dark" />
    <img src="https://api.star-history.com/chart?repos=Lisa521520/Curia&amp;type=date" alt="Curia 在 GitHub 上的 Star 数量随时间的变化" />
  </picture>
</a>
