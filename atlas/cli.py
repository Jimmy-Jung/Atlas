# JunyoungJung · 2026-12-16
"""Commands for authoring, building, and previewing an Atlas book."""

import argparse
from hashlib import sha256
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path, PurePosixPath
import re
import sys
from time import monotonic
from unicodedata import normalize
from urllib.parse import unquote, urlsplit
from uuid import uuid4

import yaml

from .compiler import ID_PATTERN, PRESETS
from .site import build_site, source_folders


MANIFEST = ".atlas-output.json"
LOCK_FILE = ".atlas-lock"
RELOAD_PATH = "/.atlas-reload"
STARTER_SECTION = Path("content/01-길찾기/01-위치와-방향/01-지도-읽기.md")
STARTER_TEXT = """---
id: reading-a-map
title: 지도를 읽는 첫 단계
---

도서관에 처음 갔다고 생각해 보세요. 원하는 책을 바로 찾으려면 먼저
안내도에서 현재 위치와 자료실 위치를 확인합니다. 교재를 읽을 때도
목차에서 내가 있는 절과 다음에 읽을 절을 찾아 같은 방법으로 길을 잡을 수 있습니다.

:::definition 이정표
현재 위치나 다음에 갈 방향을 알려 주는 표시입니다. 교재에서는 부·장·절의 제목이
이정표 역할을 합니다.
:::

## 직접 해보기

목차에서 이 절을 찾아 어떤 장과 부에 속하는지 적어 보세요. 다른 사람이 이 절에
도착할 수 있도록 부, 장, 절 순서로 경로를 알려 주세요.
"""


def directory_path(path: Path) -> Path:
    """Confirm every existing component is a real directory before writing."""
    path = Path(os.path.abspath(path))
    for component in (*reversed(path.parents), path):
        if component.is_symlink() or (component.exists() and not component.is_dir()):
            raise ValueError(f"디렉터리가 필요합니다: {component}")
    return path


def init_book(root: Path, *, title: str | None, book_id: str | None, preset: str) -> None:
    title = root.name if title is None else title.strip()
    if not title:
        raise ValueError("책 제목을 입력하세요.")
    if book_id is None:
        book_id = re.sub(r"[^\w-]+", "-", normalize("NFC", root.name.casefold())).strip("-") or "atlas"
    book_id = normalize("NFC", book_id)
    if not ID_PATTERN.fullmatch(book_id):
        raise ValueError("책 ID에는 글자, 숫자, 하이픈, 밑줄을 사용하세요.")
    config_text = yaml.safe_dump(dict(id=book_id, title=title, preset=preset),
                                 allow_unicode=True, sort_keys=False)

    config = root / "atlas.yaml"
    section = root / STARTER_SECTION
    content = directory_path(root / "content")
    if content.exists() and any(content.iterdir()):
        raise ValueError(f"기존 원고를 보존했습니다. 빈 교재 폴더를 지정하세요. {content}")
    assets = directory_path(root / "assets")
    directory_path(section.parent)
    for target in (config, section):
        if target.exists() or target.is_symlink():
            raise ValueError(f"기존 파일을 보존했습니다: {target}")

    section.parent.mkdir(parents=True, exist_ok=True)
    assets.mkdir(parents=True, exist_ok=True)
    with section.open("x", encoding="utf-8") as stream:
        stream.write(STARTER_TEXT)
    try:
        with config.open("x", encoding="utf-8") as stream:
            stream.write(config_text)
    except OSError:
        section.unlink()
        raise


def is_within(path: Path, directory: Path) -> bool:
    if path.is_relative_to(directory):
        return True
    if not directory.exists():
        return False
    return any(item.exists() and item.samefile(directory) for item in (path, *path.parents))


def output_path(root: Path, path: Path) -> Path:
    path = directory_path(path)
    protected = ("content", "assets", "docs", "atlas", "atlas_tests", ".git", *source_folders(root))
    source_locations = [root / name for name in protected]
    if is_within(root, path) or any(
        is_within(path, source) or is_within(path, source.resolve()) for source in source_locations
    ):
        raise ValueError(f"원본과 분리한 출력 디렉터리를 지정하세요: {path}")
    return path


def validate_file(path: Path) -> None:
    if path.is_symlink() or (path.exists() and not path.is_file()):
        raise ValueError(f"파일 경로가 이미 사용 중입니다: {path}")


def output_file(output: Path, name: str) -> Path:
    relative = PurePosixPath(name)
    if (
        not relative.parts or relative.is_absolute() or relative.as_posix() != name
        or ".." in relative.parts or "\\" in name
        or relative.parts[0].casefold() in (MANIFEST, LOCK_FILE)
    ):
        raise ValueError(f"잘못된 출력 파일 경로: {name}")
    target = output.joinpath(*relative.parts)
    directory_path(target.parent)
    validate_file(target)
    return target


