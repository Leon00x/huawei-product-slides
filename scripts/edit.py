"""Run a loopback-only editor for a trusted local slide project."""
import argparse
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import re
import secrets
import subprocess
import threading
from urllib.parse import urlsplit
import webbrowser

from edit_project import CANVAS, Conflict, DECK, SKILL, build, document, file_in
from edit_bundle import library_data, package


class Editor(BaseHTTPRequestHandler):
    def handle(self):
        try:
            super().handle()
        except (BrokenPipeError, ConnectionResetError):
            # A new preview cancels pending requests from the old iframe.
            pass

    def reply(self, status, data, mime='application/json'):
        if mime == 'application/json':
            data = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'")
        self.end_headers()
        self.wfile.write(data)

    def allowed(self):
        return self.headers.get('Host') == self.server.host and self.headers.get('Sec-Fetch-Site') in (None, 'none', 'same-origin')

    def media(self, path, mime):
        size = path.stat().st_size
        interval = re.fullmatch(r'bytes=(\d+)-(\d*)', self.headers.get('Range', ''))
        start = int(interval[1]) if interval else 0
        end = min(size - 1, int(interval[2])) if interval and interval[2] else size - 1
        if start > end:
            return self.send_error(416)
        self.send_response(206 if interval else 200)
        if interval:
            self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Type', mime)
        remaining = end - start + 1
        self.send_header('Content-Length', str(remaining))
        self.end_headers()
        with path.open('rb') as stream:
            stream.seek(start)
            while remaining:
                block = stream.read(min(remaining, 128 * 1024))
                if not block:
                    break
                self.wfile.write(block)
                remaining -= len(block)

    def do_GET(self):
        if not self.allowed():
            return self.reply(403, {'error': '仅支持本地访问'})
        name = urlsplit(self.path).path[1:] or 'index.html'
        try:
            if name == 'api/project':
                with self.server.lock:
                    return self.reply(200, document(self.server.root))
            if name == 'api/library':
                return self.reply(200, library_data())
            if name == 'canvas.js':
                return self.reply(200, CANVAS.with_suffix('.cjs').read_bytes(), 'text/javascript')
            if name in ('index.html', 'style.css', 'editor.js', 'model.js', 'portable.js', 'selection.js',
                        'vendor/moveable.min.js', 'vendor/selecto.min.js'):
                path = SKILL / 'editor' / name
                data = path.read_bytes()
            else:
                match = re.fullmatch(r'draft/([a-f0-9]+)/((?:assets|css|js)/[\w./-]+|index\.html)', name)
                if not match or '..' in name or '//' in name:
                    return self.send_error(404)
                token, relative = match.groups()
                draft = self.server.drafts.get(token)
                if draft is None:
                    return self.send_error(404)
                path = file_in(self.server.root, relative)
                data = draft.get(relative)
                if data is None:
                    mime = mimetypes.guess_type(path.name)[0] or ''
                    if mime.startswith(('audio/', 'video/')):
                        return self.media(path, mime)
                    data = path.read_bytes()
            self.reply(200, data, mimetypes.guess_type(path.name)[0] or 'application/octet-stream')
        except ConnectionError:
            raise
        except (FileNotFoundError, IsADirectoryError):
            self.send_error(404)
        except (ValueError, KeyError, OSError) as error:
            self.reply(400, {'error': str(error)})

    def do_POST(self):
        if (not self.allowed() or self.headers.get('Origin') != 'http://' + self.server.host
                or self.headers.get_content_type() != 'application/json'):
            return self.reply(403, {'error': '仅支持本地访问'})
        if self.path not in ('/api/save', '/api/preview', '/api/package'):
            return self.send_error(404)
        try:
            size = int(self.headers['Content-Length'])
            if not 0 < size <= 64 * 1024 * 1024:
                raise ValueError('单次编辑数据须小于 64 MiB')
            payload = {'document': json.loads(self.rfile.read(size)), 'revision': self.headers['X-Revision']}
            save = self.path == '/api/save'
            with self.server.lock:
                result = build(self.server.root, payload, save)
                if self.path == '/api/package':
                    result = package(self.server.root, result)
                elif not save:
                    token = secrets.token_hex(12)
                    self.server.drafts[token] = result
                    if len(self.server.drafts) > 8:
                        self.server.drafts.popitem(last=False)
                    result = {'url': f'/draft/{token}/index.html'}
            self.reply(200, result)
        except ConnectionError:
            raise
        except Conflict as error:
            self.reply(409, {'error': str(error)})
        except (ValueError, KeyError, OSError, TypeError, subprocess.TimeoutExpired) as error:
            self.reply(400, {'error': str(error)})

    def log_message(self, *args):
        pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project', type=Path)
    parser.add_argument('--port', type=int, default=8799)
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    root = args.project.resolve()
    if not all((root / name).is_file() for name in (DECK, 'tools/render.py', 'content/shell.html')):
        parser.error('请选择包含 content/deck.json、content/shell.html 和 tools/render.py 的项目目录')
    with ThreadingHTTPServer(('127.0.0.1', args.port), Editor) as server:
        server.root = root
        server.host = f'127.0.0.1:{server.server_port}'
        server.lock = threading.Lock()
        server.drafts = OrderedDict()
        url = 'http://' + server.host + '/'
        print(f'本地编辑器 {url}  ·  {root}', flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
