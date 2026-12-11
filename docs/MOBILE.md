<!-- Modified for Curia; see MODIFICATIONS.md. -->
# 手机和个人微信远程

在 Curia 的「设置 → 远程接入 → 手机」配置。手机及个人微信远程默认为关闭；用户显式启用并确认配对后才能使用。

## 手机配对

1. 在同一台电脑或远端 Linux 后端开启「允许手机连接」。
2. 首次测试建议使用同一局域网，确认手机能访问桌面显示的地址。
3. 点击「添加手机」，在 Curia 手机客户端扫描二维码，核对桌面及手机上的安全码，然后在桌面确认。
4. 手机可以查看会话和任务、发送消息、处理批准请求，以及跟进在桌面或 Linux 后端运行的工作。手机连接采用加密配对和限定方法访问。
5. 在桌面设备列表可以取消配对并断开已授权连接。关闭手机连接后也停止相关通知。

外网访问可使用双方已经配置的 Tailscale、WireGuard 或自己的 Curia 中转服务器。中转服务需要自行部署，不附带公共服务器。Curia 使用独立的 curia-bridge 服务和 wg-curia 接口。同一服务器已有其他服务使用相同端口或隧道子网时，先选择独立服务器，避免冲突。远程 Linux 后端开启手机接入时，配对地址对应的是正在运行的后端。

## 个人微信

在「手机 → 微信远程」按提示扫码授权，选择需要接入的普通会话。可先从已保存的智能体打开并置顶一个会话，再把它绑定给微信。微信私聊消息会进入已授权会话，回复根据远程配置送回微信。审批和可用会话范围可在桌面管理，取消授权后停止接入。

微信端授权需要本人通过官方扫码流程确认。切勿共享扫码验证码、账号凭据或配对信息。

## 手机客户端源码

- Android：`packages/mobile`，使用 React Native / Expo。Node.js 24、pnpm 12.5.1、JDK 17 和对应 Android SDK / NDK、CMake。运行 `pnpm --filter @antumi/mobile build:android`，APK 在 `packages/mobile/dist/`。正式分发须使用自己的稳定签名，调试签名 APK 只用于试用。
- HarmonyOS NEXT：`packages/harmony`，用 DevEco Studio 构建，应用 ID 为 `app.curia.harmony`，使用自己的开发者签名和对应设备。华为推送额外需要自己的服务账号及应用注册。

客户端应用与桌面配对协议兼容，手机安装包的生成、签名和实体设备测试是独立的验收步骤。当前 Windows 候选版本只承诺已验证的功能，手机构建通过与真实扫码验证结果分别记录。

[上游 Antumi 原始设计与协议说明](https://github.com/flyhero/antumi/blob/0e8f6737feb6c807ee729710136512e792ac267b/docs/MOBILE.md)
