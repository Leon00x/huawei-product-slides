import {handles, align} from './selection.js'
import {offline, previewHTML, download, recovery} from './portable.js'
import {uid, addElement, addPage, bindings, History, localized, serialize} from './model.js'

const byId = id => document.getElementById(id)
const stage = byId('stage')
const desk = byId('desk')
const surface = byId('surface')
const box = byId('box')
const panel = byId('properties')
const frameCSS = 'body,#viewport{width:1600px!important;height:900px!important;inset:0!important}#deck{transform:none!important;box-shadow:none}#controls,.controls,#toast,dialog{display:none!important}.slide,.slide *{animation:none!important;transition:none!important}'
let project, doc, history, page = 0, lang = 'zh', scale = 1
let fields = new Map(), selected = null, inline, busy = false
let requestId = 0, movingPage, uploadTarget

const slides = () => doc.deck.slides
const current = () => slides()[page]
let selection = [], clipboard = [], tab = 'props', zoom = 1
const fieldKey = field => field.element?.id ?? [...fields.values()].indexOf(field)
const dirty = () => history.snapshot() !== history.saved

// Keep uncommitted text in the recovery copy too. Only a completed edit
// becomes an undo step or triggers rendering.
function watchText(input, field, language) {
  input.addEventListener('input', () => {
    const {owner, key} = field
    const previous = owner[key]
    const marks = field.element?.marks
    try {
      const pair = typeof previous === 'string' ? {zh:previous,en:previous} : previous ?? {zh:'',en:''}
      owner[key] = field.type === 'literal' ? input.value : {...pair,[language]:input.value}
      if (marks) field.element.marks = {...marks,[language]:[]}
      remember(dirty())
    } finally {
      if (previous === undefined) delete owner[key]
      else owner[key] = previous
      if (marks) field.element.marks = marks
    }
  })
}

function pendingInput() {
  byId('save').disabled = false
  byId('status').textContent = '未保存'
}

async function api(name, payload) {
  const response = await fetch('/api/' + name, payload ? {
    method: 'POST', headers: {'Content-Type': 'application/json', 'X-Revision': payload.revision},
    body: serialize(payload.document)
  } : {})
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}

function report(error) {
  byId('error').textContent = error.message
  byId('error').hidden = false
}
byId('error').onclick = () => { byId('error').hidden = true }

function status() {
  byId('undo').disabled = busy || !history.back.length
  byId('redo').disabled = busy || !history.forward.length
  const unsaved = dirty()
  remember(unsaved)
  byId('save').disabled = busy || !unsaved
  byId('status').textContent = busy ? '正在保存…' : unsaved ? '未保存' : '已保存'
  byId('name').textContent = localized(doc.deck.title, lang)
  byId('count').textContent = slides().length
  byId('position').textContent = '第 ' + (page + 1) + ' / ' + slides().length + ' 页'
  for (const id of ['zh', 'en']) byId(id).setAttribute('aria-pressed', id === lang)
}

function fit() {
  scale = Math.min((desk.clientWidth - 54) / 1600, (desk.clientHeight - 54) / 900)
  scale = Math.max(0.05, scale * zoom)
  move.fit(scale)
  Object.assign(byId('paper').style, {width: 1600 * scale + 'px', height: 900 * scale + 'px'})
  stage.style.transform = 'scale(' + scale + ')'
  byId('zoom').textContent = Math.round(scale * 100) + '%'
  for (const thumb of document.querySelectorAll('.thumb iframe')) {
    thumb.style.transform = 'scale(' + thumb.parentElement.clientWidth / 1600 + ')'
  }
  outline()
}

function outline() {
  box.hidden = !selected || !!selected.element
  if (!selected) return
  const rect = selected.node.getBoundingClientRect()
  Object.assign(box.style, {
    left: rect.left * scale + 'px', top: rect.top * scale + 'px',
    width: rect.width * scale + 'px', height: rect.height * scale + 'px'
  })
}

function select(node) {
  if (fields.get(node)?.element) return selectItems([fields.get(node).element.id])
  selection = []
  tab = 'props'
  move.highlight([])
  selected = fields.get(node) ?? null
  outline()
  inspector()
}

function change(action, key = null, keepPanel = false) {
  if (busy) return
  const previous = history.snapshot()
  const index = page
  action()
  if (history.checkpoint(previous, index)) refresh(key, keepPanel)
}

