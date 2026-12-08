# 华为产品演示项目

在 `content/deck.json` 编辑产品内容。用 `{"zh":"中文","en":"English"}` 提供双语文案，并保留已有页面 ID。用自定义正文片段扩展图示或交互。

## 预览

安装 Node.js 20+ 和 Python 3 后，从项目目录运行。

```sh
npm run build
python3 -m http.server 8798 --bind 127.0.0.1
```

用浏览器打开 <http://127.0.0.1:8798/>。英文地址加 `?lang=en`，指定页加 `#slide=2`。构建从 `content/` 生成网页和双语字典，版式在 `css/`，演示交互在 `js/`。

在目录中选择 **屏蔽页面** 可以为当前浏览器保存跳过的页面。再次打开目录可恢复它们。

## 检查与交付

运行 `npm test` 可检查基础功能。完整的双语浏览器检查、按需导出和在线发布步骤见 [操作指南](https://github.com/Leon00x/huawei-product-slides/blob/main/AGENTS.md)。
