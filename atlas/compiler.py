# JunyoungJung · 2026-12-16
"""Markdown 원고와 교재 설정을 정적 읽기 화면용 데이터로 변환한다."""

from __future__ import annotations

from dataclasses import dataclass
from functools import cache
from graphlib import CycleError, TopologicalSorter
from pathlib import Path, PurePosixPath
from urllib.parse import quote, unquote, urlsplit, urlunsplit
import json
import os
import re
import unicodedata

from jsonschema import Draft202012Validator
from markdown_it import MarkdownIt
from markdown_it.token import Token
import yaml

from .blocks import install_blocks


SCHEMA_DIR = Path(__file__).parent
FEATURES = (
    "search", "knowledgeMap", "bookmark", "progress", "notes", "glossary",
    "playground", "quiz", "resume",
)
PRESETS = {
    "textbook": FEATURES,
    "handbook": ("search", "knowledgeMap", "bookmark", "notes", "glossary"),
    "reference": ("search", "bookmark", "glossary"),
    "tutorial": ("search", "bookmark", "progress", "notes", "playground", "quiz", "resume"),
}
NUMBERED_NAME = re.compile(r"([0-9]+)-(.+)")
ID_PATTERN = re.compile(r"[\w-]+")
IMAGE_SUFFIXES = frozenset((
    ".apng", ".avif", ".bmp", ".gif", ".ico", ".jpeg", ".jpg", ".png", ".svg", ".webp",
))


@dataclass
class SectionSource:
    path: Path
    data: dict
    tokens: list[Token]
    env: dict


def _read_text(path: Path, location: str) -> str:
    if not path.is_file():
        raise ValueError(f"{location}: 읽을 수 있는 원고 파일이 필요합니다.")
    try:
        return path.read_text(encoding="utf-8-sig")
    except UnicodeError as error:
        raise ValueError(f"{location}: UTF-8로 저장해 주세요.") from error
    except OSError as error:
        raise ValueError(f"{location}: 파일을 읽을 수 없습니다. {error.strerror}") from error


class _UniqueKeyLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        mapping = {}
        for key_node, value_node in node.value:
            key = self.construct_object(key_node, deep=deep)
            if not isinstance(key, str):
                raise yaml.MarkedYAMLError(
                    problem="항목 이름은 문자열이어야 합니다", problem_mark=key_node.start_mark,
                )
            if key in mapping:
                raise yaml.MarkedYAMLError(
                    problem=f"'{key}' 항목이 중복되었습니다", problem_mark=key_node.start_mark,
                )
            mapping[key] = self.construct_object(value_node, deep=deep)
        return mapping


@cache
def _validator(schema_name: str) -> Draft202012Validator:
    schema = json.loads((SCHEMA_DIR / schema_name).read_text(encoding="utf-8"))
    return Draft202012Validator(schema)


def _validate(data, schema_name: str, location: str) -> dict:
    error = next(_validator(schema_name).iter_errors(data), None)
    if error is None:
        return data
    field = ".".join(map(str, error.absolute_path))
    if field:
        location = f"{location}의 {field}"
    if error.validator == "required":
        missing = [name for name in error.validator_value if name not in error.instance]
        detail = f"필수 항목을 입력해 주세요. {', '.join(missing)}"
    elif error.validator == "additionalProperties":
        extra = sorted(set(error.instance) - set(error.schema["properties"]))
        detail = f"지원하지 않는 항목입니다. {', '.join(extra)}"
    elif error.validator in ("enum", "const"):
        choices = error.validator_value if error.validator == "enum" else [error.validator_value]
        detail = f"다음 값 중 하나를 입력해 주세요. {', '.join(choices)}"
    elif error.validator == "type":
        types = {"object": "객체", "string": "문자열", "array": "목록", "boolean": "true 또는 false"}
        detail = f"{types[error.validator_value]} 값이어야 합니다."
    elif error.validator == "not" and schema_name == "atlas.schema.json":
        detail = "intro와 front_matter 중 하나만 지정해 주세요."
    elif error.validator == "uniqueItems":
        detail = "중복 값을 제거해 주세요."
    else:
        detail = "비어 있지 않은 문자열을 입력해 주세요."
    raise ValueError(f"{location}: {detail}")


