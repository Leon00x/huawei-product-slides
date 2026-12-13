"""Round-trip cases the presentation-only tests cannot exercise."""
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import edit_project as editor


class EditorTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        for folder in ('assets', 'js', 'content', 'tools'):
            (self.root / folder).mkdir()
        for name in ('content/shell.html', 'tools/render.py', 'tools/canvas.py', 'tools/canvas.cjs'):
            shutil.copyfile(ROOT / 'assets/template' / name, self.root / name)
        self.deck = self.root / editor.DECK
        shutil.copyfile(ROOT / 'assets/starters/blank.json', self.deck)
        self.fragment = self.root / 'content/blank.html'
        self.fragment.write_bytes(
            b'<div>\r\n<span data-en-text="A">A</span><span data-edit-id="cost" data-en-text="A">A</span>\r\n'
            b'<svg><path d="M0 0H10"/></svg><script>run()</script></div>')
        self.request = editor.document(self.root)
        self.doc = self.request['document']

    def test_preview_and_save_target_only_one_identical_label(self):
        original = self.fragment.read_bytes()
        fields = self.doc['fragments']['content/blank.html']['fields']
        fields['cost'] = {'zh': '<费用>', 'en': 'Cost & "tax"'}
        preview = editor.build(self.root, self.request, False)
        self.assertIn(b'data-editor-key="cost"', preview['index.html'])
        self.assertEqual(original, self.fragment.read_bytes())
        self.assertFalse((self.root / 'index.html').exists())
        editor.build(self.root, self.request, True)
        expected = original.replace(b'cost" data-en-text="A">A',
                                    'cost" data-en-text="Cost &amp; &quot;tax&quot;">&lt;费用&gt;'.encode())
        self.assertEqual(expected, self.fragment.read_bytes())
        self.assertNotIn(b'data-editor-key', (self.root / 'index.html').read_bytes())
        with self.assertRaises(editor.Conflict):
            editor.build(self.root, self.request, True)

    def test_rebuild_canvas_and_reject_unsafe_style_before_writing(self):
        element = {'id': 'price', 'type': 'text', 'text': {'zh': '报价', 'en': 'Quote'},
                   'x': 150, 'y': 300, 'width': 410, 'height': 60}
        self.doc['deck']['slides'][1]['canvas'] = {'version': 1, 'elements': [element]}
        result = editor.build(self.root, self.request, True)
        self.request['revision'] = result['revision']
        self.assertIn(b'left:150px', (self.root / 'index.html').read_bytes())
        self.assertIn(b'Quote', (self.root / 'index.html').read_bytes())
        element['color'] = 'red" onclick="bad'
        with self.assertRaises(ValueError):
            editor.build(self.root, self.request, True)
        self.assertEqual(result['revision'], editor.revision(self.root))

    def test_canvas_content_survives_a_project_round_trip(self):
        base = dict(x=200, y=320, width=300, height=250)
        items = [
            dict(base, id='sales', type='chart', chartType='line', rows=[['Q1', 2], ['Q2', 6]]),
            dict(base, id='data', x=900, type='table', rows=[[{'zh': '营收', 'en': 'Revenue'}], ['<1%']]),
            dict(id='link', type='connector', **{'from': 'sales', 'to': 'data'}),
            dict(base, id='highlight', type='shape', shape='ellipse', color='#aabbcc',
                 rotation=30, animation=dict(effect='rise', duration=.8, delay=.5)),
            dict(base, id='headline', type='text', text='Hello', marks={'en': [dict(start=0, end=2, bold=True)]})
        ]
        slide = self.doc['deck']['slides'][1]
        slide['canvas'] = {'version': 1, 'elements': items}
        slide['notes'] = {'zh': '演讲者备注', 'en': 'Presenter notes'}
        editor.build(self.root, self.request, True)
        saved = editor.document(self.root)
        self.assertEqual(slide, saved['document']['deck']['slides'][1])
        output = editor.build(self.root, saved, False)['index.html'].decode()
        for part in ('polyline', 'Revenue', '&lt;1%', 'data-connector="link"', 'rotate(30deg)',
                     '--enter:deck-rise', 'font-weight:700">He'):
            self.assertIn(part, output)
        self.assertNotIn('Presenter notes', output)

    def test_editor_bundle_embeds_dependencies(self):
        from edit_bundle import editor_shell, catalog
        shell = editor_shell()
        self.assertNotIn('src="/', shell)
        self.assertNotIn('href="/style.css"', shell)
        self.assertEqual(1, shell.count('__DOCUMENT__'))
        self.assertIn('assets/hwc-elastic-cloud-server-ecs.svg', catalog())

    def test_failed_commit_restores_source_files(self):
        self.doc['deck']['slides'].reverse()
        self.doc['fragments']['content/blank.html']['fields']['cost']['en'] = 'New'
        replace = editor.replace

        def fail_output(path, data):
            if path.name == 'index.html':
                raise OSError('test failure')
            replace(path, data)

        with patch.object(editor, 'replace', fail_output), self.assertRaises(OSError):
            editor.build(self.root, self.request, True)
        self.assertEqual(self.request['revision'], editor.revision(self.root))
        self.assertEqual('cover', json.loads(self.deck.read_bytes())['slides'][0]['id'])


if __name__ == '__main__':
    unittest.main()
