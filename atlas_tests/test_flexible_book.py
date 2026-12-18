"""JunyoungJung · 2026-12-16 · 선택한 서문과 블록만 검사하고 원고 순서를 보존한다."""
import tempfile
import unittest
from pathlib import Path

from atlas import compile_book, reader_files
from atlas.cli import source_snapshot


class FlexibleBookTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "content").mkdir()
        self.first = self.root / "content/01-start.md"
        self.first.write_text("용어 없이 시작한다.")
        self.config = self.root / "atlas.yaml"
        self.config.write_text("id: free\ntitle: 원고\n")

    def intro(self, body):
        self.config.write_text("id: free\ntitle: 원고\nsubtitle: 실험\nintro: opening.md\n")
        path = self.root / "opening.md"
        path.write_text(body)
        return path

    def test_intro_links_and_numbering(self):
        path = self.intro("# 여는 글\n\n[본문](content/01-start.md)\n\n![장면](assets/cover.png)")
        (self.root / "assets").mkdir()
        (self.root / "assets/cover.png").write_bytes(b"cover")
        self.first.write_text("[돌아가기](../opening.md)")
        book, images = compile_book(self.root)
        self.assertIn(path, source_snapshot(self.root))
        self.assertEqual(book["intro"]["title"], "여는 글")
        self.assertEqual(book["subtitle"], "실험")
        self.assertIn('href="#book/start"', book["intro"]["html"])
        self.assertEqual(images, {"assets/cover.png": b"cover"})
        self.assertEqual([s["label"] for s in book["sections"]], ["1.1"])
        self.assertIn('href="#book/intro"', book["sections"][0]["html"])

    def test_intro_id_is_reserved_only_when_configured(self):
        self.first.write_text("---\nid: intro\n---\n내용")
        book, _ = compile_book(self.root)
        self.assertNotIn("intro", book)
        self.intro("서문")
        with self.assertRaisesRegex(ValueError, "intro"):
            compile_book(self.root)

    def test_selected_blocks_keep_author_order(self):
        self.first.write_text(""":::summary
<요약>
:::

:::cycle
title: 처리 과정
items: [[요청, 확인], [실행, "<결과>"]]
repeat: 새 요청
stop: 완료
:::

:::warning 예외
<중단>
:::

본문
""")
        html = compile_book(self.root)[0]["sections"][0]["html"]
        fragments = ["&lt;요약&gt;", "처리 과정", "&lt;결과&gt;", "새 요청", "완료", "예외", "&lt;중단&gt;", "본문"]
        indexes = [html.index(part) for part in fragments]
        self.assertEqual(indexes, sorted(indexes))

    def test_invalid_optional_content_is_reported(self):
        for body, error in [(" ", "비어"), (":::warning\n:::", "본문"), (":::cycle\ntitle: 회전\n:::", "필수")]:
            with self.subTest(body=body), self.assertRaisesRegex(ValueError, "opening.md.*" + error):
                self.intro(body)
                compile_book(self.root)

    def test_extensions_share_the_reader_without_overwriting_it(self):
        book, _ = compile_book(self.root)
        files = reader_files(book, extensions={"reader-extension.css": ".note{}"})
        self.assertIn(b"reader-extension.css?v=", files["index.html"])
        self.assertIn(b"reading-ui.js?v=", files["reader.js"])
        for filename in ("reader.js", "book-data.js", "reading-ui.js"):
            with self.subTest(filename=filename), self.assertRaisesRegex(ValueError, filename):
                reader_files(book, extensions={filename: ""})

    def test_ordered_front_matter_and_links(self):
        self.config.write_text("""id: free
title: 원고
front_matter:
  - {id: intro, file: welcome.md}
  - {id: path, file: guide.md}
""")
        (self.root / "welcome.md").write_text("[경로](guide.md)")
        (self.root / "guide.md").write_text("# 읽는 순서\n\n[시작](#book/start)")
        self.first.write_text("[서문](../welcome.md)")
        book, _ = compile_book(self.root)
        intro, guide = book["frontMatter"]
        self.assertEqual([intro["id"], guide["id"]], ["intro", "path"])
        self.assertEqual([intro["title"], guide["title"]], ["들어가며", "읽는 순서"])
        self.assertIn('href="#book/path"', intro["html"])
        self.assertIn('href="#book/start"', guide["html"])
        self.assertEqual([s["label"] for s in book["sections"]], ["1.1"])
        self.assertIn('href="#book/intro"', book["sections"][0]["html"])
        snapshot = source_snapshot(self.root)
        for filename in ("welcome.md", "guide.md"):
            self.assertIn(self.root / filename, snapshot)

    def test_optional_front_matter(self):
        for entries in ("[]", "[{id: guide, file: guide.md}]"):
            self.config.write_text(f"id: free\ntitle: 원고\nfront_matter: {entries}\n")
            (self.root / "guide.md").write_text("설명")
            book, _ = compile_book(self.root)
            self.assertEqual([item["title"] for item in book.get("frontMatter", [])],
                             [] if entries == "[]" else ["guide"])
            self.assertEqual(book["sections"][0]["id"], "start")

    def test_reject_ambiguous_or_invalid_front_matter(self):
        (self.root / "a.md").write_text("본문")
        (self.root / "b.md").write_text("[깨진 링크](#book/missing)")
        for config, error in [
            ("intro: a.md\nfront_matter: []", "intro와 front_matter"),
            ("front_matter: [{id: start, file: a.md}]", "start"),
            ("front_matter: [{id: a, file: a.md}, {id: a, file: b.md}]", "중복"),
            ("front_matter: [{id: a, file: a.md}, {id: b, file: a.md}]", "중복"),
            ("front_matter: [{id: a, file: ../a.md}]", "front_matter"),
            ("front_matter: [{id: a, file: b.md}]", "missing"),
            ("front_matter: [{id: a, file: a.md}, {id: b, file: absent.md}]", "absent.md"),
        ]:
            self.config.write_text(f"id: free\ntitle: 원고\n{config}\n")
            with self.subTest(config=config), self.assertRaisesRegex(ValueError, error):
                compile_book(self.root)
