---
name: huawei-product-slides
description: Create or update Huawei-branded bilingual HTML presentations with reusable layouts, cloud service icons, product and hardware illustrations, and the optional APAC2026 theme. Use for Huawei product decks, cloud architecture slides, theme previews, local visual editing, offline editable HTML handoff, or reuse of the presentation template.
---

# 华为产品演示制作

使用通用模板制作华为品牌的中英双语 HTML 演示和云架构图。

## 工作流程

1. 初次使用时告知用户。根据受众、目标、语言和材料组织内容，能合理推断就继续。缺少价格、指标、功能或适用条件时使用明确的占位，核实后再填充。来源和核对日期记录在项目的 `docs/content-sources.md`。
2. 新演示使用独立目录和唯一项目 ID，选择空白模板或组件示例，并按需应用 APAC2026 主题。已有项目在原目录更新。 [初始化与配置](AGENTS.md#初始化与配置)
3. 在 `content/deck.json` 或 `content/*.html` 编写正文，保留已有页面 ID。先选用通用组件，按需扩展自定义图示或交互。完整产品演示默认使用通用致谢页收尾。 [内容格式与组件](references/content-and-components.md)
4. 使用原比例 Huawei Logo 和统一的 16:9 版式。云架构按服务全称或缩写查图标，默认使用一套彩色 SVG。服务器、昇腾和产品标识按图示需要选用。检查长英文和密集图示，必要时精简或拆页。 [设计规范](references/design.md) · [云服务图标](assets/cloud-icons/README.md) · [产品与硬件图标](assets/product-icons/README.md)
5. 构建多文件网页，运行项目测试，查看中英双语的逐页截图和全稿总览。按需验证动效、页面选择和自定义交互。 [构建与验证](AGENTS.md#构建与验证) · [验收项目](references/validation.md)
6. 交付网页预览和项目源码，说明页数、检查结果和实际发布状态。仅在用户明确要求时生成指定语言和页面的导出文件，或向已授权的目标发布。 [按需导出](AGENTS.md#按需导出) · [发布](AGENTS.md#发布)

## 项目边界

- 用户想亲自改稿、拖动元素或打开编辑器时，在目标项目启动[本地编辑器](AGENTS.md#本地编辑器)。接手编辑后的项目时重新读取源文件，保留页面及画布元素 ID、坐标和双语内容。要求离线编辑时按[可编辑 HTML](AGENTS.md#可编辑-html)导出。自由布局和自定义正文标记见[编辑约定](references/editing.md)。
- 项目内维护产品文案、价格与指标、截图、二维码、接口和发布配置。通用模板面向新项目，只使用可复用素材和占位示例。
- 业务内容从内容文件生成 `index.html`、`js/config.js` 和 `js/translations.js`。使用现有命令生成、预览和按需导出。
- 常规构建和验收只处理网页预览。发布时适配器读取同一份前端源码，凭据通过平台授权和 Secret 管理。
