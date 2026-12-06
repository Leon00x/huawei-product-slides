---
name: huawei-product-slides
description: Create or update Huawei-branded bilingual HTML product presentations using reusable layouts, Huawei Cloud service icons, optional APAC2026 backgrounds, and presentation controls. Use when the user wants a Huawei product deck, cloud architecture slides, the APAC2026 theme, or reuse of the presentation template.
---

# 华为产品演示制作

用户提供产品内容，你负责组织页面、填充组件、检查双语排版、构建交付和按用户授权发布。默认复用这里的设计和基础代码。产物是可交互 HTML 演示、单文件离线 HTML、可打印 PDF 和可部署项目；不承诺生成可编辑的 `.pptx`。

## 工作方式

1. 第一次使用时告诉用户正在使用本 skill。读取 [设计规范](references/design.md)、[内容与组件](references/content-and-components.md)。需要发布时再读 [部署流程](references/deployment.md)。
2. 从上下文获取产品名、受众、核心信息、语言和现有素材。能合理推断就继续，不要要求用户配置 CSS、组件或构建。内容不完整时先做明确占位的草稿，不编造价格、指标、可用性或功能。
3. 新产品使用独立目录和唯一项目 ID。执行 `python3 <skill根目录>/scripts/init.py <新项目目录> --id <唯一slug> --title <产品标题> --starter blank`。`--starter blank` 提供封面＋空白内容页；需要组件示例时用 `--starter examples`。脚本复制完整可运行基础代码；不从原演示仓库动态下载依赖。更新已使用该 skill 的项目时继续其目录，不重新初始化覆盖文件。
4. 主要修改新项目 `content/deck.json`。以受众任务和客户价值组织内容，每页一个重点；选择合适的布局。生成文件 `index.html`、`js/config.js`、`js/translations.js` 会重建，业务内容不能直接写在它们里面。
5. 中英文用 `{ "zh": "中文", "en": "English" }`；英文表达允许调整句式以便阅读。公共骨架一致，英文样式在 `css/english.css` 单独适配。长文案先精简或拆页，不用过小字号压入方框。
6. 从模板现有组件开始；自定义内容使用 `custom` 片段。复杂交互需要时参考 `assets/recipes/`，示例仅包含通用占位内容。价格、指标、套餐容量和案例使用当前项目资料。按需引入控制器。
7. 执行 `npm run build` 和 `npm test`，通过本地 HTTP 服务运行 `npm run test:browser`。默认 build/test 只生成和检查多文件网页，不生成离线单文件、PDF 或部署目录。只有用户明确要求导出时才使用 `npm run export:html`、`npm run export:pdf -- --lang zh` 或 `npm run export -- --lang both`；只有缺少浏览器依赖时按说明安装一次，后续不需 Agent 修改代码。参考 [检查与交付](references/validation.md)，查看 qa/contact-zh.png、qa/contact-en.png 全稿总览和 qa/slides/ 中的逐页双语截图，修复文本超出、组件重叠和页脚距离。目录支持选择屏蔽页面并保存到当前浏览器，按项目 ID 隔离；所有翻页和章节跳转跳过屏蔽页，至少保留一页。页面 id 保持稳定，已有页面改标题或排序时不要修改 id。默认流程动效在进入页时运行，支持暂停、重播、完整显示；离页停止，目录与打印显示完整内容，尊重减少动态效果设置。
8. 默认交付可预览网页和项目源文件。制作与检查完成后，在交付说明末尾简短提示：“如需便于转发或留档，也可以导出单文件 HTML 或 PDF。”此提示不是导出指令；没有用户明确要求时，不运行 build:offline、export*、test:export* 或其他打包/打印导出操作，也不为导出安装浏览器依赖。用户明确要求后只导出指定格式；用户指定页面时使用 --slides 按页码、范围或稳定 ID 导出，不为选页临时改原稿。仅要求 HTML 时不顺带生成 PDF，反之亦然；两者都明确需要时才执行组合导出。没有明确要求本任务发布时，不部署 Cloudflare/Sites、不生成其部署产物，不把历史发布记录当作本次内容修改的自动发布要求。只有部署参数、域名、认证或服务端接口需求变化时才修改 deploy/；日常内容与样式只维护一份前端源码，明确发布时由适配器读取最新源码打包。用户明确要求发布且已有授权时，执行对应平台构建和发布并验证访问页，无需重复询问已有授权。复用已有认证，不复制账号配置、OAuth、访问 PIN 或 API Key 到包内。

## 设计默认值

- 华为 Logo 使用 `assets/template/assets/huawei-logo.png` 原图，保留比例，禁止重绘或变形。
- 可选封面：云山（层叠山脊与云海）、金沙（沙丘远山），在 cover 页的 background 字段选择。
- **APAC2026** 使用 INSPIRE APAC 2026 的原版封面、正文底图和右下角活动标识。用户点名时，初始化命令加 `--theme APAC2026`，或在支持该主题的项目 `content/deck.json` 顶层设置 `"theme": "APAC2026"`。主题同时设置封面和正文底板。
- 1600×900 / 16:9，白底、华为红 `#c7000b`、深灰正文、细灰分割线，左右 84px 留白。
- 页头品牌与章节、标题/副标题、正文、页脚；控制条鼠标靠近底部或键盘操作时出现。
- 默认 2–4 张卡片、3–5 层架构、2 列比较、3–5 个流程节点。内容密集就拆页。
- 动效用于说明流程与因果。默认淡入和逐步高亮；不自动翻页，不自动轮换阅读中的场景，不增加复杂装饰动画。
- 可选致谢页使用 closing 布局：纯白背景，左侧大号 Thank You，右侧双语愿景及较大 Huawei Logo；默认不显示中文致谢和愿景小标题；两种语言同时显示，默认不加页头页脚。配置参考 assets/starters/thank-you.json；完整产品演示默认以此收尾，用户另有结束页要求时按其要求。
- 画华为云架构图时，先按服务全称或缩写查 [图标索引](assets/cloud-icons/index.json)，核对服务后在演示中使用对应 SVG，默认选彩色。同名图元按用途和索引键区分。复制到项目的操作见 [AGENTS.md](AGENTS.md#云服务图标)。
- 用户是官方演示者时，不擅自添加“公开价格/核对日期/实际以购买页面为准”等模板声明。来源和核对日期写在内部 `docs/content-sources.md`，只保留用户需要呈现的规则、单位和适用范围。

## 输入与输出

用户可以直接给自然语言内容，不必自己填写 JSON。例如：

> 使用 $huawei-product-slides，介绍华为云的新产品 X，面向企业客户。内容包括定位、三项优势、架构、套餐、一个业务案例和 Demo。中英双语，沿用华为风格，部署到一个新的 Cloudflare 项目。

你将这些内容整理成 deck.json，生成并检查演示。导出交付使用项目内现成 CLI，不为每次导出重写脚本。常规页面只修改内容；新颖图示或真实 API Demo 可以扩展组件，同时保持公共交互和品牌规范。

交付时简要说明输出位置、页数、检查结果及已发布的地址。若只有构建产物，明确说明尚未发布。安装技能的方法和目录结构见 [README](README.md)。
