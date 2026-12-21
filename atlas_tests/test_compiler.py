# JunyoungJung · 2026-12-16
from pathlib import Path
import tempfile
import unittest

from atlas.compiler import compile_book


class CompileBookTests(unittest.TestCase):
    def setUp(self):
        temporary_dir = tempfile.TemporaryDirectory()
        self.addCleanup(temporary_dir.cleanup)
        self.root = Path(temporary_dir.name)
        self.write("atlas.yaml", "id: example\ntitle: 예제 교재\n")

    def write(self, relative, contents):
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(contents, encoding="utf-8")
        return path

    def test_compiles_hierarchical_book_links_and_referenced_assets(self):
        self.write("atlas.yaml", """id: example
title: 예제 교재
language: ko
preset: handbook
features:
  notes: false
  quiz: true
""")
        self.write("assets/회로 모형.png", "fixture")
        self.write("assets/unused.png", "unused")
        self.write("content/02-회로/01-전압/10-파형.md", """---
subtitle: 도입
summary: 전압의 변화
prerequisites: [부품]
related: [부품]
applications: [측정]
---
# 전압 파형

[먼저 읽기](02-부품.md)
[절 주소](#book/부품)
![회로](../../../assets/회로%20모형.png)
<script>alert("unsafe")</script>
[링크](javascript:alert%281%29)
""")
        self.write("content/02-회로/01-전압/02-부품.md", "필요한 부품을 소개합니다.")
        self.write("content/02-회로/03-전류/01-움직임.md", "# 전하의 움직임")
        self.write("content/10-응용/01-계측/01-측정.md", "# 계측")

        book, assets = compile_book(self.root)
        self.assertEqual(book["id"], "example")
        self.assertEqual(book["title"], "예제 교재")
        self.assertEqual(book["preset"], "handbook")
        self.assertTrue(book["features"]["quiz"])
        self.assertTrue(book["features"]["search"])
        self.assertFalse(book["features"]["notes"])
        self.assertFalse(book["features"]["playground"])
        sections = book["sections"]
        self.assertEqual([section["id"] for section in sections], ["부품", "파형", "움직임", "측정"])
        self.assertEqual([section["label"] for section in sections], ["1.1", "1.2", "2.1", "3.1"])
        self.assertEqual([section["partNumber"] for section in sections], [1, 1, 1, 2])
        self.assertEqual([section["chapterNumber"] for section in sections], [1, 1, 2, 3])
        self.assertEqual(sections[0]["title"], "부품")
        waveform = sections[1]
        self.assertEqual(waveform["title"], "전압 파형")
        self.assertEqual(waveform["subtitle"], "도입")
        self.assertEqual(waveform["summary"], "전압의 변화")
        self.assertEqual((waveform["part"], waveform["chapter"]), ("회로", "전압"))
        self.assertEqual(waveform["related"], ["부품"])
        self.assertEqual(waveform["prerequisites"], ["부품"])
        self.assertEqual(waveform["applications"], ["측정"])
        self.assertNotIn("<h1>", waveform["html"])
        self.assertEqual(waveform["html"].count('href="#book/%EB%B6%80%ED%92%88"'), 2)
        self.assertIn('src="assets/%ED%9A%8C%EB%A1%9C%20%EB%AA%A8%ED%98%95.png"', waveform["html"])
        self.assertIn("&lt;script&gt;", waveform["html"])
        self.assertNotIn("<script>", waveform["html"])
        self.assertNotIn('href="javascript:', waveform["html"])
        self.assertEqual(assets, {"assets/회로 모형.png": b"fixture"})

    def test_links_to_images_are_published_like_embedded_images(self):
        self.write("assets/graph.png", "fixture")
        self.write("content/01-intro.md", "[원본](../assets/graph.png)")
        book, assets = compile_book(self.root)
        self.assertIn('href="assets/graph.png"', book["sections"][0]["html"])
        self.assertEqual(assets["assets/graph.png"], b"fixture")
        self.write("content/01-intro.md", "[파일](../private.txt)")
        with self.assertRaises(ValueError):
            compile_book(self.root)

    def test_keeps_section_id_when_order_prefix_changes(self):
        source = self.write("content/01-First Lesson.md", "# 첫 절")
        self.write("content/02-챕터/03-next.md", """---
id: 직접-지정
title: 머리말 제목
---
# 본문 제목
""")
        before, _ = compile_book(self.root)
        source.rename(source.with_name("10-First Lesson.md"))
        after, _ = compile_book(self.root)
        self.assertEqual(before["sections"][0]["id"], "first-lesson")
        self.assertEqual(after["sections"][0]["id"], "first-lesson")
        self.assertEqual(after["sections"][1]["id"], "직접-지정")
        self.assertEqual(after["sections"][1]["title"], "머리말 제목")
        self.assertEqual(after["sections"][1]["chapter"], "챕터")

    def test_rejects_unknown_configuration_and_duplicate_yaml_keys(self):
        self.write("content/01-intro.md", "# 소개")
        self.write("atlas.yaml", "id: test\ntitle: 제목\nfeatures:\n  typo: true\n")
        with self.assertRaisesRegex(ValueError, "atlas.yaml의 features.*typo"):
            compile_book(self.root)
        self.write("atlas.yaml", "id: test\ntitle: 제목\ntitle: 다시\n")
        with self.assertRaisesRegex(ValueError, "atlas.yaml 3행.*title.*중복"):
            compile_book(self.root)

    def test_rejects_duplicate_section_ids_and_missing_relationships(self):
        self.write("content/01-intro.md", "# 소개")
        duplicate = self.write("content/02-next.md", "---\nid: intro\n---\n# 다음")
        with self.assertRaisesRegex(ValueError, "02-next.md.*중복"):
            compile_book(self.root)
        duplicate.unlink()
        for field in ("related", "prerequisites", "applications"):
            with self.subTest(field=field):
                self.write("content/02-next.md", f"---\n{field}: [없음]\n---\n# 다음")
                with self.assertRaisesRegex(ValueError, f"02-next.md.*{field}.*없음"):
                    compile_book(self.root)

    def test_rejects_prerequisite_cycle(self):
        self.write("content/01-a.md", "---\nprerequisites: [b]\n---\n# A")
        self.write("content/02-b.md", "---\nprerequisites: [c]\n---\n# B")
        self.write("content/03-c.md", "---\nprerequisites: [a]\n---\n# C")
        with self.assertRaisesRegex(ValueError, "선수 지식이 순환합니다.*→"):
            compile_book(self.root)

    def test_rejects_missing_internal_links_and_images(self):
        for markdown, error in [
            ("[다음 절](#book/missing)", "책 링크의 대상 ID가 없습니다"),
            ("[다음 절](02-missing.md)", "Markdown 원고가 없습니다"),
            ("![설명](../assets/missing.png)", "이미지를 찾을 수 없습니다"),
        ]:
            with self.subTest(markdown=markdown):
                self.write("content/01-intro.md", markdown)
                with self.assertRaisesRegex(ValueError, f"01-intro.md.*{error}"):
                    compile_book(self.root)

    def test_code_block_includes_excerpt_from_registered_source_folder(self):
        self.write("atlas.yaml", "id: example\ntitle: 예제 교재\nsources: [practice]\n")
        self.write("practice/loop.py", """import json


def run(messages):
    while True:
        reply = call(messages)
        if reply["done"]:
            return reply


def call(messages):
    return {"done": True, "text": "<끝>"}
""")
        self.write("practice/reply.json", '{"done": true}\n')
        self.write("content/01-intro.md", """# 반복

:::code
file: practice/loop.py
start: def run(
end: return reply
:::

:::code
file: practice/loop.py
start: "reply = call"
end: "if reply"
:::

:::code
file: practice/loop.py
start: def call(
:::

:::code
file: practice/reply.json
:::
""")
        html = compile_book(self.root)[0]["sections"][0]["html"]
        self.assertIn("<figcaption>practice/loop.py · 4–8행</figcaption>", html)
        self.assertIn('data-file="practice/loop.py" data-start="4"', html)
        self.assertIn('<pre><code class="language-python">def run(messages):\n    while True:', html)
        self.assertNotIn("import json", html)
        # 함수 안쪽만 가져오면 공통 들여쓰기를 없앤다.
        self.assertIn("<figcaption>practice/loop.py · 6–7행</figcaption>", html)
        self.assertIn('data-file="practice/loop.py" data-start="6"', html)
        self.assertIn('<code class="language-python">reply = call(messages)\nif reply', html)
        # end를 생략하면 파일 끝까지 가져오고, 코드 안의 꺾쇠는 글자로 표시한다.
        self.assertIn("<figcaption>practice/loop.py · 11–12행</figcaption>", html)
        self.assertIn("&lt;끝&gt;", html)
        self.assertIn("<figcaption>practice/reply.json</figcaption>", html)
        self.assertIn('<code class="language-json">{&quot;done&quot;: true}\n</code>', html)

    def test_code_block_names_the_language_of_app_sources(self):
        self.write("atlas.yaml", "id: example\ntitle: 예제 교재\nsources: [practice]\n")
        sources = {
            "Main.kt": "kotlin", "build.gradle.kts": "kotlin", "App.swift": "swift",
            "Legacy.java": "java", "layout.xml": "xml", "schema.sql": "sql",
        }
        for name in sources:
            self.write("practice/" + name, "x\n")
        blocks = "\n\n".join(f":::code\nfile: practice/{name}\n:::" for name in sources)
        self.write("content/01-intro.md", "# 앱\n\n" + blocks + "\n")
        html = compile_book(self.root)[0]["sections"][0]["html"]
        for name, language in sources.items():
            with self.subTest(name=name):
                self.assertIn(
                    f'<figcaption>practice/{name}</figcaption><pre><code class="language-{language}">', html)

    def test_code_block_rejects_unregistered_missing_and_ambiguous_sources(self):
        self.write("atlas.yaml", "id: example\ntitle: 예제 교재\nsources: [practice]\n")
        self.write("practice/loop.py", "value = 1\nvalue = 2\n")
        self.write("practice/empty.py", "\n\n")
        self.write("secret/key.py", "TOKEN = 'x'\n")
        (self.root / "practice/alias.py").symlink_to(self.root / "secret/key.py")
        for fields, error in [
            ("file: secret/key.py", "sources에 등록한 폴더"),
            ("file: practice/../secret/key.py", "sources에 등록한 폴더"),
            ("file: ../outside.py", "교재 폴더 밖"),
            ("file: practice/alias.py", "심볼릭 링크"),
            ("file: practice/missing.py", "파일을 찾을 수 없습니다"),
            ("file: practice/empty.py", "비어 있습니다"),
            ("file: practice/loop.py\nstart: value", "여러 줄에 있습니다"),
            ("file: practice/loop.py\nstart: nothing", "찾을 수 없습니다"),
            ("file: practice/loop.py\nstart: value = 1\nend: nothing", "end에 적은 문자열"),
            ("file: practice/loop.py\nlines: 1-2", "지원하지 않는 필드"),
        ]:
            with self.subTest(fields=fields):
                self.write("content/01-intro.md", f":::code\n{fields}\n:::\n")
                with self.assertRaisesRegex(ValueError, f"01-intro.md 본문 1행 ::: code 블록.*{error}"):
                    compile_book(self.root)
        self.write("content/01-intro.md", "# 소개")
        for sources in ("[practice/loop]", "[.git]", "[practice, practice]", "practice"):
            with self.subTest(sources=sources):
                self.write("atlas.yaml", f"id: example\ntitle: 예제 교재\nsources: {sources}\n")
                with self.assertRaisesRegex(ValueError, "atlas.yaml의 sources"):
                    compile_book(self.root)

    def test_removed_progress_feature_is_rejected(self):
        self.write("atlas.yaml", "id: example\ntitle: 예제 교재\nfeatures:\n  progress: false\n")
        self.write("content/01-intro.md", "# 소개")
        with self.assertRaisesRegex(ValueError, "atlas.yaml의 features.*지원하지 않는 항목입니다. progress"):
            compile_book(self.root)

    def test_rejects_non_image_assets(self):
        self.write("assets/source.html", "<script>doSomething()</script>")
        self.write("content/01-intro.md", "![잘못된 이미지](../assets/source.html)")
        with self.assertRaisesRegex(ValueError, "01-intro.md.*지원하지 않는 이미지"):
            compile_book(self.root)

    def test_rejects_paths_outside_book_and_inside_symlinks(self):
        self.write("content/01-intro.md", "![설명](%2e%2e/%2e%2e/outside.png)")
        with self.assertRaisesRegex(ValueError, "01-intro.md.*교재 폴더 밖"):
            compile_book(self.root)
        existing = self.write("assets/existing.png", "fixture")
        (self.root / "assets/alias.png").symlink_to(existing)
        self.write("content/01-intro.md", "![설명](../assets/alias.png)")
        with self.assertRaisesRegex(ValueError, "01-intro.md.*심볼릭 링크"):
            compile_book(self.root)
        self.write("content/01-intro.md", "# 소개")
        (self.root / "content/02-alias.md").symlink_to(self.root / "content/01-intro.md")
        with self.assertRaisesRegex(ValueError, "02-alias.md.*심볼릭 링크"):
            compile_book(self.root)
