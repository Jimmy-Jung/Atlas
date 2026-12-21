<!-- JunyoungJung · 2026-12-16 -->

# Atlas 원고 규격

## 교재 설정

[atlas.yaml 스키마](../../atlas/atlas.schema.json)에서 필수 값은 `id`와 `title`입니다.

```yaml
id: photography
title: Photography Atlas
description: 같은 분수를 다르게 찍으며 노출을 익힙니다.
language: ko
theme: default
preset: textbook
sources: [practice]
features:
  playground: true
  notes: false
```

## 도입부

서문 한 편이면 기존의 `intro: intro.md`를 사용합니다. 여러 글을 본문 앞에 실으려면 아래처럼 `front_matter`에 읽을 순서대로 등록합니다. 두 설정을 함께 쓰면 오류가 납니다.

```yaml
front_matter:
  - id: intro
    file: intro.md
  - id: path
    file: learning-path.md
```

- 각 파일은 교재 루트에 둡니다. 첫 H1을 제목으로 쓰고, 생략하면 `intro`는 ‘들어가며’, 나머지는 파일 이름을 사용합니다. `subtitle`은 교재명과 함께 표시됩니다.
- 도입부의 ID는 본문과 겹치지 않게 정합니다. 같은 파일을 두 번 등록할 수 없습니다. 도입부가 없으면 설정을 생략해도 됩니다.
- 목차와 검색에서 각 글을 열 수 있습니다. `#book/intro`와 `#book/path`처럼 ID로 연결하거나 원고에서 `[학습 경로](learning-path.md)`처럼 상대 경로를 씁니다.
- 아래로 스크롤하면 마지막 도입부에서 첫 절로 이어집니다. 읽던 위치는 기억하되 절 번호, 읽음 통계, 선수 지식에는 포함하지 않습니다.

전용 리더 확장에서는 `book`과 같은 메뉴에 도입부 ID를 탭으로 등록하고 `frontMatterTabs: ['path']`를 설정할 수 있습니다. 그러면 `#path`와 `#book/path` 모두 같은 글로 이동합니다. 기본 교재에는 이 설정이 필요 없습니다.


`language`는 HTML의 문서 언어입니다. 메뉴는 한국어로 표시합니다. 테마는 현재 TutorAtlas의 `default` 한 가지입니다. 프리셋의 기본 기능은 다음과 같습니다. `features`에 넣은 값이 우선합니다.

| 프리셋 | 기본으로 켜지는 기능 |
|---|---|
| `textbook` | 아래 모든 기능 |
| `handbook` | search, knowledgeMap, bookmark, notes, glossary |
| `reference` | search, bookmark, glossary |
| `tutorial` | search, bookmark, progress, notes, playground, quiz, resume |

`search`는 검색, `knowledgeMap`은 지식맵, `glossary`는 개념 사전입니다. `bookmark`, `progress`, `notes`, `resume`은 북마크, 읽음 표시, 메모, 이어 읽기입니다. 같은 브라우저와 출처에서 교재 ID로 기록을 구분합니다. 다른 책을 복제할 때는 교재 ID를 변경하세요. 서로 다른 기기나 서버로 기록을 동기화하지 않습니다.

`sources`에는 본문에 가져올 코드가 있는 폴더를 적습니다. 교재 바로 아래의 폴더 이름만 쓸 수 있습니다. 등록한 폴더는 `atlas dev`가 변경을 감시하고 빌드 결과를 그 안에 쓰지 못하게 보호합니다.

`playground`는 선택형 실험, `quiz`는 이해 확인 블록의 표시 여부입니다. 해당 블록이 없으면 메뉴도 숨깁니다. 기능을 꺼도 블록의 원고 형식은 검사합니다. 새 교재의 실험은 원고에 정의한 선택지에 따라 설명을 바꿉니다. 임의 코드 실행이나 외부 모델 호출은 제공하지 않습니다.

## 목차와 절

한 파일이 한 절입니다. `content/01-절.md`, `content/01-장/01-절.md`, `content/01-부/01-장/01-절.md`를 지원합니다. 숫자 순서로 정렬하고 장 번호는 책 전체에 걸쳐 매깁니다. 파일과 폴더 이름은 `숫자-이름`으로 작성합니다.

