<!-- Modified for Curia; see MODIFICATIONS.md. -->
# 远程 Linux 后端

从 Curia 的「设置 → 远程接入 → 运行位置」选择本机、WSL 或 SSH Linux 服务器。窗口留在 Windows，智能体、任务、文件及 Git 操作在所选后端运行。

## SSH 连接

1. 在服务器上准备普通用户账号、SSH 服务、Git 和所需智能体 CLI。安装的智能体需要在该 Linux 账号下完成模型服务商授权。
2. 在 Windows 的 OpenSSH 配置中添加自己有权限使用的主机，并用正常 SSH 登录核对服务器主机密钥。Curia 使用现有 OpenSSH 配置及密钥，不会把 SSH 私钥复制到服务器。
3. 在「运行位置」选择 SSH 主机，保存并连接。首次连接会检查架构及运行环境，在服务器用户的 `~/.antumi-lite` 安装 Curia 后端并启动。已有 Antumi 的 `~/.antumi` 数据保持原样。
4. 在新会话中通过服务器目录选择器添加项目。安装、模型和项目数据分别由服务器保存。远程记录与本地记录各有独立数据库。
5. 验收时先用临时 Git 项目测试普通会话和任务，再使用实际项目。关闭客户端后，服务器上的运行可以保持；重新连接到同一后端可查看进度。

Curia 通过 SSH 连接和 RPC 隧道与后端通信，不需要把 core RPC 端口暴露到公网。主机密钥不匹配请先确认服务器身份后再处理 OpenSSH 的 known_hosts。

## 构建与兼容

正式 Windows 安装包包含 x64、arm64 两种 Linux 后端归档，发布流程在 Linux 的兼容环境分别构建并校验。仅本地 x64 候选构建的安装包不具备 ARM64 及旧 glibc 的正式兼容保证。

[发布说明](RELEASING.md) · [上游 Antumi 原始设计](https://github.com/flyhero/antumi/blob/0e8f6737feb6c807ee729710136512e792ac267b/docs/REMOTE.md)
