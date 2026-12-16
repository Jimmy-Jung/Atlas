<!-- JunyoungJung · 2026-12-16 -->

# Atlas

Markdown으로 교재를 작성하면 목차, 검색, 지식맵, 북마크와 이어 읽기를 갖춘 정적 웹사이트를 만듭니다. [사진 교재](examples/photography)와 [API 설계 노트](examples/handbook)는 같은 화면에서 서로 다른 기능 구성을 사용합니다.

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

생성된 `site/`를 정적 호스팅에 올립니다. [첫 교재 작성 안내](docs/atlas/README.md)와 [원고·블록 규격](docs/atlas/format.md)에서 그림, 퀴즈와 실험을 추가하는 방법을 확인하세요. Codex와 Claude에서 [atlas-author](skills/atlas-author/SKILL.md)를 사용할 수 있습니다.

## 패키지 개발

이 저장소에서 `uv run atlas dev examples/photography`로 예제를 엽니다. `uv run python -I -m unittest discover -s atlas_tests`로 설치된 패키지를 검사합니다.

[TutorAtlas](https://github.com/Jimmy-Jung/TutorAtlas)는 자체 원고와 실습을 유지하면서 공통 화면을 사용합니다. 이와 같은 프로젝트는 `pyproject.toml`의 `[project.entry-points."atlas.publishers"]`에 출판 함수를 등록합니다. `[tool.atlas]`의 `publisher`에 등록 이름을, `sources`에 추가 원본 폴더 목록을 지정합니다. 설치한 함수는 프로젝트 경로를 받아 `atlas.assemble_site(title=..., head=..., files=...)`로 정적 파일을 반환합니다. `head`는 문서 시작부터 `</head>`까지의 HTML이고 `files`는 교재별 파일 이름과 텍스트의 사전입니다. `atlas.yaml`이 있으면 기본 Markdown 생성기가 우선합니다.

코드는 [MIT](LICENSE), 예제 원고는 [CC BY 4.0](LICENSE-CONTENT), Highlight.js는 [BSD 3-Clause](atlas/shared/highlight.LICENSE.md)를 따릅니다.
