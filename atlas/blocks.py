"""JunyoungJung · 2026-12-16 — Atlas 집필용 Markdown 블록."""

import math
import re
import textwrap
from html import escape
from pathlib import PurePosixPath
from urllib.parse import urlsplit

import yaml
from markdown_it import MarkdownIt
from markdown_it.rules_block import StateBlock


class _BlockLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        mapping = super().construct_mapping(node, deep=deep)
        if len(mapping) != len(node.value):
            raise ValueError("YAML 필드가 중복됩니다.")
        return mapping


def _fields(body, required, optional=()):
    try:
        if any(isinstance(token, (yaml.AnchorToken, yaml.AliasToken)) for token in yaml.scan(body)):
            raise ValueError("YAML 앵커와 별칭은 사용할 수 없습니다.")
        fields = yaml.load(body, Loader=_BlockLoader)
    except (yaml.YAMLError, RecursionError) as error:
        raise ValueError("YAML 형식이 올바르지 않습니다.") from error

    if not isinstance(fields, dict):
        raise ValueError("본문에 YAML 필드가 필요합니다.")
    if missing := set(required) - fields.keys():
        raise ValueError(f"필수 필드가 빠졌습니다 ({', '.join(sorted(missing))}).")
    if any(key not in (*required, *optional) for key in fields):
        raise ValueError("지원하지 않는 필드가 있습니다.")
    return fields


def _text(value, field, *, allow_number=False):
    if isinstance(value, str) and value.strip():
        return value.strip()
    if allow_number and (type(value) is int or type(value) is float and math.isfinite(value)):
        return str(value)
    raise ValueError(f"{field}에 비어 있지 않은 텍스트가 필요합니다.")


def _items(value, field):
    if not isinstance(value, list) or not value:
        raise ValueError(f"{field}에 하나 이상의 목록 항목이 필요합니다.")
    return value


def _rows(value, field, size):
    for row in _items(value, field):
        if not isinstance(row, list) or len(row) != size:
            raise ValueError(f"{field}의 각 항목에는 값 {size}개가 필요합니다.")
        yield row


def _pairs(value):
    for label, result in _rows(value, "items", 2):
        yield escape(_text(label, "items의 이름", allow_number=True)), result


def _figure(kind, title, body, caption=None):
    foot = f"<figcaption>{escape(caption)}</figcaption>" if caption is not None else ""
    return (
        f'<figure class="visual atlas-figure atlas-{kind}">'
        f"<h3>{escape(_text(title, 'title'))}</h3>"
        f'<div class="drawing">{body}</div>{foot}</figure>'
    )


def _definition(term, body):
    term = escape(_text(term, "정의 제목"))
    body = escape(_text(body, "정의 본문"))
    return f'<p class="book-definition atlas-definition"><b>{term}</b>　{body}</p>'


def _comparison(fields):
    subject = escape(_text(fields["subject"], "subject", allow_number=True))
    pairs = []
    for label, result in _pairs(fields["items"]):
        result = escape(_text(result, "items의 결과", allow_number=True))
        pairs.append(f"<div><dt><b>{label}</b></dt><dd><strong>{result}</strong></dd></div>")
    body = f'<p class="atlas-comparison-subject">{subject}</p><dl class="token-table">{"".join(pairs)}</dl>'
    caption = _text(fields["caption"], "caption") if "caption" in fields else None
    return _figure("comparison", fields["title"], body, caption)


def _quiz(fields):
    question = escape(_text(fields["question"], "question"))
    answer = escape(_text(fields["answer"], "answer"))
    return f'<details class="atlas-quiz"><summary>{question}</summary><p>{answer}</p></details>'


def _ordered(fields, kind, css_class):
    items = [escape(_text(item, "items 항목")) for item in _items(fields["items"], "items")]
    nodes = "".join(f"<li><span>{item}</span></li>" for item in items)
    layout = f' style="--flow-count:{len(items)}"' if kind == "flow" else ""
    return _figure(kind, fields["title"], f'<ol class="{css_class}"{layout}>{nodes}</ol>')