def write_atomic(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f".atlas-{uuid4().hex}")
    stream = temporary.open("xb")
    try:
        with stream:
            stream.write(data)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def read_manifest(path: Path) -> dict[str, list[str]]:
    validate_file(path)
    if not path.exists():
        return {}
    manifest = json.loads(path.read_text(encoding="utf-8"))
    if (
        not isinstance(manifest, dict) or manifest.get("version") != 1
        or not isinstance(manifest.get("files"), dict)
    ):
        raise ValueError(f"빌드 파일 목록 형식이 올바르지 않습니다: {path}")
    files = manifest["files"]
    for digests in files.values():
        if not isinstance(digests, list) or not digests or any(
            not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest)
            for digest in digests
        ):
            raise ValueError(f"빌드 파일 목록 형식이 올바르지 않습니다: {path}")
    return files


def write_manifest(path: Path, files: dict[str, list[str]]) -> None:
    data = json.dumps({"version": 1, "files": files}, ensure_ascii=False, sort_keys=True)
    write_atomic(path, (data + "\n").encode())


def write_site(output: Path, files: dict[str, bytes]) -> None:
    output.mkdir(parents=True, exist_ok=True)
    if os.name == "nt":
        import msvcrt

        path = output / LOCK_FILE
        validate_file(path)
        with path.open("a+b") as lock:
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
            update_output(output, files)
        return

    # 디렉터리를 잠가 같은 출력 경로로 실행되는 빌드를 순차 처리한다.
    import fcntl

    descriptor = os.open(output, os.O_RDONLY)
    try:
        fcntl.flock(descriptor, fcntl.LOCK_EX)
        update_output(output, files)
    finally:
        os.close(descriptor)


def update_output(output: Path, files: dict[str, bytes]) -> None:
    manifest_path = output / MANIFEST
    previous = read_manifest(manifest_path)
    current = {name: [sha256(data).hexdigest()] for name, data in files.items()}
    targets = {name: output_file(output, name) for name in current}
    folded = {normalize("NFC", name.casefold()) for name in current}
    if len(folded) != len(current) or any(
        normalize("NFC", parent.as_posix().casefold()) in folded
        for name in current for parent in PurePosixPath(name).parents
    ):
        raise ValueError("서로 충돌하는 출력 파일 경로가 있습니다.")

    for name, target in targets.items():
        if target.exists() and sha256(target.read_bytes()).hexdigest() not in previous.get(name, []):
            raise ValueError(f"빌드 소유가 아니거나 변경된 파일을 보존했습니다: {target}")

    stale = []
    for name in previous.keys() - current.keys():
        try:
            target = output_file(output, name)
        except ValueError:
            # 지난 빌드 뒤 사용자가 교체한 경로나 링크는 보존한다.
            continue
        if target.exists() and sha256(target.read_bytes()).hexdigest() in previous[name]:
            stale.append(target)

    # 중간에 빌드가 실패해도 다음 실행에서 이전/새 산출물 모두 식별할 수 있다.
    pending = previous | {
        name: sorted(set(previous.get(name, []) + digests))
        for name, digests in current.items()
    }
    write_manifest(manifest_path, pending)
    for name, target in targets.items():
        write_atomic(target, files[name])
    for target in stale:
        target.unlink()
    write_manifest(manifest_path, current)


def source_snapshot(root: Path) -> dict[Path, tuple[int, int, int]]:
    watched = [root / name for name in ("atlas.yaml", "content", "assets")]
    if (root / "atlas.yaml").is_file():
        from .compiler import front_matter_entries, load_config
        config = load_config(root.resolve())
        folders = config.get("sources", [])
        watched.extend(root / entry["file"] for entry in front_matter_entries(config))
    else:
        watched.append(root / "pyproject.toml")
        folders = source_folders(root)
    watched.extend(root / name for name in folders)
    snapshot = {}
    for watched_path in watched:
        paths = [watched_path]
        if watched_path.is_dir():
            for directory, names, files in os.walk(watched_path):
                names[:] = [name for name in names if name != "__pycache__"]
                paths.extend(Path(directory) / name for name in files)
        for path in paths:
            try:
                info = path.stat()
            except FileNotFoundError:
                continue
            snapshot[path] = (info.st_ino, info.st_mtime_ns, info.st_size)
    return snapshot


