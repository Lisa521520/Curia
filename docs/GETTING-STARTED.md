<!-- Modified for Curia; see MODIFICATIONS.md. -->
# 从零开始使用 Curia

[返回首页](../README.md) · [English](GETTING-STARTED.en.md)

本指南面向首次安装的 Windows x64 用户。你不需要先有会话、团队或项目，也不需要复制维护者的配置。当前发布验收环境为 Windows 11 x64。先把应用和至少一个外部智能体连通，再尝试团队协作和任务。

## 1. 下载并安装

1. 打开 [Curia Releases](https://github.com/Lisa521520/Curia/releases)。
2. 在发布资产中下载 `Curia-<version>-windows-x64.exe` 和 `SHA256SUMS`。不要把 GitHub 自动生成的源码 ZIP 当成安装包。
3. 在下载目录打开 PowerShell，计算安装包校验值，并与校验文件中的同名记录完全比较（校验文件无扩展名，也可用记事本打开）：

   ```powershell
   Get-Content .\SHA256SUMS
   Get-FileHash -Algorithm SHA256 -Path ".\Curia-*-windows-x64.exe"
   ```

4. 确认一致，再运行安装程序，按提示安装。安装后从开始菜单打开 Curia。如 Windows 显示来源或签名提示，先核对发布来源和校验值，再决定是否继续；不要关闭系统安全保护。
5. 打开左下角「设置」，先检查「智能体」。安装 Curia 并不意味着已安装、登录或授权任何模型。

## 2. 准备外部 CLI

Curia 自身带桌面应用运行时，但外部 CLI 需要另外安装。建议安装 [Node.js 官方](https://nodejs.org/) 提供的 Node.js 24.x（至少 24.9.0）。若首次安装或更新 Node，请重新打开 PowerShell，使 PATH 生效。若准备使用 Git 项目和工作树，还需安装 [Git for Windows](https://git-scm.com/download/win)。

在 PowerShell 检查：

```powershell
node --version
npm --version
git --version
```

只有启动任务和相关 Git 操作才依赖相应项目与 Git 环境；体验普通聊天可先不用项目。

### 2.1 接入 DeepSeek Harness（推荐新手先验证一个 CLI）

当前 Curia 验证的 DSH 版本为 `0.2.2-rc.5`，安装该固定版本：

```powershell
npm install -g pnpm@12.5.1
npm install -g @deepseek-ai/dsh@0.2.2-rc.5
pnpm --version
dsh --version
```

重新打开 Curia，在「设置 → 智能体」找到 DeepSeek Harness：

- 重新检测，确保可识别 CLI 版本，并启用该智能体。
- 可以点击「验证本机模型」，读取模型目录。此操作本身不发送对话消息；首次可能下载并准备运行时，需等待完成。
- 如果没有模型，先检查自己的 DSH 模型服务商或继续下一节在 Curia 中添加服务商。检测到 CLI 不等于账号已登录、API 可用或模型调用已通过。
- Windows 上的 DSH 桌面版 `0.2.2-rc.5` 及以后可以直接使用其内置 CLI；更旧的桌面版仍可按上述方式安装独立 npm CLI。运行时准备和版本兼容见 [DSH 接入说明](DEEPSEEK.md)。不要把未验证的 alpha 版本当成兼容版本。

DSH 的安装与本机配置由 [DeepSeek Harness 官方项目](https://github.com/deepseek-ai/deepseek-harness) 提供。Curia 的专用 profile 会在需要时自动准备，不要复制维护者的 profile、API Key 或运行缓存。

### 2.2 接入 Codex（可选）

```powershell
npm install -g @openai/codex
codex --version
codex login
```

完成 Codex CLI 自己的登录或授权流程，重新打开 Curia，在「设置 → 智能体」检测并启用 Codex。若已有受支持的本机服务商配置，可继续使用。没有 Codex 也可以使用已配置好的 DSH；二者不互相依赖。官方说明见 [OpenAI Codex](https://github.com/openai/codex)。

## 3. 选择模型服务商

### 方式 A：沿用本机配置

如果一个 CLI 在自己的配置中已经有模型和账号，在 Curia 新建会话时可使用「本机配置」。没有另外添加的兼容服务商时，服务商下拉可能不显示；这是沿用本机配置的表现。具体登录、授权、模型和额度以该外部智能体为准。

### 方式 B：在 Curia 单独添加服务商

1. 到「设置 → 服务商 → 添加服务商」。
2. 选择与账号匹配的预设或「自定义」。根据服务商官方说明填写所支持的接口地址、合法 API Key、模型 ID（Display name 不是模型 ID）和必要参数，选择适用智能体、默认模型等。DeepSeek 的 API Key 请通过 [DeepSeek 官方开放平台](https://platform.deepseek.com/) 自行获取；不同服务商可能需要另外订阅或充值。
3. 选择适用的接口协议（例如 OpenAI Chat Completions、Responses 或 Anthropic Messages）和可用的外部智能体。不同智能体支持的接口不一定相同；如果某个智能体不可选，不要强行填写不兼容的配置。
4. 点击「保存并测试」。连接测试可能发出实际模型请求并产生费用；检查结果，按报错修正接口地址、Key、权限或模型 ID。
5. 新建会话，选择外部智能体，选择已测试的服务商及模型。查看输入栏中的实际选择，而不要仅凭已保存的服务商名称判断接入成功。

预设可以便捷填写已有的接口和模型选项，但不是可用性保证；以服务商当前官方文档和实际测试为准。不要把第三方 API Key 或令牌贴进聊天内容、截图或公开 issue。

## 4. 配置基础使用习惯

在左下角「设置」中按需要调整：

- **外观**：颜色模式、主题、强调色、字体、界面和阅读字号、半透明侧边栏等。
- **会话通知**：只开启需要的通知，避免干扰。
- **运行与权限**：根据任务范围控制权限和并发，学习期间优先使用逐项确认或只读/计划模式（以智能体实际提供的模式为准）。
- **账号、代理**：仅在有明确需要时配置，保持 CLI 自己的授权有效。
- **历史会话、键盘快捷键**：熟悉搜索和常用快捷方式，或自定义改键。

不是每个开关都必须填写；设置正确的最低标准是：至少一个外部智能体可检测、启用，可选择有效的服务商和模型，并能实际收到一次回复。

## 5. 发第一条单聊

1. 从会话区域的「＋」进入新建会话，保持「单聊」。
2. 选择已启用的外部智能体、模型和安全的权限模式。第一次练习可不添加项目。
3. 输入一条不涉及私人信息或工具操作的简单消息，例如：

   > 这是一次连接验证。请只回复 CURIA_OK，不调用工具或修改文件。

4. 发送并等待真实模型返回。如果出现发送失败，查看失败原因或详情，检查 CLI、网络、账号、服务商与模型；修正后重试。回复出现才说明这条消息真的发到了可用模型上。
5. 在会话标题栏和侧栏确认会话可正常打开，试一试引用选择器（输入 `@`）和历史会话搜索；若只测试界面，打开菜单后按 Esc 关闭即可。

## 6. 创建智能体与团队，体验群聊

打开「智能体」页面，在「我的智能体」中创建智能体，选择兼容的外部 CLI、模型、名称、头像、职责及权限。保存后可以按需开始单聊或创建团队。

- 进入「团队」，用自己的已保存智能体建立一个简单的分析团队，确认成员、职责及主持人。至少准备两个可用成员。
- 新建会话时切换「群聊」，选择团队，检查讨论设置、轮数和讨论方式。
- 用一个无敏感内容的议题测试各成员发言和主持人总结。不要选择真实工作项目做第一次连接测试。
- 确认讨论状态、成员栏与总结正常，必要时再调整成员或角色。

团队配置和外部账号由你自己保存；安装包不会带维护者的个人团队和身份。

## 7. 从无敏感项目开始任务

安装 Git 后可先在系统临时目录初始化一个新测试仓库（目录名选择一个尚不存在的名称；勿在个人或公司真实仓库尝试）：

```powershell
$demo = Join-Path $env:TEMP ("curia-demo-" + (Get-Date -Format yyyyMMddHHmmss))
New-Item -ItemType Directory -Path $demo
Set-Location $demo
git init
Set-Content -LiteralPath README.md -Value "# Curia demo"
git add README.md
git -c user.name="Curia Demo" -c user.email="demo@example.invalid" commit -m "Initial demo"
```

打开 Curia 的「任务 → 新建任务」：

1. 选择测试项目，填写任务名称和简短说明。
2. 选择已连通的智能体或团队、模型及安全权限模式。
3. 先创建或确认后启动任务，留意工作树、项目范围、运行状态与可能的审批。
4. 可以选一个只需回复“TASK_OK”、不需修改项目文件的测试任务。任务返回后检查变更（不应有未授权修改），再按界面提交验收或完成。
5. 列表与看板只改变展示形式；可切换验证查找、筛选、状态和任务详情。任务结束后可按需从界面删除自己的测试记录和独立测试目录。

**不要把没有测过的能力当成已配置完成。** 确认连接、普通会话、群聊、任务各自能实际使用；遇到错误时记录版本和脱敏报错，不能仅凭页面显示“已安装”判断全部可用。

## 8. 排障和数据说明

- CLI 新装后检测不到：重开 PowerShell 与 Curia，检查命令是否在 PATH。DSH 请确认 Node 版本与 pnpm。
- 服务商已保存但发送失败：重新检查实际模型 ID、接口协议、Key、余额和网络；修改配置后重试测试。选择合适的智能体及权限模式。
- 模型目录首次准备较慢：先等待，失败后检查网络及 pnpm，再重试，不要手工复制维护者的数据目录。
- 默认 Curia 数据目录为 `%USERPROFILE%\.antumi-lite`；DSH 的专用 profile 在其自己的 home 下的 `profiles/antumi-lite`。这些运行数据不应进入公开仓库，也不应被随意删除。
- 不向公开 issue 上传未脱敏聊天、凭据、个人路径或工作区内容；故障反馈附 Curia 版本、CLI 版本、操作系统、复现步骤及脱敏错误即可：[Curia Issues](https://github.com/Lisa521520/Curia/issues)。

更多 DSH 技术资料见 [DSH 接入说明](DEEPSEEK.md)。第三方许可与原项目归属见 [许可声明](THIRD_PARTY_NOTICES.md)。

## 远程接入

从 .81 起，设置中的「远程接入」可配置 [远程 Linux 后端](REMOTE.md) 和 [手机、个人微信远程](MOBILE.md)。
