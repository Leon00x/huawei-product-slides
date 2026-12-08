"""Check that checked-in starters and deployment defaults are portable."""
import json
import os
from pathlib import Path
import re


root = Path(__file__).resolve().parents[1]
assets = root / 'assets'
template = assets / 'template'
errors = []
ignored_dirs = {'.git', 'node_modules', '.wrangler', 'dist', 'qa', '__pycache__'}

for parent, directories, filenames in os.walk(root):
    directories[:] = [name for name in directories if name not in ignored_dirs]
    for name in filenames:
        path = (Path(parent) / name).relative_to(root)
        if name.startswith(('.env', '.dev.vars')) or path.parts[-2:] == ('.openai', 'hosting.json'):
            errors.append(f'{path}: local credentials or hosting configuration')

content = [
    *sorted((template / 'content').rglob('*.html')),
    *sorted((template / 'content').rglob('*.json')),
    *sorted((assets / 'starters').glob('*.json')),
    assets / 'recipes' / 'examples.html',
]
for path in content:
    if re.search(r'https?://', path.read_text(encoding='utf-8'), re.IGNORECASE):
        errors.append(f'{path.relative_to(root)}: remote URL in starter content')

template_config = template / 'deploy/cloudflare/wrangler.json'
for path in (template_config, root / 'demo/wrangler.json'):
    config = json.loads(path.read_text(encoding='utf-8'))
    project_keys = sorted({'account_id', 'route', 'routes', 'vars', 'env'} & config.keys())
    if project_keys:
        errors.append(f'{path.relative_to(root)}: project deployment settings ({", ".join(project_keys)})')
    if path == template_config and config.get('name') != 'replace-with-new-deck-id':
        errors.append(f'{path.relative_to(root)}: use the placeholder Worker name')

if errors:
    raise SystemExit('\n'.join(errors))
print('Source audit passed: portable starters and deployment defaults')
