"""JunyoungJung · 2026-12-16 · 두 종류의 책이 사용하는 웹 자산과 공개 범위."""
import re
import tempfile
import unittest
from pathlib import Path

from atlas import assemble_site, build_site
from atlas.cli import output_path, source_snapshot

ROOT = Path(__file__).resolve().parents[1]


class StaticSite(unittest.TestCase):
    def test_uninstalled_publisher_fails_with_install_hint(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "pyproject.toml").write_text('[tool.atlas]\npublisher = "missing-book"')
            with self.assertRaisesRegex(ValueError, "missing-book"):
                build_site(root)

    def test_custom_sources_are_watched_and_protected(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            project = root / "pyproject.toml"
            project.write_text('[tool.atlas]\nsources = ["lessons"]')
            lessons = root / "lessons"
            lessons.mkdir()
            draft = lessons / "chapter.md"
            draft.touch()
            self.assertIn(draft, source_snapshot(root))
            with self.assertRaises(ValueError):
                output_path(root, lessons / "site")
            project.write_text('[tool.atlas]\nsources = [".."]')
            with self.assertRaises(ValueError):
                source_snapshot(root)

    def test_shared_assets_cannot_be_overwritten(self):
        with self.assertRaisesRegex(ValueError, "style.css"):
            assemble_site(title="test", head="", files={"style.css": ""})

    def test_two_books_share_reader_assets_without_shipping_other_manuscripts(self):
        photo = build_site(ROOT / "examples/photography")
        handbook = build_site(ROOT / "examples/handbook")
        for name in ("style.css", "book.css", "workspace.css", "outline.css", "scroll-reader.js"):
            self.assertEqual(photo[name], handbook[name])
        self.assertNotIn(b"Photography Atlas", handbook["index.html"])
        self.assertIn(b"Photography Atlas", photo["index.html"])
        self.assertIn("셔터 속도", photo["book-data.js"].decode())
        self.assertNotIn("셔터 속도", handbook["book-data.js"].decode())
        for site in (photo, handbook):
            html = site["index.html"].decode()
            for url in re.findall(r'(?:href|src)="([^"?]+)', html):
                self.assertIn(url, site)
