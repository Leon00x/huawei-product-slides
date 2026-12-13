// One markup generator for project builds and the offline editor.
(function () {
  'use strict'
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  const local = (value, lang) => typeof value === 'string' ? value : value[lang]

  function number(value, low, high) {
    if (!Number.isFinite(value) || value < low || value > high) throw Error('画布数值超出范围 ' + low + '–' + high)
    return value
  }

  function color(value) {
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw Error('画布颜色无效')
    return value
  }

  function rich(item, lang) {
    const text = local(item.text, lang)
    const marks = item.marks?.[lang] ?? []
    const points = new Set([0, text.length])
    for (const mark of marks) {
      points.add(number(mark.start, 0, text.length))
      points.add(number(mark.end, mark.start, text.length))
    }
    const boundaries = [...points].sort((a,b) => a-b)
    return boundaries.slice(1).map((end, i) => {
      const start = boundaries[i]
      const styles = []
      for (const mark of marks) {
        if (mark.start > start || mark.end < end) continue
        if (mark.bold) styles.push('font-weight:700')
        if (mark.italic) styles.push('font-style:italic')
        if (mark.underline) styles.push('text-decoration:underline')
        if (mark.color) styles.push('color:' + color(mark.color))
      }
      const part = escape(text.slice(start, end))
      return styles.length ? '<span style="' + styles.join(';') + '">' + part + '</span>' : part
    }).join('')
  }

  function chart(item, lang) {
    const {rows, chartType, width, height} = item
    if (!rows.length || rows.length > 20) throw Error('图表需要 1–20 个数据点')
    const values = rows.map(row => number(row[1], -1e12, 1e12))
    const high = Math.max(0, ...values)
    const low = Math.min(0, ...values)
    const y = v => 28 + (high - v) / (high - low || 1) * (height - 76)
    const step = width / values.length
    const x = i => (i + .5) * step
    const ink = color(item.color ?? '#c7000b')
    const total = values.reduce((a,b) => a+b, 0)
    let shapes = ''
    if (chartType === 'pie') {
      if (low < 0 || total <= 0) throw Error('饼图数据须非负，合计须大于零')
      const radius = Math.min(width / 4, height / 2) * .45
      let offset = 0
      values.forEach((value,i) => {
        const percent = value / total * 100
        const shade = i === 0 ? ink : 'hsl(' + i * 137 % 360 + ',52%,48%)'
        shapes += '<circle cx="' + width/4 + '" cy="' + height/2 + '" r="' + radius +
          '" stroke="' + shade + '" fill="none" stroke-width="' + 2*radius + '" pathLength="100" stroke-dasharray="' +
          percent + ' ' + (100-percent) + '" stroke-dashoffset="' + -offset + '"/>'
        const top = (i + .65) * height / values.length
        shapes += '<text x="53%" y="' + top + '" fill="' + shade + '">● ' +
          escape(local(rows[i][0], lang)) + '  ' + Math.round(percent*10)/10 + '%</text>'
        offset += percent
      })
    } else {
      shapes = '<path stroke="#aab0bb" d="M0 ' + y(0) + 'h' + width + '"/>'
      if (chartType === 'line') {
        const points = values.map((v,i) => x(i) + ',' + y(v)).join(' ')
        shapes += '<polyline fill="none" stroke="' + ink + '" stroke-width="4" points="' + points + '"/>'
      }
      values.forEach((value,i) => {
        shapes += chartType === 'line'
          ? '<circle r="6" fill="' + ink + '" cx="' + x(i) + '" cy="' + y(value) + '"/>'
          : '<rect rx="4" x="' + (i+.22)*step + '" y="' + Math.min(y(value),y(0)) + '" width="' +
            step*.56 + '" height="' + Math.abs(y(value)-y(0)) + '" fill="' + ink + '"/>'
        shapes += '<g text-anchor="middle" fill="#272932"><text x="' + x(i) + '" y="' + (y(value)-10) + '">' +
          value + '</text><text x="' + x(i) + '" y="' + (height-9) + '">' + escape(local(rows[i][0],lang)) + '</text></g>'
      })
    }
    return '<svg width="100%" height="100%" style="display:block">' + shapes + '</svg>'
  }

  function table(item, lang) {
    const columns = item.rows[0]?.length
    if (!columns || item.rows.some(row => row.length !== columns)) throw Error('表格每行列数必须相同')
    const rows = item.rows.map((row, i) => {
      const style = i === 0 ? 'background:' + color(item.color ?? '#c7000b') + ';color:white' : 'background:white'
      return '<tr style="' + style + '">' + row.map(cell =>
        '<td style="padding:5px 12px;border:1px solid #ddd;overflow-wrap:anywhere">' +
        escape(local(cell,lang)) + '</td>').join('') + '</tr>'
    })
    return '<table style="width:100%;height:100%;border-collapse:collapse;table-layout:fixed">' + rows.join('') + '</table>'
  }

  function endpoints(from, to) {
    function edge(a,b) {
      const dx = b.x + b.width/2 - a.x - a.width/2
      const dy = b.y + b.height/2 - a.y - a.height/2
      const distance = Math.max(Math.abs(dx)/a.width, Math.abs(dy)/a.height) * 2 || 1
      return [a.x+a.width/2+dx/distance, a.y+a.height/2+dy/distance]
    }
    return [...edge(from,to), ...edge(to,from)]
  }

  function connector(item, items) {
    const from = items.find(e => e.id === item.from)
    const to = items.find(e => e.id === item.to)
    if (!from || !to) throw Error('找不到连线端点')
    const [x1,y1,x2,y2] = endpoints(from,to)
    const angle = Math.atan2(y2-y1,x2-x1) * 180 / Math.PI
    const ink = color(item.color ?? '#737986')
    return '<svg width="1600" height="900" style="pointer-events:none;position:absolute;inset:0;z-index:2" data-connector="' +
      item.id + '"><path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" stroke="' + ink +
      '" stroke-width="4"/><path d="M0 0L-16 -8V8Z" fill="' + ink + '" transform="translate(' + x2 + ' ' + y2 +
      ') rotate(' + angle + ')"/></svg>'
  }

  function element(item) {
    const width = number(item.width, 1, 1600)
    const height = number(item.height, 1, 900)
    const style = ['position:absolute','left:'+number(item.x,0,1600-width)+'px','top:'+number(item.y,0,900-height)+'px',
      'width:'+width+'px','height:'+height+'px','z-index:3','overflow:hidden','line-height:1.3',
      'transform:rotate('+number(item.rotation ?? 0,-360,360)+'deg)','font-size:'+number(item.fontSize ?? 24,8,300)+'px']
    let content = ''
    if (item.type === 'image') {
      if (!/^assets\/[\w-]+\.(png|jpe?g|webp|svg)$/.test(item.src)) throw Error('画布图片路径无效')
      const crop = item.crop ?? {}
      const scale = number(crop.zoom ?? 1,1,6)
      const pos = number(crop.x ?? 50,0,100) + '% ' + number(crop.y ?? 50,0,100) + '%'
      content = '<img src="' + item.src + '" alt="' + escape(item.alt ?? '') +
        '" style="width:100%;height:100%;display:block;object-fit:' + (item.crop ? 'cover' : 'contain') +
        ';object-position:' + pos + ';transform:scale(' + scale + ');transform-origin:' + pos + '">'
    } else if (item.type === 'shape') {
      if (item.shape === 'ellipse') style.push('border-radius:50%')
      if (item.shape === 'round') style.push('border-radius:18px')
      if (item.shape === 'arrow') style.push('clip-path:polygon(0 34%,65% 34%,65% 0,100% 50%,65% 100%,65% 66%,0 66%)')
      style.push('background:' + color(item.color))
    } else {
      const render = {text:rich, chart, table}[item.type]
      if (!render) throw Error('画布元素类型无效')
      if (item.type === 'text') {
        const align = item.align ?? 'left'
        if (!['left','center','right'].includes(align)) throw Error('画布对齐无效')
        style.push('text-align:'+align,'color:'+color(item.color ?? '#222326'),'white-space:pre-wrap','overflow-wrap:anywhere')
        if (item.bold) style.push('font-weight:700')
        if (['Arial','Georgia','monospace','Microsoft YaHei'].includes(item.font)) style.push('font-family:'+item.font)
      }
      content = ['zh','en'].map(lang => '<div data-locale="'+lang+'" style="height:100%">'+render(item,lang)+'</div>').join('')
    }
    if (item.animation) {
      const fx = item.animation
      if (!['fade','rise','zoom'].includes(fx.effect)) throw Error('动画类型无效')
      style.push('--enter:deck-' + fx.effect + ' ' + number(fx.duration,0.1,10) + 's ' + number(fx.delay,0,60) + 's both')
    }
    return '<div data-element-id="'+item.id+'" data-no-translate style="'+style.join(';')+'">'+content+'</div>'
  }

  function render(layer) {
    if (!layer) return ''
    if (layer.version !== 1) throw Error('无法识别画布版本')
    const ids = new Set()
    const parts = layer.elements.map(item => {
      if (!/^[a-z][a-z0-9-]{0,62}$/.test(item.id) || ids.has(item.id)) throw Error('画布元素 ID 无效或重复')
      ids.add(item.id)
      return item.type === 'connector' ? connector(item, layer.elements) : element(item)
    })
    const css = 'body.english-deck [data-locale=zh],body:not(.english-deck) [data-locale=en]{display:none}' +
      '@keyframes deck-fade{from{opacity:0}}@keyframes deck-rise{from{opacity:0;translate:0 44px}}' +
      '@keyframes deck-zoom{from{opacity:0;scale:.8}}' +
      '@media screen and (prefers-reduced-motion:no-preference){#deck>.active [data-element-id]{animation:var(--enter,none)}}'
    return '<style data-layer-css>' + css + '</style>' + parts.join('')
  }

  if (typeof module === 'object' && module.exports) {
    const data = JSON.parse(require('node:fs').readFileSync(0,'utf8'))
    try {
      process.stdout.write(JSON.stringify(data.map(render)))
    } catch (error) {
      console.error(error.message)
      process.exitCode = 1
    }
  } else window.renderCanvas = render
})()
