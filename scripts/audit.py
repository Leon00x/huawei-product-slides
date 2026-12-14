"""Check the skill's documentation, assets and portable project defaults."""
import json
import os
from pathlib import Path
import re
import subprocess


root = Path(__file__).resolve().parents[1]
assets = root / 'assets'
template = assets / 'template'
errors = []
ignored_dirs = {'.git', 'node_modules', '.wrangler', 'dist', 'qa', '__pycache__'}
generated = {'assets/template/index.html', 'assets/template/js/config.js',
             'assets/template/js/translations.js'}
template_config = template / 'deploy/cloudflare/wrangler.json'

if (root / '.git').exists():
    tracked = subprocess.check_output(['git', 'ls-files', '-z'], cwd=root, text=True)
    for name in tracked.split('\0'):
        path = Path(name)
        if (ignored_dirs.intersection(path.parts) or name in generated
                or path.name == '.DS_Store' or path.suffix in {'.pyc', '.zip'}):
            errors.append(f'{path}: generated file in Git')

for parent, directories, filenames in os.walk(root):
    directories[:] = [name for name in directories if name not in ignored_dirs]
    for name in filenames:
        path = (Path(parent) / name).relative_to(root)
        if name.startswith(('.env', '.dev.vars')) or path.parts[-2:] == ('.openai', 'hosting.json'):
            errors.append(f'{path}: local credentials or hosting configuration')
        if name == 'wrangler.json' and root / path != template_config:
            errors.append(f'{path}: deployment configuration outside the template')
        if path.suffix == '.md':
            doc = root / path
            for link in re.findall(r'\]\(([^)]+)\)', doc.read_text(encoding='utf-8')):
                target = link.split('#', 1)[0]
                if target and '://' not in target and not (doc.parent / target).exists():
                    errors.append(f'{path}: missing local link {target}')

icons = assets / 'cloud-icons'
entries = json.loads((icons / 'index.json').read_text(encoding='utf-8'))['icons']
indexed = {entry['path'] for entry in entries}
listed = set(re.findall(r'\]\(([^)]+\.svg)\)', (icons / 'README.md').read_text(encoding='utf-8')))
files = {path.relative_to(icons).as_posix() for path in icons.rglob('*.svg')}
if len(indexed) != len(entries):
    errors.append('Duplicate path in cloud icon index')
for source, paths in [('index.json', indexed), ('README.md', listed)]:
    for path in sorted(paths ^ files):
        errors.append(f'cloud-icons/{source}: entry and SVG disagree for {path}')

content = [
    *sorted((template / 'content').rglob('*.html')),
    *sorted((template / 'content').rglob('*.json')),
    *sorted((assets / 'starters').glob('*.json')),
    assets / 'recipes' / 'examples.html',
]
for path in content:
    if re.search(r'https?://', path.read_text(encoding='utf-8'), re.IGNORECASE):
        errors.append(f'{path.relative_to(root)}: remote URL in starter content')

config = json.loads(template_config.read_text(encoding='utf-8'))
project_keys = sorted({'account_id', 'route', 'routes', 'vars', 'env'} & config.keys())
if project_keys:
    errors.append(f'{template_config.relative_to(root)}: project deployment settings ({", ".join(project_keys)})')
if config.get('name') != 'replace-with-new-deck-id':
    errors.append(f'{template_config.relative_to(root)}: use the placeholder Worker name')

if errors:
    raise SystemExit('\n'.join(errors))
print(f'Source audit passed: local links, {len(files)} cloud icons, starters and deployment defaults')
