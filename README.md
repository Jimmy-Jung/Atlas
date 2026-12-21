<!-- JunyoungJung · 2026-12-16 -->

# Atlas

Markdown 원고를 목차, 검색, 지식맵, 북마크와 이어 읽기를 갖춘 정적 교재 사이트로 만듭니다. 서버나 데이터베이스 없이 정적 호스팅에 올려 읽습니다.

![TutorAtlas 1.1절 읽기 화면. 왼쪽에 부·장·절 목차와 '197절 중 0절 읽음', 위쪽에 검색·글자 크기·북마크·집중 읽기·학습 도구 버튼, 가운데에 토큰 분할 도식과 개념 정의가 있는 본문이 보인다.](docs/images/tutoratlas-reader.png)

Atlas 화면으로 출판한 [TutorAtlas](https://jimmy-jung.github.io/TutorAtlas/) 1.1절입니다. 왼쪽 목차와 읽은 절 수, 위쪽의 읽기 도구, 본문의 개념 정의 서식은 Atlas가 제공합니다. 197절 분량의 교재도 같은 목차와 도구로 읽습니다.

## Markdown만으로 만드는 교재

![Atlas 예제 사진 교재 1.1절 '셔터 속도' 화면. TutorAtlas와 같은 위치에 목차, 읽기 도구, 개념 정의가 있고 위쪽 탭에는 교재 이름만 있다.](docs/images/photography-reader.png)

`atlas.yaml`과 `content/`만 있는 [사진 교재](examples/photography)를 빌드한 화면입니다. 목차, 읽기 도구, 개념 정의의 위치가 TutorAtlas와 같습니다. 두 화면의 차이는 위쪽 탭에 있습니다. TutorAtlas의 **근거 찾기**, **입문 수업**, **실전 프로젝트** 탭과 실습 패널은 TutorAtlas가 직접 만든 화면입니다. `atlas.yaml`로 만든 교재의 위쪽 탭에는 교재 제목만 표시됩니다.

목차에서 부나 장의 제목을 누르면 그 아래 목록을 접거나 펼칩니다. 본문을 스크롤해 다른 장으로 넘어가면 그 장이 펼쳐지고, 지나온 장은 독자가 접을 때까지 그대로 남습니다. 접은 상태는 브라우저에 저장됩니다. 북마크한 절은 제목 끝에 북마크 아이콘이 붙습니다.

진도 기능을 켜면 목차에서 절 제목을 눌러 이동하고, 절 번호 왼쪽의 원을 눌러 읽음으로 표시합니다. 체크를 다시 누르면 표시가 해제됩니다. 스크롤과 목차 이동은 진도를 바꾸지 않습니다. 읽음 표시가 필요 없는 교재는 `features`에서 `progress: false`로 끕니다.

절마다 필요한 내용을 자유롭게 구성합니다. 일반 Markdown만으로도 출판할 수 있고, 정의·그림·실험·퀴즈는 설명에 도움이 되는 위치에 원하는 만큼 넣습니다. `intro: intro.md`를 설정하면 진도에 포함되지 않는 서문이 열립니다. 서문과 학습 경로를 이어 읽으려면 [도입부 목록](docs/atlas/format.md#도입부)을 설정합니다.

읽기 기능은 `atlas.yaml`의 `preset`으로 고르고, `features`에서 하나씩 켜거나 끕니다.

| preset | 켜지는 기능 |
| --- | --- |
| `textbook` (기본) | 검색, 지식맵, 개념 사전, 북마크, 읽음 표시, 메모, 이어 읽기, 실험, 퀴즈 |
| `handbook` | 검색, 지식맵, 개념 사전, 북마크, 메모 |
| `reference` | 검색, 개념 사전, 북마크 |
| `tutorial` | 검색, 북마크, 읽음 표시, 메모, 이어 읽기, 실험, 퀴즈 |

북마크, 읽음 표시, 메모는 읽는 사람의 브라우저에 교재 ID별로 저장됩니다. 다른 기기와 동기화되지 않습니다. [API 설계 노트](examples/handbook)는 `handbook` 구성의 예제입니다.

## 새 교재 만들기

Python 3.11 이상과 [uv](https://docs.astral.sh/uv/)가 필요합니다.

```bash
uv tool install git+https://github.com/Jimmy-Jung/Atlas.git
atlas init MyBook --title "네트워크 입문" --id network-basics
cd MyBook
atlas dev
```

터미널에 표시된 주소를 엽니다. `atlas.yaml`에서 제목과 기능을 정하고 `content/`의 예제 원고를 바꾸세요. 파일명 앞 숫자로 순서를 정하고 절의 `id`는 진도와 링크를 유지할 수 있도록 그대로 둡니다.

```bash
atlas check
atlas build
```

생성된 `site/`를 정적 호스팅에 올립니다. [첫 교재 작성 안내](docs/atlas/README.md)와 [원고·블록 규격](docs/atlas/format.md)에서 그림, 퀴즈, 실험, 실습 코드 가져오기를 추가하는 방법을 확인하세요. Codex와 Claude에서 [atlas-author](skills/atlas-author/SKILL.md)를 사용할 수 있습니다.

## TutorAtlas처럼 화면 확장하기

![TutorAtlas 통합 검색 창에 '토큰'을 입력한 화면. 결과마다 '교재 1.1', '개념 사전', '입문 수업' 같은 종류 표시가 붙어 있다.](docs/images/tutoratlas-search.png)

Atlas 기본 화면의 통합 검색은 절 제목과 본문을 찾습니다. TutorAtlas는 자체 읽기 화면에서 개념 사전과 입문 수업까지 함께 찾습니다. 이처럼 자체 원고와 실습을 유지하면서 Atlas의 화면 골격, 스타일, 목차, 코드 강조를 가져다 쓰려면 출판 함수를 등록합니다.

1. `pyproject.toml`의 `[project.entry-points."atlas.publishers"]`에 출판 함수를 등록합니다.
2. `[tool.atlas]`의 `publisher`에 등록 이름을, `sources`에 추가 원본 폴더 목록을 지정합니다.
3. 출판 함수는 프로젝트 경로를 받아 정적 파일 이름과 바이트의 사전을 반환합니다. 원고 형식에 맞춰 아래 두 방법 중 하나를 선택합니다.

**기본 리더를 확장하는 경우**에는 교재의 메뉴와 실습을 `reader-extension.js`에 정의합니다. 예를 들어 프로젝트 안의 `book/atlas.yaml`과 `book/content/`를 그대로 사용할 수 있습니다.

```python
from atlas import compile_book, reader_files

def build_site(root):
    book, assets = compile_book(root / "book")
    files = {"reader-extension.js": (root / "web/reader-extension.js").read_text(encoding="utf-8")}
    return reader_files(book, extensions=files) | assets
```

`reader-extension.js`에서 `export const extension = {}`으로 시작합니다. `search(section, add)`는 `add(주소, 분류, 제목, 검색할 글)`로 검색 결과를 보탭니다. `decorateArticle(article, section)`은 렌더링한 절을 받습니다. `groups`로 메뉴를 정하고 `pages`에 페이지별 함수를 등록할 수도 있습니다. `reader-extension.css`를 전달하면 기본 스타일 다음에 불러옵니다. 공통 파일 이름을 덮어쓰면 빌드가 실패합니다.

기본 리더는 [코드 블록](docs/atlas/format.md#코드-블록)에 행 번호와 복사 버튼을 자동으로 붙입니다. 확장 모듈의 `codeCaption({file, language, title})`이 문자열을 반환하면 기본 제목 대신 그 문구를 표시합니다. 예를 들어 시작 코드와 완성 코드의 파일명이 같을 때 구분할 수 있습니다.

**전용 원고와 리더를 유지하는 경우**에는 `atlas.assemble_site(title=..., head=..., files=...)`를 사용합니다. `head`는 문서 시작부터 `</head>`까지의 HTML이고 `files`는 교재별 파일 이름과 텍스트의 사전입니다. [reading-ui.js](atlas/shared/reading-ui.js)의 메뉴, 서문, 목차, 학습 도구를 필요한 곳에서 가져올 수 있습니다. 교재별 주소와 저장 형식은 그대로 유지할 수 있습니다.

전용 리더의 목차도 접을 수 있게 하려면 `outline()`에 `isOpen(kind, number)`을 넘기고 `bindFolds(nav, changed, settled)`를 연결합니다. `kind`는 `'part'` 또는 `'chapter'`이고, 접힘 상태는 `changed(kind, number, open)`에서 리더가 저장합니다. `isOpen`을 넘기지 않으면 이전처럼 현재 장의 절만 표시합니다.

전용 리더에서도 같은 코드 블록을 쓰려면 `code-block.css`를 연결하고 원고를 화면에 넣은 뒤 [code-block.js](atlas/shared/code-block.js)의 `prepareCodeBlocks(article)`를 호출합니다. 기존 `codeBlock(source, language)`은 구문만 강조한 HTML을 반환합니다.

같은 폴더에 `atlas.yaml`이 있으면 등록한 출판 함수 대신 기본 Markdown 생성기를 사용합니다.

## 패키지 개발

이 저장소에서 `uv run atlas dev examples/photography`로 예제를 엽니다. `uv run python -I -m unittest discover -s atlas_tests`로 설치된 패키지를 검사합니다.

코드는 [MIT](LICENSE), 예제 원고는 [CC BY 4.0](LICENSE-CONTENT), Highlight.js는 [BSD 3-Clause](atlas/shared/highlight.LICENSE.md)를 따릅니다.
