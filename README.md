# NodeGet Xray Panel

参照 NodeGet-SingBox-Panel 架构实现的 Xray 管理扩展。它作为 NodeGet Dashboard 静态扩展运行，通过 Dashboard WebSocket JSON-RPC 创建 execute 任务，在被控节点上执行脚本来读取、校验、部署 Xray 配置。

## 开发

```bash
npm install
npm run dev
```

## 测试

```bash
npm test
```

## 构建与打包

```bash
npm run package
```

打包产物位于 `dist/nodeget-xray-panel-v0.2.3.zip`，可上传到 NodeGet Dashboard 扩展管理。
