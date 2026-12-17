"""Generate a bilingual deck from content/deck.json. No external dependencies."""
from pathlib import Path
import html,json,re,uuid
ROOT=Path(__file__).resolve().parent.parent
D=json.loads((ROOT/'content/deck.json').read_text(encoding='utf-8'))
translations={
 '屏蔽页面':'Hide slides',
 '恢复全部':'Restore all',
 '取消':'Cancel',
 '保存':'Save',
 '不演示':'Hidden',
 '勾选不演示的页面，再保存':'Select slides to hide, then save',
 '至少保留一页用于演示':'Keep at least one slide in the presentation',
 '仅当前浏览器生效':'Applies only to this browser',
 '已屏蔽':'Hidden',
 '已保存页面屏蔽设置':'Slide visibility settings saved',
 '浏览器无法保存设置，本次会话仍会生效':'Settings could not be saved in this browser; they still apply to this session',
 '已屏蔽，请在目录中恢复后演示':'Hidden. Restore this slide in the overview to present it',

 '开场':'Opening','演示控制':'Presentation controls','上一页':'Previous slide','下一页':'Next slide',
 '上一页 · ← / Page Up':'Previous slide · ← / Page Up','下一页 · → / 空格':'Next slide · → / Space',
 '打开目录 · G':'Open overview · G','目录':'Overview','目录 · G':'Overview · G','全屏':'Fullscreen',
 '全屏 · F':'Fullscreen · F','退出全屏':'Exit fullscreen','演示章节':'Presentation chapters',
 '切换到英文':'Switch to English','演示目录':'Presentation overview','关闭目录':'Close overview',
 '点击页面直接跳转':'Click a slide to jump','Esc 关闭':'Esc to close',
 '自动演示':'Auto presentation','暂停':'Pause','继续':'Continue','重播':'Replay','完整示意':'Show all',
 '当前浏览器不支持网页全屏，可使用浏览器的全屏功能。':'Use your browser fullscreen mode.',
 '全屏未能开启，可使用浏览器的全屏功能。':'Use your browser fullscreen mode.'
}
def source(value):
 if isinstance(value,dict):
  if set(value)!= {'zh','en'} or not all(isinstance(value[k],str) for k in value): raise ValueError('Bilingual text requires {zh: string, en: string}')
  zh,en=value['zh'],value['en']
  if zh in translations and translations[zh]!=en:raise ValueError('Conflicting translation: '+zh)
  translations[zh]=en;return zh
 if not isinstance(value,str):raise ValueError('Text requires a string or zh/en object')
 return value

def text(value):return html.escape(source(value),quote=True)
def items(values,tag='span'):return ''.join(f'<{tag}>{text(v)}</{tag}>' for v in values)
def bounded(values,low,high,label):
 if not low<=len(values)<=high:raise ValueError(f'{label} must contain {low}–{high} items; split dense content into another slide')
 return values