def _load_yaml(text: str, schema_name: str, location: str, *, allow_empty=False) -> dict:
    try:
        data = yaml.load(text, Loader=_UniqueKeyLoader)
    except yaml.YAMLError as error:
        mark = getattr(error, "problem_mark", None)
        line = f" {mark.line + 1}행" if mark else ""
        problem = getattr(error, "problem", None)
        hint = f" ({problem})" if problem else ""
        raise ValueError(f"{location}{line}: YAML 형식을 확인해 주세요.{hint}") from error
    if data is None and allow_empty:
        data = {}
    return _validate(data, schema_name, location)


def _read_section(path: Path, location: str) -> tuple[dict, str]:
    text = _read_text(path, location)
    lines = text.splitlines(keepends=True)
    if not lines or lines[0].rstrip() != "---":
        return {}, text
    for index, line in enumerate(lines[1:], start=1):
        if line.rstrip() == "---":
            frontmatter = _load_yaml(
                "".join(lines[:index]), "section.schema.json", f"{location} 머리말", allow_empty=True,
            )
            return frontmatter, "".join(lines[index + 1:])
    raise ValueError(f"{location}: 머리말을 닫는 '---' 줄을 추가해 주세요.")


def _numbered_name(text: str, location: str) -> tuple[int, str]:
    match = NUMBERED_NAME.fullmatch(text)
    if not match or not match[2].strip():
        raise ValueError(f"{location}: '01-이름' 형식으로 파일 또는 폴더 이름을 지정해 주세요.")
    return int(match[1]), match[2]


def _section_paths(content: Path):
    def on_error(error):
        raise ValueError(f"content/: 원고 목록을 읽을 수 없습니다. {error.strerror}") from error

    for directory, folders, files in os.walk(content, onerror=on_error):
        folder = Path(directory)
        for name in folders:
            path = folder / name
            if path.is_symlink():
                raise ValueError(f"{path.relative_to(content.parent)}: 심볼릭 링크를 사용할 수 없습니다.")
        for name in files:
            path = folder / name
            if path.suffix.lower() == ".md":
                yield path


def _section_order(path: Path, content: Path) -> tuple:
    relative = path.relative_to(content)
    location = f"content/{relative.as_posix()}"
    folders = relative.parts[:-1]
    if len(folders) > 2:
        raise ValueError(f"{location}: 원고는 content/ 또는 부·장 폴더 아래에 배치해 주세요.")
    ordered_folders = tuple(_numbered_name(folder, location) for folder in folders)
    if len(folders) == 2:
        part, chapter = ordered_folders
    elif folders:
        part, chapter = (-1, ""), ordered_folders[0]
    else:
        part, chapter = (-1, ""), (-1, "")
    return part, chapter, _numbered_name(relative.stem, location), relative.as_posix()


def _display_name(name: str) -> str:
    return re.sub(r"[-_]+", " ", name).strip() or name


def _normalized_id(value: str) -> str:
    return unicodedata.normalize("NFC", value)


def _identifier(value: str, location: str) -> str:
    value = _normalized_id(value)
    if not ID_PATTERN.fullmatch(value):
        raise ValueError(f"{location}: id에는 글자, 숫자, '_' 및 '-'만 사용할 수 있습니다.")
    return value


def _fallback_id(filename: str) -> str:
    return re.sub(r"[^\w-]+", "-", _normalized_id(filename.casefold())).strip("-")


def _walk_tokens(tokens: list[Token]):
    for token in tokens:
        yield token
        if token.children:
            yield from _walk_tokens(token.children)


