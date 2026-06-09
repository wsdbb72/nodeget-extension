# NodeGet Xray Panel

一个 NodeGet Dashboard 扩展，用于通过主控节点在被控节点上读取、编辑、部署和控制 Xray 配置。

## 功能

- 列出 NodeGet 被控节点并读取节点显示名。
- 读取 Xray 版本、systemd 状态、配置文件和插件 meta。
- 管理插件创建的入站：VLESS + REALITY、VMess + WebSocket、Trojan + TLS、Shadowsocks。
- 保留节点上非插件管理的 inbound 和其他顶层配置。
- 部署前执行 Xray 配置校验，失败时回滚备份。
- 支持读取日志、start / stop / restart、出站连通性测试和分享链接导出。
- 支持导入可识别的现有 Xray inbound/outbound，并保留未知外部配置。

## 节点要求

- Linux + systemd。
- 节点进程需要 root 权限或免密 `sudo -n`。
- Xray 服务名默认为 `xray`。
- 配置路径优先 `/usr/local/etc/xray/config.json`，兼容 `/etc/xray/config.json`。

## 安全说明

扩展通过 NodeGet 的 execute 任务通道下发 shell 脚本。部署操作会写入 Xray 配置并重启服务，请先在测试节点验证。
