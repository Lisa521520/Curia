<!-- Modified for Curia; see MODIFICATIONS.md. -->
<div align="center">

<img src="docs/branding/curia-icon-app.png" alt="Curia" width="72" />

# Curia

### AI相互调用、交叉验证Harness

用你已配置的 CLI 和模型，把查资料、审代码、设计用例分别交给合适的智能体。结果回到原会话，有了方案就能建任务、看改动、做验收。

[![Release](https://img.shields.io/github/v/release/Lisa521520/Curia)](https://github.com/Lisa521520/Curia/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Lisa521520/Curia/total?color=356579)](https://github.com/Lisa521520/Curia/releases)
[![Stars](https://img.shields.io/github/stars/Lisa521520/Curia?style=flat&color=8b7139)](https://github.com/Lisa521520/Curia/stargazers)
[![Build](https://img.shields.io/github/actions/workflow/status/Lisa521520/Curia/release.yml?branch=main&label=build)](https://github.com/Lisa521520/Curia/actions/workflows/release.yml)
[![Windows x64](https://img.shields.io/badge/Windows-x64-356579)](https://github.com/Lisa521520/Curia/releases/latest)
[![Linux backend](https://img.shields.io/badge/Linux%20backend-x64%20%7C%20ARM64-356579)](docs/REMOTE.md)
[![Apache License 2.0](https://img.shields.io/badge/license-Apache--2.0-647268)](LICENSE)

[下载](#下载) · [快速开始](#快速开始) · [单聊调用多家模型](#单聊调用多家模型) · [团队协作](#团队协作) · [接入智能体](#接入智能体) · [常见问题](#常见问题)

**简体中文** · [English](README.en.md)

</div>

Curia 源自 [Antumi](https://github.com/flyhero/antumi) v0.22.3，是基于复杂的Antumi基础上创作出的主功能保留、易于上手的轻量版。

[![Curia 完整窗口：左侧会话栏、中间单聊委派卡片、右侧委派记录和底部输入框](docs/assets/curia-multi-model.png)](docs/assets/curia-multi-model.png)

<a id="一条单聊调用两个智能体"></a>
<a id="一条单聊调用四家模型"></a>

## 单聊调用多家模型



可以一次性调用多个模型，根据模型不同来派发不同的任务以达到需求。这次示例用到了 GPT、DeepSeek、Kimi 和Qwen。你可以按自己的账号和任务选择组合。

## 团队协作

让AI进行团队协作，交叉验证准确性。把一项工作长期交给同一组人时，可以先保存角色，再决定要讨论还是直接执行。

<table>
<tr>
<td width="42%" valign="middle"><strong>保存常用的智能体与团队</strong><p>给代码审查员选好模型、写下审查要点、设为只读。再把审查员和开发成员编成团队，指定主持人，下次直接复用这套分工。智能体和团队各有自己的头像库。</p></td>
<td width="58%"><a href="docs/assets/curia-team.png"><img src="docs/assets/curia-team.png" alt="保存常用的智能体与团队" width="100%" /></a></td>
</tr>
<tr>
<td width="42%" valign="middle"><strong>先讨论，再决定怎么做</strong><p>用圆桌讨论比较方案，用起草评审打磨文稿，或用分工调研把问题拆开。可以附上文件、追问指定成员、提前要求总结，再从结论建任务并沿用团队。</p></td>
<td width="58%"><a href="docs/assets/curia-workspace.png"><img src="docs/assets/curia-workspace.png" alt="先讨论，再决定怎么做" width="100%" /></a></td>
</tr>
<tr>
<td width="42%" valign="middle"><strong>把结论交付为可验收的任务</strong><p>在列表或看板安排工作，写清依赖与验收条件。Git 任务可在独立工作树中执行。提交验收时，打开任务会话，核对文件、提交和差异，再标记完成。</p></td>
<td width="58%"><a href="docs/assets/curia-tasks.png"><img src="docs/assets/curia-tasks.png" alt="把结论交付为可验收的任务" width="100%" /></a></td>
</tr>
</table>

## 下载

在 Windows 11 x64 上，从最新发行版下载 `Curia-<版本>-windows-x64.exe` 和 `SHA256SUMS`。安装程序未签名，可用 PowerShell 的 `Get-FileHash -Algorithm SHA256` 对照同名条目核验后再运行。[下载 Windows x64 版](https://github.com/Lisa521520/Curia/releases/latest)

## 快速开始

1. **准备一个智能体。** 已登录 Codex CLI 的用户可以沿用本机登录。首次使用 DeepSeek Harness（DSH），先装 Node.js 24.x（至少 24.9.0），再在 PowerShell 中运行下面的命令。
2. **接通模型。** 重新打开 Curia，在「设置 → 智能体」检测并启用 CLI。沿用本机配置，或在「设置 → 服务商」添加自己的接口和 Key，选择模型并点击「保存并测试」。
3. **发第一条消息。** 点会话栏「＋」，选「单聊」，确认输入栏显示所需的服务商和模型，发送“请回复连接成功”。收到回复后，就可以尝试委派。

```powershell
npm install -g pnpm@12.5.1
npm install -g @deepseek-ai/dsh@0.2.2-rc.5
```

[完整上手指南](docs/GETTING-STARTED.md) · [DSH 接入与排障](docs/DEEPSEEK.md)

## 接入智能体

Curia 通过本机 CLI 启动智能体。当前版本包含 Codex、DeepSeek Harness、Claude Code、Cursor、OpenCode、Pi、Antigravity、ZCode、Kimi Code、Gemini CLI、CodeBuddy、CodeArts、TRAE CLI 和 omp 的适配。安装并授权所需的 CLI 后，在「设置 → 智能体」查看检测结果。具体模型、工具和权限模式取决于该 CLI 及服务商。



</details>

## 还能做什么

| 需要做的事 | 在 Curia 里怎么做 |
| --- | --- |
| 历史会话 | 侧栏按项目组织会话，历史会话支持搜索。从一条回复创建分支，可以保留原思路再试另一条路。 |
| 交代上下文 | 在输入框打 `@` 引用文件、项目、会话、智能体或团队。从回复末尾打开本轮交付的文件。 |
| 当场核对结果 | 在顶部打开文件和 Git 看改动，打开终端运行测试，用端口面板找到开发服务，在内置浏览器预览。项目选择器支持 Windows 和 WSL 文件夹。 |
| 管理运行与用量 | 在设置中调整并发和通知，在会话中处理审批。支持额度上报的账号可在状态栏查看用量和重置时间。 |
| 远程 Linux 后端 | 通过 SSH 连接 Linux，项目、智能体和任务在远端运行。[配置说明](docs/REMOTE.md) |
| 手机与微信远程 | 手机配对后查看会话、处理审批、发送消息和文件；微信可操作已授权的会话。[配置说明](docs/MOBILE.md) |
| 调整桌面外观 | 自定义快捷键、导入导出主题，分别设置界面、阅读和代码字号。 |


## 常见问题

**单聊能用哪些厂商的模型？**

在输入栏或委派窗口选择智能体后，Curia 会列出可用的服务商和模型。你可以让不同 CLI 协作，也可以让同一个 CLI 通过不同的服务商调用模型。上面的实测记录只描述那次配置。

**装好 Curia 后，模型从哪里来？**

模型访问由外部 CLI 和你自己的账号提供。已有配置可直接使用。新增兼容服务商时需要自己的接口和凭据，调用费用按该账号规则计算。

**聊天和配置存在哪里？**

默认保存在 `%USERPROFILE%\.antumi-lite`。DSH 使用独立的 `antumi-lite` profile。调用模型时，所选服务会收到该请求需要的上下文。

## 开发与贡献

在 Windows x64 上准备 Git、Node.js 24.x 和 pnpm 12.5.1，然后从源码构建安装包。

```powershell
git clone https://github.com/Lisa521520/Curia.git
cd Curia
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm dist:win
```

安装包输出到 `packages/desktop/dist/`。[架构说明](docs/ARCHITECTURE.md) · [维护与发布](docs/RELEASING.md) · [更新日志](CHANGELOG.md) · [报告问题](https://github.com/Lisa521520/Curia/issues)

Curia 是基于 Antumi v0.22.3 独立维护的衍生项目，采用 Apache License 2.0。[上游项目](https://github.com/flyhero/antumi) · [许可证](LICENSE) · [修改记录](MODIFICATIONS.md) · [归属声明](NOTICE-Lite.txt) · [第三方许可](docs/THIRD_PARTY_NOTICES.md)