class PreviewServer(ThreadingHTTPServer):
    # 브라우저는 페이지를 열 때 CSS와 JS를 동시에 요청한다. 기본값 5로는 대기열이 넘쳐 일부 연결이 끊긴다.
    request_queue_size = 128

    def __init__(self, root: Path, port: int):
        super().__init__(("127.0.0.1", port), PreviewRequest)
        self.root = root
        self.snapshot = None
        self.preview = (0, {}, None)
        self.next_poll = 0.0

    def service_actions(self) -> None:
        now = monotonic()
        if now < self.next_poll:
            return
        self.next_poll = now + 0.4
        try:
            snapshot = source_snapshot(self.root)
        except (OSError, ValueError) as error:
            snapshot = str(error)

        if snapshot == self.snapshot:
            return
        self.snapshot = snapshot
        revision, _, _ = self.preview
        try:
            if isinstance(snapshot, str):
                raise OSError(snapshot)
            self.preview = (revision + 1, build_site(self.root), None)
        except (ValueError, OSError) as error:
            self.preview = (revision + 1, {}, str(error))
            print(f"atlas dev: {error}", file=sys.stderr)


def reload_script(revision: int) -> bytes:
    return f"""
<script>
setInterval(async () => {{
  try {{
    const response = await fetch("{RELOAD_PATH}", {{ cache: "no-store" }});
    if (response.ok && await response.text() !== "{revision}") location.reload();
  }} catch {{}}
}}, 500);
</script>
""".encode()


class PreviewRequest(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        self.serve_preview()

    def do_HEAD(self) -> None:
        self.serve_preview(head=True)

    def log_message(self, format: str, *args: object) -> None:
        pass

    def serve_preview(self, *, head: bool = False) -> None:
        revision, files, error = self.server.preview
        if self.headers.get("Host") not in {
            f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}",
        }:
            self.send_error(403)
            return
        try:
            path = unquote(urlsplit(self.path).path, errors="strict")
        except (UnicodeError, ValueError):
            self.send_error(400)
            return
        if "\\" in path or ".." in path.split("/") or "\0" in path:
            self.send_error(404)
            return

        status = 200
        if path == RELOAD_PATH:
            data = str(revision).encode()
            mime = "text/plain; charset=utf-8"
        elif error is not None:
            data = ("<!doctype html><html lang='ko'><meta charset='utf-8'>"
                    f"<title>빌드 오류</title><h1>빌드 오류</h1><pre>{escape(error)}</pre>").encode()
            data += reload_script(revision)
            mime = "text/html; charset=utf-8"
            status = 500
        else:
            name = path.lstrip("/")
            if not name or name.endswith("/"):
                name += "index.html"
            if name not in files:
                self.send_error(404)
                return
            data = files[name]
            mime = mimetypes.guess_type(name)[0] or "application/octet-stream"
            if mime == "text/html":
                before, separator, after = data.rpartition(b"</body>")
                data = before + reload_script(revision) + separator + after if separator else (
                    data + reload_script(revision)
                )
                mime += "; charset=utf-8"

        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if not head:
            self.wfile.write(data)


def dev(root: Path, port: int) -> None:
    if not 0 <= port <= 65535:
        raise ValueError("포트는 0부터 65535 사이의 정수여야 합니다.")
    with PreviewServer(root, port) as server:
        server.service_actions()
        print(f"Atlas 미리보기 http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever(poll_interval=0.5)
        except KeyboardInterrupt:
            pass


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="atlas", description="Atlas 교재를 작성하고 빌드합니다.")
    commands = parser.add_subparsers(dest="command", required=True)
    init = commands.add_parser("init", help="새 교재 생성")
    init.add_argument("path", type=Path)
    init.add_argument("--title")
    init.add_argument("--id")
    init.add_argument("--preset", choices=PRESETS, default="textbook")
    check = commands.add_parser("check", help="교재 원고와 설정 검사")
    build = commands.add_parser("build", help="정적 사이트 빌드")
    preview = commands.add_parser("dev", help="자동 새로고침이 있는 로컬 미리보기")
    for command in (check, build, preview):
        command.add_argument("path", nargs="?", type=Path, default=Path.cwd())
    build.add_argument("-o", "--output", type=Path, help="출력 디렉터리 (기본값: 교재의 site)")
    preview.add_argument("--port", type=int, default=8000)

    args = parser.parse_args(argv)
    try:
        root = directory_path(args.path) if args.command == "init" else args.path.resolve()
        if args.command == "init":
            init_book(root, title=args.title, book_id=args.id, preset=args.preset)
            print(f"교재를 생성했습니다. {root}")
        elif args.command == "dev":
            dev(root, args.port)
        elif args.command == "check":
            build_site(root)
            print(f"교재를 검사했습니다. {root}")
        else:
            output = output_path(root, args.output or root / "site")
            write_site(output, build_site(root))
            print(f"사이트를 빌드했습니다. {output}")
    except (OSError, ValueError) as error:
        print(f"atlas {args.command}: {error}", file=sys.stderr)
        return 1
    return 0