function travel(undo) {
  if (busy) return
  const {back, forward} = history
  page = undo ? history.restore(back, forward, page) : history.restore(forward, back, page)
  refresh()
}

function showPage(index, key = null, keepPanel = false) {
  if (page !== index) tab = 'props'
  page = index
  const frame = stage.contentDocument
  const roots = [...frame.querySelectorAll('#deck > .slide')]
  roots.forEach((node, i) => {
    node.classList.toggle('active', i === page)
    node.inert = i !== page
    node.setAttribute('aria-hidden', String(i !== page))
  })
  const root = roots[page]
  if (!root || root.dataset.slideId !== current().id) return refresh()
  fields = bindings(doc, current(), root)
  for (const [node, field] of fields) field.node = node
  selection = Array.isArray(key) ? key : typeof key === 'string' ? [key] : []
  move.mount(elements(),scale,selection)
  selected = [...fields.values()].find(f => fieldKey(f) === (Array.isArray(key) ? key[0] : key)) ?? null
  if (selection.length > 1) selected = null
  const scroll = panel.scrollTop
  if (!keepPanel || !selected) inspector()
  if (key !== null) panel.scrollTop = scroll
  outline()
  status()
  document.querySelectorAll('.thumb').forEach((button, i) => button.classList.toggle('chosen', i === page))
  document.querySelector('.thumb.chosen')?.scrollIntoView({block:'nearest'})
  // Script-controlled pages may have unique DOM IDs and global event handlers.
  const interactive = current().type === 'custom' &&
    root.querySelector('.kit-body :is([id],button,video,input,script,[role="button"],[data-architecture])')
  byId('copy').disabled = !!interactive
  byId('remove').disabled = !!interactive || slides().length === 1
  byId('copy').title = byId('remove').title = interactive ? '交互页面由项目脚本控制' : ''
}

function thumbnails() {
  const frame = stage.contentDocument
  const styles = [...frame.querySelectorAll('link[rel=stylesheet],style[data-project-style]')].map(link => link.outerHTML).join('')
  const list = byId('pages')
  list.replaceChildren()
  frame.querySelectorAll('#deck > .slide').forEach((root, i) => {
    const copy = root.cloneNode(true)
    copy.classList.add('active')
    copy.querySelectorAll('video, audio').forEach(media => {
      media.removeAttribute('src')
      media.querySelectorAll('source').forEach(source => source.remove())
    })
    const button = document.createElement('button')
    button.className = 'thumb'
    button.dataset.page = i + 1
    button.draggable = true
    button.title = localized(slides()[i].title, lang)
    button.onclick = () => showPage(i)
    button.ondragstart = event => {
      movingPage = i
      event.dataTransfer.setData('text/plain', slides()[i].id)
    }
    button.ondragend = () => { movingPage = undefined }
    button.ondragover = event => {
      event.preventDefault()
      button.classList.add('over')
    }
    button.ondragleave = () => button.classList.remove('over')
    button.ondrop = event => {
      event.preventDefault()
      button.classList.remove('over')
      if (!Number.isInteger(movingPage) || i === movingPage) return
      change(() => {
        const [moved] = slides().splice(movingPage, 1)
        slides().splice(i, 0, moved)
        page = i
      })
    }
    const preview = document.createElement('iframe')
    preview.setAttribute('sandbox', 'allow-same-origin')
    preview.tabIndex = -1
    preview.title = '第 ' + (i + 1) + ' 页'
    preview.srcdoc = '<!doctype html><html lang="' + lang + '"><head><base href="' +
      frame.location.href + '">' + styles + '<style>' + frameCSS + '</style></head><body class="' +
      (lang === 'en' ? 'english-deck' : '') + '"><div id="deck">' + copy.outerHTML + '</div></body></html>'
    button.append(document.createElement('div'))
    button.firstChild.append(preview)
    list.append(button)
  })
}

async function refresh(key = null, keepPanel = false) {
  const id = ++requestId
  status()
  byId('error').hidden = true
  surface.inert = true
  try {
    const url = offline ? null : (await api('preview',project)).url
    if (id !== requestId) return
    stage.onload = () => {
      if (id !== requestId) return
      const frame = stage.contentDocument
      if (!frame.querySelector('#deck')) return report(new Error('无法载入预览'))
      const css = frame.createElement('style')
      css.textContent = frameCSS
      frame.head.append(css)
      thumbnails()
      showPage(page, key, keepPanel)
      fit()
      surface.inert = false
    }
    if (offline) stage.srcdoc = previewHTML(doc,bindings,lang,page)
    else stage.contentWindow.location.replace(url + '?lang=' + lang + '#slide=' + (page + 1))
  } catch (error) {
    if (id === requestId) {
      surface.inert = false
      report(error)
    }
  }
}

