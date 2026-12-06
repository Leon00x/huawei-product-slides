# 维护指南

制作或更新演示稿时，先读 [SKILL.md](SKILL.md)。演示内容和排版分别参考 [内容与组件](references/content-and-components.md) 和 [设计规范](references/design.md)。

## 安装技能

将仓库安装到 Codex 用户技能目录。

```sh
git clone https://github.com/Leon00x/huawei-product-slides.git ~/.agents/skills/huawei-product-slides
```

也可安装在项目的 `.agents/skills/huawei-product-slides/`。重新载入会话后确认 `$huawei-product-slides` 可用。

## 初始化与配置

基础生成和构建需要 Node.js 20+ 与 Python 3。在技能仓库目录执行初始化命令。

```sh
python3 scripts/init.py /path/to/my-product-deck \
  --id my-product-deck \
  --title '产品 X 介绍' \
  --title-en 'Product X briefing' \
  --starter blank
```

`--starter blank` 提供封面和空白正文页。`--starter examples` 提供六页组件示例。新项目用 APAC2026 时，在初始化命令加 `--theme APAC2026`。

在演示项目的 `content/deck.json` 编辑内容。云山、金沙和原山景使用封面页的 `background` 字段，例如 `"background": "云山"`。已包含 APAC2026 主题素材的项目在文件顶层设置 `"theme": "APAC2026"`，再重新构建。

自定义页面使用 `content/*.html`。生成器写出 `index.html`、`js/config.js` 和 `js/translations.js`。通用致谢页配置可从 `assets/starters/thank-you.json` 复用。

## 云服务图标

画华为云架构图时先查 [图标目录](assets/cloud-icons/README.md) 或 [索引](assets/cloud-icons/index.json)。取图脚本支持完整名称、已有中文名、缩写和图标键。同名项可按图标键指定。

```sh
python3 scripts/cloud-icons.py list ECS
python3 scripts/cloud-icons.py copy /path/to/my-product-deck ECS OBS VPC
python3 scripts/cloud-icons.py --style line copy /path/to/my-product-deck ECS
```

彩色文件保留完整名称和缩写，例如 `assets/hwc-elastic-cloud-server-ecs.svg`。线框文件名附加 `-line`。将输出的相对路径用于图片页或自定义架构图。采用同一套风格，并在图标旁标注服务名称。图标库来自 [Huawei Cloud LATAM](ASSETS.md#华为云服务图标)。

## 构建与验证

在生成的演示项目目录检查普通网页。

```sh
npm run build
npm test
python3 -m http.server 8798 --bind 127.0.0.1
```

本地预览为 `http://127.0.0.1:8798/index.html`。另开终端执行 `npm run test:browser` 可检查双语排版并生成截图。浏览器依赖、其他视口和验收步骤见 [检查与交付](references/validation.md)。

## 按需导出

只在用户要求时导出指定格式。日常构建和浏览器检查用于网页预览。导出命令在演示项目目录执行。

```sh
npm run export:html
npm run export:pdf -- --lang zh
npm run export:pdf -- --lang en
npm run export -- --lang both
```

默认输出到 `dist/exports/`。可用 `--output-dir "目标目录"` 改变路径，或使用 `--slides "1,3-5,thank-you"` 按页码、范围和稳定页面 ID 选择页面。选页顺序以参数为准，重复页只保留第一次。HTML 和 PDF 均支持选页。

HTML 导出可直接运行。首次导出 PDF 时，按需安装 Playwright 与 Chromium。

```sh
npm install --no-save playwright
npx playwright install chromium
```

已有 Chromium 可用 `--browser-executable` 或 `BROWSER_EXECUTABLE` 指定。`npm run build:offline` 是现有的单文件构建命令，输出到 `dist/offline/presentation.html`。导出验收使用 `npm run test:export:html` 或 `npm run test:export`。

## 发布

按用户明确授权的平台和项目发布。Cloudflare 构建输出到 `deploy/cloudflare/dist/public/`，Sites 构建输出 ESM Worker。授权、访问 PIN 与验收细节见 [部署流程](references/deployment.md)。

```sh
npm run build:cloudflare
npm run test:deployment
npm run deploy:cloudflare
```

Sites 构建使用 `npm run build:sites`，按对应宿主的流程发布。

## 维护仓库

`assets/template/` 存放项目模板，`assets/starters/` 存放起始内容，`assets/recipes/` 存放可选组件。模板审计和组件测试在技能仓库根目录运行。

```sh
python3 scripts/audit.py
node --test tests/recipes.test.cjs
```

需要刷新仓库演示时，运行 `python3 scripts/build-demo.py`，生成 `demo/index.html` 和 `demo/thank-you.html`。
