<!-- JunyoungJung · 2026-12-16 -->

# Atlas로 첫 교재 만들기

이 저장소의 화면과 읽기 기능을 사용해 다른 주제의 교재를 만듭니다. 새 교재에는 `atlas.yaml`과 `content/`만 있으면 됩니다. 이미지가 있으면 `assets/`를 추가하세요.

## 1. 설치하고 예제 보기

Python 3.11 이상과 [uv](https://docs.astral.sh/uv/)가 있는 환경에서 저장소 루트를 엽니다. 아래 명령은 Atlas 전용 가상 환경에 CLI를 설치합니다.

```bash
uv tool install .
atlas dev examples/photography
```

터미널이 출력한 주소를 엽니다. 첫 절에서 셔터 속도를 선택하면 물방울이 이동한 거리가 바뀝니다. **탐색**에서 지식맵을 열고 **응용**을 선택해 촬영 과제로 이동하세요. 서버를 종료할 때는 Ctrl+C를 누릅니다.

이미 다른 도구가 `atlas` 명령을 사용한다면 별도 가상 환경에서 `python -m pip install .`로 설치하고 `python -m atlas`를 사용하세요. 배포받은 wheel도 같은 방식으로 설치할 수 있습니다.

## 2. 새 폴더에 교재 만들기

```bash
atlas init ../MyAtlas --title "사진의 원리" --id photo-intro
cd ../MyAtlas
atlas dev --port 8010
```

`atlas init`은 예제 원고 한 개와 설정을 만듭니다. 원고를 저장하면 브라우저가 새로고침됩니다. 오류를 수정해 저장하면 서버를 다시 시작할 필요 없이 화면이 복구됩니다.

## 3. 첫 절 교체하기

`content/01-길찾기/01-위치와-방향/01-지도-읽기.md`를 `content/01-빛과-시간/01-노출/01-셔터.md`로 옮기고 내용을 바꿉니다. 처음 작성할 때만 예제 ID를 교체하세요.

```markdown
---
id: shutter
title: 셔터 속도
subtitle: Shutter speed
---

분수의 물방울을 선명하게 찍으려면 셔터를 얼마나 빨리 닫아야 할까?

:::definition 셔터 속도
사진 한 장을 찍을 때 센서가 빛을 받는 시간이다.
:::

:::quiz
question: 1/125초에서 1/250초로 바꾸면 노출 시간은 어떻게 될까?
answer: 절반으로 줄어든다.
:::
```

같은 폴더에 `02-조리개.md`를 추가하세요. 목차에 1.2절이 생깁니다. 본문은 일반 Markdown으로만 써도 됩니다. [원고 규격](format.md)에서 이미지, 관련 개념, 실험을 추가하는 방법을 확인하세요.

## 4. 검증하고 배포본 만들기

새 교재 폴더에서 실행합니다.

```bash
atlas check
atlas build
```

기본 결과는 `site/`에 저장됩니다. 별도 경로에 만들 때는 `atlas build -o "$OUTPUT_DIR"`를 사용하세요. 호스트의 빌드 저장소 지침이 있으면 전용 출력 경로를 따르세요. 반복 빌드에서는 출력 폴더의 `.atlas-output.json`으로 이전 생성 파일을 식별합니다. 직접 수정한 생성 파일과 충돌하면 빌드를 멈춥니다.

배포용 빈 폴더를 지정하고 그 폴더의 결과만 정적 호스팅에 올리세요. 배포본을 로컬에서 볼 때는 `python3 -m http.server 8011 --bind 127.0.0.1 --directory site`로 열어 확인합니다. 브라우저가 모듈을 HTTP로 불러옵니다.

## 작성 도구와 예제

Codex와 Claude에서는 [atlas-author](../../skills/atlas-author/SKILL.md)로 원고를 작성할 수 있습니다. 예를 들어 “atlas-author로 네트워크 입문서를 만들어 줘. 첫 절에서는 도서 검색을 예로 요청과 응답을 그림으로 설명해 줘.”라고 요청하세요.

[사진 교재 원본](../../examples/photography)과 [API 설계 노트 원본](../../examples/handbook)은 같은 디자인을 쓰면서 서로 다른 기능 구성을 사용합니다.
