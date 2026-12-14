// Versioned, JSON-only document. File access and rendering live outside the model.
export function uid() {
  return 'item-' + crypto.randomUUID()
}

export function addElement(slide, src, kind) {
  slide.canvas ??= {version:1,elements:[]}
  const element = src
    ? {id: uid(), type: 'image', src, x: 600, y: 300, width: 400, height: 300}
    : {id: uid(), type: 'text', text: {zh: '双击编辑文字', en: 'Double-click to edit'},
       x: 500, y: 390, width: 600, height: 120, fontSize: 44, color: '#25272d', align: 'center'}
  if (kind) {
    const shape = ['rect','round','ellipse','arrow'].includes(kind)
    const base = {id:uid(), x:480, y:300, width:640, height:380, color:'#c7000b',fontSize:24}
    if (shape) Object.assign(base,{type:'shape',shape:kind,width:300,height:180})
    else if (kind === 'table') Object.assign(base, {type:'table',rows:[
      [{zh:'名称',en:'Name'},{zh:'数量',en:'Count'}],['A','30'],['B','60']]})
    else Object.assign(base,{type:'chart',chartType:kind,rows:[['A',30],['B',60],['C',45]]})
    slide.canvas.elements.push(base)
    return base
  }
  slide.canvas.elements.push(element)
  return element
}

export function addPage(doc, index, duplicate, portable = false) {
  const slides = doc.deck.slides
  const slide = slides[index]
  const page = duplicate ? structuredClone(slide) : {
    type: 'canvas', title: {zh: '新页面', en: 'New slide'}, eyebrow: '',
    section: slide.section ?? doc.deck.chapters?.[0]?.section ?? '开场',
    canvas: {version: 1, elements: []}
  }
  if (duplicate && portable) page.sourceId = slide.sourceId ?? slide.id
  page.id = uid()
  if (duplicate && page.type === 'custom') {
    const name = 'content/copy-' + crypto.randomUUID() + '.html'
    doc.fragments[name] = structuredClone(doc.fragments[slide.fragment])
    page.fragment = name
  }
  slides.splice(index + 1, 0, page)
}

export function localized(value, language) {
  return typeof value === 'object' ? value[language] : value
}

// Keep the document independent of a particular storage backend. The local
// adapter supplies existing assets by path. A portable writer can provide
// those same paths as data URLs in assets and embed the JSON in a script tag.
export function serialize(doc) {
  const fragments = {}
  for (const slide of doc.deck.slides) {
    if (slide.type === 'custom') fragments[slide.fragment] = doc.fragments[slide.fragment]
  }
  const references = JSON.stringify([doc.deck, ...Object.values(fragments).map(entry => entry.fields)])
  const assets = Object.fromEntries(Object.entries(doc.assets).filter(([name]) => references.includes(name)))
  return JSON.stringify({...doc, fragments, assets}).replaceAll('<', '\\u003c')
}

// A selector maps a template field to its visual element. Repeated fields use
// document order within one slide, so identical labels remain independent.
export function bindings(doc, slide, root) {
  const fields = new Map()
  function bind(node, owner, key, label, type = 'text') {
    if (node && owner && owner[key] != null) fields.set(node, {owner, key, label, type})
  }
  function one(selector, key, label, type) {
    bind(root.querySelector(selector), slide, key, label, type)
  }
  function repeated(selector, rows, key, label) {
    root.querySelectorAll(selector).forEach((node, i) => bind(node, rows[i], key, label))
  }
  one('.cover-copy h1, .heading h2', 'title', '标题')
  one('.cover-copy .eyebrow, .heading .eyebrow', 'eyebrow', '栏目')
  one('.cover-subtitle, .heading > p', 'subtitle', '副标题')
  one('.cover-english', 'tagline', '标语')
  switch (slide.type) {
    case 'cards':
    case 'metrics':
    case 'workflow':
    case 'comparison': {
      const [parent, rows] = {
        cards: ['.kit-card', slide.cards], metrics: ['.kit-metrics article', slide.metrics],
        workflow: ['.kit-flow article', slide.steps], comparison: ['.kit-compare article', slide.columns]
      }[slide.type]
      repeated(parent + ' h3', rows, slide.type === 'metrics' ? 'label' : 'title', '小标题')
      repeated(parent + ' p', rows, slide.type === 'comparison' ? 'summary' : 'body', '正文')
      if (slide.type === 'metrics') repeated(parent + ' b', rows, 'value', '数值')
      if (slide.type === 'comparison') {
        repeated(parent + ' .kit-index', rows, 'kicker', '栏目')
        root.querySelectorAll(parent).forEach((col, i) => {
          col.querySelectorAll('li').forEach((node, j) => bind(node, rows[i].bullets, j, '条目'))
        })
      }
      if (slide.type === 'workflow') one('.kit-note', 'result', '结果')
      break
    }
    case 'architecture':
      repeated('.kit-layer h3', slide.layers, 'label', '层级')
      root.querySelectorAll('.kit-layer').forEach((layer, i) => {
        layer.querySelectorAll('div > span').forEach((node, j) => bind(node, slide.layers[i].items, j, '模块'))
      })
      break
    case 'table':
      root.querySelectorAll('th').forEach((node, i) => bind(node, slide.headers, i, '表头'))
      root.querySelectorAll('tbody tr').forEach((row, i) => {
        row.querySelectorAll('td').forEach((node, j) => bind(node, slide.rows[i], j, '单元格'))
      })
      one('.kit-note', 'note', '注释')
      break
    case 'image':
      one('.kit-image img', 'image', '图片', 'image')
      one('.kit-image h3', 'caption', '图片标题')
      one('.kit-image p', 'body', '图片说明')
      break
    case 'closing':
      for (const [key, selector] of [['thanks', '.closing-greeting'], ['vision', '.closing-vision']]) {
        root.querySelectorAll(selector + ' [lang]').forEach(node => {
          bind(node, slide[key], node.lang.slice(0, 2), node.lang === 'en' ? '英文' : '中文', 'literal')
        })
      }
      break
    case 'custom': {
      const slots = doc.fragments[slide.fragment].fields
      root.querySelectorAll('[data-editor-key]').forEach(node => {
        const key = node.dataset.editorKey
        if (slots[key]?.src) bind(node, slots[key], 'src', '页面图片', 'image')
        else bind(node, slots, key, '页面文字')
      })
    }
  }
  for (const element of slide.canvas?.elements ?? []) {
    const node = root.querySelector('[data-element-id="' + element.id + '"]')
    if (!node) continue
    const labels = {image:'图片', text:'文本框',shape:'图形',table:'表格',chart:'图表'}
    const image = element.type === 'image'
    fields.set(node, {owner: element, key: image ? 'src' : 'text', type: element.type,
      label: labels[element.type], element})
  }
  return fields
}

// Use immutable snapshots for page edits. Large image payloads live in a
// separate asset map shared by history entries, including after an undo.
export class History {
  constructor(doc) {
    this.doc = doc
    this.back = []
    this.forward = []
    this.saved = this.snapshot()
  }
  snapshot() {
    const {deck, fragments} = this.doc
    return JSON.stringify({deck, fragments})
  }
  checkpoint(previous, index) {
    if (this.snapshot() === previous) return false
    this.back.push({data: previous, index})
    if (this.back.length > 60) this.back.shift()
    this.forward.length = 0
    return true
  }
  restore(from, to, index) {
    if (!from.length) return index
    to.push({data: this.snapshot(), index})
    const entry = from.pop()
    Object.assign(this.doc, JSON.parse(entry.data))
    return entry.index
  }
}