def _sequence(fields):
    actors = [_text(actor, "actors 항목") for actor in _items(fields["actors"], "actors")]
    names = set(actors)
    if len(names) != len(actors):
        raise ValueError("actors의 이름은 서로 달라야 합니다.")

    participants = "".join(f"<li>{escape(actor)}</li>" for actor in actors)
    messages = []
    for sender, receiver, message in _rows(fields["messages"], "messages", 3):
        sender = _text(sender, "보내는 참여자")
        receiver = _text(receiver, "받는 참여자")
        if sender not in names or receiver not in names:
            raise ValueError("messages의 보내는 사람과 받는 사람은 actors에 있어야 합니다.")
        message = escape(_text(message, "메시지"))
        messages.append(
            f'<li><div class="atlas-message-route"><b>{escape(sender)}</b>'
            f' <span aria-hidden="true">→</span><span class="atlas-visually-hidden">에서</span>'
            f' <b>{escape(receiver)}</b><span class="atlas-visually-hidden">에게</span></div>'
            f'<p>{message}</p></li>'
        )
    body = (
        f'<ul class="atlas-actors" aria-label="참여자">{participants}</ul>'
        f'<ol class="atlas-messages">{"".join(messages)}</ol>'
    )
    return _figure("sequence", fields["title"], body)


def _branch(fields):
    branches = []
    for label, result in _pairs(fields["items"]):
        result = escape(_text(result, "items의 결과", allow_number=True))
        branches.append(f"<div><dt>{label}</dt><dd>{result}</dd></div>")
    return _figure("branch", fields["title"], f'<dl class="branches">{"".join(branches)}</dl>')


def _chart_number(value):
    if type(value) in (int, float):
        try:
            if math.isfinite(value):
                return float(value)
        except OverflowError:
            pass
    raise ValueError("chart의 항목 값에는 유한한 숫자가 필요합니다.")


def _chart(fields):
    values = [(label, value, _chart_number(value)) for label, value in _pairs(fields["items"])]
    scale = max(abs(number) for _, _, number in values) or 1
    low = min(0, min(number / scale for _, _, number in values))
    high = max(0, max(number / scale for _, _, number in values))
    extent = high - low or 1
    zero = -low / extent * 100

    bars = []
    for label, value, number in values:
        position = (number / scale - low) / extent * 100
        start = min(zero, position)
        width = abs(position - zero)
        bars.append(
            f'<div><dt>{label}</dt><dd><span aria-hidden="true">'
            f'<i style="--bar-start:{start:.5f}%;--bar-width:{width:.5f}%"></i></span>'
            f'<em>{escape(str(value))}</em></dd></div>'
        )
    return _figure("chart", fields["title"], f'<dl class="plots">{"".join(bars)}</dl>')


def _reference(fields):
    title = escape(_text(fields["title"], "title"))
    url = _text(fields["url"], "url")
    try:
        location = urlsplit(url)
        is_web = (
            location.scheme in ("http", "https")
            and location.hostname
            and location.username is None
        )
        if is_web and not any(
            char.isspace() or char == "\\" or ord(char) < 32 or ord(char) == 127
            for char in url
        ):
            return f'<p class="atlas-reference"><a href="{escape(url)}">{title}</a></p>'
    except ValueError:
        pass
    raise ValueError("url에는 HTTP(S) 주소만 사용할 수 있습니다.")


def _cycle(fields):
    """위에서 아래로 단계를 읽고 마지막 단계에서 첫 단계로 돌아오는 반복문."""
    nodes = list(_pairs(fields["items"]))
    if len(nodes) < 2:
        raise ValueError("반복에는 단계가 두 개 이상 필요합니다.")
    rows = []
    for label, body in nodes:
        rows.append(f'<li><b>{label}</b><span>{escape(_text(body, "단계 설명"))}</span></li>')
    repeat = escape(_text(fields["repeat"], "repeat"))
    stop = escape(_text(fields["stop"], "stop"))
    return _figure("cycle", fields["title"], (
        f'<ol>{"".join(rows)}</ol><div class="atlas-cycle-results">'
        f'<span><b>↩ 반복</b> {repeat}</span><span><b>종료</b> {stop}</span></div>'
    ), _text(fields["caption"], "caption") if "caption" in fields else None)