function addButton(label, action, parent = panel) {
  const button = document.createElement('button')
  const span = document.createElement('span')
  span.textContent = label
  button.append(span)
  button.onclick = action
  parent.append(button)
  return button
}

function control(label, value, type, parent, onChange) {
  const options = typeof type === 'object' ? Object.entries(type) : [['left','左对齐'], ['center','居中'], ['right','右对齐']]
  if (typeof type === 'object') type = 'select'
  const wrapper = document.createElement('label')
  wrapper.textContent = label
  const input = document.createElement(type === 'textarea' ? 'textarea' : type === 'select' ? 'select' : 'input')
  if (type === 'textarea') input.rows = Math.min(7, Math.max(2, Math.ceil(value.length / 20)))
  else if (type === 'select') {
    for (const [key, name] of options) {
      input.add(new Option(name, key))
    }
  } else input.type = type
  input.value = value
  input.oninput = pendingInput
  input.onchange = () => {
    onChange(type === 'number' ? Number(input.value) : input.value)
    status()
  }
  wrapper.append(input)
  parent.append(wrapper)
  return input
}

function setText(field, language, value, keepPanel = false) {
  const {owner, key} = field
  const previous = owner[key]
  if (field.type === 'literal' ? previous === value : localized(previous, language) === value) return
  change(() => {
    if (field.type === 'literal') owner[key] = value
    else {
      const linkedTitle = owner === slides()[0] && owner.type === 'cover' && key === 'title' &&
        ['zh','en'].every(language => localized(doc.deck.title, language) === localized(previous, language))
      const pair = typeof previous === 'string' ? {zh: previous, en: previous} : {...previous}
      if (field.element?.marks) delete field.element.marks[language]
      pair[language] = value
      owner[key] = pair
      if (linkedTitle) doc.deck.title = {...pair}
    }
  }, fieldKey(field), keepPanel)
}

function inspector() {
  panel.replaceChildren()
  panel.scrollTop = 0
  for (const id of ['props','layers','notes']) byId(id).setAttribute('aria-pressed',tab === id)
  const label = byId('heading')
  if (tab === 'notes') {
    label.textContent = '演讲者备注'
    for (const language of ['zh','en']) {
      const value = current().notes ?? {zh:'',en:''}
      const input = control(language === 'zh' ? '中文' : 'English',localized(value,language),'textarea',panel,next => {
        const old = history.snapshot()
        const notes = current().notes ?? {zh:'',en:''}
        current().notes = {zh:localized(notes,'zh'),en:localized(notes,'en'),[language]:next}
        history.checkpoint(old,page)
        status()
      })
      watchText(input,{owner:current(),key:'notes'},language)
      input.rows = 6
    }
    return
  }
  if (tab === 'layers') {
    label.textContent = '画布图层'
    note('单击图层可单独选择组合内的元素。')
    for (const item of [...elements()].reverse()) {
      const title = {image:'图片',text:'文本',shape:'图形',connector:'连接线',table:'表格',chart:'图表'}[item.type]
      const name = item.type === 'text' ? localized(item.text,lang) : item.alt ?? item.shape ?? item.chartType ?? ''
      const button = addButton((item.locked ? '已锁定 · ' : '') + title + '  ' + name,() => selectItems([item.id],false))
      button.className = 'field'
      button.setAttribute('aria-pressed',selection.includes(item.id))
    }
    return
  }
  label.textContent = selected?.label ?? '页面'
  if (selection.length) {
    const items = chosen()
    if (items.length === 1 && items[0].type === 'connector') label.textContent = '连接线'
    if (items.length > 1) label.textContent = '已选 ' + items.length + ' 个元素'
    if (items.length === 1 && !items[0].locked) {
      if (selected) fieldTools(selected)
      elementTools(items[0])
    }
    layerTools()
    addButton('返回页面',() => select(null))
    return
  }
  if (!selected) {
    const labels = {cover:'封面', closing:'致谢', custom:'自定义页面', canvas:'自由画布', cards:'卡片',
      comparison:'对比', architecture:'架构', workflow:'流程', image:'图片', metrics:'指标', table:'表格'}
    note([labels[current().type], doc.deck.theme, '1600 × 900'].filter(Boolean).join('  ·  '))
    for (const [node, field] of fields) {
      if (field.element && !['text','image'].includes(field.type)) continue
      const value = field.owner[field.key]
      const name = field.type === 'image' ? '▧  ' + value.split('/').pop() : localized(value, lang)
      if (!name && !field.element && field.key !== 'title' && field.key !== 'subtitle') continue
      addButton(name || field.label, () => select(node)).className = 'field'
    }
    return
  }
  fieldTools(selected)
  addButton('返回页面', () => select(null))
}

