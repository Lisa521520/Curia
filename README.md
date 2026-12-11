<!-- Modified for Curia; see MODIFICATIONS.md. -->
<div align="center">

<img src="docs/branding/curia-icon-app.png" alt="Curia" width="80" />

# Curia

**在 Windows 上，让多个 AI 在同一条单聊里分工，也能组队讨论、执行项目任务。**

[下载 Windows x64 版](https://github.com/Lisa521520/Curia/releases/latest) · [从零开始](docs/GETTING-STARTED.md) · [English](README.en.md)

</div>

Curia 源自开源项目 [Antumi](https://github.com/flyhero/antumi)，以 Antumi v0.22.3 为基础，独立维护 Windows 桌面版。[上游版本与 Curia 修改记录](MODIFICATIONS.md)

Curia 把 DeepSeek Harness（DSH）、Codex 等本机命令行智能体接入同一个桌面工作区。你可以让一个智能体读代码，让一个团队比较方案，再把选定的结论交给原团队执行。在任务里可以看到对应的会话、Git 改动和验收状态。

![同一条单聊中的四项已完成委派，每张卡片均显示运行模型和返回结果](docs/assets/curia-multi-model.png)

[单聊多智能体实拍](#一条单聊调用四家模型) · [首次使用](#首次使用) · [聊天与引用](#聊天与引用) · [智能体与团队](#智能体与团队) · [群聊与讨论](#群聊与讨论) · [任务与验收](#任务与验收) · [项目工具](#项目工具) · [服务商与设置](#服务商与设置)

<a id="一条单聊调用两个智能体"></a>

## 一条单聊调用四家模型

我们把一次 CSV 导出验收拆成四个问题，从同一条单聊分别派给四家模型。GPT 由 Codex 运行，其余三个模型由 DeepSeek Harness 通过各自的服务商配置调用。首图截自四项结果全部返回后的 Curia 窗口。

| 运行器报告的模型 | 分给它的工作 | 实际返回的检查点 |
| --- | --- | --- |
| OpenAI · `gpt-6.2-astra` | 数字与空值 | 在同一列分别放入零和空值，确认导出后分别为 `0` 和空字段。 |
| DeepSeek · `deepseek-flash` | 引号转义 | 测试含逗号、双引号和换行的字段，核对双引号是否双写、列是否错位。 |
| 月之暗面 · `kimi-k3.1-pro` | 记录与字段内换行 | 检查行尾，并确认带引号字段里的换行不会拆出一条新记录。 |
| 阿里通义千问 · `qwen3.8-flash` | 表头顺序 | 将导出首行与页面列表的列顺序逐列比对。 |

**自己试一次。** 打开单聊，点「＋ → 委派子任务」，选择已启用的智能体、服务商和模型，分给它一个具体问题。重复操作即可派出下一项工作。点卡片的「详情」跟进某一项，也可以等结果返回后在主会话继续追问。

<details>
<summary>展开查看这套配置实际跑通的全部模型</summary>

在同一套 Windows 配置下，共有 14 个不同的模型 ID 完成了只读委派。除上表四个外，还有以下十个。

- **通过 Codex 调用**　`gpt-6.2-sol`、`gpt-6.1-terra`、`gpt-6.1-sol`、`gpt-6-astra`、`gpt-6-sol`、`gpt-6-luna`、`gpt-5.6-luna`
- **通过 DeepSeek Harness 调用**　`deepseek-v4-pro`、`qwen3.8-max`、`qwen4-max`

Codex 目录另外返回了 `gpt-5.6-sol`、`gpt-5.6-terra` 和 `gpt-5.5`，实际派发时均被 CLI 拒绝。可用范围随本机 CLI、服务商及账号变化，表中的 ID 取自本次运行器报告。

</details>

<details>
<summary>查看此前双模型委派从运行到完成的实拍</summary>

![同一条单聊里，Codex 和 DeepSeek Harness 正在分别处理两项委派](docs/assets/curia-delegation-running.png)

![同一条单聊的完成状态，两张卡片分别显示实际模型和返回结果](docs/assets/curia-delegation-complete.png)

</details>

## 首次使用

1. 在 Windows 11 x64 上下载同一发行版的安装程序和 `SHA256SUMS`。用 PowerShell 的 `Get-FileHash -Algorithm SHA256` 核对安装程序后，双击安装。[正式发行版](https://github.com/Lisa521520/Curia/releases/latest)
2. 准备一个已授权的外部 CLI。已经使用 Codex 的用户可以沿用现有登录。首次使用 DSH 的用户可先安装 Node.js 24.x（至少 24.9.0），再运行下面两条命令。
3. 重新打开 Curia，在「设置 → 外部智能体」检测并启用 CLI。在新建会话的输入栏选择服务商和模型。使用自有 API Key 时，先到「设置 → 服务商」添加接口并点击「保存并测试」。
4. 点击会话栏的「＋」，保持「单聊」，发送「请只回复连接成功」。普通聊天可以直接开始，执行 Git 工作树任务时再添加项目。

```powershell
npm install -g pnpm@12.5.1
npm install -g @deepseek-ai/dsh@0.2.2-rc.5
```

首次启动 DSH 会准备专用运行时。安装、首次回复及常见报错见[新手指南](docs/GETTING-STARTED.md)和 [DSH 接入说明](docs/DEEPSEEK.md)。

## 聊天与引用

- **按项目继续工作。** 侧栏按项目组织会话，收起后仍可通过图标切换。在历史会话中搜索旧记录，也可以从一条回复创建分支，沿另一个思路继续。
- **把上下文带进输入框。** 输入 `@` 可在智能体、团队、文件、项目和会话之间切换。需要把一部分工作单独交办时，从输入框的「＋」选择手动委派。
- **查看一次回复留下的结果。** 阅读工具操作与审批提示，查看改动摘要，从回复末尾打开本轮明确交付的文件。运行模式、模型及用量显示取决于当前智能体。

## 智能体与团队

把反复使用的一套配置保存为「我的智能体」。例如，可以给代码审查员指定只读分析能力、模型和审查指令，再从智能体列表直接开始会话。每个智能体可从 100 枚图标中选取头像。

在「团队」中可以引用已保存的智能体，也可以为成员独立配置模型、服务商和职责。指定主持人后，这套分工可以用于后续讨论或任务。团队另有 10 种多人图形和 10 种配色。

![示例团队详情，主持人负责开发与测试，分析员使用只读能力](docs/assets/curia-team.png)

## 群聊与讨论

![Curia 中的双成员圆桌讨论，右侧列出主持人和分析员](docs/assets/curia-workspace.png)

| 讨论方式 | 适合什么时候用 |
| --- | --- |
| 圆桌讨论 | 让成员先独立发言，由主持人归纳共识和分歧。 |
| 起草评审 | 需要一份文稿时，先起草，再让其他成员评审。 |
| 分工调研 | 把议题拆成几个问题，分别调研后汇总报告。 |

新建会话时切到「群聊」，选团队、讨论方式和轮数。可以附上图片或文件，查看每位成员的进度，也可以提前要求总结。拿到报告后，可继续追问成员、起草文稿，或选择「新建任务」沿用原团队。

## 任务与验收

例如，团队讨论后决定修改一个导出功能，可以从讨论结论建立任务，选择项目和执行者，补上「生成的列名和示例一致」这条验收条件。

1. **安排工作。** 填写任务详情，按需添加依赖。在列表里搜索、筛选和排序，或切到看板查看未执行、执行中、待验收和已完成的任务。
2. **启动执行。** 选择智能体或团队、服务商和权限模式。可以先制定计划，或在请求批准的模式下执行。Git 项目支持让任务在独立工作树里修改文件。
3. **验收结果。** 打开任务会话查看回复与交付文件，提交验收后，在项目面板核对相对起点的提交和改动，再标记完成。

![任务看板按四种状态展示工作，示例任务已完成](docs/assets/curia-tasks.png)

## 项目工具

| 窗口顶部入口 | 可以做什么 |
| --- | --- |
| 文件 | 浏览项目文件，查看智能体提到的源码和交付物。 |
| Git | 查看仓库状态和差异，结合任务工作树检查实际改动。 |
| 浏览器 | 在工作区打开文档或本地预览，保留旁边的会话。 |
| 终端 | 在项目环境运行命令，复查智能体给出的测试结果。 |
| 端口 | 查找当前任务、会话或全部会话的监听端口，定位开发服务。 |

项目选择器支持 Windows 和 WSL 文件夹。开发服务运行器还可使用已配置的 DSH Desktop 插件，具体入口取决于本机安装情况。

## 服务商与设置

- **模型接入。** 使用 CLI 的本机配置，或在 Curia 中添加兼容服务商，选择接口协议、获取模型并测试连接。模型列表、推理档位和图片能力取决于智能体与服务商。
- **权限与用量。** 在运行设置中控制并发，启动时选择可用的权限模式。对提供用量数据的账号，可从状态栏展开周期额度与重置时间。
- **桌面习惯。** 调整会话通知、自定义快捷键，分别设置界面、阅读和代码字号。支持导入导出主题和 Windows 11 Mica 半透明侧边栏。

<details>
<summary>查看外观设置</summary>

![Curia 外观设置中的颜色模式、主题、字体和侧边栏选项](docs/assets/curia-appearance.png)

</details>

## 本地数据与模型服务

会话和配置默认保存在 `%USERPROFILE%\.antumi-lite`。DSH 使用独立的 `antumi-lite` profile。安装包提供程序和默认界面，账号、项目及服务商凭据由每位用户自行配置。发起模型调用时，所选服务会收到当前请求所需的上下文，并按该账号的规则计费。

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
