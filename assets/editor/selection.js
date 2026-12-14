// Moveable works on transparent handles above the real slide. Measurements
// are converted between the scaled editor pixels and the 1600×900 model.
export function handles(surface, onSelect, onCommit, onLive) {
  const proxies = new Map()
  let ratio = 1
  let selected = []
  let pending = new Map()
  const move = new Moveable(surface, {
    draggable:true, resizable:true, rotatable:true, snappable:true,
    snapDirections:{left:true,right:true,top:true,bottom:true,center:true,middle:true},
    elementSnapDirections:{left:true,right:true,top:true,bottom:true,center:true,middle:true},
    snapThreshold:6, throttleRotate:1, origin:false, pinchable:false,
    hideDefaultLines:false, renderDirections:['nw','n','ne','w','e','sw','s','se']
  })
  const selecto = new Selecto({
    container:surface, dragContainer:surface, selectableTargets:['.canvas-hit:not(.locked)'],
    selectByClick:false, selectFromInside:false, hitRate:10, toggleContinueSelect:'shift'
  })
  selecto.on('dragStart', e => {
    const target = e.inputEvent.target
    if (target !== surface) e.stop()
  })
  selecto.on('selectEnd', event => {
    if (event.isDragStartEnd || !event.selected.length) return
    onSelect(event.selected.map(node => node.dataset.id))
  })

  function draw(node, item) {
    Object.assign(node.style, {
      left:item.x*ratio + 'px', top:item.y*ratio + 'px',
      width:item.width*ratio + 'px', height:item.height*ratio + 'px',
      transform:'rotate(' + (item.rotation || 0) + 'deg)'
    })
  }

  function update(event, kind) {
    const node = event.target
    const item = proxies.get(node)
    if (!item || item.locked) return
    const next = {...item}
    if (kind === 'rotate') {
      next.rotation = Math.round((item.rotation ?? 0) + event.beforeDist) % 360
    } else {
      const [dx,dy] = (kind === 'resize' ? event.drag : event).beforeDist
      if (kind === 'resize') {
        next.width = Math.min(1600, Math.max(12, Math.round(event.width / ratio)))
        next.height = Math.min(900, Math.max(12, Math.round(event.height / ratio)))
      }
      next.x = Math.min(1600-next.width, Math.max(0, Math.round(item.x+dx/ratio)))
      next.y = Math.min(900-next.height, Math.max(0, Math.round(item.y+dy/ratio)))
    }
    pending.set(next.id, next)
    draw(node,next)
    onLive(next)
  }
  function finish() {
    if (!pending.size) return
    const edits = pending
    pending = new Map()
    onCommit(edits)
  }
  for (const kind of ['drag','resize','rotate']) {
    move.on(kind, event => update(event,kind))
    move.on(kind+'End', finish)
  }
  move.on('dragGroup', event => event.events.forEach(part => update(part,'drag')))
  move.on('dragGroupEnd', finish)

  function highlight(ids) {
    selected = ids
    const targets = []
    const guides = []
    for (const [node,item] of proxies) {
      const chosen = ids.includes(item.id)
      node.classList.toggle('picked', chosen)
      if (chosen && !item.locked) targets.push(node)
      if (!chosen) guides.push(node)
    }
    selecto.setSelectedTargets(targets)
    move.elementGuidelines = guides
    move.rotatable = move.resizable = targets.length === 1
    move.target = targets.length === 1 ? targets[0] : targets
    move.updateRect()
  }
  function fit(scale) {
    ratio = scale
    for (const [node,item] of proxies) draw(node,item)
    move.horizontalGuidelines = [0,450*scale,900*scale]
    move.verticalGuidelines = [0,800*scale,1600*scale]
    move.bounds = {left:0,top:0,right:1600*scale,bottom:900*scale}
    move.updateRect()
  }
  function mount(items, scale, ids) {
    for (const node of proxies.keys()) node.remove()
    proxies.clear()
    for (const item of items) {
      if (item.type === 'connector') continue
      const node = document.createElement('div')
      node.className = 'canvas-hit' + (item.locked ? ' locked' : '')
      node.dataset.id = item.id
      surface.append(node)
      proxies.set(node,item)
    }
    fit(scale)
    highlight(ids)
  }

  function start(event) {
    const id = event.target.dataset.id
    if (!id || !proxies.has(event.target)) return
    if (event.shiftKey || event.metaKey || event.ctrlKey) {
      event.stopPropagation()
      onSelect(selected.includes(id) ? selected.filter(key => key !== id) : [...selected,id])
    } else if (!selected.includes(id)) {
      event.stopPropagation()
      const changed = move.waitToChangeTarget()
      const item = proxies.get(event.target)
      onSelect([id])
      if (item.locked) return
      // A quick click may end before Moveable finishes attaching its new
      // target. Starting a stale gesture would swallow the next click.
      const release = new AbortController()
      const end = () => release.abort()
      for (const type of ['mouseup','touchend','touchcancel']) {
        window.addEventListener(type,end,{capture:true,signal:release.signal})
      }
      window.addEventListener('blur',end,{signal:release.signal})
      const begin = () => {
        if (!release.signal.aborted && !move.isDragging()) move.dragStart(event,event.target)
        end()
      }
      // Wait for the control box and its snapping guides to finish layout.
      changed.then(() => requestAnimationFrame(() => requestAnimationFrame(begin)))
    }
  }
  surface.addEventListener('mousedown',start,true)
  surface.addEventListener('touchstart',start,true)
  return {mount, fit, highlight}
}

export function align(items, mode) {
  const horizontal = ['left','middle','right','spaceX'].includes(mode)
  const axis = horizontal ? 'x' : 'y'
  const size = horizontal ? 'width' : 'height'
  const start = Math.min(...items.map(item => item[axis]))
  const end = Math.max(...items.map(item => item[axis] + item[size]))
  if (mode.startsWith('space')) {
    const gap = (end-start-items.reduce((sum,item) => sum+item[size],0))/(items.length-1)
    let offset = start
    for (const item of [...items].sort((a,b) => a[axis]-b[axis])) {
      item[axis] = Math.max(0,Math.min((horizontal ? 1600 : 900)-item[size],Math.round(offset)))
      offset += item[size] + gap
    }
  } else {
    for (const item of items) {
      if (mode === 'left' || mode === 'top') item[axis] = start
      else if (mode === 'right' || mode === 'bottom') item[axis] = end-item[size]
      else item[axis] = Math.round((start+end-item[size])/2)
    }
  }
}
