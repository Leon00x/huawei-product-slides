"""Build all editable layers in one invocation of the offline editor renderer."""
import json
from pathlib import Path
import re
import subprocess


def render_layers(root, deck):
    layers = {slide['id']: slide['canvas'] for slide in deck['slides'] if slide.get('canvas')}
    if not layers:
        return {}
    for layer in layers.values():
        for element in layer['elements']:
            if element['type'] == 'image':
                src = element['src']
                if not re.fullmatch(r'assets/[\w-]+\.(png|jpe?g|webp|svg)', src, re.ASCII) or not (root / src).is_file():
                    raise ValueError('画布图片不存在或路径无效')
    process = subprocess.run(
        ['node', str(Path(__file__).with_suffix('.cjs'))],
        input=json.dumps(list(layers.values())), capture_output=True, text=True, encoding='utf-8', timeout=12)
    if process.returncode:
        raise ValueError(process.stderr.strip())
    return dict(zip(layers, json.loads(process.stdout)))
