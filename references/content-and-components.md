# 内容格式与组件

## 最少输入

以下是 `content/deck.json` 的最小示例。

```json
{
  "id": "new-product-deck",
  "title": {"zh": "新产品介绍", "en": "New product briefing"},
  "brandLabel": "HUAWEI CLOUD",
  "footer": {"zh": "新产品 · 核心价值", "en": "New product · Core value"},
  "chapters": [
    {"label": {"zh": "概览", "en": "Overview"}, "section": {"zh": "产品概览", "en": "Product overview"}}
  ],
  "slides": [
    {
      "type": "cards",
      "section": {"zh": "产品概览", "en": "Product overview"},
      "title": {"zh": "客户为什么选择它", "en": "Why customers choose it"},
      "subtitle": {"zh": "围绕客户任务描述价值", "en": "Describe value through customer tasks"},
      "cards": [
        {"title": {"zh": "价值一", "en": "Value one"}, "body": {"zh": "具体业务结果", "en": "A concrete business outcome"}},
        {"title": {"zh": "价值二", "en": "Value two"}, "body": {"zh": "具体体验改善", "en": "A concrete experience improvement"}}
      ]
    }
  ]
}
```

章节的 `section` 值与页面的 `section` 对应。生成器按页面配置计算页码、目录和跳转边界。

## 常规组件字段

每页公共字段为 id/type/title/subtitle/eyebrow/section/footer。id 为稳定且唯一的小写 slug；省略时生成器会自动分配并写回 deck.json，后续改标题或排序时保留它。文字可为普通字符串或 zh/en 对象。普通字符串在两种语言中相同，适用于产品名、数值和英文缩写；中文说明需要双语对象。

| 类型 | 内容字段 | 容量和用途 |
| --- | --- | --- |
| cover | title, eyebrow, subtitle, tagline, background | 产品名称 + 一句话定位；background 可选云山、金沙、原山景 |
| closing | thanks: {zh,en}, visionLabel, vision: {zh,en}, logo, motion | 纯色致谢页（默认白底）；左侧致谢，右侧中英愿景与较大 Logo；motion 为 fade 或 none |
| cards | cards: [{title, body}] | 2–4 个价值或能力 |
| metrics | metrics: [{value, label, body}] | 2–4 个面向客户的指标，写明单位和条件 |
| architecture | layers: [{label, items: [文字]}] | 3–5 层，每层 1–4 个模块 |
| comparison | columns: [{kicker, title, summary, bullets}] | 2 列，每列 1–4 项，比较相同维度 |
| table | headers: [文字], rows: [[文字]], note | 2–6 列、1–6 行；套餐、容量、价格或对照 |
| workflow | steps: [{title, body}], result | 3–5 步，自动轻量高亮 |
| image | image, alt, caption, body | 本地 assets 图片 + 说明；不裁切产品图 |
| canvas | canvas: {version, elements} | [自由画布](editing.md)，支持双语文本框、图片、图形、连接线、图表、表格和入场动画 |
| custom | fragment, translations | content/name.html 片段，扩展架构或互动页面 |

数据大小上限用于控制信息密度；短文本可使用上限，长文本仍需要拆页和实测。所有普通文本经过 HTML 转义，不会作为代码执行。

双语字典按中文字符串映射，某个相同中文需要两种不同译法时，改成更明确的中文或创建自定义组件；生成器遇到冲突会提示，不静默覆盖。用户输入框和 `data-no-translate` 内容不会被翻译。自定义片段的 translations 按完整文本节点匹配，例如“输入 → 输出”要提供该完整字符串的译文。

## 自定义组件

把正文片段写在 `content/new-diagram.html`。片段只包含正文，页头、标题、目录和页脚继续由模板生成。使用新样式类放在 components.css 或单独 CSS；新增脚本在 shell.html 明确引入，构建器会自动收集本地脚本和样式。通过 custom 页的 translations 字段补充中文字典：

```json
{"type":"custom","title":{"zh":"自定义图示","en":"Custom diagram"},"fragment":"content/new-diagram.html","translations":{"某节点":"A node"}}
```

## 可选组件 assets/recipes

- [examples.html](../assets/recipes/examples.html) 提供定价表和手动场景切换的正文结构。流程页直接使用内置的 `workflow` 组件。
- `pricing-table.js` 提供 `DeckPricing.render(container, rows, labels)`。每行包含 `name`、`input`、可选 `cacheInput` 和 `output`。有缓存输入时在输入列后增加等字号的缓存输入列，缺失值显示破折号。
- `scenario-switcher.js` 按 `data-ops-choice` 和 `data-ops-panel` 的对应值手动切换场景。
- `recipes.css` 提供定价表和场景切换的样式。

## 可选封面背景

在 `cover` 页的 `background` 字段选择云山、金沙或原山景。云山和金沙在左上方预留标题空间。省略字段时使用原山景。

`"theme": "APAC2026"` 是 `deck.json` 的顶层字段。它为封面和正文使用 INSPIRE APAC 2026 原图及活动标识，封面以主题底图为准。封面标题、副标题和正文组件继续使用各页字段填充。

`"theme": "CODEARTS-TECH"`（码道科技风）使用黑紫底、淡紫强调、3D 研发工作室封面与深色内容组件。封面的 `title` 是白色产品名，`subtitle` 是淡紫色主张，`tagline` 是小号说明，均可写成中英双语字段；`background` 不覆盖主题底图。新建项目会添加通用 `closing`；给既有项目切换主题时不改页序或自行加页，需要致谢时将通用收尾页加到末尾。老项目如未包含该主题，应先更新模板的生成器、shell、CSS 及封面素材，再重新构建，不覆盖已有内容。

## 演示页面选择

目录以 `<项目id>-hidden-pages-v1` 为键保存屏蔽页 ID，刷新和同源标签页继续生效。至少保留一页，取消或关闭目录会放弃草稿。目录保留屏蔽页，原稿保留页码。

## 通用致谢页

`type: "closing"` 是无页头、正文标题和页脚的独立收尾布局。左侧默认只显示 Thank You，右侧显示华为愿景的中英文与完整 Huawei Logo；不显示中文“致谢”和愿景小标题，不受语言切换影响。默认只有一次轻微淡入；打印、目录缩略图和减少动态效果时显示完整内容。

可复制 `assets/starters/thank-you.json` 中的 slide 到任意产品的 slides 末尾。thanks、vision 使用 zh/en 两个字符串，非空时同时展示；thanks.zh 默认留空，visionLabel 为可选标题文字且默认留空，logo 为项目 assets 下的本地文件，motion 可设为 none。愿景段落可用 `\n` 控制语义换行，保持人名、组织名称和英文短语完整。页面 id 保持唯一且稳定。
