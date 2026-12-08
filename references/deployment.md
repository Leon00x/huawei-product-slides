# 发布与访问保护

确认发布目标、授权和域名归属。日常内容编辑使用同一份前端源码，发布适配器读取当前项目构建。发布步骤见 [AGENTS.md](../AGENTS.md#发布)。

## 发布配置

- Cloudflare 初始化用项目 ID 设置 Worker 名称。自定义域名只写入对应项目的 `wrangler.json`。更新同一个 Worker 时可保留已有 Secret。
- Sites 平台接收包含网页和访问保护的 ESM Worker。站点 ID、托管凭据和 Secret 由平台管理。
- 复用会话已有的平台授权。完成后返回平台报告的访问地址及版本，并说明登录后的验证范围。

## PIN 行为

产品发布适配器在提供网页和静态资源前校验 PIN。缺少 `ACCESS_PIN` 时返回 503。成功登录签发 24 小时有效的 HttpOnly、Secure、SameSite=Lax Cookie，并用 HMAC 签名。更改 PIN 会使旧 Cookie 失效。

平台 Secret 保存 PIN，本地调试使用 Git 忽略的配置文件。纯静态预览和单文件 HTML 可以直接打开，访问保护适用于经过 Worker 提供的网页。
