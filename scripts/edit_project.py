"""Local storage and rendering adapter for editable slide documents."""
import base64
from functools import lru_cache
import hashlib
import html
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import uuid

SKILL = Path(__file__).resolve().parents[1]
CANVAS = SKILL / 'assets/template/tools/canvas.py'
DECK = 'content/deck.json'
OUTPUT = ('index.html', 'js/config.js', 'js/translations.js')
FORMAT = 'huawei-product-slides'
FRAGMENT = re.compile(r'content/[\w-]+\.html', re.ASCII)
IMAGE = re.compile(r'assets/[\w-]+\.(png|jpg|jpeg|webp|svg)', re.ASCII)


class Conflict(ValueError):
    pass


class Fragment(HTMLParser):
    """Patch only marked text leaves and local image sources, preserving original markup."""
    def __init__(self, source):
        super().__init__()
        self.source = source
        self.fields = {}
        self.spans = {}
        self.pending = None
        self.starts = [0] + [m.end() for m in re.finditer('\n', source)]
        self.feed(source)
        self.close()

    def source_offset(self):
        line, column = self.getpos()
        return self.starts[line - 1] + column

    def handle_starttag(self, tag, attrs):
        self.pending = None
        attrs = dict(attrs)
        if 'data-edit-locked' in attrs:
            return
        raw = self.get_starttag_text()
        start = self.source_offset()
        insert_at = start + re.match(r'<[\w:-]+', raw).end()
        key = attrs.get('data-edit-id') or f'slot-{len(self.fields)}'
        image = tag == 'img' and IMAGE.fullmatch(attrs.get('src') or '')
        name = 'src' if image else 'data-en-text'
        if name not in attrs or tag in ('script', 'style', 'textarea', 'button', 'input'):
            return
        match = re.search(r'\s' + name + r'\s*=\s*(["\'])(.*?)\1', raw, re.S | re.I)
        if not match:
            return
        if key in self.fields or not re.fullmatch(r'[a-zA-Z][\w-]*', key, re.ASCII):
            raise ValueError(f'无效或重复的 data-edit-id {key}')
        span = (start + match.start(2), start + match.end(2))
        if image:
            self.fields[key] = {'src': attrs['src']}
            self.spans[key] = (insert_at, {'src': span})
        else:
            self.pending = (tag, key, insert_at, start + len(raw), span, attrs[name])

    def handle_endtag(self, tag):
        pending, self.pending = self.pending, None
        if not pending or tag != pending[0]:
            return
        _, key, start, inner, span, english = pending
        raw = self.source[inner:self.source_offset()]
        if '<' in raw or '{{' in raw:
            return
        self.fields[key] = {'zh': html.unescape(raw), 'en': english}
        self.spans[key] = (start, {'zh': (inner, self.source_offset()), 'en': span})

    def render(self, fields, annotate):
        changes = []
        if fields.keys() != self.fields.keys():
            raise Conflict('页面结构已变化，请刷新编辑器')
        for key, (start, spans) in self.spans.items():
            if annotate:
                changes.append((start, start, f' data-editor-key="{key}"'))
            for name, (left, right) in spans.items():
                value = fields[key][name]
                if value == self.fields[key][name]:
                    continue
                if name == 'src' and not IMAGE.fullmatch(value):
                    raise ValueError('图片路径无效')
                changes.append((left, right, html.escape(value, quote=name != 'zh')))
        result = self.source
        for left, right, value in sorted(changes, reverse=True):
            result = result[:left] + value + result[right:]
        return result


def file_in(root, name):
    path = root / name
    if path.resolve() != path or not path.is_relative_to(root):
        raise ValueError('项目文件路径无效')
    return path


def revision(root):
    digest = hashlib.sha256()
    files = [root / 'tools/canvas.cjs', *sorted((root / 'content').rglob('*')), *sorted((root / 'tools').glob('*.py'))]
    for path in files:
        if path.is_file():
            digest.update(str(path.relative_to(root)).encode())
            digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def fragment_names(deck):
    names = {s['fragment'] for s in deck['slides'] if s['type'] == 'custom'}
    if any(not FRAGMENT.fullmatch(n) or n == 'content/shell.html' for n in names):
        raise ValueError('自定义页面路径无效')
    return names


