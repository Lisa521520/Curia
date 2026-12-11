<!-- Modified for Curia; see MODIFICATIONS.md. -->
<div align="center">

<img src="docs/branding/curia-icon-app.png" alt="Curia 标志" width="96" />

# Curia

面向本地 AI 编码智能体的桌面工作台。

简体中文 · [English](README.en.md)

[下载 Windows x64 安装包](https://github.com/Lisa521520/Curia/releases) · [新手指南](docs/GETTING-STARTED.md) · [问题反馈](https://github.com/Lisa521520/Curia/issues)

[![Release](https://img.shields.io/github/v/release/Lisa521520/Curia?style=flat-square)](https://github.com/Lisa521520/Curia/releases/latest) [![Windows x64](https://img.shields.io/badge/Windows-x64-52616b?style=flat-square)](https://github.com/Lisa521520/Curia/releases) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-52616b?style=flat-square)](LICENSE)

</div>

Curia 将已安装的外部智能体 CLI 集中在一个桌面应用中，统一管理单聊、群聊、智能体、团队和任务。它是 [Antumi](https://github.com/flyhero/antumi) 的独立衍生项目，不是 Antumi、DeepSeek 或 OpenAI 的官方产品。

当前发布线为 **Windows x64 桌面版**。Windows 11 x64 是当前实际验收平台；不将未独立验收的 Windows 10、ARM64、macOS、Linux 或其他平台列为正式支持的平台。

![Curia 群聊工作台](docs/assets/curia-workspace.png)

<sub>来自全新安装的示例会话，使用示例团队；不包含维护者的真实会话、账号或项目。</sub>

## 能做什么

- **聊天**：单聊与群聊、历史会话、消息引用、计划、审批及运行状态。
- **智能体与团队**：保存自己的智能体和团队配置，按需要委派；头像库可独立选择。
- **任务**：列表或看板管理任务，支持项目与工作树、执行和提交验收。
- **模型接入**：外部 CLI 检测、兼容服务商设置、模型选择、账号及额度信息（是否可用取决于对应智能体、服务商与账号）。
- **统一桌面体验**：主题、界面与阅读字号、键盘快捷键、会话通知、侧边栏和窗口内工具面板。

Curia 本身不提供模型额度、订阅或 API 密钥。各外部智能体和兼容服务商需要用户自行安装或配置。空白安装不包含维护者的真实聊天、团队配置、项目文件或账号。

<details>
<summary>更多界面：任务看板与外观设置</summary>

![Curia task board](docs/assets/curia-tasks.png)

![Curia appearance settings](docs/assets/curia-appearance.png)

</details>

## 下载和安装

1. 打开 [Releases](https://github.com/Lisa521520/Curia/releases)。
2. 选择与版本对应的 `Curia-<version>-windows-x64.exe`。这是 Windows x64 安装包；不是 GitHub 自动生成的 Source code ZIP。
3. 同时下载该版本公布的 `SHA256SUMS`，在 PowerShell 中对实际安装包计算 SHA-256：
   ```powershell
   Get-Content .\SHA256SUMS
   Get-FileHash -Algorithm SHA256 -Path ".\Curia-*-windows-x64.exe"
   ```
   校验文件无扩展名，可用记事本打开；与同名条目完全一致后再运行安装包。若不一致，不要安装。
4. 双击安装程序，按提示安装，再从开始菜单打开 Curia。全新环境不会自动导入维护者的数据；如果此电脑已有本机数据，升级可能继续使用原记录。

桌面应用携带自己的应用运行时。**DSH、Codex 等外部 CLI 是独立依赖**，并不随 Curia 安装。完整流程见 [从零开始](docs/GETTING-STARTED.md)。

> 安全提示：AI 智能体可能运行命令、读取或修改项目文件。只添加你有权访问的工作目录，检查审批和权限提示，在临时目录开始体验。不要把个人 API Key、账号令牌或实际项目数据填到公开问题、截图或仓库中。

## 快速接入 DeepSeek Harness（DSH）

当前验证版本为 DSH `0.2.2-rc.5`。先从 [Node.js 官方网站](https://nodejs.org/) 安装 Node.js 24.x（不低于 24.9.0），然后在 PowerShell 执行：

```powershell
node --version
npm --version
npm install -g pnpm@12.5.1
npm install -g @deepseek-ai/dsh@0.2.2-rc.5
pnpm --version
dsh --version
```

重新打开 Curia，进入「设置 → 外部智能体」，检测并启用 DeepSeek Harness；可点击「验证本机模型」，进行本机目录读取和运行时准备。随后使用已配置的 DSH 本机配置，或在「设置 → 服务商」添加合法兼容的接口及自己的 API Key，再新建会话。

完整安装、模型验证、版本兼容与排障见 [DSH 接入说明](docs/DEEPSEEK.md)。DSH 上游仍为开发预览：[官方项目](https://github.com/deepseek-ai/deepseek-harness)；新预发布版不视为已经适配。

## 接入 Codex

Codex 也需要独立安装和登录。在 PowerShell 中运行：

```powershell
npm install -g @openai/codex
codex --version
codex login
```

完成该 CLI 自己的授权流程，重新打开 Curia，在「设置 → 外部智能体」检测并启用 Codex。也可使用其已配置的本机服务商。具体登录及支持方式以 [Codex 官方项目](https://github.com/openai/codex) 为准。

## 从源码构建

开发工具要求：Node.js 24.x，仓库声明的 pnpm 版本（见 [package.json](package.json)），以及 Git。在 Windows x64 开发环境中：

```powershell
git clone https://github.com/Lisa521520/Curia.git
cd Curia
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm dist:win
```

Windows 构建产物位于 `packages/desktop/dist/`。安装包的版本以桌面端 `packages/desktop/package.json` 与发布标签为准。源码构建会下载开发依赖；如需直接使用应用，优先下载 Releases 安装包。

## 本地数据与隐私

- Curia 默认使用独立的数据目录 `%USERPROFILE%\.antumi-lite`。个人记录、配置、凭据等由应用在使用时生成，不属于要提交的源码。
- DSH 使用 `antumi-lite` 专用 profile，默认在 `%USERPROFILE%\.dsh\profiles\antumi-lite`，不应将运行后的 profile 上传到 GitHub。
- 连接外部 CLI、模型服务商或外部服务时，相关请求与必要上下文可能发送给这些服务；其认证、计费与数据处理受对应产品的条款和配置约束。
- 发布版本使用同一套程序代码和默认样式；个人数据、主题自定义、外部 CLI 版本、操作系统显示以及账号额度可能不同。不能通过分发个人数据来实现环境的一致性。

## 社区与许可

欢迎在 [Curia Issues](https://github.com/Lisa521520/Curia/issues) 报告问题，可附版本号、操作系统、复现步骤和已经脱敏的截图。

Curia 基于 [flyhero/antumi v0.22.3（固定源码 revision）](https://github.com/flyhero/antumi/commit/0e8f6737feb6c807ee729710136512e792ac267b)，按 [Apache License 2.0](LICENSE) 分发。请查看 [修改记录](MODIFICATIONS.md)、[归属声明](NOTICE-Lite.txt) 和 [第三方许可](docs/THIRD_PARTY_NOTICES.md)。第三方名称和标志仅用于识别兼容智能体或说明来源，无官方背书或授权关系。
