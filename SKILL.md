---
name: huawei-product-slides
description: Create, edit, or export Huawei-branded bilingual HTML slide decks. Use for Huawei product presentations, Huawei Cloud architecture diagrams with service icons, APAC2026 and CodeArts tech-themed slides, local visual editing of these projects, and offline editable HTML handoff.
---

# 华为产品演示制作

## 新建与改稿

1. 根据受众、目标和材料组织内容。未经核实的价格、指标和功能用占位符标明，在项目 `docs/content-sources.md` 记录来源、适用条件和核对日期。
2. 新建演示时用独立目录和唯一项目 ID，按需选择空白页或组件示例；按需选 APAC2026 或码道科技风（`--theme 码道科技风`）。已有项目先重读源文件，保留页面与画布元素的 ID、坐标和双语内容。[初始化与配置](AGENTS.md#初始化与配置)
3. 编辑 `content/deck.json` 和 `content/*.html`，由构建脚本生成网页。优先用内置组件，完整产品演示默认以致谢页收尾。产品文案、截图和发布配置留在对应项目。[内容格式与组件](references/content-and-components.md)
4. 使用 16:9 画布和原比例 Huawei Logo。按服务全称或缩写查找云图标，同一张架构图默认统一使用彩色 SVG。[设计规范](references/design.md) · [取图命令](AGENTS.md#云服务图标) · [产品与硬件图标](assets/product-icons/README.md)

## 人工编辑

- 需要手动改稿时，为目标工程启动[本地编辑器](AGENTS.md#本地编辑器)。「保存」写回工程，Agent 继续修改前重新读取源码。[画布与自定义页](references/editing.md)
- 需要离线改稿时，导出[可编辑 HTML](AGENTS.md#可编辑-html)。「保存副本」下载新文件，原工程保持不变。

## 验证与交付

- [构建并测试](AGENTS.md#构建与验证)，查看中英文逐页截图和全稿总览，检查溢出、动效及页面选择。[验收项目](references/validation.md)
- 默认交付网页预览和项目源码，说明页数与验证结果。仅按用户要求[导出指定格式、语言与页面](AGENTS.md#按需导出)或[发布到已授权的目标](AGENTS.md#发布)。