def body(slide):
 kind=slide['type']
 if kind=='canvas':return ''
 if kind=='cards':
  cards=bounded(slide['cards'],2,4,'cards')
  return '<div class="kit-cards">'+''.join(f'<article class="kit-card"><span class="kit-index">{i+1:02}</span><h3>{text(c["title"])}</h3><p>{text(c["body"])}</p></article>' for i,c in enumerate(cards))+'</div>'
 if kind=='metrics':
  metrics=bounded(slide['metrics'],2,4,'metrics')
  return '<div class="kit-metrics">'+''.join(f'<article><b>{text(c["value"])}</b><h3>{text(c["label"])}</h3><p>{text(c.get("body",""))}</p></article>' for c in metrics)+'</div>'
 if kind=='architecture':
  layers=bounded(slide['layers'],3,5,'layers')
  return '<div class="kit-layers">'+''.join('<div class="kit-layer"><h3>'+text(c['label'])+'</h3><div>'+items(bounded(c['items'],1,4,'layer items'))+'</div></div>' for c in layers)+'</div>'
 if kind=='comparison':
  columns=bounded(slide['columns'],2,2,'comparison columns')
  return '<div class="kit-compare">'+''.join('<article><span class="kit-index">'+text(c.get('kicker',''))+'</span><h3>'+text(c['title'])+'</h3><p>'+text(c['summary'])+'</p><ul>'+items(bounded(c['bullets'],1,4,'comparison bullets'),'li')+'</ul></article>' for c in columns)+'</div>'
 if kind=='table':
  headers=bounded(slide['headers'],2,6,'table columns'); rows=bounded(slide['rows'],1,6,'table rows')
  for row in rows:
   if len(row)!=len(headers):raise ValueError('Every table row must match the header count')
  note=('<div class="kit-note">'+text(slide['note'])+'</div>') if slide.get('note') else ''
  return '<table class="kit-table"><thead><tr>'+items(headers,'th')+'</tr></thead><tbody>'+''.join('<tr>'+items(row,'td')+'</tr>' for row in rows)+'</tbody></table>'+note
 if kind=='workflow':
  steps=bounded(slide['steps'],3,5,'workflow steps')
  return '<div class="kit-toolbar"><span data-flow-status>自动演示</span><div><button data-flow-play>暂停</button><button data-flow-replay>重播</button><button data-flow-all>完整示意</button></div></div><div class="kit-flow">'+''.join(f'<article data-flow-step="{i}"><span class="kit-index">{i+1:02}</span><h3>{text(c["title"])}</h3><p>{text(c["body"])}</p></article>' for i,c in enumerate(steps))+'</div><div class="kit-note">'+text(slide.get('result',''))+'</div>'
 if kind=='image':
  path=slide['image']
  if not re.fullmatch(r'assets/[A-Za-z0-9_-]+\.(png|jpg|jpeg|svg|webp)',path):raise ValueError('Image must be a local assets/file.ext')
  if not (ROOT/path).is_file():raise ValueError('Missing image: '+path)
  return '<div class="kit-image"><img src="'+text(path)+'" alt="'+text(slide.get('alt',''))+'"><aside><h3>'+text(slide['caption'])+'</h3><p>'+text(slide.get('body',''))+'</p></aside></div>'
 if kind=='custom':
  # The agent owns these local HTML fragments. Keep input strings out of executable code.
  fragment=slide['fragment']
  if not re.fullmatch(r'content/[A-Za-z0-9_-]+\.html',fragment):raise ValueError('Custom fragment must be content/name.html')
  for zh,en in slide.get('translations',{}).items():source({'zh':zh,'en':en})
  return (ROOT/fragment).read_text(encoding='utf-8')
 raise ValueError('Unknown slide type: '+kind)

if not re.fullmatch(r'[a-z][a-z0-9-]{2,62}',D['id']):raise ValueError('id must be a unique lowercase project slug, 3–63 characters')
if not D.get('slides'):raise ValueError('At least one slide is required')
theme=D.get('theme')
if theme=='码道科技风':theme='CODEARTS-TECH'
if theme not in (None,'APAC2026','CODEARTS-TECH'):raise ValueError(f'Unknown deck theme: {theme}')
codearts_tech=theme=='CODEARTS-TECH'

def logo_markup(path,alt,cls):
 path,alt=text(path),text(alt)
 if not codearts_tech or path!="assets/huawei-logo.png":
  return f'<img class="{cls}" src="{path}" alt="{alt}">'
 return f'<span class="{cls} codearts-logo"><img src="{path}" alt="{alt}"><img src="{path}" alt="" aria-hidden="true"></span>'

# Persist generated identities so a page remains the same after rename, reorder or insertion.
assigned_ids=False
seen_ids=set()
for slide in D['slides']:
 if 'id' not in slide:
  slide['id']='slide-'+uuid.uuid4().hex[:12];assigned_ids=True
 slide_id=slide['id']
 if not isinstance(slide_id,str) or not re.fullmatch(r'[a-z][a-z0-9-]{0,62}',slide_id):raise ValueError('Slide id must be a stable lowercase slug')
 if slide_id in seen_ids:raise ValueError('Duplicate slide id: '+slide_id)
 seen_ids.add(slide_id)

chapters=[]
for c in D.get('chapters',[]):chapters.append({'label':source(c['label']),'section':source(c['section'])})
if len(chapters)>5:raise ValueError('Use at most five navigation chapters')
slides=[]
layers={}
if any(slide.get('canvas') for slide in D['slides']):
 from canvas import render_layers
 layers=render_layers(ROOT,D)