def _extract_heading(tokens: list[Token]) -> str:
    for index, token in enumerate(tokens):
        if token.type == "heading_open" and token.tag == "h1" and token.level == 0:
            inline = tokens[index + 1]
            title = "".join(
                item.content for item in _walk_tokens(inline.children or [])
                if item.type in ("text", "code_inline")
            ).strip()
            if title:
                del tokens[index:index + 3]
                return title
    return ""


def _local_path(root: Path, directory: Path, decoded_path: str, location: str) -> Path:
    if decoded_path.startswith("/") or "\\" in decoded_path or "\0" in decoded_path:
        raise ValueError(f"{location}: 교재 폴더 안의 상대 경로를 사용해 주세요.")
    path = directory
    for part in PurePosixPath(decoded_path).parts:
        if part == "..":
            if path == root:
                raise ValueError(f"{location}: 경로가 교재 폴더 밖으로 나갑니다. {decoded_path}")
            path = path.parent
        else:
            path /= part
            if path.is_symlink():
                raise ValueError(f"{location}: 심볼릭 링크를 사용할 수 없습니다. {decoded_path}")
    return path


def _section_link(target_id: str) -> str:
    return f"#book/{quote(target_id, safe='')}"


def _copy_image(root: Path, path: Path, assets: dict, asset_sources: dict, location: str) -> str:
    relative = path.relative_to(root)
    if relative.parts and relative.parts[0] == "content":
        relative = Path("assets") / relative
    if len(relative.parts) < 2 or relative.parts[0] != "assets" or not path.is_file():
        raise ValueError(f"{location}: 이미지를 찾을 수 없습니다. {path.relative_to(root)}")
    if path.suffix.lower() not in IMAGE_SUFFIXES:
        raise ValueError(f"{location}: 지원하지 않는 이미지 형식입니다. {path.relative_to(root)}")
    key = relative.as_posix()
    if key in asset_sources and asset_sources[key] != path:
        raise ValueError(f"{location}: 이미지 출력 경로가 중복됩니다. {key}")
    if key not in assets:
        try:
            assets[key] = path.read_bytes()
        except OSError as error:
            raise ValueError(f"{location}: 이미지를 읽을 수 없습니다. {key}") from error
        asset_sources[key] = path
    return quote(key, safe="/")


def _rewrite_links(root: Path, sections: list[SectionSource]) -> dict[str, bytes]:
    by_path = {section.path: section.data["id"] for section in sections}
    ids = set(by_path.values())
    assets = {}
    asset_sources = {}
    for section in sections:
        location = section.path.relative_to(root).as_posix()
        for token in _walk_tokens(section.tokens):
            if token.type not in ("image", "link_open"):
                continue
            attribute = "src" if token.type == "image" else "href"
            target = token.attrGet(attribute)
            if not isinstance(target, str):
                continue
            try:
                url = urlsplit(target)
                decoded_path = unquote(url.path, errors="strict")
                fragment = unquote(url.fragment, errors="strict")
            except ValueError as error:
                raise ValueError(f"{location}: URL 형식을 확인해 주세요. {target}") from error
            if url.scheme or url.netloc:
                continue
            if token.type == "link_open" and not decoded_path and fragment.startswith("book/"):
                section_id = _normalized_id(fragment[5:])
                if section_id not in ids:
                    raise ValueError(f"{location}: 책 링크의 대상 ID가 없습니다. {target}")
                token.attrSet(attribute, _section_link(section_id))
            elif token.type == "image" or Path(decoded_path).suffix.lower() in IMAGE_SUFFIXES:
                path = _local_path(root, section.path.parent, decoded_path, location)
                public_path = _copy_image(root, path, assets, asset_sources, location)
                token.attrSet(attribute, urlunsplit(("", "", public_path, url.query, url.fragment)))
            elif decoded_path:
                path = _local_path(root, section.path.parent, decoded_path, location)
                if path.suffix.lower() == ".md":
                    if path not in by_path:
                        raise ValueError(f"{location}: 링크에 해당하는 Markdown 원고가 없습니다. {target}")
                    token.attrSet(attribute, _section_link(by_path[path]))
                else:
                    raise ValueError(f"{location}: 로컬 링크는 Markdown 절이나 이미지로 연결하세요. {target}")
    return assets


