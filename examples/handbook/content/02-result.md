---
# JunyoungJung · 2026-12-16
id: result
title: 빈 검색 결과
summary: 요청이 성공했지만 일치하는 도서가 없으면 빈 목록을 받는다.
prerequisites: [request]
---

검색에 성공한 경우에는 결과가 없어도 목록을 반환하기로 정했다. 앱에서는 목록의 길이로 안내 문구를 선택한다.

:::code
file: samples/empty-result.json
:::

```javascript
function message(books) {
  return books.length ? `검색 결과 ${books.length}권` : "다른 검색어를 입력해 보세요."
}
```

네트워크 오류가 발생하면 검색 결과를 알 수 없다. 이 경우는 빈 목록과 구분하고 재시도 안내를 표시한다.

:::reference
title: HTTP 응답 상태 코드
url: https://developer.mozilla.org/ko/docs/Web/HTTP/Reference/Status
:::