function fieldTools(field) {
  const value = field.owner[field.key]
  if (field.type === 'image') {
    addButton('替换图片', () => chooseImage(field))
  } else if (field.type === 'literal') {
    watchText(control(field.label,value,'textarea',panel,next => setText(field,lang,next,true)),field,lang)
  } else if (field.type === 'text') {
    for (const language of ['zh', 'en']) {
      const input = control(language === 'zh' ? '中文' : 'English', localized(value, language), 'textarea', panel,
        next => setText(field, language, next, true))
      watchText(input,field,language)
    }
  }
}


const elements = () => current().canvas?.elements ?? []
const chosen = () => elements().filter(item => selection.includes(item.id))
const editable = () => chosen().filter(item => !item.locked && item.type !== 'connector')
const clamp = (n, min, max) => Math.min(max, Math.max(min, Math.round(n)))

function constrain(item) {
  item.width = clamp(item.width, 12, 1600)
  item.height = clamp(item.height, 12, 900)
  item.x = clamp(item.x, 0, 1600 - item.width)
  item.y = clamp(item.y, 0, 900 - item.height)
}

function selectItems(ids, expand = true) {
  const groups = new Set(elements().filter(item => ids.includes(item.id) && item.group).map(item => item.group))
  selection = elements().filter(item => ids.includes(item.id) || (expand && groups.has(item.group))).map(item => item.id)
  selected = selection.length === 1 ? [...fields.values()].find(field => field.element?.id === selection[0]) : null
  tab = 'props'
  move.highlight(selection)
  outline()
  inspector()
}

function livePosition(next) {
  const node = [...fields.values()].find(f => f.element?.id === next.id)?.node
  if (!node) return
  Object.assign(node.style, {left:next.x+'px',top:next.y+'px', width:next.width+'px',height:next.height+'px',
    transform:'rotate(' + (next.rotation ?? 0) + 'deg)'})
}

const move = handles(surface, selectItems, edits => {
  change(() => {
    for (const item of elements()) {
      if (edits.has(item.id)) Object.assign(item, edits.get(item.id))
    }
  }, selection)
}, livePosition)

function removeElement() {
  const ids = new Set(chosen().filter(item => !item.locked).map(item => item.id))
  if (!ids.size) return
  change(() => {
    current().canvas.elements = elements().filter(item => !ids.has(item.id) && !ids.has(item.from) && !ids.has(item.to))
  })
}

function copyItems() {
  const ids = new Set(editable().map(item => item.id))
  if (!ids.size) return
  clipboard = structuredClone(elements().filter(item => ids.has(item.id) || (ids.has(item.from) && ids.has(item.to))))
}

function pasteItems() {
  if (!clipboard.length) return
  const map = new Map()
  const remap = id => {
    if (!map.has(id)) map.set(id,uid())
    return map.get(id)
  }
  const copies = structuredClone(clipboard)
  for (const item of copies) {
    item.id = remap(item.id)
    if (item.group) item.group = remap(item.group)
    if (item.type === 'connector') {
      item.from = remap(item.from)
      item.to = remap(item.to)
    } else {
      item.x += 24
      item.y += 24
      constrain(item)
    }
  }
  change(() => {
    current().canvas ??= {version:1,elements:[]}
    elements().push(...copies)
  }, copies.filter(item => item.type !== 'connector').map(item => item.id))
}

function connect() {
  const nodes = editable()
  if (nodes.length !== 2) return report(new Error('按住 Shift 选择两个画布元素，再添加连接线'))
  const item = {id:uid(),type:'connector',from:selection[0],to:selection[1],color:'#687083'}
  change(() => elements().unshift(item), [item.id])
}

