// 정준영 · 2026-12-18
async page => {
 const url = new URL(page.url())
 const context = await page.context().browser().newContext({viewport: {width: 1440, height: 900}})
 const reader = await context.newPage()
 reader.setDefaultTimeout(5000)
 const errors = []
 reader.on('pageerror', e => errors.push(e.message))
 reader.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
 const check = (ok, message) => { if (!ok) throw Error([message, ...errors].join(' ')) }
 const open = path => reader.goto(new URL(path, url).href)
 const at = selector => reader.locator(selector)
 const fits = async () => check(await reader.evaluate(() =>
  document.documentElement.scrollWidth <= innerWidth), '가로 넘침 ' + reader.url())
 const checkSectionTools = async () => {
  check(await at('article .atlas-article-nav, article .atlas-section-actions').count() === 0, '중복된 절 하단 버튼')
  await at('#open-tools').click()
  for (const [tab, href] of [
   ['experiment', '#book/shutter-speed/experiment'],
   ['quiz', '#book/shutter-speed/quiz'],
   ['words', '#map/shutter-speed']
  ]) {
   await at(`#book-tools [data-tab="${tab}"]`).click()
   await at(`#book-tools a[href="${href}"]`).waitFor()
  }
  await at('#close-tools').click()
 }
 try {
  await open('./#book/shutter-speed')
  const first = at('article[data-book-id="shutter-speed"]')
  await first.locator('h1').waitFor()
  await checkSectionTools()
  await fits()
  // 부와 장은 제목을 눌러 접고 펼친다. 읽던 절은 그대로다.
  const head = (kind, number) => at(`#toc-list .toc-head[data-fold="${kind}"][data-number="${number}"]`)
  const section = id => at(`#toc-list [data-section="${id}"]`)
  check(await head('chapter', 1).getAttribute('aria-expanded') === 'true' && await section('aperture').isHidden(), '읽는 장만 펼침')
  await head('chapter', 2).click()
  await section('aperture').waitFor()
  await head('part', 1).click()
  await at('#toc-part-1').waitFor({state: 'hidden'})
  check(reader.url().endsWith('#book/shutter-speed'), '접어도 읽던 절 유지')
  await at('#toc-here').click()
  await section('shutter-speed').waitFor()
  check(await section('shutter-speed').evaluate(a => a === document.activeElement), '현재 절 버튼이 접힌 부를 펼침')
  await head('chapter', 2).click()
  await section('aperture').waitFor({state: 'hidden'})
  const other = await context.newPage()
  await other.goto(new URL('./#book/shake', url).href)
  await other.locator('#book-star').waitFor()
  await at('#book-star').click()
  check(await section('shutter-speed').locator('span > .toc-bookmark:last-child').count() === 1, '목차의 북마크 표시')
  await at('#open-tools').click()
  await at('[data-tab="memo"]').click()
  await at('#book-tools textarea').fill('분수에서 비교할 사진')
  await at('#close-tools').click()
  await other.locator('#type-size').click()
  await other.close()
  const records = await context.newPage()
  await records.goto(new URL('./#mine', url).href)
  await records.locator('.record-columns').waitFor()
  check((await records.locator('#main').innerText()).includes('분수에서 비교할 사진'), '다른 탭에서 저장한 메모')
  await records.close()
  await first.getByRole('button', {name: '1/125초'}).click()
  check(await first.locator('[data-atlas-feedback]:visible').innerText().then(s => s.includes('16mm')), '실험 선택')
  await first.locator('.atlas-quiz summary').click()
  await first.locator('.atlas-quiz p').waitFor()
  check(!await at('article .read-toggle, article .book-mark').count(), '본문에 읽음 버튼 없음')
  const read = at('#toc-list [data-read-id="shutter-speed"]')
  const checkReadLayout = async size => {
   const fits = await read.evaluate((button, size) => {
    const link = button.nextElementSibling
    const row = button.closest('.toc-row')
    const box = button.getBoundingClientRect()
    const nav = document.querySelector('#toc-list')
    return link?.dataset.section === button.dataset.readId && box.right <= link.getBoundingClientRect().left &&
     box.left >= nav.getBoundingClientRect().left && box.width >= size && box.height >= size &&
     link.getBoundingClientRect().right === row.getBoundingClientRect().right && nav.scrollWidth <= nav.clientWidth
   }, size)
   check(fits, '체크는 절 번호 왼쪽, 제목 링크는 목차 행 끝까지')
  }
  await checkReadLayout(34)
  const position = await reader.evaluate(() => [location.hash, scrollY])
  await read.click()
  check(await read.getAttribute('aria-pressed') === 'true', '목차에서 읽음')
  await read.press('Space')
  check(await read.getAttribute('aria-pressed') === 'false', '키보드로 취소')
  await read.press('Enter')
  check(await read.evaluate(b => b === document.activeElement), '체크에 초점 유지')
  check(await reader.evaluate(([hash, y]) => location.hash === hash && scrollY === y, position), '절 이동 없음')
  await at('#atlas-search').click()
  await at('#q').fill('입사동공')
  await at('dialog a[href="#book/aperture"]').click()
  await reader.waitForURL('**/#book/aperture')
  await at('#workspace-rail a[href="#mine"]').click()
  await at('.guide-resume').waitFor()
  check((await at('#main').innerText()).includes('분수에서 비교할 사진'), '기록에서 메모 찾기')
  await open('../handbook/#book/result')
  await at('article[data-book-id="result"] pre .hljs-keyword').first().waitFor()
  const blocks = at('article[data-book-id="result"] .atlas-code')
  check(await blocks.count() === 2, '파일 인용과 Markdown 코드 블록')
  const file = blocks.first()
  check(await file.locator('figcaption span').innerText() === 'empty-result.json', '코드 파일명')
  check(await file.locator('[data-line]').evaluateAll(lines =>
   lines.map(line => line.dataset.line).join() === '1,2,3,4'), '원본 행 번호')
  check(await file.evaluate(async figure => {
   const original = figure.querySelector('code').textContent
   const write = navigator.clipboard.writeText
   try {
    let copied
    navigator.clipboard.writeText = async text => { copied = text }
    figure.querySelector('button').click()
    return copied === original && JSON.parse(copied).books.length === 0
   } finally {
    navigator.clipboard.writeText = write
   }
  }), '행 번호를 제외한 코드 복사')
  const example = blocks.last()
  check(await example.locator('figcaption span').innerText() === 'JavaScript', '언어 이름')
  await reader.setViewportSize({width: 390, height: 844})
  await example.getByRole('button', {name: '줄바꿈'}).click()
  check(await example.locator('pre').evaluate(pre => pre.scrollWidth > pre.clientWidth), '원본 너비')
  await reader.keyboard.press('Enter')
  check(await example.locator('pre').evaluate(pre => pre.scrollWidth === pre.clientWidth), '모바일 줄바꿈')
  await reader.setViewportSize({width: 1440, height: 900})
  check(await at('#workspace-rail a[href="#lab"], .read-toggle').count() === 0, '핸드북의 꺼진 기능')
  await at('#workspace-rail a[href="#mine"]').click()
  await at('.record-columns').waitFor()
  check(!(await at('#main').innerText()).includes('분수에서 비교할 사진'), '다른 책의 기록 분리')
  await open('./')
  await reader.waitForURL('**/#book/aperture')
  await reader.setViewportSize({width: 390, height: 844})
  await at('#toc-toggle').click()
  await section('shutter-speed').click()
  await reader.waitForURL('**/#book/shutter-speed')
  await at('#book-star[aria-pressed="true"]').waitFor()
  await at('#toc-toggle').click()
  await read.waitFor()
  await checkReadLayout(44)
  check(await read.getAttribute('aria-pressed') === 'true', '모바일 목차에서 읽음 복원')
  await read.click()
  check(await read.isVisible() && await read.getAttribute('aria-pressed') === 'false', '취소 후에도 목차 유지')
  await at('#toc-close').click()
  await checkSectionTools()
  await fits()
  await at('#workspace-rail a[href^="#map"]').click()
  await at('.atlas-map a[href="#map/fountain"]').click()
  await at('.atlas-map-current[href="#book/fountain"]').click()
  await reader.waitForURL('**/#book/fountain')
  await fits()
  await at('#workspace-rail a[href="#lab"]').click()
  await at('.atlas-result[href="#book/shutter-speed/experiment"]').click()
  await reader.waitForURL('**/#book/shutter-speed')
  check(await first.locator('.atlas-experiment').evaluate(el => {
   const rect = el.getBoundingClientRect()
   return rect.top >= 0 && rect.top < innerHeight
  }), '실험 위치로 이동')
  await open('./#book/shake')
  await at('#open-tools').click()
  await at('#book-tools [data-tab="basics"]').click()
  const topic = at('#book-tools a[href="#book/shutter-speed"]')
  await topic.click()
  await at('dialog.book-basics h1').waitFor()
  check(reader.url().endsWith('#book/shake'), '선수 지식 미리보기에서 주소 유지')
  await reader.keyboard.press('Escape')
  await at('dialog.book-basics').waitFor({state: 'hidden'})
  check(await topic.evaluate(el => document.activeElement === el), '선수 지식 링크로 복귀')
  check(!errors.length, '브라우저 오류')
  return 'PASS · 실험, 퀴즈, 검색, 메모, 북마크, 진도, 목차 접기, 이어 읽기, 책 분리, 코드 강조, 모바일 목차, 지식맵, 선수 지식 모달'
 } finally {
  await context.close()
 }
}
