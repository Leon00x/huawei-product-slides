// Offline documents carry the project shell, pristine page templates, local
// resources and the same JSON model used by the project adapter.
const payload = document.getElementById('payload')
export const offline = payload && JSON.parse(payload.textContent)
if (offline) {
  payload.textContent = '__DOCUMENT__'
  offline.shell = '<!doctype html>\n' + document.documentElement.outerHTML
}

export function download(bundle, model) {
  const {shell, runtime, assets, library} = bundle
  const data = JSON.stringify({runtime, assets, library, model}).replaceAll('<', '\\u003c')
  const file = new Blob([shell.replace('__DOCUMENT__', () => data)], {type:'text/html'})
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = model.deck.id + '.editable.html'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

function updateField(node, field) {
  const value = field.owner[field.key]
  if (field.type === 'image') {
    node.setAttribute('src', value)
    return
  }
  if (field.type === 'literal') {
    node.textContent = value
    return
  }
  const pair = typeof value === 'string' ? {zh:value, en:value} : value
  if (node.classList.contains('cover-title-with-icon')) {
    const brand = node.querySelector('.cover-title-brand').textContent.trim()
    const parts = node.querySelectorAll('.cover-title-text')
    if (!pair.zh.includes(brand) || !pair.en.includes(brand)) throw Error('封面标题需保留 ' + brand)
    for (const [i, part] of parts.entries()) {
      part.textContent = pair.zh.split(brand)[i]
      part.dataset.enText = pair.en.split(brand)[i]
    }
  } else {
    const marker = node.querySelector('.red-rule')
    if (marker) {
      const label = node.querySelector('span:not(.red-rule)') ?? document.createElement('span')
      node.replaceChildren(marker, label)
      node = label
    }
    node.textContent = pair.zh
    node.dataset.enText = pair.en
  }
}

const resourceURLs = new Map()
function embedded(name, doc) {
  if (!resourceURLs.has(name)) {
    const data = doc.assets[name] ?? offline.assets[name]
    if (!data) throw Error('缺少离线资源 ' + name)
    const [header, bytes] = data.split(',')
    const binary = atob(bytes)
    const content = new Uint8Array(binary.length)
    for (let i=0; i<binary.length; i++) content[i] = binary.charCodeAt(i)
    resourceURLs.set(name, URL.createObjectURL(new Blob([content], {type:header.slice(5,-7)})))
  }
  return resourceURLs.get(name)
}

export function previewHTML(doc, bindings, lang, page) {
  const files = offline.runtime
  const tree = new DOMParser().parseFromString(files['index.html'], 'text/html')
  const deck = tree.querySelector('#deck')
  const templates = new Map([...deck.children].map(root => [root.dataset.slideId, root]))
  deck.replaceChildren()
  for (const [i, slide] of doc.deck.slides.entries()) {
    let source = templates.get(slide.sourceId ?? slide.id)
    if (!source && slide.type === 'canvas') {
      source = tree.createElement('section')
      source.className = 'slide kit-slide'
      source.innerHTML = '<header class="slide-header"><img class="brand" src="assets/huawei-logo.png"><span></span></header>' +
        '<div class="heading"><div class="eyebrow"></div><h2></h2><p></p></div><div class="kit-body"></div>' +
        '<footer class="slide-footer"><span></span><span></span></footer>'
      source.querySelector('footer span').textContent = doc.deck.footer?.zh ?? doc.deck.footer ?? ''
    }
    if (!source) throw Error('缺少离线模板 ' + slide.id)
    const node = source.cloneNode(true)
    node.querySelectorAll('[data-element-id],[data-connector],[data-layer-css]').forEach(el => el.remove())
    node.classList.toggle('active', i === page)
    node.dataset.slideId = slide.id
    node.dataset.title = slide.title.zh ?? slide.title
    node.dataset.titleEn = slide.title.en ?? slide.title
    node.dataset.section = slide.section?.zh ?? slide.section ?? '开场'
    node.setAttribute('aria-label', '第 ' + (i+1) + ' 页：' + node.dataset.title)
    node.dataset.enAriaLabel = 'Slide ' + (i+1) + ': ' + node.dataset.titleEn
    for (const [el, field] of bindings(doc, slide, node)) updateField(el,field)
    const counter = node.querySelector('.slide-footer span:last-child')
    if (counter) counter.textContent = String(i+1).padStart(2,'0')
    node.insertAdjacentHTML('beforeend', window.renderCanvas(slide.canvas))
    deck.append(node)
  }
  tree.title = doc.deck.title[lang] ?? doc.deck.title
  for (const link of tree.querySelectorAll('link[rel=stylesheet]')) {
    const style = tree.createElement('style')
    style.dataset.projectStyle = 'true'
    style.textContent = files[link.getAttribute('href')].replaceAll('../assets/', 'assets/')
    link.replaceWith(style)
  }
  for (const script of tree.querySelectorAll('script[src]')) {
    const name = script.getAttribute('src')
    if (!resourceURLs.has(name)) {
      resourceURLs.set(name, URL.createObjectURL(new Blob([files[name]], {type:'text/javascript'})))
    }
    script.src = resourceURLs.get(name)
  }
  const setup = tree.createElement('script')
  setup.textContent = 'document.addEventListener("DOMContentLoaded",()=>{window.DeckI18n?.setLanguage("' +
    lang + '",false);location.hash="slide=' + (page+1) + '"})'
  tree.body.append(setup)
  return '<!doctype html>' + tree.documentElement.outerHTML.replace(
    /assets\/[\w./-]+\.(?:png|svg|webp|jpe?g|gif|mp4|webm|mp3|woff2?)/gi, name => embedded(name,doc))
}

// IndexedDB also works for larger image drafts. Refuse to silently replace
// a revision that changed on disk while an old draft was pending.
function drafts(mode, action) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('slides-local-drafts', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('projects')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('projects', mode)
      const op = action(tx.objectStore('projects'))
      tx.oncomplete = () => { db.close(); resolve(op.result) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  })
}

export async function recovery(project, restore, check) {
  const key = location.pathname + ':' + project.document.deck.id + ':' + project.revision
  const previous = check && await drafts('readonly', store => store.get(key))
  if (previous) {
    if (confirm('发现未保存的本地草稿，是否恢复？')) restore(previous)
    else await drafts('readwrite', store => store.delete(key))
  }
  return value => drafts('readwrite', store => value ? store.put(value, key) : store.delete(key))
}
