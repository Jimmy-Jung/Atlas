# JunyoungJung · 2026-12-16
from base64 import b64decode
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import threading
import time
import unittest
from urllib.error import HTTPError
from urllib.request import urlopen


ONE_PIXEL_PNG = b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+iRBoAAAAASUVORK5CYII="
)


class CliTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.directory = Path(directory.name)
        self.book = self.directory / "my-book"

    def atlas(self, *args, ok=True):
        result = subprocess.run(
            [sys.executable, "-B", "-m", "atlas", *map(str, args)],
            cwd=self.directory, text=True, capture_output=True, timeout=10,
        )
        if ok:
            self.assertEqual(result.returncode, 0, result.stderr)
        else:
            self.assertNotEqual(result.returncode, 0, result.stdout)
        return result

    def test_init_check_build_and_preserve_originals(self):
        self.atlas("init", self.book, "--title", "우리 교재", "--id", "my-atlas",
                   "--preset", "handbook")
        config = self.book / "atlas.yaml"
        section, = (self.book / "content").rglob("*.md")
        original_config = config.read_bytes()
        original_section = section.read_bytes()
        self.assertTrue((self.book / "assets").is_dir())
        self.atlas("init", self.book, "--title", "덮어쓰기", ok=False)
        self.assertEqual(config.read_bytes(), original_config)
        self.assertEqual(section.read_bytes(), original_section)
        self.atlas("check", self.book)
        self.assertFalse((self.book / "site").exists())
        self.atlas("build", self.book)
        index = self.book / "site" / "index.html"
        self.assertIn("우리 교재", index.read_text(encoding="utf-8"))

    def test_init_leaves_existing_manuscript_alone(self):
        index = self.book / "content/textbook/index.json"
        index.parent.mkdir(parents=True)
        index.write_text("{}")
        self.atlas("init", self.book, ok=False)
        self.assertFalse((self.book / "atlas.yaml").exists())
        self.assertEqual([p for p in self.book.rglob("*") if p.is_file()], [index])

    def test_build_refuses_source_and_output_collisions(self):
        self.atlas("init", self.book)
        output = self.book / "site"
        output.mkdir()
        original = output / "index.html"
        original.write_text("keep this")
        self.atlas("build", self.book, ok=False)
        self.assertEqual(original.read_text(), "keep this")
        self.assertEqual(set(output.iterdir()), {original})

        output_link = self.directory / "link"
        output_link.symlink_to(output)
        for path in (self.book, self.book.parent, self.book / "content" / "site", output_link):
            with self.subTest(path=path):
                self.atlas("build", self.book, "-o", path, ok=False)
        self.assertEqual(original.read_text(), "keep this")

    def test_rebuild_removes_only_unchanged_generated_files(self):
        self.atlas("init", self.book)
        output = self.book / "site"
        assets = self.book / "assets"
        section, = (self.book / "content").rglob("*.md")
        starter = section.read_text(encoding="utf-8")
        names = ("old.png", "edited.png")
        for name in names:
            (assets / name).write_bytes(ONE_PIXEL_PNG)
        section.write_text(starter + "\n".join(
            f"\n![안내](../../../assets/{name})\n" for name in names
        ), encoding="utf-8")
        self.atlas("build", self.book)
        old, = output.rglob("old.png")
        edited, = output.rglob("edited.png")
        self.assertEqual(old.read_bytes(), ONE_PIXEL_PNG)
        edited.write_text("local edit")
        (output / "notes.txt").write_text("local notes")
        section.write_text(starter, encoding="utf-8")
        for name in names:
            (assets / name).unlink()
        self.atlas("build", self.book)
        self.assertFalse(old.exists())
        self.assertEqual(edited.read_text(), "local edit")
        self.assertEqual((output / "notes.txt").read_text(), "local notes")

    def test_dev_answers_every_request_of_a_simultaneous_burst(self):
        """브라우저는 페이지를 열 때 CSS와 JS를 동시에 요청한다. 하나라도 끊기면 화면이 비어 보인다."""
        self.atlas("init", self.book)
        preview = subprocess.Popen(
            [sys.executable, "-B", "-m", "atlas", "dev", str(self.book), "--port", "0"],
            cwd=self.directory, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        try:
            url = preview.stdout.readline().split()[-1]
            count = 40
            start_together = threading.Barrier(count)
            results = []

            def request():
                start_together.wait()
                try:
                    with urlopen(url + "reader.js", timeout=5) as response:
                        results.append(response.status)
                except OSError as error:
                    results.append(type(error).__name__)

            threads = [threading.Thread(target=request) for _ in range(count)]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join()
            self.assertEqual(results, [200] * count)
        finally:
            preview.terminate()
            preview.communicate(timeout=5)

    def test_dev_reload_recovers_from_validation_errors(self):
        self.atlas("init", self.book, "--title", "미리보기 교재")
        preview = subprocess.Popen(
            [sys.executable, "-B", "-m", "atlas", "dev", str(self.book), "--port", "0"],
            cwd=self.directory, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        try:
            ready = preview.stdout.readline()
            self.assertIn("http://127.0.0.1:", ready)
            url = ready.split()[-1]

            def request(path):
                try:
                    response = urlopen(url + path, timeout=2)
                except HTTPError as error:
                    response = error
                with response:
                    return response.status, response.read().decode()

            def wait_for_revision(previous):
                deadline = time.monotonic() + 5
                while time.monotonic() < deadline:
                    revision = request(".atlas-reload")[1]
                    if revision != previous:
                        return revision
                    time.sleep(0.05)
                self.fail("소스 변경 후 미리보기 버전이 바뀌지 않았습니다.")

            status, page = request("")
            self.assertEqual(status, 200)
            self.assertIn("미리보기 교재", page)
            self.assertIn("/.atlas-reload", page)
            self.assertEqual(request("atlas.yaml")[0], 404)
            self.assertEqual(request("%2e%2e/atlas.yaml")[0], 404)

            revision = request(".atlas-reload")[1]
            config = self.book / "atlas.yaml"
            original = config.read_text(encoding="utf-8")
            config.write_text("id: [", encoding="utf-8")
            revision = wait_for_revision(revision)
            status, page = request("")
            self.assertEqual(status, 500)
            self.assertIn("빌드 오류", page)
            self.assertIn("/.atlas-reload", page)

            config.write_text(original.replace("미리보기 교재", "갱신한 교재"), encoding="utf-8")
            wait_for_revision(revision)
            status, page = request("")
            self.assertEqual(status, 200)
            self.assertIn("갱신한 교재", page)
            self.assertFalse((self.book / "site").exists())
        finally:
            preview.terminate()
            preview.communicate(timeout=5)