function grid() {
  const row = document.createElement('div')
  row.className = 'grid'
  panel.append(row)
  return row
}

function note(text) {
  const info = document.createElement('small')
  info.textContent = text
  panel.append(info)
}

function layerTools() {
  const items = chosen()
  const normal = editable()
  const locked = items.some(item => item.locked)
  const row = grid()
  addButton(locked ? '解锁' : '锁定', () => change(() => {
    for (const item of items) item.locked = !locked
  }, selection), row)
  if (locked) return
  if (normal.length) {
    addButton('复制副本', () => { copyItems(); pasteItems() }, row)
    for (const [label,front] of [['置顶',true],['置底',false]]) addButton(label, () => change(() => {
      const others = elements().filter(item => !items.includes(item))
      current().canvas.elements = front ? [...others,...items] : [...items,...others]
    }, selection), row)
  }
  if (normal.length >= 2) {
    const group = normal.every(item => item.group && item.group === normal[0].group)
    addButton(group ? '取消组合' : '组合', () => change(() => {
      const id = uid()
      for (const item of normal) {
        if (group) delete item.group
        else item.group = id
      }
    }, selection), row)
    if (normal.length === 2) addButton('连接', connect,row)
    const options = {left:'左对齐',right:'右对齐',middle:'水平居中',center:'垂直居中',top:'顶对齐',bottom:'底对齐'}
    if (normal.length > 2) Object.assign(options,{spaceX:'水平分布',spaceY:'垂直分布'})
    for (const [mode,label] of Object.entries(options)) {
      addButton(label, () => change(() => align(normal,mode), selection), row)
    }
  }
  addButton('删除元素',removeElement).className = 'danger'
}

function richControls(item) {
  const inputs = [...panel.querySelectorAll('textarea')]
  const row = grid()
  const format = style => {
    const input = inputs.find(node => node.selectionEnd !== node.selectionStart && node.dataset.active)
    if (!input) {
      if (style.bold) change(() => { item.bold = !item.bold }, item.id)
      else report(new Error('请先在中文或英文字段里选中要设置的文字'))
      return
    }
    const language = inputs.indexOf(input) === 0 ? 'zh' : 'en'
    change(() => {
      item.marks ??= {}
      item.marks[language] ??= []
      if (style.clear) item.marks[language] = []
      else item.marks[language].push({start:input.selectionStart,end:input.selectionEnd,...style})
    }, item.id)
  }
  inputs.forEach(input => {
    input.onfocus = () => {
      for (const node of inputs) delete node.dataset.active
      input.dataset.active = 'true'
    }
  })
  for (const [label,style] of [['加粗',{bold:true}],['斜体',{italic:true}],['下划线',{underline:true}],
                              ['强调色',{color:'#c7000b'}],['清除局部样式',{clear:true}]]) {
    addButton(label, () => format(style),row).className = 'small'
  }
  note('选中文字可设置局部样式。直接加粗应用于整框。')
  const props = grid()
  control('字体',item.font ?? '', {'':'默认',Arial:'Arial',Georgia:'Georgia',monospace:'等宽','Microsoft YaHei':'微软雅黑'},
    props, value => change(() => { item.font = value },item.id))
  control('对齐',item.align ?? 'left','select',props,value => change(() => { item.align = value },item.id))
}

function dataControls(item) {
  const table = item.type === 'table'
  if (!table) control('图表类型',item.chartType,{bar:'柱状图',line:'折线图',pie:'饼图'},panel,
    type => change(() => { item.chartType = type },item.id))
  note(table ? '每行一条记录，逗号或 Tab 分列。首行为表头。' : '每行填写标签和数值，用逗号或 Tab 分隔。')
  const text = item.rows.map(row => row.map(cell => localized(cell,lang)).join('\t')).join('\n')
  const input = control('数据 · '+lang.toUpperCase(),text,'textarea',panel,value => {
    const rows = value.trim().split(/\r?\n/).map(line => line.split(line.includes('\t') ? '\t' : /[,，]/))
    if (!rows[0].length || rows.length > 20 || rows.some(row => row.length !== (table ? rows[0].length : 2)
        || (!table && (!row[1].trim() || !Number.isFinite(Number(row[1])))))) {
      return report(new Error('请检查行列数及数值，最多支持 20 行'))
    }
    change(() => {
      item.rows = rows.map((row,i) => row.map((cell,j) => {
        if (!table && j === 1) return Number(cell)
        const old = item.rows[i]?.[j] ?? cell
        return {zh:localized(old,'zh'),en:localized(old,'en'),[lang]:cell}
      }))
    },item.id)
  })
  input.rows = Math.max(4,Math.min(10,item.rows.length+1))
}

