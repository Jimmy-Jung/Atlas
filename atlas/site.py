"""JunyoungJung · 2026-12-16 · 공통 화면과 교재별 파일을 정적 사이트 파일로 묶는다."""
import json
import re
import tomllib
from hashlib import sha256
from importlib.metadata import entry_points
from html import escape
from pathlib import Path

PACKAGE = Path(__file__).parent
SHARED = PACKAGE / "shared"
STYLES = ("style", "visual", "guide", "book", "workspace", "loop-demo", "outline", "code-block")
MODULES = ("html", "icons", "shelf", "scroll-reader", "reading-ui", "code-block",
           "highlight-core.min", "highlight-bash.min", "highlight-java.min", "highlight-javascript.min",
           "highlight-json.min", "highlight-kotlin.min", "highlight-python.min", "highlight-sql.min",
           "highlight-swift.min", "highlight-xml.min")


def version_assets(files):
    # 본문과 실습만 바뀐 경우에도 브라우저가 새 진입 모듈을 받아야 한다.
    digest = sha256()
    for name, body in sorted(files.items()):
        digest.update(name.encode() + b"\0" + body.encode() + b"\0")
    version = digest.hexdigest()[:16]
    files["index.html"] = re.sub(
        r'((?:src|href)="[\w.-]+\.(?:js|css))(?:\?v=\d+)?"',
        rf'\1?v={version}"', files["index.html"])
    # 교재와 실습 예제에 인용한 경로는 건드리지 않고 모듈 선언과 CSS 가져오기만 바꾼다.
    for name, body in files.items():
        if name.endswith(".js"):
            files[name] = re.sub(
                r"^((?:import|export) .*? from '\./[\w.-]+\.js)(?:\?v=\d+)?'",
                rf"\1?v={version}'", body, flags=re.M)
        elif name.endswith(".css"):
            files[name] = re.sub(
                r"^(@import '\./[\w.-]+\.css)(?:\?v=\d+)?'",
                rf"\1?v={version}'", body, flags=re.M)


def assemble_site(*, title: str, head: str, files: dict[str, str]) -> dict[str, bytes]:
    """교재의 HTML 시작부와 전용 파일을 공통 화면에 결합하고 참조 버전을 맞춘다."""
    names = [*(f"{s}.css" for s in STYLES), *(f"{m}.js" for m in MODULES), "highlight.LICENSE.md"]
    shared = {name: (SHARED / name).read_text(encoding="utf-8") for name in names}

    def template(name):
        return (SHARED / name).read_text(encoding="utf-8").replace("{{title}}", escape(title))

    shared["index.html"] = head + template("body.html")
    shared["mark.svg"] = template("mark.svg")
    duplicates = shared.keys() & files.keys()
    if duplicates:
        raise ValueError(f"공통 파일 이름이 겹칩니다. {', '.join(sorted(duplicates))}")
    shared.update(files)
    version_assets(shared)
    return {name: data.encode("utf-8") for name, data in shared.items()}


def reader_files(book, *, extensions: dict[str, str] | None = None):
    """기본 리더에 설치된 출판 모듈이 명시적으로 제공한 화면만 더한다."""
    extensions = dict(extensions or {})
    extensions.setdefault("reader-extension.js", "export const extension = {}\n")
    title = escape(book["title"])
    styles = "".join(f'<link rel="stylesheet" href="{name}.css">\n' for name in (*STYLES, "blocks", "reader"))
    if "reader-extension.css" in extensions:
        styles += '<link rel="stylesheet" href="reader-extension.css">\n'
    html = f"""<!doctype html>
<html lang="{escape(book['language'])}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{escape(book['description'])}">
<link rel="icon" href="mark.svg">
{styles}<script type="module" src="blocks.js"></script>
<script type="module" src="reader.js"></script>
</head>
"""
    files = {"book-data.js": "export const book = " + json.dumps(book, ensure_ascii=False) + "\n"}
    for name in ("blocks.css", "reader.css", "reader.js", "blocks.js"):
        files[name] = (PACKAGE / "static" / name).read_text(encoding="utf-8")
    if duplicates := files.keys() & extensions.keys():
        raise ValueError(f"기본 리더 파일 이름이 겹칩니다. {', '.join(sorted(duplicates))}")
    files.update(extensions)
    return assemble_site(title=book["title"], head=html, files=files)


def project_options(root: Path) -> dict:
    project = root / "pyproject.toml"
    if (root / "atlas.yaml").is_file() or not project.is_file():
        return {}
    tool = tomllib.loads(project.read_text(encoding="utf-8")).get("tool", {})
    options = tool.get("atlas", {}) if isinstance(tool, dict) else {}
    if not isinstance(options, dict):
        raise ValueError("pyproject.toml의 [tool.atlas] 설정을 확인하세요.")
    sources = options.get("sources", [])
    if not isinstance(sources, list) or any(
        not isinstance(name, str) or not name or name.startswith(".") or "/" in name or "\\" in name
        for name in sources
    ):
        raise ValueError("tool.atlas.sources에는 프로젝트 바로 아래의 폴더 이름을 입력하세요.")
    return options


def source_folders(root: Path) -> list[str]:
    """원고 폴더 밖에서 교재가 읽는 폴더 이름. 출력 경로 보호와 미리보기 감시에 쓴다."""
    if (root / "atlas.yaml").is_file():
        from .compiler import load_config

        return load_config(root.resolve()).get("sources", [])
    return project_options(root).get("sources", [])


def build_site(root: Path) -> dict[str, bytes]:
    if (root / "atlas.yaml").is_file():
        from .compiler import compile_book

        book, assets = compile_book(root)
        return reader_files(book) | assets

    # 별도 원고 형식은 환경에 설치된 출판 모듈만 선택할 수 있다.
    name = project_options(root).get("publisher")
    if isinstance(name, str) and name:
        publishers = list(entry_points(group="atlas.publishers", name=name))
        if len(publishers) != 1:
            raise ValueError(f"{name} 출판 모듈의 설치 상태를 확인하세요. 프로젝트에서 uv sync를 실행하세요.")
        return publishers[0].load()(root)
    raise ValueError(f"{root}에 atlas.yaml이 없습니다. atlas init으로 문서를 만들거나 프로젝트 경로를 확인하세요.")