def _experiment(fields):
    choices = []
    feedback = []
    for index, (label, result) in enumerate(_pairs(fields["items"])):
        result = escape(_text(result, "items의 결과"))
        pressed = "true" if index == 0 else "false"
        hidden = "" if index == 0 else " hidden"
        choices.append(
            f'<button type="button" aria-pressed="{pressed}" data-atlas-choice="{index}">'
            f"{label}</button>"
        )
        feedback.append(f'<p data-atlas-feedback="{index}"{hidden}>{result}</p>')
    body = (
        f'<div class="fig-options atlas-experiment-options">{"".join(choices)}</div>'
        f'<div class="atlas-experiment-feedback" aria-live="polite" aria-atomic="true">'
        f'{"".join(feedback)}</div>'
    )
    return _figure("experiment", fields["title"], body)


# 읽기 화면이 구문을 강조하는 언어만 확장자로 연결한다. 나머지는 일반 글자로 보여 준다.
_CODE_LANGUAGES = {
    ".py": "python", ".js": "javascript", ".mjs": "javascript", ".sh": "bash", ".json": "json",
    ".kt": "kotlin", ".kts": "kotlin", ".swift": "swift", ".java": "java", ".xml": "xml", ".sql": "sql",
}


def _excerpt(lines, start, end):
    """start가 있는 줄부터 end가 있는 줄까지를 (첫 줄 위치, 끝 줄 다음 위치)로 돌려준다."""
    first, stop = 0, len(lines)
    if start is not None:
        matches = [index for index, line in enumerate(lines) if start in line]
        if len(matches) != 1:
            problem = "여러 줄에 있습니다" if matches else "찾을 수 없습니다"
            raise ValueError(f"start에 적은 문자열이 {problem}. 한 줄에만 있는 문자열을 적어 주세요.")
        first = matches[0]
    if end is not None:
        # start 줄에도 같은 문자열이 있을 수 있으므로 그다음 줄부터 찾는다.
        search_from = first + 1 if start is not None else 0
        matches = [index for index in range(search_from, len(lines)) if end in lines[index]]
        if not matches:
            raise ValueError("end에 적은 문자열을 start 줄 뒤에서 찾을 수 없습니다.")
        stop = matches[0] + 1
    return first, stop


def _code(fields, read_source):
    """실습 파일에서 코드를 가져온다. 줄 번호 대신 문자열로 범위를 정해 코드가 바뀌어도 위치가 유지된다."""
    if read_source is None:
        raise ValueError("atlas.yaml이 있는 교재의 원고에서만 사용할 수 있습니다.")
    name = _text(fields["file"], "file")
    start = _text(fields["start"], "start") if "start" in fields else None
    end = _text(fields["end"], "end") if "end" in fields else None

    lines = read_source(name).splitlines()
    first, stop = _excerpt(lines, start, end)
    excerpt = textwrap.dedent("\n".join(lines[first:stop]))
    # 표시할 때 생략한 앞쪽 빈 줄도 원본의 행 번호에는 포함한다.
    first_line = first + 1 + len(excerpt) - len(excerpt.lstrip("\n"))
    code = excerpt.strip("\n")
    if not code.strip():
        raise ValueError("가져올 코드가 비어 있습니다.")

    whole_file = (first, stop) == (0, len(lines))
    caption = name if whole_file else f"{name} · {first + 1}–{stop}행"
    language = _CODE_LANGUAGES.get(PurePosixPath(name).suffix.lower())
    language_class = f' class="language-{language}"' if language else ""
    # Markdown 코드 펜스와 같은 구조로 만들어 읽기 화면이 같은 방식으로 강조한다.
    return (
        f'<figure class="atlas-code" data-file="{escape(name)}" data-start="{first_line}">'
        f'<figcaption>{escape(caption)}</figcaption>'
        f"<pre><code{language_class}>{escape(code)}\n</code></pre></figure>"
    )


