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
  const other = await context.newPage()
  await other.goto(new URL('./#book/shake', url).href)
  await other.locator('#book-star').waitFor()
  await at('#book-star').click()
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
  await first.locator('.read-toggle').click()
  await at('#atlas-search').click()
  await at('#q').fill('입사동공')
  await at('dialog a[href="#book/aperture"]').click()
  await reader.waitForURL('**/#book/aperture')
  await at('#workspace-rail a[href="#mine"]').click()
  await at('.guide-resume').waitFor()
  check((await at('#main').innerText()).includes('분수에서 비교할 사진'), '기록에서 메모 찾기')
  await open('../handbook/#book/result')
  await at('article[data-book-id="result"] pre .hljs-keyword').first().waitFor()
  check(await at('#workspace-rail a[href="#lab"], .read-toggle').count() === 0, '핸드북의 꺼진 기능')
  await at('#workspace-rail a[href="#mine"]').click()
  await at('.record-columns').waitFor()
  check(!(await at('#main').innerText()).includes('분수에서 비교할 사진'), '다른 책의 기록 분리')
  await open('./')
  await reader.waitForURL('**/#book/aperture')
  await reader.setViewportSize({width: 390, height: 844})
  await at('#toc-toggle').click()
  await at('#toc-list .toc-chapter').first().click()
  await reader.waitForURL('**/#book/shutter-speed')
  await at('#book-star[aria-pressed="true"]').waitFor()
  await first.locator('.read-toggle[aria-pressed="true"]').waitFor()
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
  return 'PASS · 실험, 퀴즈, 검색, 메모, 북마크, 진도, 이어 읽기, 책 분리, 코드 강조, 모바일 목차, 지식맵, 선수 지식 모달'
 } finally {
  await context.close()
 }
}
