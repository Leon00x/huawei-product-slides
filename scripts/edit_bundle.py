"""Package the trusted project runtime and the editor for a disconnected browser."""
import argparse
import base64
import json
import mimetypes
from pathlib import Path
import re

from edit_project import SKILL, CANVAS, file_in, catalog, build, document

EDITOR = SKILL / 'assets/editor'


def data_url(data, mime):
    return f'data:{mime};base64,' + base64.b64encode(data).decode('ascii')


def library_data():
    return [{'name': name, 'label': label, 'style': style,
             'url': data_url(path.read_bytes(), mimetypes.guess_type(path.name)[0])}
            for name, (label, style, path) in catalog().items()]


def editor_shell():
    shell = (EDITOR / 'index.html').read_text(encoding='utf8')
    shell = shell.replace('<link rel="stylesheet" href="/style.css">',
                          '<style>' + (EDITOR / 'style.css').read_text(encoding='utf8') + '</style>')
    for lib in ('moveable', 'selecto'):
        path = f'vendor/{lib}.min.js'
        license_text = (EDITOR / f'vendor/{lib}.min.LICENSE').read_text(encoding='utf8')
        shell = shell.replace(f'src="/{path}"', 'src="' + data_url((EDITOR / path).read_bytes(), 'text/javascript') + '"')
        shell = shell.replace('</head>', '<!-- ' + license_text + ' -->\n</head>')
    shell = shell.replace('src="/canvas.js"', 'src="' + data_url(CANVAS.with_suffix('.cjs').read_bytes(), 'text/javascript') + '"')
    script = (EDITOR / 'editor.js').read_text(encoding='utf8')
    def inline(match):
        return "from '" + data_url((EDITOR / match[1]).read_bytes(), 'text/javascript') + "'"
    script = re.sub(r"from '\./([\w-]+\.js)'", inline, script)
    shell = shell.replace('src="/editor.js"', 'src="' + data_url(script.encode(), 'text/javascript') + '"')
    return shell.replace('</head>', '<script id="payload" type="application/json">__DOCUMENT__</script></head>')


def package(root, draft):
    runtime = {'index.html': draft['index.html'].decode()}
    for name in re.findall(r'(?:src|href)="((?:css|js)/[\w./-]+)"', runtime['index.html']):
        runtime[name] = (draft[name] if name in draft else file_in(root, name).read_bytes()).decode()
    refs = set(re.findall(r'assets/[\w./-]+\.(?:png|svg|webp|jpe?g|gif|mp4|webm|mp3|woff2?)',
                          '\n'.join(runtime.values()), re.I))
    assets = {}
    for name in refs:
        path = file_in(root, name)
        data = draft[name] if name in draft else path.read_bytes()
        assets[name] = data_url(data, mimetypes.guess_type(name)[0] or 'application/octet-stream')
    return {'runtime': runtime, 'assets': assets, 'shell': editor_shell(), 'library': library_data()}

def export(root, target):
    project = document(root)
    resources = package(root, build(root, project, False))
    shell = resources.pop('shell')
    resources['model'] = project['document']
    payload = json.dumps(resources, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    with target.open('x', encoding='utf-8') as output:
        output.write(shell.replace('__DOCUMENT__', payload, 1))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project', type=Path)
    parser.add_argument('target', type=Path)
    args = parser.parse_args()
    export(args.project.resolve(), args.target)
    print('已导出', args.target)