[절 머리말](../../atlas/section.schema.json)은 생략할 수 있습니다. 제목은 머리말, 본문의 첫 H1, 파일명 순으로 정합니다. 절 ID를 생략하면 파일명에서 순서 번호와 확장자를 뺀 이름을 사용합니다. 공백은 하이픈으로 바뀝니다. 교재와 절 ID에는 한글을 비롯한 문자, 숫자, 밑줄, 하이픈을 씁니다.

```yaml
---
id: shutter-speed
title: 셔터 속도
subtitle: Shutter speed
summary: 물방울을 찍을 때 노출 시간에 따라 궤적 길이가 달라진다.
related: [aperture]
applications: [fountain]
---
```

`prerequisites`는 선수 지식, `related`는 관련 개념, `applications`는 응용할 절의 ID 목록입니다. 연결 대상은 같은 교재에 있어야 합니다. 선수 지식이 순환하면 검사가 실패합니다. 개념 사전은 `summary`가 없으면 본문 일부를 사용합니다.

- 배포한 절은 `id`를 고정하세요. 번호가 바뀌어도 `#book/shutter-speed`와 학습 기록이 유지됩니다.
- 다른 절은 `[조리개](#book/aperture)` 또는 원고 기준 상대 경로 `[조리개](02-조리개.md)`로 연결합니다. 링크는 절 단위로 이동합니다.
- 로컬 이미지는 원고 기준 상대 경로로 지정합니다. `content/부/장/절.md`에서 교재 루트의 이미지는 `![분수](../../../assets/fountain.jpg)`입니다. `assets/` 또는 `content/`에서 참조한 이미지 파일만 복사합니다. 외부 URL은 접근 가능 여부를 검사하지 않습니다.
- HTML은 텍스트로 표시합니다. 코드 펜스에 python, javascript, bash, json을 지정하면 구문을 강조합니다.

## 설명과 실험 블록

모든 블록은 선택 사항입니다. 일반 문단으로 끝내거나, 결과부터 제시하거나, 같은 절에 실험을 여러 번 배치할 수 있습니다. 소제목과 순서, 블록 개수는 자유입니다. 실험 선택은 절 안의 실험 순서로 구분해 브라우저에 저장하므로 실험 순서를 바꾸면 기존 기록의 의미가 달라질 수 있습니다.

블록은 `:::이름`으로 시작하고 별도 줄의 `:::`로 끝냅니다. `definition`은 첫 줄에 용어를 쓰고 본문에 설명을 적습니다. `summary`와 `warning`은 첫 줄에 선택 제목을, 본문에 일반 텍스트를 적습니다. 그 외 블록은 YAML을 사용합니다.

```markdown
:::comparison
title: 같은 분수를 두 가지 속도로 찍으면?
subject: 물방울
items:
  - [1/1000초, 또렷한 점]
  - [1/15초, 긴 궤적]
caption: 카메라를 고정하고 같은 거리에서 찍었다.
:::
```

| 블록 | 필요한 값 |
|---|---|
| `definition` | 첫 줄의 용어와 설명 문단 |
| `summary`, `warning` | 본문. 첫 줄의 제목을 생략하면 요약, 주의로 표시 |
| `cycle` | title, items에 [단계, 설명] 두 쌍 이상, repeat에 반복 조건, stop에 종료 조건. caption은 선택 |
| `comparison` | title, subject, items에 [조건, 결과] 목록. caption은 선택 |
| `flow`, `steps` | title, items에 단계별 문자열 목록 |
| `branch` | title, items에 [조건, 설명] 목록 |
| `chart` | title, items에 [이름, 숫자] 목록 |
| `sequence` | title, actors에 참여자 목록, messages에 [보낸 사람, 받는 사람, 내용] 목록 |
| `experiment` | title, items에 [선택지, 선택했을 때의 설명] 목록 |
| `quiz` | question, answer |
| `reference` | title, url에 HTTP 또는 HTTPS 주소 |
| `code` | file에 가져올 파일. start와 end는 선택 |