def document(root):
    version = revision(root)
    deck = json.loads((root / DECK).read_bytes())
    for slide in deck['slides']:
        slide.setdefault('id', 'slide-' + uuid.uuid4().hex[:12])
    fragments = {}
    for name in fragment_names(deck):
        source = file_in(root, name).read_bytes().decode()
        fragments[name] = {'source': source, 'fields': Fragment(source).fields}
    return {'revision': version, 'document': {'format': FORMAT, 'version': 1,
            'deck': deck, 'fragments': fragments, 'assets': {}}}


def enable_canvas(stage):
    """Add the two small hooks only to recognized older template renderers."""
    renderer = stage / 'tools/render.py'
    helper = stage / 'tools/canvas.py'
    code = renderer.read_text(encoding='utf-8')
    if 'from canvas import render_layers' in code and helper.exists() and helper.with_suffix('.cjs').exists():
        return []
    kind = "def body(slide):\n kind=slide['type']\n"
    section = " slides.append(f'<section class=\"slide {cls}"
    legacy = " if s.get('canvas'):\n  from canvas import render_canvas\n  content+=render_canvas(ROOT,s)\n"
    if code.count(kind) != 1 or code.count(section) != 1 or code.count('slides=[]\n') != 1:
        raise ValueError('项目渲染器有自定义改动，需要手动接入画布模块')
    if legacy in code and helper.exists() and 'def render_canvas(root, slide)' in helper.read_text(encoding='utf-8'):
        code = code.replace(legacy, '')
    elif helper.exists() or "kind=='canvas'" in code:
        raise ValueError('已有其他画布模块，请确认项目渲染接口')
    else:
        code = code.replace(kind, kind + " if kind=='canvas':return ''\n")
    if helper.with_suffix('.cjs').exists():
        raise ValueError('画布脚本文件名冲突')
    hook = """slides=[]
layers={}
if any(slide.get('canvas') for slide in D['slides']):
 from canvas import render_layers
 layers=render_layers(ROOT,D)
"""
    code = code.replace('slides=[]\n', hook)
    code = code.replace(section, " content+=layers.get(s['id'],'')\n" + section)
    renderer.write_text(code, encoding='utf-8')
    shutil.copyfile(CANVAS, helper)
    shutil.copyfile(CANVAS.with_suffix('.cjs'), helper.with_suffix('.cjs'))
    return ['tools/canvas.cjs', 'tools/canvas.py', 'tools/render.py']


@lru_cache(maxsize=1)
def catalog():
    cloud = SKILL / 'assets/cloud-icons'
    product = SKILL / 'assets/product-icons'
    library = {}
    for icon in json.loads((cloud / 'index.json').read_bytes())['icons']:
        path = cloud / icon['path']
        name = 'hwc-' + path.stem + ('-line' if icon['style'] == 'line' else '') + '.svg'
        label = ' '.join([icon.get('zh_name', ''), icon['name'], *icon['abbreviations']]).strip()
        library['assets/' + name] = (label, icon['style'], path)
    for path in sorted(product.iterdir()):
        if path.suffix in ('.png', '.svg'):
            library['assets/' + path.name] = (path.stem.replace('-', ' '), 'product', path)
    return library


def uploaded_images(assets):
    for name, url in assets.items():
        if name in catalog():
            original = catalog()[name][2].read_bytes()
            if base64.b64decode(url.split(',', 1)[-1], validate=True) != original:
                raise ValueError('素材内容与图标库不一致')
            yield name, original
            continue
        if not re.fullmatch(r'assets/editor-[0-9a-f-]{36}\.(png|jpeg|webp)', name):
            raise ValueError('上传图片文件名无效')
        ext = name.split('.')[-1]
        prefix = f'data:image/{ext};base64,'
        if not url.startswith(prefix):
            raise ValueError('仅支持 PNG、JPEG、WebP')
        data = base64.b64decode(url[len(prefix):], validate=True)
        if not data.startswith({'png': b'\x89PNG\r\n\x1a\n', 'jpeg': b'\xff\xd8\xff', 'webp': b'RIFF'}[ext]):
            raise ValueError('图片格式无效')
        yield name, data


