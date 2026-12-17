# 维护指南

按 [SKILL.md](SKILL.md) 的流程制作演示。以下命令用于安装、生成项目和维护模板。

## 安装技能

```sh
git clone https://github.com/Leon00x/huawei-product-slides.git ~/.agents/skills/huawei-product-slides
```

也可安装在项目的 `.agents/skills/huawei-product-slides/`。重新载入会话后确认 `$huawei-product-slides` 可用。

## 初始化与配置

在技能库根目录初始化。基础生成和构建需要 Node.js 20+ 与 Python 3。

```sh
python3 scripts/init.py /path/to/my-product-deck \
  --id my-product-deck \
  --title '产品 X 介绍' \
  --title-en 'Product X briefing' \
  --starter blank
```

`--starter blank` 提供封面和空白正文页，`--starter examples` 提供六页组件示例。新项目可加 `--theme APAC2026` 或 `--theme 码道科技风`（等同 `--theme CODEARTS-TECH`）。码道科技风新稿预置致谢页。初始化会写入项目 ID 和 Worker 名称。已有项目的主题、封面与致谢页用法见 [内容格式与组件](references/content-and-components.md)。

## 本地编辑器

在技能库根目录用 Python 3.9+ 启动，画布渲染还需要 Node.js 20+。参数是受信任的本地项目目录，需要包含 `content/deck.json`、`content/shell.html` 和 `tools/render.py`。服务会执行该项目的渲染脚本。

```sh
python3 scripts/edit.py /path/to/my-product-deck --port 8799 --open
```

服务仅监听本机，默认地址为 `http://127.0.0.1:8799/`。在用户本机运行时可用 `--open` 自动打开浏览器。无桌面时省略此选项。端口冲突时可设 `--port 0` 并读取终端输出。用 Ctrl+C 停止。

编辑器支持 Ctrl/⌘+S 保存、Ctrl/⌘+Z 撤销和 Ctrl/⌘+Shift+Z 重做。保存会重建项目网页。首次给兼容的旧项目保存画布时，编辑器会在项目 `tools/render.py` 中接入画布渲染并添加 `tools/canvas.py` 和 `tools/canvas.cjs`。遇到版本冲突先保留当前改稿，再载入最新源文件。详见[编辑约定](references/editing.md)。

### 可编辑 HTML

用户指定可编辑单文件时，在编辑器点「导出可编辑 HTML」。也可在技能库根目录运行下列命令，参数依次为项目和新文件路径。导出使用已保存源码，浏览器按钮可导出当前草稿。

```sh
python3 scripts/edit_bundle.py /path/to/my-product-deck /path/to/my-product-deck.editable.html
```

文件包含项目副本、演讲者备注、编辑器、主题和素材库。离线编辑完成后点击「保存副本」下载新文件。普通放映 HTML 与 PDF 继续用后文的按需导出命令。编辑器内置 Moveable 0.53.0 和 Selecto 1.26.3，分发文件包含对应的 MIT 许可证。

## 云服务图标

按 [云服务图标目录](assets/cloud-icons/README.md) 或 [索引](assets/cloud-icons/index.json) 查完整名称、中文名、缩写或图标键。同名项用图标键指定。

```sh
python3 scripts/cloud-icons.py list ECS
python3 scripts/cloud-icons.py copy /path/to/my-product-deck ECS OBS VPC
python3 scripts/cloud-icons.py --style line copy /path/to/my-product-deck ECS
```

脚本输出可直接引用的相对路径，例如 `assets/hwc-elastic-cloud-server-ecs.svg`。线框文件名附加 `-line`。

## 产品与硬件图标

在 [产品与硬件图标目录](assets/product-icons/README.md) 查找服务器、昇腾芯片和产品标识。将所选原图复制到演示项目的 `assets/` 后，用图片页或自定义正文引用。

## 构建与验证

在演示项目目录运行以下命令。

```sh
npm run build
npm test
python3 -m http.server 8798 --bind 127.0.0.1
```

本地预览为 `http://127.0.0.1:8798/index.html`。需要浏览器检查或 PDF 导出且本机缺少相应依赖时安装。

```sh
npm install --no-save playwright
npx playwright install chromium
```

本地预览服务运行后，另开终端执行浏览器检查。修改页面选择、目录或翻页逻辑时也运行选择检查。

```sh
npm run test:browser
npm run test:visibility
```

预览端口有变更时，用 `DECK_URL` 指定 URL。可设置 `NODE_PATH` 使用已有 Playwright，并用 `BROWSER_EXECUTABLE` 指向已有 Chromium。截图位置和核对项见 [检查与交付](references/validation.md)。

## 按需导出

根据用户指定的格式、语言和页面在演示项目目录执行。

```sh
npm run export:html
npm run export:pdf -- --lang zh
npm run export:pdf -- --lang en
npm run export -- --lang both
npm run export:pdf -- --lang en --slides "1,3-5,thank-you"
node tools/export.cjs --help
```

输出默认在 `dist/exports/`，可用 `--output-dir "目标目录"` 更改。HTML 和 PDF 可通过 `--slides` 使用页码、范围或稳定页面 ID，按输入顺序去重。PDF 可用 `--browser-executable` 指定 Chromium，中文排版需要系统中文字体。导出验收使用 `npm run test:export:html` 或 `npm run test:export`。单文件构建命令 `npm run build:offline` 的输出为 `dist/offline/presentation.html`。

## 发布

确认用户指定的发布平台、项目和已有授权。访问保护与发布验收见 [发布与访问保护](references/deployment.md)。

### Cloudflare

缺少授权时用 `npx wrangler login`。构建输出到 `deploy/cloudflare/dist/public/`。为新 Worker 设置 `ACCESS_PIN`，更新已有 Worker 时复用其 Secret。

```sh
npm run build:cloudflare
npm run test:deployment
npx wrangler secret put ACCESS_PIN --config deploy/cloudflare/wrangler.json
npx wrangler deploy --config deploy/cloudflare/wrangler.json
```

本地 Worker 调试可在 `deploy/cloudflare/.dev.vars` 中设置本地 `ACCESS_PIN` 后执行 `npm run dev:cloudflare`。

### Sites

执行 `npm run build:sites` 生成 `deploy/chatgpt-sites/dist/server/index.js`。使用对应宿主工具提交入口与 Secret，发布指定版本并核对实际访问地址。

## 维护仓库

在技能库根目录检查本地链接、云图标索引、模板与发布默认值，再运行主题、编辑器和组件测试。Git 仓库内还会检查已跟踪的缓存和构建产物。

```sh
python3 scripts/audit.py
python3 tests/test_editor.py
python3 tests/test_themes.py
node --test tests/recipes.test.cjs
```

需要查看通用样例 HTML 时，执行 `python3 scripts/build-demo.py`。它在 `demo/dist/public/` 生成封面加空白页的 `index.html` 和独立的 `thank-you.html`。
