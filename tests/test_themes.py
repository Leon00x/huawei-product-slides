"""Exercise theme selection through the Skill's public initializer and deck renderer."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class ThemeTests(unittest.TestCase):
    def test_theme_presets_and_existing_deck(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            presets = {
                'light': (None, None, 2),
                'inspire': ('APAC2026', 'apac2026.css', 2),
                'codearts': ('码道科技风', 'codearts-tech.css', 3),
            }
            for name, (theme, stylesheet, count) in presets.items():
                with self.subTest(theme=theme):
                    path = tmp / name
                    args = [sys.executable, str(ROOT / 'scripts/init.py'), str(path),
                            '--id', f'{name}-regression', '--starter', 'blank']
                    if theme:
                        args += ['--theme', theme]
                    subprocess.run(args, check=True, capture_output=True)
                    document = (path / 'index.html').read_text(encoding='utf-8')
                    config_path = path / 'content/deck.json'
                    data = json.loads(config_path.read_text(encoding='utf-8'))
                    self.assertEqual(len(data['slides']), count)
                    self.assertNotIn('{{COLOR_SCHEME}}', document)
                    if stylesheet:
                        self.assertIn('css/' + stylesheet, document)
                        self.assertTrue((path / 'css' / stylesheet).is_file())
                    else:
                        self.assertIn('assets/yunshan.png', document)
                        self.assertNotIn('apac2026.css', document)
                        self.assertNotIn('codearts-tech.css', document)
                    if name == 'codearts':
                        self.assertEqual(data['theme'], 'CODEARTS-TECH')
                        self.assertIn('content="dark"', document)
                        self.assertIn('data-slide-id="thank-you"', document)
                        self.assertIn('closing-logo codearts-logo', document)
                        self.assertTrue((path / 'assets/codearts-tech-cover.jpg').is_file())

            # Direct JSON selection changes the styling, not the existing deck content.
            path = tmp / 'light'
            config_path = path / 'content/deck.json'
            data = json.loads(config_path.read_text(encoding='utf-8'))
            data['theme'] = '码道科技风'
            config_path.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
            subprocess.run([sys.executable, str(path / 'tools/render.py')], check=True, capture_output=True)
            document = (path / 'index.html').read_text(encoding='utf-8')
            self.assertIn('codearts-tech.css', document)
            self.assertNotIn('data-slide-id="thank-you"', document)
            self.assertEqual(json.loads(config_path.read_text(encoding='utf-8')), data)


if __name__ == '__main__':
    unittest.main()