def replace(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        temp = Path(stream.name)
        try:
            stream.write(data)
            stream.close()
            temp.chmod(path.stat().st_mode & 0o777 if path.exists() else 0o644)
            os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)


def commit(root, stage, names, expected):
    old = {}
    pending = {}
    for name in dict.fromkeys(names):
        target = file_in(root, name)
        before = target.read_bytes() if target.exists() else None
        after = (stage / name).read_bytes()
        if before != after:
            old[target] = before
            pending[target] = after
    if revision(root) != expected:
        raise Conflict('源文件已由其他窗口或 Agent 修改，请刷新后再编辑')
    written = []
    try:
        for path, data in pending.items():
            replace(path, data)
            written.append(path)
    except BaseException:
        for path in reversed(written):
            if old[path] is None:
                path.unlink(missing_ok=True)
            else:
                replace(path, old[path])
        raise


def build(root, request, save):
    doc = request['document']
    expected = request['revision']
    if doc['format'] != FORMAT or doc['version'] != 1:
        raise ValueError('不支持的编辑文档版本')
    if revision(root) != expected:
        raise Conflict('源文件已由其他窗口或 Agent 修改，请刷新后再编辑')
    deck = doc['deck']
    names = fragment_names(deck)
    images = {}
    with tempfile.TemporaryDirectory() as folder:
        stage = Path(folder)
        shutil.copytree(root / 'content', stage / 'content')
        (stage / 'tools').mkdir()
        (stage / 'js').mkdir()
        (stage / 'assets').mkdir()
        if (root / 'tools/canvas.cjs').exists():
            shutil.copyfile(root / 'tools/canvas.cjs', stage / 'tools/canvas.cjs')
        for path in (root / 'tools').glob('*.py'):
            shutil.copyfile(path, stage / 'tools' / path.name)
        for path in (root / 'assets').iterdir():
            if path.is_file() and not path.is_symlink():
                # The renderer checks asset existence but never reads media bytes.
                (stage / 'assets' / path.name).touch()
        changed = []
        if any(s['type'] == 'canvas' or s.get('canvas') for s in deck['slides']):
            changed.extend(enable_canvas(stage))
        for name in names:
            entry = doc['fragments'][name]
            target = stage / name
            if target.exists():
                source = target.read_bytes().decode()
            elif re.fullmatch(r'content/copy-[a-f0-9-]{36}\.html', name):
                source = entry['source']
            else:
                raise ValueError('找不到自定义页面')
            fragment = Fragment(source)
            result = fragment.render(entry['fields'], annotate=not save)
            target.write_bytes(result.encode())
            changed.append(name)
        original = json.loads((stage / DECK).read_bytes())
        if deck != original:
            (stage / DECK).write_bytes((json.dumps(deck, ensure_ascii=False, indent=2) + '\n').encode())
        references = json.dumps(deck) + ''.join((stage / name).read_bytes().decode() for name in names)
        for name, data in uploaded_images(doc['assets']):
            if name not in references:
                continue
            path = file_in(root, name)
            if path.exists() and path.read_bytes() != data:
                raise Conflict('图片文件名冲突')
            (stage / name).write_bytes(data)
            changed.append(name)
            images[name] = data
        process = subprocess.run([sys.executable, '-B', 'tools/render.py'], cwd=stage,
                                 capture_output=True, text=True, timeout=15)
        if process.returncode:
            raise ValueError(process.stderr.strip().splitlines()[-1] or '渲染失败')
        if save:
            commit(root, stage, [*changed, DECK, *OUTPUT], expected)
            return {'revision': revision(root)}
        return {**images, **{name: (stage / name).read_bytes() for name in OUTPUT}}
