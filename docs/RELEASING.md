<!-- Modified for Curia; see MODIFICATIONS.md. -->
# Curia Windows 发布与维护流程

[返回首页](../README.md) · [新手指南](GETTING-STARTED.md)

这份指南取代 Antumi 上游发版流程。Curia 的公共仓库是 [Lisa521520/Curia](https://github.com/Lisa521520/Curia)，当前正式构建目标为 Windows x64。不要将改动、标签或安装包推送至原项目 `flyhero/antumi`。不要运行或复用其他平台及旧上游的发行任务来声称支持未经验证的平台。

## 1. 修改和验证

在自己的 Curia 工作区修改源码。正式桌面构建使用 Windows x64 原生开发环境、Node.js 24.x、锁定的 pnpm 12.5.1 和 Git。Linux 后端由 CI 在 Ubuntu 20.04 分别构建 x64 与 arm64 归档。仓库内只放源码、公开文档、公开素材、测试及构建配置。

```powershell
git status --short
git diff --check
pnpm install --frozen-lockfile
node scripts/check-release-versions.mjs
node scripts/check-release-privacy.mjs
node scripts/check-modifications.mjs
pnpm typecheck
pnpm test --maxWorkers=6
# 正式构建前必须准备同一提交的 Linux x64 与 arm64 归档
pnpm dist:win
```

`pnpm test` 还会运行 `scripts/vitest.config.mjs` 下的发布闸门测试（隐私检查与 Windows 打包/清单校验，`scripts/release-gates.test.mjs`）。其中 Windows 打包用例只在原生 Windows 上执行，Ubuntu 验证作业会跳过它们。

发布工作流中 Windows 测试的职责：

- `verify`（`ubuntu-latest`）：版本/隐私/修改清单检查、`pnpm typecheck` 和完整的跨平台测试；不运行真实 DSH CLI，也不执行只在 Windows 上运行的用例。
- `verify-windows`（`windows-latest`）：与 `verify` 并行运行，并作为 `build` 的前置。安装 `--frozen-lockfile` 依赖后，先运行 `pnpm test:release-gates` 覆盖 Windows 打包/载荷校验，再用固定版本的真实 DSH CLI 运行运行时 smoke（`scripts/smoke-dsh-runtime.mjs`，使用独立临时 DSH home 和本地假服务商，不调用真实模型或账号），最后运行 Windows 专项测试 `pnpm test:windows`（`scripts/windows-tests.mjs`）。它选取带 Windows 分支的测试、Windows 桌面主进程与共享代码、协议中的路径与启动规则以及 DSH runtime 测试，覆盖 Windows 上实际执行的 PowerShell/`.cmd` 启动器、junction、命名管道、代理环境变量和终端换行处理。完整的跨平台套件仍由 `verify` 运行。该作业不生成安装包、不上传、不发布任何资产；任一测试失败都会阻止 `build` 和 `publish`。
- `build`（`windows-2025`）：在打包前仍会再运行一次 `pnpm test:release-gates`，确保构建工作区本身通过安装包载荷校验。

Windows 验证作业从 npm 安装与 `packages/core/src/agents/dsh/dsh-adapter.ts` 中 `maintenance.checkedVersion` 相同版本的真实 DSH CLI（当前 `0.2.2-rc.5`）；升级已验证的 DSH 版本时两处需同步更新。完整的 Windows 套件在 `windows-latest`（Windows Server 2025）上曾耗时约 30 分钟并出现 25 个文件 / 95 个用例失败，集中在 8.3 短临时路径与真实路径不一致、启动目录 ACL 校验和 WMI 进程查询；因此工作流改为运行专项子集，并把其中 9 个带 Windows 分支、在宿主 runner 上仍失败的文件列入 `scripts/windows-tests.mjs` 的 `WINDOWS_HELD_OUT`（它们仍由 `verify` 的 Ubuntu 全量测试覆盖）。后续修复这些 runner 差异后应把它们放回专项子集。工作流为 `verify-windows` 保留了 40 分钟上限。本机复现可在 Windows 工作区运行 `pnpm test:release-gates`、`pnpm test:windows` 或完整 `pnpm test --maxWorkers=4`，并按 [DeepSeek Harness](DEEPSEEK.md) 的说明用真实 CLI 运行 `scripts/smoke-dsh-runtime.mjs`。

`scripts/check-modifications.mjs` 会把 `MODIFICATIONS.md` 与固定上游 `v0.22.3`（`0e8f673`）的完整差异逐路径对比（依次使用 `--upstream <检出目录>`、`CURIA_UPSTREAM_DIR`、仓库旁的 `../upstream-v0.22.3`，都没有时才浅克隆上游）；不一致时非零退出，加 `--write` 可原地刷新索引。发布 tag 或手动发布运行时，CI 会在验证作业中执行该检查；日常 main 推送不强制，因此发版前应先运行 `node scripts/check-modifications.mjs --write`。

发布前，清查源码、暂存区、Git 历史和实际安装包：**不包含个人会话、凭据、项目文件、机器绝对路径、运行日志、测试用户记录和个人截图。** 隐私检查脚本只是一个门槛，不替代对所有拟提交文件和发布资产的人工检查。如使用全新用户体验验收，不把验收后生成的数据再打进安装包。

保留 Apache-2.0 原许可证、上游归属、修改说明和[第三方许可证](THIRD_PARTY_NOTICES.md)。每次发版更新根目录 `MODIFICATIONS.md`，使其覆盖相对于上游固定 revision 的实际修改路径；查看修改源码时，不应误删原许可证、版权或显著修改声明。

### 远程后端与客户端候选构建

- 正式 Windows 打包必须包含来自同一干净 Git 提交的 Linux x64、arm64 后端归档，以及随包的网关、微信、桥接运行组件。归档版本、SHA-256 和内容清单均会校验。开发阶段可以用 Linux `bundle-backend.mjs --platform linux --linux-backend --local`、`pack-linux-backend.mjs --local`、`smoke-linux-backend.mjs <archive> --local` 构建本机 x64 候选，再用 Windows `pnpm dist:win --local` 打包。此包标记为 local-candidate，不能发布为正式发行。
- Android 的 `Curia Android candidate` Actions 工作流生成自带 JS bundle 的设备测试 APK，使用测试签名，不自动发布。正式移动发行需要独立稳定签名与实体手机验收。
- 鸿蒙客户端需要 DevEco Studio、对应 SDK 和设备签名，详见 [手机与微信](MOBILE.md)。

## 2. 版本与发布资产

- 桌面端版本来自 `packages/desktop/package.json`。更新该版本及相应的 CHANGELOG 版本标题；Git tag 必须严格为 `v<desktop.version>`，如 `v0.22.3-lite.79`。
- 桌面端、core 与 daemon 属于同一发布线，必须同步更新为相同版本（`packages/desktop/package.json`、`packages/core/package.json`、`packages/daemon/package.json`）。Linux 后端冒烟以 core 的 `serverVersion` 对比桌面版本，漏改会让发布 CI 失败；`scripts/check-release-versions.mjs` 在预检、`pnpm dist:win` 和 Windows 构建 CI 中执行同一检查。`packages/protocol` 的包版本与 `PROTOCOL_VERSION` 独立计数。
- `-lite.N` 是 Curia 独立版本序列；alpha、beta、rc 等显式预发布标记用于预览发行。
- 构建产物位于 `packages/desktop/dist/`：

| 资产 | 用途 |
|---|---|
| `Curia-<version>-windows-x64.exe` | Windows x64 安装包 |
| `SHA256SUMS` | 安装包及其他校验资产的 SHA-256 |
| `PAYLOAD-SHA256SUMS` | 实际 `win-unpacked` 应用载荷逐文件 SHA-256 |
| `release-manifest.json` | 版本、构建方式、提交信息等发布证据 |

校验文件无扩展名，是普通文本。可用记事本打开，也可在 PowerShell 使用：

```powershell
Get-Content .\SHA256SUMS
Get-FileHash -Algorithm SHA256 -Path ".\Curia-*-windows-x64.exe"
Get-Content .\release-manifest.json
```

本地仅检查应用载荷时，可用 `pnpm dist:win --dir` 生成核验用 `win-unpacked` 与载荷哈希。需要封装已审核载荷时可用 `pnpm dist:win --prepackaged <absolute-dir>`；这种构建在 manifest 中标记为 `verified-prepackaged`，不伪称它从某一源码提交重新构建。正式源码可复现发行由 Windows x64 CI 从对应 tag checkout 构建并核对 sourceCommit。

## 3. 提交、推送和新版本

核对 Git remote 指向自己的 Curia 仓库。保留 `upstream` 只是为了追踪原作者来源，不能把上游设为发布目标。

```powershell
git remote -v
git status --short
git diff --cached --check
```

完成变更后，只暂存已检查的源码与公共资料，检查暂存区差异，然后提交并推送 Curia 的维护分支。不要将 `.env`、凭据、`node_modules`、个人数据和构建目录当成源码提交。

```powershell
git add <已审核的相对文件路径>
git diff --cached
git commit -m "Describe the Curia changes"
git push origin HEAD
```

上例中的路径占位符要替换成实际审核文件。只有必要时才创建发行标签；先检查当前通过验证的提交、桌面端版本和 CHANGELOG 是否一致：

```powershell
git tag v<desktop.version>
git push origin v<desktop.version>
```

将 `<desktop.version>` 替换为实际版本。GitHub Actions 会在推送 main 后运行源码验证（Ubuntu `verify`、Windows `verify-windows` 和 Linux 后端归档）及 Windows x64 构建，仅生成候选构建资产；推送发行标签或手动指定已有标签才会触发发行流程，发布与该 tag 对应的 Windows 安装资产。检查 Actions 的实际运行结果和 Release 资产；不得把成功推送等同于成功发布。既有公开发行不可覆写；有修复时使用新的版本和标签。

## 4. 发布后独立验收

1. 在独立目录通过公开仓库及 Releases 页面下载安装包；检查页面的版本、文件名、提交信息及 SHA-256。
2. 从空白的应用数据环境启动，核对系统、外观、导航、会话、团队、任务等界面。不要读取或导入维护者旧数据。
3. 按[新手指南](GETTING-STARTED.md)依次安装并配置外部 CLI、合法服务商，再确认真实的单聊、群聊与任务流程。模型调用、额度与账号由实际用户配置提供，而不是内置凭据。
4. 检查下载安装后的许可证目录，至少保留 `resources/LICENSE-Curia.txt`、`resources/NOTICE-Lite.txt`、`resources/licenses/` 和运行时随附许可证；node-pty 的许可随其依赖目录。卸载/删除仅限于已创建的验收数据和临时目录，避免影响原用户配置。
5. 在 Release 中公布构建与实际验收结论、已知边界。未实际通过的操作不能写成“验收通过”。

### 安装/升级后校验（防半安装）

NSIS 静默安装可能因单实例互斥被占或插件崩溃留下“文件已在、注册表/快捷方式缺失”的半安装态，破坏依赖注册表 `InstallLocation` 的静默升级链。`build/installer.nsh` 会在安装末尾重写升级链读取的注册表项并落 `install-ok.txt` 标记；安装或升级后仍应独立校验：

```powershell
powershell -File packages/desktop/scripts/verify-windows-install.ps1 -InstallDir <安装目录> -Version <版本> -PayloadSums <PAYLOAD-SHA256SUMS>
```

脚本核对 `Curia.exe`、`install-ok.txt`、卸载注册表键（`InstallLocation`/`DisplayVersion`/卸载器存在）与载荷哈希，任一不符以非零退出，供 CI 或升级器判定失败并重试/上报。卸载键会同时查当前用户（HKCU）与所有用户（HKLM，含 `WOW6432Node`）视图；不传 `-InstallDir` 时先按已注册的 Curia 卸载项推断安装目录（当前用户优先，其次所有用户），再回退默认的当前用户目录，因此全用户安装也应按实际安装目录执行。注意：在低完整性/受限沙箱上下文里 NSIS 的注册表写入会被静默拒绝，校验脚本会如实报 FAIL；正式验收应在普通用户交互会话进行。

如发现问题，请在 [Curia Issues](https://github.com/Lisa521520/Curia/issues) 使用脱敏信息反馈。
