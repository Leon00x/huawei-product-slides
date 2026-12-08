"""Build the generic preview pages into the demo's static assets directory."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


root = Path(__file__).resolve().parents[1]
public = root / 'demo' / 'dist' / 'public'

with tempfile.TemporaryDirectory(prefix='slides-demo-') as temp:
    project = Path(temp) / 'project'
    subprocess.run([
        sys.executable, str(root / 'scripts/init.py'), str(project),
        '--id', 'product-slides-demo', '--title', '产品名称',
        '--title-en', 'Product name', '--starter', 'blank',
    ], check=True)

    generated = project / 'dist/offline/presentation.html'
    subprocess.run([sys.executable, str(project / 'tools/build.py')], check=True)
    public.mkdir(parents=True, exist_ok=True)
    shutil.copy2(generated, public / 'index.html')

    shutil.copy2(root / 'assets/starters/thank-you.json', project / 'content/deck.json')
    subprocess.run([sys.executable, str(project / 'tools/render.py')], check=True)
    subprocess.run([sys.executable, str(project / 'tools/build.py')], check=True)
    shutil.copy2(generated, public / 'thank-you.html')

print('Demo ready: demo/dist/public/index.html and demo/dist/public/thank-you.html')