function elementTools(item) {
  if (item.type === 'connector') {
    control('连线颜色',item.color,'color',panel,color => change(() => {item.color=color},selection))
    addButton('反向', () => change(() => { [item.from,item.to] = [item.to,item.from] },selection))
    return
  }
  if (item.type === 'text') richControls(item)
  if (item.type === 'table' || item.type === 'chart') dataControls(item)
  if (item.type === 'image') {
    if (!item.crop) addButton('裁剪图片',() => change(() => {item.crop={zoom:1,x:50,y:50}},item.id))
    else {
      for (const [key,label] of [['zoom','放大'],['x','水平焦点'],['y','垂直焦点']]) {
        const range = control(label,item.crop[key],'range',panel,value => change(() => {
          item.crop[key] = Number(value)
        },item.id))
        Object.assign(range,key === 'zoom' ? {min:1,max:6,step:0.1} : {min:0,max:100,step:1})
        range.value = item.crop[key]
      }
      addButton('恢复完整图片', () => change(() => {delete item.crop},item.id))
    }
  }
  const props = grid()
  if (item.type !== 'image') control('颜色',item.color ?? '#222326','color',props,
    value => change(() => { item.color = value },item.id))
  if (['text','chart','table'].includes(item.type)) control('字号',item.fontSize ?? 24,'number',props,
    value => change(() => {item.fontSize=clamp(value,8,300)},item.id))
  for (const [key,label] of [['x','X'],['y','Y'],['width','宽度'],['height','高度'],['rotation','旋转 °']]) {
    control(label,item[key] ?? 0,'number',props,value => change(() => {
      item[key] = key === 'rotation' ? clamp(value,-360,360) : value
      constrain(item)
    },item.id))
  }
  control('入场动画',item.animation?.effect ?? '',{'':'无',fade:'淡入',rise:'上浮',zoom:'缩放'},props,
    value => change(() => {
      if (!value) delete item.animation
      else item.animation = {duration:0.6, delay:0, ...item.animation, effect:value}
    },item.id))
  if (item.animation) {
    for (const [key,label] of [['duration','时长（秒）'],['delay','延迟（秒）']]) {
      const input = control(label,item.animation[key],'number',props,value => change(() => {
        item.animation[key] = key === 'duration' ? Math.max(.1, Math.min(10,value)) : Math.max(0,Math.min(60,value))
      },item.id))
      input.step = '0.1'
    }
  }
}

