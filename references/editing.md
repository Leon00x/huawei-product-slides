# 本地编辑约定

## 编辑范围

- 标准页的文字、卡片、流程步骤、表格单元格和图片沿用原模板布局。双击文字后按 Enter 完成，Shift+Enter 换行，Esc 取消。右侧可以分别填写中文和英文。首张封面的标题和项目名原本一致时，编辑器会同步更新二者。
- 自定义页通过下方的标记开放可编辑内容。涉及脚本、表单、视频或唯一 DOM ID 的页面保留原来的交互结构。编辑器会限制部分交互页的复制和删除，避免破坏脚本引用。通过「预览」操作按钮、播放视频和切换场景。
- 自由画布页保留主题、标题和页脚。也可以在现有页面上添加画布元素。拖动控制点调尺寸，顶部手柄旋转。上传支持 PNG、JPEG 和 WebP，已引用的项目 SVG 可以继续显示。
- 保存将修改写入源文件并重新构建网页。PDF、独立 HTML 和发布按用户要求另行触发。纯手写 HTML 工程接入前需要提供模板的内容文件和渲染入口。

## 画布操作

- 拖出选框或按住 Shift 点选多个元素。通过属性面板对齐、均分、组合或调整前后顺序。方向键微调，Shift 配合方向键每次移动 10 像素。「图层」可选中被遮挡或已锁定的对象。
- Ctrl/⌘ 配合 C、V、D 分别用于编辑器内复制、粘贴和创建副本。Ctrl/⌘+G 组合，配合 Shift 取消组合。选中两个独立对象后可添加连接线，移动端点后连线自动更新。
- 在属性面板的文本框中选中一段文字可设粗体、斜体、下划线和强调色。替换该语言的文字会重置局部格式。裁剪图片通过放大和水平、垂直焦点控制，可恢复原图。
- 「素材」提供云服务彩色和线框 SVG，以及产品和硬件素材。用名称或缩写搜索，点击插入。「插入」提供矩形、椭圆、箭头、连接线、图表和表格。数据框支持逗号或 Tab 分列，每行一条记录。
- 「备注」按页填写中英文讲解词。预览时点击「演讲者备注」在同一窗口查看，内容跟随页码和语言切换。普通放映网页和 PDF 不包含这些备注。
- 浏览器在 IndexedDB 中保存本地草稿。用同一浏览器和地址重新打开同一源码版本时可恢复。可编辑 HTML 内含编辑器、演示资源和素材库，修改后用「保存副本」获取新文件。原工程继续通过本地编辑器维护。

## 自定义页

把单块双语文字放在独立的叶节点，中文放在正文，英文放在 `data-en-text`。图片使用本地路径。给新内容分配片段内唯一且稳定的 `data-edit-id`。旧片段省略 ID 时按本次载入的源文件顺序识别。脚本动态更新的节点可单独标为 `data-edit-locked`。

```html
<span data-edit-id="gateway" data-en-text="Inference gateway">推理网关</span>
<img data-edit-id="server" src="assets/server.png" alt="Server">
```

渲染器使用原片段，编辑器只替换指定文本和属性。引用同一片段的页面共享内容。保留原有 SVG 路径、动效、事件属性和脚本所用的选择器。

## 自由画布

在 `deck.json` 中为每个元素使用稳定的页内唯一 ID。坐标和尺寸使用 1600 × 900 设计像素，从页面左上角起算。数组末尾的元素在上层。标题、导航及页脚沿用模板，排版时预留空间。

```json
{
  "id": "solution",
  "type": "canvas",
  "section": {"zh": "解决方案", "en": "Solutions"},
  "title": {"zh": "推理服务", "en": "Inference service"},
  "canvas": {
    "version": 1,
    "elements": [
      {
        "id": "endpoint",
        "type": "text",
        "text": {"zh": "统一接入", "en": "Unified access"},
        "x": 160, "y": 320, "width": 420, "height": 80,
        "fontSize": 36, "bold": true, "color": "#222326", "align": "center"
      }
    ]
  }
}
```

图片元素使用 `type: "image"` 和 `src: "assets/file.png"`，可选 `alt`。位置和尺寸与文本框相同。元素须位于画布内。中英文共享位置和样式，修改长文案后检查两种语言是否截断。

图形元素 `type: "shape"` 指定 `shape` 为 rect、round、ellipse 或 arrow，另设颜色。连接线元素 `type: "connector"` 使用 `from` 和 `to` 引用同页两个非连线元素的 ID。图表使用 `type: "chart"`、`chartType` 为 bar、line 或 pie，`rows` 为标签与数值组成的二维数组。表格使用 `type: "table"`，`rows` 的首行为表头。可将 `animation` 设置为 `{"effect":"rise","duration":0.6,"delay":0.2}`，效果可选 fade、rise、zoom，时间单位为秒。每页 `notes` 使用 zh/en 对象。

## 数据和存储

`editor/model.js` 维护版本化 JSON 文档。顶层 `format` 为 `huawei-product-slides`，`version` 为 1。`deck` 包含项目内容和各页画布。`fragments` 按相对路径保存原始片段与字段值，编辑值优先。`assets` 按项目相对路径映射到 Data URL。本地模式按需从项目读取已有资源。序列化时转义小于号，允许将 JSON 嵌入 HTML 的数据脚本块。`scripts/edit_bundle.py` 打包演示运行时和资源，`editor/portable.js` 负责浏览器端恢复与保存。画布元素由项目构建与离线编辑器共享的 `tools/canvas.cjs` 渲染。

`scripts/edit_project.py` 在临时目录渲染，核对源文件版本后逐文件替换。写入出错时回滚本次替换。项目路径、保存版本、撤销记录和预览地址由本地会话管理。关闭编辑器前先保存修改。