_BLOCKS = {
    "cycle": (_cycle, ("title", "items", "repeat", "stop"), ("caption",)),
    "comparison": (_comparison, ("title", "subject", "items"), ("caption",)),
    "quiz": (_quiz, ("question", "answer"), ()),
    "flow": (lambda fields: _ordered(fields, "flow", "block-flow"), ("title", "items"), ()),
    "steps": (lambda fields: _ordered(fields, "steps", "ladder"), ("title", "items"), ()),
    "sequence": (_sequence, ("title", "actors", "messages"), ()),
    "branch": (_branch, ("title", "items"), ()),
    "chart": (_chart, ("title", "items"), ()),
    "reference": (_reference, ("title", "url"), ()),
    "experiment": (_experiment, ("title", "items"), ()),
}
_FEATURES = {"quiz": "quiz", "experiment": "playground"}
_HEADER = re.compile(r":::[ \t]*([\w-]+)(?:[ \t]+(.*))?")


def _render_block(kind, argument, body, env):
    if kind in ("summary", "warning"):
        label = argument or ("요약" if kind == "summary" else "주의")
        return (f'<aside class="atlas-note atlas-{kind}"><b>{escape(label)}</b>'
                f'<p>{escape(_text(body, "본문"))}</p></aside>')
    if kind == "definition":
        return _definition(argument, body)
    if kind not in _BLOCKS and kind != "code":
        raise ValueError("지원하지 않는 블록 유형입니다.")
    if argument:
        raise ValueError("블록의 여는 줄에는 유형만 적어 주세요.")
    if kind == "code":
        # 파일을 읽는 함수는 교재 폴더를 아는 컴파일러가 env에 넣어 준다.
        return _code(_fields(body, ("file",), ("start", "end")), env.get("read_source"))
    render, required, optional = _BLOCKS[kind]
    return render(_fields(body, required, optional))


def install_blocks(md: MarkdownIt, features: dict) -> None:
    """Markdown 파서에 ::: 블록을 추가한다. 빠진 기능 설정은 활성화로 본다."""

    def parse(state: StateBlock, start: int, end: int, silent: bool) -> bool:
        if state.is_code_block(start):
            return False
        first = state.bMarks[start] + state.tShift[start]
        header = state.src[first:state.eMarks[start]].rstrip()
        if not header.startswith(":::"):
            return False
        if silent:
            return True

        match = _HEADER.fullmatch(header)
        if not match:
            raise ValueError(f"{start + 1}행: 블록의 여는 줄에 유형이 필요합니다.")
        kind, argument = match.groups()
        indentation = state.sCount[start]
        closing = None
        for line in range(start + 1, end):
            if not state.isEmpty(line) and state.sCount[line] < state.blkIndent:
                break
            marker = state.getLines(line, line + 1, indentation, False).rstrip()
            if marker == ":::":
                closing = line
                break
            if marker.startswith(":::"):
                break

        if closing is None:
            raise ValueError(f"{start + 1}행 ::: {kind} 블록: 닫는 ::: 줄이 필요합니다.")

        body = state.getLines(start + 1, closing, indentation, False)
        try:
            content = _render_block(kind, argument, body, state.env)
        except ValueError as error:
            raise ValueError(f"{start + 1}행 ::: {kind} 블록: {error}") from error

        state.line = closing + 1
        if kind not in _FEATURES or features.get(_FEATURES[kind], True):
            token = state.push("atlas_block", "", 0)
            token.map = [start, state.line]
            token.content = content
        return True

    def render(self, tokens, index, options, env):
        return tokens[index].content + "\n"

    md.block.ruler.after(
        "fence", "atlas_block", parse, {"alt": ["paragraph", "reference", "blockquote", "list"]}
    )
    md.add_render_rule("atlas_block", render)