function hit(event) {
  const rect = surface.getBoundingClientRect()
  let node = stage.contentDocument.elementFromPoint((event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale)
  while (node && !fields.has(node)) node = node.parentElement
  return node
}

surface.onpointerdown = event => {
  if (inline || event.button || busy || event.target !== surface) return
  select(hit(event))
}
surface.onpointermove = event => {
  if (event.target === surface) surface.style.cursor = fields.has(hit(event)) ? 'pointer' : 'default'
}


surface.ondblclick = () => {
  if (!selected || inline || selected.element?.locked) return
  if (!['text','image','literal'].includes(selected.type)) return
  if (selected.type === 'image') return chooseImage(selected)
  const field = selected
  const style = stage.contentWindow.getComputedStyle(field.node)
  const edit = document.createElement('textarea')
  inline = edit
  edit.value = localized(field.owner[field.key], lang)
  edit.style.cssText = box.style.cssText
  Object.assign(edit.style, {fontFamily: style.fontFamily, color: style.color,
    fontSize: Math.max(13, parseFloat(style.fontSize) * scale) + 'px',
    fontWeight: style.fontWeight, textAlign: style.textAlign})
  watchText(edit,field,lang)
  edit.oninput = pendingInput
  edit.onkeydown = event => {
    if (event.isComposing) return
    if (event.key === 'Escape') {
      edit.onblur = null
      edit.remove()
      inline = null
      status()
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      edit.blur()
    }
  }
  edit.onblur = () => {
    inline = null
    edit.remove()
    setText(field, lang, edit.value)
    status()
  }
  surface.append(edit)
  edit.select()
}

function chooseImage(field) {
  uploadTarget = field
  byId('file').click()
}

byId('file').onchange = event => {
  const file = event.target.files[0]
  if (!file) return
  event.target.value = ''
  if (!['image/png','image/jpeg','image/webp'].includes(file.type)) return report(new Error('请选择 PNG、JPEG 或 WebP 图片'))
  const target = uploadTarget
  const slide = current()
  if (file.size > 40 * 1024 * 1024) return report(new Error('图片超过 40 MiB，请压缩后再插入'))
  const reader = new FileReader()
  reader.onerror = () => report(new Error('图片读取失败'))
  reader.onload = () => {
    if (slide !== current() || busy) return report(new Error('页面已切换，请重新选择图片'))
    const name = 'assets/editor-' + crypto.randomUUID() + '.' + file.type.slice(6)
    doc.assets[name] = reader.result
    if (target) change(() => { target.owner[target.key] = name }, fieldKey(target))
    else insert(name)
  }
  reader.readAsDataURL(file)
}

function insert(src,kind,label) {
  tab = 'props'
  const before = history.snapshot()
  const item = addElement(current(),src,kind)
  if (label) Object.assign(item,{alt:label,width:128,height:128})
  const count = (elements().length - 1) % 7
  item.x += count * 30
  item.y += count * 30
  history.checkpoint(before, page)
  refresh(item.id)
}

byId('text').onclick = () => insert()
byId('image').onclick = () => chooseImage(null)
function insertPage(duplicate) {
  change(() => {
    addPage(doc, page, duplicate, !!offline)
    page += 1
  })
}
byId('add').onclick = () => insertPage(false)
byId('copy').onclick = () => insertPage(true)
byId('remove').onclick = () => change(() => {
  slides().splice(page, 1)
  page = Math.min(page, slides().length - 1)
})
byId('undo').onclick = () => travel(true)
byId('redo').onclick = () => travel(false)
for (const language of ['zh','en']) byId(language).onclick = () => {
  lang = language
  refresh(selection.length ? selection : selected && fieldKey(selected))
}

byId('save').onclick = async () => {
  if (busy || !dirty()) return
  busy = true
  document.querySelector('main').inert = true
  status()
  try {
    if (offline) await exportFile()
    else {
      const result = await api('save',project)
      project.revision = result.revision
    }
    if (backup) await backup(null).catch(() => {})
    lastDraft = null
    if (!offline) await initDrafts(false)
    history.saved = history.snapshot()
    byId('error').hidden = true
  } catch (error) {
    report(error)
  } finally {
    busy = false
    document.querySelector('main').inert = false
    status()
  }
}

byId('preview').onclick = async () => {
  try {
    const url = offline ? null : (await api('preview',project)).url
    if (offline) byId('player').srcdoc = previewHTML(doc,bindings,lang,page)
    else byId('player').src = url + '?lang=' + lang + '#slide=' + (page + 1)
    byId('show').showModal()
    byId('player').focus()
  } catch (error) { report(error) }
}
byId('close').onclick = () => byId('show').close()
byId('show').onclose = () => {
  byId('script').hidden = true
  byId('player').removeAttribute('srcdoc')
  byId('player').src = 'about:blank'
}

window.addEventListener('keydown', event => {
  if (!history || busy || document.querySelector('dialog[open]') || event.isComposing) return
  const key = event.key.toLowerCase()
  const command = event.ctrlKey || event.metaKey
  if (command && key === 's') {
    event.preventDefault()
    document.activeElement.blur()
    byId('save').click()
    return
  }
  if (event.target.matches('textarea,input,select')) return
  if (command && ['z','y'].includes(key)) {
    event.preventDefault()
    travel(key === 'z' && !event.shiftKey)
  }
  if (command && ['c','v','d','a'].includes(key)) {
    event.preventDefault()
    if (key === 'a') selectItems(elements().filter(item => !item.locked && item.type !== 'connector').map(item => item.id))
    if (key === 'c' || key === 'd') copyItems()
    if (key === 'v' || key === 'd') pasteItems()
  }
  if (command && key === 'g' && editable().length > 1) {
    event.preventDefault()
    const id = uid()
    change(() => {
      for (const item of editable()) {
        if (event.shiftKey) delete item.group
        else item.group = id
      }
    },selection)
  }
  if (key.startsWith('arrow') && editable().length) {
    event.preventDefault()
    const step = event.shiftKey ? 10 : 1
    change(() => {
      for (const item of editable()) {
        if (key === 'arrowleft') item.x -= step
        if (key === 'arrowright') item.x += step
        if (key === 'arrowup') item.y -= step
        if (key === 'arrowdown') item.y += step
        constrain(item)
      }
    },selection)
  }
  if (key === 'escape') select(null)
  if (key === 'delete' || key === 'backspace') removeElement()
})
window.addEventListener('beforeunload', event => {
  if (history && (dirty() || inline || document.activeElement.matches('textarea'))) {
    event.preventDefault()
    event.returnValue = ''
  }
})

let backup = null, lastDraft = null
async function initDrafts(check = true) {
  try {
    backup = await recovery(project, previous => {
      Object.assign(doc, previous)
      page = 0
    }, check)
  } catch {
    report(new Error('浏览器未开放草稿存储，请手动保存'))
  }
}
function remember(unsaved) {
  if (!backup || busy) return
  const snapshot = unsaved ? history.snapshot() : null
  if (snapshot === lastDraft) return
  lastDraft = snapshot
  backup(unsaved ? JSON.parse(serialize(doc)) : null).catch(() => report(new Error('草稿保存失败，请手动保存')))
}

async function exportFile() {
  const model = JSON.parse(serialize(doc))
  const bundle = offline ?? await api('package',project)
  download(bundle,model)
}

byId('export').onclick = async () => {
  byId('export').disabled = true
  try { await exportFile() }
  catch (error) { report(error) }
  finally { byId('export').disabled = false }
}

let library
function gallery() {
  const area = byId('gallery')
  const query = byId('query').value.trim().toLowerCase()
  area.replaceChildren()
  for (const entry of library) {
    if (entry.style !== byId('category').value || !(entry.label + entry.name).toLowerCase().includes(query)) continue
    const button = addButton(entry.label,() => {
      doc.assets[entry.name] = entry.url
      byId('library').close()
      insert(entry.name,undefined,entry.label)
    },area)
    const icon = new Image()
    icon.loading = 'lazy'
    icon.src = entry.url
    icon.alt = ''
    button.prepend(icon)
    button.title = entry.label
  }
  if (!area.childElementCount) area.textContent = '暂无匹配素材'
}
byId('assets').onclick = async () => {
  try {
    library ??= offline?.library ?? await api('library')
    byId('library').showModal()
    byId('query').focus()
    gallery()
  } catch (error) { report(error) }
}
byId('dismiss').onclick = () => byId('library').close()
byId('query').oninput = byId('category').onchange = gallery
byId('insert').onchange = event => {
  const kind = event.target.value
  event.target.value = ''
  if (kind === 'connector') connect()
  else if (kind) insert(null,kind)
}
for (const id of ['props','layers','notes']) byId(id).onclick = () => {
  tab = id
  inspector()
}
byId('plus').onclick = () => { zoom = Math.min(3,zoom+.25); fit() }
byId('minus').onclick = () => { zoom = Math.max(.5,zoom-.25); fit() }
byId('zoom').onclick = () => { zoom = 1; fit() }

function speakerNotes() {
  const player = byId('player').contentDocument
  const slide = player.querySelector('#deck > .active')
  const notes = slides().find(item => item.id === slide?.dataset.slideId)?.notes
  const language = player.body.classList.contains('english-deck') ? 'en' : 'zh'
  byId('script').textContent = (notes && localized(notes, language)) || '此页暂无演讲者备注'
}
byId('speaker').onclick = () => {
  byId('script').hidden = !byId('script').hidden
  speakerNotes()
}
byId('player').onload = () => {
  const frame = byId('player').contentDocument
  if (!frame.querySelector('#deck')) return
  frame.addEventListener('deckpagechange',speakerNotes)
  frame.addEventListener('decklanguagechange',speakerNotes)
  speakerNotes()
}


try {
  document.querySelector('main').inert = true
  document.querySelector('header').inert = true
  if (offline) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialize(offline.model)))
    project = {document:offline.model,revision:Array.from(new Uint8Array(digest)).join('-')}
    byId('save').textContent = '保存副本'
    byId('export').hidden = true
  } else project = await api('project')
  doc = project.document
  history = new History(doc)
  await initDrafts()
  byId('en').hidden = doc.deck.bilingual === false
  document.querySelector('main').inert = false
  document.querySelector('header').inert = false
  new ResizeObserver(fit).observe(desk)
  refresh()
} catch (error) { report(error) }