for i,s in enumerate(D['slides']):
 title=text(s['title']); section=text(s.get('section','开场')); n=f'{i+1:02}'
 header=f'<header class="slide-header">{logo_markup("assets/huawei-logo.png","HUAWEI","brand")}<span>{text(D.get("brandLabel","HUAWEI CLOUD"))}</span></header>'
 if s['type']=='cover':
  landscape=''
  if theme is None:
   backgrounds={'原山景':'assets/mountains.jpg','云山':'assets/yunshan.png','金沙':'assets/jinsha.png'}
   background=s.get('background','原山景')
   if background not in backgrounds:raise ValueError('Unknown cover background: '+background)
   image=backgrounds[background]
   landscape=f'<div class="cover-landscape" style="background-image:linear-gradient(180deg,#f7f9fc 0%,#f7f9fcbd 18%,#f7f9fc00 43%),url(&quot;{image}&quot;)"></div>'
  footer_label='PRODUCT DEMO' if codearts_tech else 'PRODUCT BRIEFING'
  content=header+landscape+f'<div class="cover-copy"><div class="eyebrow"><span class="red-rule"></span>{text(s.get("eyebrow","PRODUCT BRIEFING"))}</div><h1>{title}</h1><p class="cover-subtitle">{text(s.get("subtitle",""))}</p><div class="cover-line"></div><p class="cover-english">{text(s.get("tagline","HUAWEI CLOUD"))}</p></div><div class="cover-bottom"><span>{footer_label}</span><span>{text(D.get("brandLabel","HUAWEI CLOUD"))}</span></div>'
  cls='cover'
 elif s['type']=='closing':
  thanks=s.get('thanks',{'zh':'','en':'Thank You'})
  vision=s.get('vision',{'zh':'把数字世界带入每个人、每个家庭、\n每个组织，构建万物互联的智能世界。','en':'Bring digital to every person, home and organization\nfor a fully connected, intelligent world.'})
  for value in [thanks,vision]:
   if not isinstance(value,dict) or set(value)!={'zh','en'} or not all(isinstance(v,str) for v in value.values()):raise ValueError('Closing copy requires simultaneous zh/en strings')
  logo=s.get('logo','assets/huawei-logo.png')
  if not isinstance(logo,str) or not re.fullmatch(r'assets/[A-Za-z0-9_-]+\.(png|jpg|jpeg|svg|webp)',logo) or not (ROOT/logo).is_file():raise ValueError('Closing logo must be an existing local assets/file.ext')
  motion=s.get('motion','fade')
  if motion not in {'fade','none'}:raise ValueError('Closing motion must be fade or none')
  secondary=f'<p lang="zh-CN">{text(thanks["zh"])}</p>' if thanks['zh'] else ''
  vision_label=f'<div class="closing-vision-label">{text(s["visionLabel"])}</div>' if s.get('visionLabel') else ''
  content=f'<div class="closing-layout" data-no-translate data-closing-motion="{motion}"><div class="closing-greeting"><h1 lang="en">{text(thanks["en"])}</h1>{secondary}</div><div class="closing-vision">{vision_label}<p class="closing-vision-zh" lang="zh-CN">{text(vision["zh"])}</p><p class="closing-vision-en" lang="en">{text(vision["en"])}</p>{logo_markup(logo,s.get("logoAlt","HUAWEI"),"closing-logo")}</div></div>'
  cls='closing-slide'
 else:
  content=header+f'<div class="heading"><div class="eyebrow">{text(s.get("eyebrow","PRODUCT CAPABILITIES"))}</div><h2>{title}</h2><p>{text(s.get("subtitle",""))}</p></div><div class="kit-body">'+body(s)+'</div>'+f'<footer class="slide-footer"><span>{text(s.get("footer",D.get("footer","HUAWEI CLOUD")))}</span><span>{n}</span></footer>'
  cls='kit-slide'
 content+=layers.get(s['id'],'')
 slides.append(f'<section class="slide {cls}{" active" if i==0 else ""}" data-slide-id="{text(s["id"])}" data-title="{title}" data-section="{section}" aria-label="第 {i+1} 页：{title}">{content}</section>')
config={'id':D['id'],'chapters':chapters}
(ROOT/'js/config.js').write_text('window.DeckConfig = '+json.dumps(config,ensure_ascii=False)+';\n',encoding='utf-8')
theme_css={'APAC2026':'apac2026.css','CODEARTS-TECH':'codearts-tech.css'}
theme_stylesheet=f'<link rel="stylesheet" href="css/{theme_css[theme]}">' if theme else ''
color_scheme="dark" if codearts_tech else "light"
shell=(ROOT/'content/shell.html').read_text(encoding='utf-8').replace('{{COLOR_SCHEME}}',color_scheme).replace('{{TITLE}}',text(D['title'])).replace('{{THEME_STYLESHEET}}',theme_stylesheet).replace('{{SLIDES}}','\n'.join(slides))
# Document title may itself be bilingual.
(ROOT/'js/translations.js').write_text('window.DeckEnglish = '+json.dumps(translations,ensure_ascii=False,indent=2)+';\n',encoding='utf-8')
(ROOT/'index.html').write_text(shell,encoding='utf-8')
if assigned_ids:(ROOT/'content/deck.json').write_text(json.dumps(D,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(f'Generated {len(slides)} slides for {D["id"]}')