def _validate_relations(sections: list[SectionSource], root: Path):
    by_id = {source.data["id"]: source.path.relative_to(root) for source in sections}
    graph = {}
    for section in sections:
        data = section.data
        graph[data["id"]] = data["prerequisites"]
        for field in ("related", "prerequisites", "applications"):
            for target in data[field]:
                if target not in by_id:
                    raise ValueError(f"{by_id[data['id']]}: {field}에 등록한 절 ID '{target}'가 없습니다.")
    try:
        TopologicalSorter(graph).prepare()
    except CycleError as error:
        cycle = error.args[1]
        raise ValueError(f"{by_id[cycle[0]]}: 선수 지식이 순환합니다. {' → '.join(cycle)}") from error


def load_config(root: Path) -> dict:
    """atlas.yaml을 읽고 검사한다. 빌드, 출력 경로 보호, 미리보기 감시가 같은 설정을 쓴다."""
    config_path = _local_path(root, root, "atlas.yaml", "atlas.yaml")
    config = _load_yaml(_read_text(config_path, "atlas.yaml"), "atlas.schema.json", "atlas.yaml")
    for name in config.get("sources", []):
        if name.startswith(".") or "/" in name or "\\" in name:
            raise ValueError(f"atlas.yaml의 sources: 교재 바로 아래의 폴더 이름을 입력해 주세요. {name}")
    return config


def front_matter_entries(config: dict) -> list[dict[str, str]]:
    """기존 intro 설정과 새 목록을 같은 순서로 읽는다."""
    if "intro" in config:
        return [{"id": "intro", "file": config["intro"]}]
    return config.get("front_matter", [])


def _source_reader(root: Path, sources: list[str]):
    """code 블록이 atlas.yaml의 sources에 등록한 폴더의 파일만 읽게 한다."""

    def read_source(name: str) -> str:
        path = _local_path(root, root, name, "file")
        folders = path.relative_to(root).parts[:1]
        if not folders or folders[0] not in sources:
            raise ValueError(f"file: atlas.yaml의 sources에 등록한 폴더의 파일만 가져올 수 있습니다. {name}")
        if not path.is_file():
            raise ValueError(f"file: 파일을 찾을 수 없습니다. {name}")
        try:
            return path.read_text(encoding="utf-8")
        except UnicodeError as error:
            raise ValueError(f"file: UTF-8 텍스트 파일만 가져올 수 있습니다. {name}") from error
        except OSError as error:
            raise ValueError(f"file: 파일을 읽을 수 없습니다. {name}") from error

    return read_source


