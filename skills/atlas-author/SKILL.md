---
name: atlas-author
description: TutorAtlas 디자인의 Atlas 교재와 매뉴얼을 새로 만들거나 atlas.yaml과 Markdown 원고를 편집할 때 사용한다. 기존 TutorAtlas 전용 실습 개편과 구분한다.
metadata:
  author: JunyoungJung
  created: "2026-12-16"
---

# Atlas 문서 작성

1. 대상 폴더의 `atlas.yaml`과 대표 원고를 확인한다. 새 문서는 `atlas init <폴더> --title "<제목>" --id <고유-ID>`로 만들고 예제 원고를 요청한 첫 절로 교체한다. 사용자가 쓴 원고를 덮어쓰지 않는다. 기존 TutorAtlas 루트는 전용 형식을 사용하므로 그곳에 설정을 추가하지 않는다.
2. `content/01-부/01-장/01-절.md`처럼 순서를 파일명에 쓴다. 짧은 문서는 `content/01-절.md`로 시작한다. YAML 머리말의 `id`는 목차를 바꿔도 유지한다. `related`, `prerequisites`, `applications`에는 실제 절 ID만 쓴다. 번호 없는 서문 한 편은 `intro`, 여러 편은 [도입부 목록](../../docs/atlas/format.md#도입부)에 등록하고 첫 절까지 스크롤로 이어지는지 확인한다.
3. 원고의 설명 흐름을 존중한다. 질문으로 시작하거나 같은 사례를 이어 가는 방식은 선택 사항이다. 소제목, 그림 위치, 실험·퀴즈 개수, 코드 블록 수를 고정하지 않는다. 그림이나 실습이 이해를 도울 때 [블록 규격](../../docs/atlas/format.md)과 [사진 교재](../../examples/photography)를 참고한다. 원고는 Markdown과 선언형 블록으로 작성한다. HTML과 JavaScript를 직접 넣지 않는다.
4. `atlas check <폴더>`로 링크와 설정을 확인한다. `atlas build <폴더> -o <전용 출력 폴더>`로 정적 사이트를 만든다. 환경의 빌드 경로 지침을 따른다. 설치한 명령이 없으면 패키지 의존성이 있는 저장소 루트에서 `python3 -m atlas`를 쓴다.
5. 미리보기에서 목차, 본문, 연결한 절, 새 블록을 확인한다. 실제 검사와 확인하지 못한 항목을 구분해 보고한다. 공개 배포는 별도 요청이 있을 때 진행한다.