예를 들어 반복 조건을 설명한 뒤 주의할 점만 덧붙일 수 있습니다.

```markdown
:::cycle
title: 요청 처리
items:
  - [확인, 대기 중인 요청을 꺼낸다.]
  - [처리, 결과를 기록한다.]
repeat: 다음 요청이 남아 있다.
stop: 대기열이 비었다.
:::

:::warning
처리 중 새로 들어온 요청도 대기열에 추가된다.
:::
```

## 코드 블록

기본 리더는 본문과 기초 지식 팝업에서 Markdown 코드 펜스와 실습 파일 인용을 같은 라이트 모드로 표시합니다. 코드 펜스에는 언어 이름이, 파일 인용에는 파일명이 표시됩니다. **복사**를 누르면 행 번호를 제외한 코드만 복사합니다.

구문을 강조하는 언어는 다음과 같습니다. 코드 펜스에는 언어 이름이나 줄임말을 적습니다.

| 언어 | 코드 펜스 | 파일 확장자 |
|---|---|---|
| Python | `python`, `py` | py |
| JavaScript | `javascript`, `js`, `mjs` | js, mjs |
| Bash | `bash`, `sh`, `shell`, `zsh` | sh |
| JSON | `json` | json |
| Kotlin | `kotlin`, `kt`, `kts` | kt, kts |
| Swift | `swift` | swift |
| Java | `java` | java |
| XML | `xml` | xml |
| SQL | `sql` | sql |
| 실행 기록 | `text` | |

Kotlin은 함수 호출, 이름 있는 인자, 타입을 한 줄만 인용해도 구분합니다. SQL은 SQLite의 `PRAGMA`를 키워드로 다룹니다. 실행 로그나 자막을 옮긴 `text` 블록에서는 시각, 구간을 잇는 화살표, 필드명, 숫자와 참·거짓 값만 구분합니다. 교재가 같은 이름의 `highlight-*.min.js`를 따로 전달하면 빌드가 실패하므로, 위 언어의 문법 파일은 교재에 두지 않습니다.

긴 줄은 기본으로 접어 보여 줍니다. **줄바꿈** 아이콘으로 원래 줄 길이를 유지하며 가로로 스크롤할 수 있습니다. 넓은 화면에서는 긴 줄이 있거나 12행 이상인 블록에 **넓게 보기** 아이콘도 표시됩니다.

## 실습 코드 가져오기

`code` 블록은 `sources`에 등록한 폴더의 파일을 본문에 싣습니다. 코드를 원고에 복사하지 않으므로 테스트한 파일과 교재에 보이는 코드가 달라지지 않습니다. `file`은 교재 폴더 기준 경로입니다.

```markdown
:::code
file: practice/loop.py
start: def run(
end: return reply
:::
```

- `start`와 `end`를 생략하면 파일 전체를 가져옵니다.
- `start`에는 시작할 줄에 들어 있는 문자열을 적습니다. 파일에서 한 줄에만 있어야 합니다.
- `end`에는 마지막 줄에 들어 있는 문자열을 적습니다. `start` 다음 줄부터 처음 나오는 줄에서 끝납니다. `end`만 적으면 파일의 첫 줄부터 가져옵니다.
- `:`이나 `#`이 들어간 문자열은 따옴표로 감쌉니다. 예: `start: "if done:"`
- 줄 번호 대신 문자열을 쓰므로 코드 위쪽에 줄이 추가되어도 같은 부분을 가져옵니다. 기준 줄이 사라지거나 여러 줄과 일치하면 검사가 실패합니다.
- 가져온 부분의 공통 들여쓰기는 없애고, 코드 옆에 원본 파일의 행 번호를 표시합니다. 헤더의 파일명에 마우스를 올리면 경로와 인용 범위를 볼 수 있습니다. [코드 블록](#코드-블록)의 표에 있는 확장자면 구문을 강조합니다.

[사진 교재](../../examples/photography/content)와 [API 설계 노트](../../examples/handbook/content)에서 실제 원고를 확인할 수 있습니다.