def compile_book(root: Path) -> tuple[dict, dict[str, bytes]]:
    """atlas.yaml과 content/를 읽고 교재 데이터와 참조한 이미지 바이트를 돌려준다."""
    root = root.resolve()
    config = load_config(root)
    read_source = _source_reader(root, config.get("sources", []))
    book_id = _identifier(config["id"], "atlas.yaml")
    preset = config.get("preset", "textbook")
    features = {name: name in PRESETS[preset] for name in FEATURES}
    features.update(config.get("features", {}))

    content = _local_path(root, root, "content", "content/")
    if not content.is_dir():
        raise ValueError("content/: Markdown 원고를 담을 폴더를 만들어 주세요.")
    paths = sorted((_section_order(path, content), path) for path in _section_paths(content))
    if not paths:
        raise ValueError("content/: '01-이름.md' 형식의 Markdown 원고를 한 개 이상 추가해 주세요.")

    markdown = MarkdownIt("commonmark", {"html": False}).enable("table")
    install_blocks(markdown, features)
    sources = []
    seen_ids = {}
    previous_part = previous_chapter = None
    part_number = chapter_number = section_number = 0

    for (part, chapter, (_, filename), _), path in paths:
        location = path.relative_to(root).as_posix()
        if path.is_symlink():
            raise ValueError(f"{location}: 심볼릭 링크를 사용할 수 없습니다.")
        frontmatter, body = _read_section(path, location)
        section_id = _identifier(frontmatter.get("id", _fallback_id(filename)), location)
        if section_id in seen_ids:
            raise ValueError(f"{location}: id '{section_id}'가 {seen_ids[section_id]}와 중복됩니다.")
        seen_ids[section_id] = location

        if part != previous_part:
            part_number += 1
        if (part, chapter) != previous_chapter:
            chapter_number += 1
            section_number = 0
        previous_part, previous_chapter = part, (part, chapter)
        section_number += 1

        env = {"source": location, "read_source": read_source}
        try:
            tokens = markdown.parse(body, env)
        except ValueError as error:
            raise ValueError(f"{location} 본문 {error}") from error
        source = SectionSource(path, {
            "id": section_id,
            "title": frontmatter.get("title") or _extract_heading(tokens) or _display_name(filename),
            "subtitle": frontmatter.get("subtitle", ""),
            "part": _display_name(part[1]) if part[1] else config["title"],
            "chapter": _display_name(chapter[1]) if chapter[1] else "본문",
            "partNumber": part_number,
            "chapterNumber": chapter_number,
            "label": f"{chapter_number}.{section_number}",
            "related": [_normalized_id(target) for target in frontmatter.get("related", [])],
            "prerequisites": [_normalized_id(target) for target in frontmatter.get("prerequisites", [])],
            "applications": [_normalized_id(target) for target in frontmatter.get("applications", [])],
            "summary": frontmatter.get("summary", ""),
        }, tokens, env)
        sources.append(source)

    _validate_relations(sources, root)
    # 번호와 선수 지식은 본문에만 부여하고, 링크와 이미지는 모든 원고에서 검사한다.
    openings = []
    seen_files = set()
    for entry in front_matter_entries(config):
        name = entry["file"]
        key = _identifier(entry["id"], f"atlas.yaml의 {name}")
        if key in seen_ids:
            raise ValueError(f"{name}: id '{key}'가 {seen_ids[key]}와 중복됩니다.")
        seen_ids[key] = name
        path = _local_path(root, root, name, "front_matter")
        if path in seen_files:
            raise ValueError(f"atlas.yaml: 도입부 파일이 중복됩니다. {name}")
        seen_files.add(path)
        body = re.sub(r"^<!--[^\n]*-->\s*", "", _read_text(path, name))
        if not body.strip():
            raise ValueError(f"{name}: 서문이 비어 있습니다.")
        env = {"source": name, "read_source": read_source}
        try:
            tokens = markdown.parse(body, env)
        except ValueError as error:
            raise ValueError(f"{name} 서문 {error}") from error
        title = _extract_heading(tokens) or ("들어가며" if key == "intro" else _display_name(path.stem))
        openings.append(SectionSource(path, {"id": key, "title": title}, tokens, env))
    documents = [*openings, *sources]
    assets = _rewrite_links(root, documents)
    for section in documents:
        section.data["html"] = markdown.renderer.render(section.tokens, markdown.options, section.env)
    book = {
        "id": book_id,
        "title": config["title"],
        "subtitle": config.get("subtitle", ""),
        "description": config.get("description", ""),
        "language": config.get("language", "ko"),
        "preset": preset,
        "features": features,
        "sections": [section.data for section in sources],
    }
    if "intro" in config:
        book["intro"] = openings[0].data
    elif openings:
        book["frontMatter"] = [opening.data for opening in openings]
    return book, assets
