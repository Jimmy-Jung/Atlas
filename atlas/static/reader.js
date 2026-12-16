// JunyoungJung · 2026-12-16
import {book} from './book-data.js'
import {codeBlock} from './code-block.js'
import {esc} from './html.js'
import {icon as I} from './icons.js'
import {scrollReader} from './scroll-reader.js'
import {closeShelf, cycleTab, openOverlay, resizePanel, setupShelf, showPosition, showProgress, trackPanel} from './shelf.js'

const $ = selector => document.querySelector(selector)
const body = document.body
const main = $('#main')
const bar = $('#bar')
const shelf = $('#shelf')
const rail = $('#workspace-rail')
const tabs = $('#workspace-pages')
const controls = $('#page-controls')
const tools = $('#book-tools')
const dialog = $('#dialog')
const mobile = matchMedia('(max-width:900px)')
const compact = matchMedia('(max-width:1119px)')
const {sections, features} = book
const byId = new Map(sections.map(section => [section.id, section]))
const positions = new Map(sections.map((section, index) => [section.id, index]))
const firstSection = sections[0]
const bookPath = (id, activity) => id == null ? '#book' : '#book/' + encodeURIComponent(id) + (activity ? '/' + activity : '')
const mapPath = id => '#map/' + encodeURIComponent(id)
const headingButton = (id, icon, label) =>
 `<button class="icon" id="${id}" aria-label="${label}" title="${label}">${I(icon, 19)}</button>`
const sectionTitle = section => esc(section.label + ' ' + section.title)
const top = () => bar.offsetHeight

const parts = new Map()
for (const section of sections) {
 const {partNumber, chapterNumber} = section
 if (!parts.has(partNumber)) parts.set(partNumber, {title: section.part, chapters: new Map()})
 const {chapters} = parts.get(partNumber)
 if (!chapters.has(chapterNumber)) chapters.set(chapterNumber, {title: section.chapter, items: []})
 chapters.get(chapterNumber).items.push(section)
}

const blocks = {experiment: '.atlas-experiment', quiz: '.atlas-quiz'}
const enabledBlock = {experiment: features.playground, quiz: features.quiz}
const index = new Map()
const normalize = value => value.normalize('NFC').toLowerCase()
function sectionIndex(section) {
 if (index.has(section.id)) return index.get(section.id)
 const template = document.createElement('template')
 template.innerHTML = section.html
 const content = template.content
 const activities = Object.fromEntries(Object.entries(blocks).map(([kind, selector]) => [kind, content.querySelectorAll(selector).length]))
 content.querySelectorAll(Object.values(blocks).join(',')).forEach(node => node.remove())
 const plain = content.textContent.replace(/\s+/g, ' ').trim()
 const outline = normalize([section.partNumber + '부', section.part, section.chapterNumber + '장',
  section.chapter, section.label, section.title, section.subtitle].join(' '))
 const summary = section.summary || (plain.length > 180 ? plain.slice(0, 180).trimEnd() + '…' : plain)
 const result = {activities, outline, summary, text: normalize([outline, summary, plain].join(' '))}
 index.set(section.id, result)
 return result
}
const hasActivity = Object.fromEntries(Object.keys(blocks).map(kind =>
 [kind, enabledBlock[kind] && sections.some(section => sectionIndex(section).activities[kind])]))
const groups = [
 {title: '학습', icon: 'book', pages: [['book', book.title]]},
 {title: '탐색', icon: 'map', pages: [
  features.knowledgeMap && ['map', '지식맵'],
  features.glossary && ['concept', '개념 사전'],
  features.search && ['search', '통합 검색']
 ].filter(Boolean)},
 {title: '실습', icon: 'lab', pages: [
  hasActivity.experiment && ['lab', 'Playground'],
  hasActivity.quiz && ['quiz', '이해 확인']
 ].filter(Boolean)},
 {title: '기록', icon: 'save', pages: [
  (features.resume || features.bookmark || features.progress || features.notes) && ['mine', '나의 학습']
 ].filter(Boolean)}
].filter(group => group.pages.length)
const pageToGroup = new Map(groups.flatMap(group => group.pages.map(([page]) => [page, group])))
const groupRoutes = new Map()
const linked = ids => [...new Set(ids)].map(id => byId.get(id)).filter(Boolean)

const keyPrefix = 'atlas-reader:v1:' + book.id + ':'
function load(key) {
 try { return JSON.parse(localStorage.getItem(keyPrefix + key)) } catch { return null }
}
const read = new Set()
const bookmarks = new Set()
const notes = new Map()
for (const {id} of sections) {
 if (load('read:' + id) === true) read.add(id)
 if (load('bookmark:' + id) === true) bookmarks.add(id)
 const note = load('note:' + id)
 if (typeof note === 'string' && note.trim()) notes.set(id, note)
}
const restored = load('position')
const prefs = {
 large: load('large') === true,
 tool: load('tool'),
 last: byId.has(restored?.last) ? restored.last : null,
 y: Number.isFinite(restored?.y) ? Math.max(0, restored.y) : 0
}
let storageMessage, toastTimer
function notify(message) {
 const toast = $('#toast')
 toast.textContent = message
 toast.className = 'show'
 clearTimeout(toastTimer)
 toastTimer = setTimeout(() => { toast.className = '' }, 2600)
}
function store(key, value, feedback = false) {
 try {
  if (value == null || value === false) localStorage.removeItem(keyPrefix + key)
  else localStorage.setItem(keyPrefix + key, JSON.stringify(value))
  storageMessage = ''
 } catch {
  storageMessage = '이 브라우저에 학습 상태를 저장할 수 없습니다.'
  if (feedback) notify(storageMessage)
 }
}

let current = features.resume ? byId.get(prefs.last) ?? firstSection : firstSection
let pager, page, route, nav, shelfQuery, here, toolTab, saveTimer
const offsets = new Map()
const openDetails = new Map()
const toolTabs = [
 hasActivity.experiment && ['experiment', 'lab', '실험'],
 hasActivity.quiz && ['quiz', 'cap', '퀴즈'],
 features.knowledgeMap && sections.some(section => section.prerequisites.length) && ['basics', 'book', '기초 지식'],
 (features.glossary || features.knowledgeMap) && ['words', 'blocks', '관련 개념'],
 features.notes && ['memo', 'pen', '메모']
].filter(Boolean)
history.scrollRestoration = 'manual'

function searchButton() {
 return features.search ? headingButton('atlas-search', 'search', '통합 검색') : ''
}
function workspace(pageName, key) {
 const selected = pageToGroup.get(pageName)
 groupRoutes.set(selected, key)
 if (current) groupRoutes.set(pageToGroup.get('book'), bookPath(current.id))
 rail.innerHTML = `<img width="34" height="34" src="mark.svg" alt="${esc(book.title)}">
  ${groups.map(group => `<a href="${groupRoutes.get(group) ?? '#' + group.pages[0][0]}"${group === selected ? ' aria-current="page"' : ''}>
   ${I(group.icon, 21)}<span>${group.title}</span></a>`).join('')}`
 tabs.setAttribute('aria-label', selected.title + ' 메뉴')
 tabs.innerHTML = selected.pages.map(([id, title]) =>
  `<a href="${id === 'book' && current ? bookPath(current.id) : '#' + id}"${id === pageName ? ' aria-current="page"' : ''}${id === 'book' ? ` title="${esc(title)}"` : ''}><span>${esc(title)}</span></a>`).join('')
 const active = tabs.querySelector('[aria-current]')
 if (tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = active.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2
}
function readCount() {
 return `${sections.length}절 중 ${read.size}절 읽음`
}
function readMark(id) {
 return read.has(id) ? I('check', 15) + '<span class="sr-only">읽음</span>' : ''
}
function readButton(section) {
 return `<button class="btn read-toggle" aria-pressed="${read.has(section.id)}">${I('check', 17)}${read.has(section.id) ? '읽음 표시 취소' : '읽음으로 표시'}</button>`
}
function revealCurrent() {
 const link = nav?.querySelector('[aria-current]')
 if (!link || !nav.clientHeight) return
 const bounds = nav.getBoundingClientRect()
 const rect = link.getBoundingClientRect()
 if (rect.top < bounds.top || rect.bottom > bounds.bottom) nav.scrollTop += rect.top - bounds.top - nav.clientHeight * .32
}
function updateHere() {
 if (!here) return
 const selected = nav.querySelector('[aria-current]')?.getBoundingClientRect()
 const bounds = nav.getBoundingClientRect()
 here.hidden = !nav.clientHeight || !!(selected && selected.top >= bounds.top && selected.bottom <= bounds.bottom)
}
function drawOutline() {
 const query = normalize(shelfQuery?.value.trim() ?? '')
 const number = query.match(/^(\d+)\s*([부장])$/)
 const matches = section => {
  if (number) return section[number[2] === '부' ? 'partNumber' : 'chapterNumber'] === Number(number[1])
  return sectionIndex(section).outline.includes(query)
 }
 const chapterOffset = nav.querySelector('.toc-chapter.current')?.getBoundingClientRect().top
 nav.innerHTML = [...parts].map(([partNumber, part]) => {
  const chapters = [...part.chapters].map(([chapterNumber, chapter]) => {
   const active = chapterNumber === current.chapterNumber
   const items = query ? chapter.items.filter(matches) : active ? chapter.items : []
   if (query && !items.length) return ''
   return `<a class="toc-chapter${active ? ' current' : ''}" href="${bookPath(chapter.items[0].id)}"><small>${chapterNumber}장</small><span>${esc(chapter.title)}</span></a>
    ${items.length ? `<div class="toc-sections">${items.map(section => `<a href="${bookPath(section.id)}" data-section="${esc(section.id)}"${section === current ? ' aria-current="page"' : ''}>
      <small>${esc(section.label)}</small><span>${esc(section.title)}</span><i>${features.progress ? readMark(section.id) : ''}</i></a>`).join('')}</div>` : ''}`
  }).join('')
  if (!chapters) return ''
  const first = part.chapters.values().next().value.items[0]
  return `<div class="toc-part"><a class="toc-heading-link${partNumber === current.partNumber ? ' current' : ''}" href="${bookPath(first.id)}">
   <small>${partNumber}부</small><span>${esc(part.title)}</span></a>${chapters}</div>`
 }).join('') || '<p>일치하는 절이 없습니다.</p>'
 const chapter = nav.querySelector('.toc-chapter.current')
 if (query || chapterOffset == null || !chapter) nav.scrollTop = 0
 else nav.scrollTop += chapter.getBoundingClientRect().top - chapterOffset
 if (!query) revealCurrent()
 updateHere()
}

function syncControls() {
 body.classList.toggle('large-type', prefs.large && page === 'book')
 $('#type-size')?.setAttribute('aria-pressed', prefs.large)
 const focus = $('#focus-book')
 if (!focus) return
 const focused = body.classList.contains('focused')
 focus.setAttribute('aria-pressed', focused)
 focus.title = focused ? '집중 읽기 종료' : '집중 읽기'
 focus.setAttribute('aria-label', focus.title)
 focus.innerHTML = I(focused ? 'close' : 'fit', 19)
}
function preserve(action) {
 if (pager) pager.preserve(action)
 else action()
}
function toggleFocus() {
 preserve(() => {
  body.classList.toggle('focused')
  syncControls()
  revealCurrent()
 })
}
function openTools(trigger = $('#open-tools')) {
 const opener = $('#open-tools')
 if (!opener) return
 preserve(() => {
  body.classList.remove('focused')
  if (compact.matches) openOverlay(tools, opener, trigger)
  else {
   body.classList.add('tools-pinned')
   opener.setAttribute('aria-expanded', 'true')
  }
  syncControls()
 })
 $('#close-tools')?.focus({preventScroll: true})
}
function closeTools() {
 const opener = $('#open-tools')
 if (body.classList.contains('tools-open')) closeShelf()
 else if (body.classList.contains('tools-pinned')) {
  preserve(() => body.classList.remove('tools-pinned'))
  opener?.setAttribute('aria-expanded', 'false')
  opener?.focus({preventScroll: true})
 }
}

function toolLinks(title, ids) {
 const items = linked(ids)
 if (!items.length) return ''
 return `<div class="atlas-related"><b>${title}</b>${items.map(section =>
  `<details><summary>${esc(section.title)}</summary><p>${esc(sectionIndex(section).summary)}</p>
  <a href="${bookPath(section.id)}" class="textlink">${esc(section.label)}절 읽기 ${I('arrow', 15)}</a></details>`).join('')}</div>`
}
function drawTools() {
 if (!toolTabs.length) return
 const {activities, summary} = sectionIndex(current)
 const fallback = toolTabs.find(([key]) => activities[key])?.[0] ??
  toolTabs.find(([key]) => key === 'words')?.[0] ?? toolTabs[0][0]
 toolTab = toolTabs.some(([key]) => key === prefs.tool) ? prefs.tool : fallback
 const title = `<div class="small-label">${esc(current.label)}절</div><h3>${esc(current.title)}</h3>`
 const view = {
  memo: () => `<textarea aria-label="이 절의 메모" placeholder="읽다가 떠오른 생각을 적어 보세요." maxlength="20000">${esc(notes.get(current.id) ?? '')}</textarea>
   <p data-note-status>이 브라우저에 자동 저장됩니다.</p>`,
  basics: () => toolLinks('선수 지식', current.prerequisites) || '<p>등록된 선수 지식이 없습니다.</p>',
  words: () => {
   const related = toolLinks('관련 개념', current.related) + toolLinks('응용', current.applications)
   return (related || (summary ? `<p>${esc(summary)}</p>` : '')) +
    (features.knowledgeMap ? `<a class="textlink" href="${mapPath(current.id)}">지식맵에서 보기 ${I('arrow', 15)}</a>` : '')
  },
  experiment: () => activityTools('experiment', '본문 실험으로 이동'),
  quiz: () => activityTools('quiz', '본문 퀴즈로 이동')
 }
 function activityTools(kind, label) {
  if (activities[kind]) return `<p><a class="btn" href="${bookPath(current.id, kind)}">${label} ${I('arrow', 15)}</a></p>`
  return `<p>이 절에 등록된 ${kind === 'quiz' ? '퀴즈' : '실험'}가 없습니다.</p>
   <a class="textlink" href="#${kind === 'quiz' ? 'quiz' : 'lab'}">전체 목록 보기 ${I('arrow', 15)}</a>`
 }
 tools.innerHTML = `<header class="row spread"><b>학습 도구</b>${headingButton('close-tools', 'close', '학습 도구 접기')}</header>
  <div class="book-tabs">${toolTabs.map(([key, icon, label]) =>
   `<button data-tab="${key}" aria-pressed="${toolTab === key}">${I(icon, 15)}${label}</button>`).join('')}</div>
  <div class="tool-body">${title}${view[toolTab]()}</div>`
 if (toolTab === 'memo') {
  const id = current.id
  tools.querySelector('textarea').oninput = ({target}) => {
   if (target.value.trim()) notes.set(id, target.value)
   else notes.delete(id)
   store('note:' + id, notes.get(id))
   tools.querySelector('[data-note-status]').textContent = storageMessage || '이 브라우저에 자동 저장됩니다.'
  }
 }
}

function showSection(section) {
 const sameChapter = current?.chapterNumber === section.chapterNumber
 current = section
 route = bookPath(section.id)
 groupRoutes.set(pageToGroup.get('book'), route)
 rail.querySelector('[aria-current]').href = route
 tabs.querySelector('[aria-current]').href = route
 document.title = section.label + ' ' + section.title + ' · ' + book.title
 showPosition(section.label, section.title)
 const bookmark = $('#book-star')
 if (bookmark) bookmark.setAttribute('aria-pressed', bookmarks.has(section.id))
 if (sameChapter && nav.hasChildNodes() && !shelfQuery?.value.trim()) {
  nav.querySelector('[aria-current]')?.removeAttribute('aria-current')
  nav.querySelector(`[data-section="${CSS.escape(section.id)}"]`)?.setAttribute('aria-current', 'page')
  revealCurrent()
  updateHere()
 } else drawOutline()
 drawTools()
}
function updateProgress() {
 if (features.progress) showProgress('#book-count', read.size, readCount())
}
function toggleRead(button) {
 const {bookId: id} = button.closest('article').dataset
 if (read.has(id)) read.delete(id)
 else read.add(id)
 const mark = nav?.querySelector(`[data-section="${CSS.escape(id)}"] i`)
 if (mark) mark.innerHTML = readMark(id)
 const parent = button.parentElement
 button.outerHTML = readButton(byId.get(id))
 parent.firstElementChild.focus({preventScroll: true})
 updateProgress()
 store('read:' + id, read.has(id), true)
}
function toggleBookmark() {
 if (bookmarks.has(current.id)) bookmarks.delete(current.id)
 else bookmarks.add(current.id)
 $('#book-star').setAttribute('aria-pressed', bookmarks.has(current.id))
 store('bookmark:' + current.id, bookmarks.has(current.id), true)
}

const codeLanguages = new Map([
 ['python', 'python'], ['py', 'python'], ['javascript', 'javascript'], ['js', 'javascript'],
 ['bash', 'bash'], ['sh', 'bash'], ['shell', 'bash'], ['zsh', 'bash'], ['json', 'json']
])
function sectionArticle(section) {
 const article = document.createElement('article')
 article.className = 'reading textbook'
 article.dataset.bookId = section.id
 article.setAttribute('aria-label', section.label + ' ' + section.title)
 const n = positions.get(section.id)
 const last = n === sections.length - 1
 if (last) article.classList.add('atlas-last-section')
 const side = (item, label, glyph, placement) => item ? `<a class="btn ${placement}" href="${bookPath(item.id)}">
  ${placement === 'prev' ? I(glyph, 16) : ''}<span><small>${label}</small><b>${sectionTitle(item)}</b></span>${placement === 'next' ? I(glyph, 16) : ''}</a>` : ''
 const {activities} = sectionIndex(section)
 const actions = [
  enabledBlock.experiment && activities.experiment && `<a class="btn" href="${bookPath(section.id, 'experiment')}">${I('lab', 16)} 실험하기</a>`,
  enabledBlock.quiz && activities.quiz && `<a class="btn" href="${bookPath(section.id, 'quiz')}">${I('cap', 16)} 이해 확인</a>`,
  features.knowledgeMap && `<a class="btn" href="${mapPath(section.id)}">${I('map', 16)} 지식맵에서 보기</a>`
 ].filter(Boolean)
 article.innerHTML = `<div class="book-part"><b>${section.partNumber}부</b> ${esc(section.part)} ${I('chev', 14)} ${section.chapterNumber}장　${esc(section.chapter)}</div>
  <h1 tabindex="-1"><span>${esc(section.label)}</span> ${esc(section.title)}${section.subtitle ? ` <small>${esc(section.subtitle)}</small>` : ''}</h1>
  ${section.html}
  ${actions.length ? `<div class="row wrap atlas-section-actions">${actions.join('')}</div>` : ''}
  ${features.progress ? `<div class="book-mark">${readButton(section)}</div>` : ''}
  ${sections.length > 1 ? `<nav class="atlas-article-nav" aria-label="이전 절과 다음 절">
   ${side(sections[n - 1], '이전 절', 'back', 'prev')}${side(sections[n + 1], '다음 절', 'arrow', 'next')}</nav>` : ''}
  ${last && pageToGroup.has('mine') ? '<footer><a class="textlink" href="#mine">나의 학습 보기</a></footer>' : ''}`
 for (const [kind, selector] of Object.entries(blocks)) {
  if (!enabledBlock[kind]) article.querySelectorAll(selector).forEach(node => node.remove())
 }
 article.querySelectorAll('pre > code[class]').forEach(code => {
  const languageClass = [...code.classList].find(name => name.startsWith('language-'))
  const language = codeLanguages.get(languageClass?.slice('language-'.length).toLowerCase())
  if (language) code.parentElement.outerHTML = codeBlock(code.textContent, language)
 })
 article.querySelectorAll('details').forEach((detail, i) => {
  if (openDetails.get(section.id)?.has(i)) detail.open = true
 })
 return article
}
function makeReader(section, offset) {
 pager = scrollReader({
  root: main, sections, start: positions.get(section.id), offset, top,
  create: sectionArticle,
  leave(node, item) {
   const indexes = [...node.querySelectorAll('details')].flatMap((detail, i) => detail.open ? [i] : [])
   openDetails.set(item.id, new Set(indexes))
  },
  change(item) {
   if (location.hash !== route) return
   showSection(item)
   history.replaceState(history.state, '', route)
   queuePosition()
  }
 })
}
function currentArticle() {
 return current && main.querySelector(`[data-book-id="${CSS.escape(current.id)}"]`)
}
function jumpActivity(kind) {
 if (!enabledBlock[kind]) return
 const target = currentArticle()?.querySelector(blocks[kind])
 if (!target) return
 const focus = target.querySelector('summary') ?? target
 if (focus === target) focus.tabIndex = -1
 focus.focus({preventScroll: true})
 target.scrollIntoView({block: 'start', behavior: 'instant'})
}
function drawReader(section, offset) {
 controls.innerHTML = `${searchButton()}<button class="icon" id="type-size" aria-label="큰 글자" title="큰 글자">가<span>+</span></button>
  ${features.bookmark ? headingButton('book-star', 'save', '북마크') : ''}
  ${headingButton('focus-book', 'fit', '집중 읽기')}${toolTabs.length ? headingButton('open-tools', 'blocks', '학습 도구 열기') : ''}`
 nav = setupShelf({
  label: '교재',
  reveal: revealCurrent,
  search: features.search ? headingButton('toc-search', 'search', '목차 검색') : '',
  query: features.search ? '<input hidden type="search" id="toc-query" aria-label="교재 목차 검색" placeholder="부, 장, 절 검색">' : '',
  footer: `<div class="row spread"><b id="book-count">${sections.length}절</b><button class="textlink" id="toc-here" hidden>현재 절</button></div>
   ${features.progress ? `<progress id="book-progress" max="${sections.length}" aria-label="교재 진도"></progress>` : ''}`
 })
 shelf.querySelector('.shelf-title b').title = book.title
 shelfQuery = $('#toc-query')
 here = $('#toc-here')
 const opener = $('#open-tools')
 if (opener) trackPanel(tools, opener)
 if (shelfQuery) {
  shelfQuery.oninput = drawOutline
  $('#toc-search').setAttribute('aria-controls', shelfQuery.id)
  $('#toc-search').setAttribute('aria-expanded', 'false')
  $('#toc-search').onclick = ({currentTarget}) => {
   shelfQuery.hidden = !shelfQuery.hidden
   currentTarget.setAttribute('aria-expanded', !shelfQuery.hidden)
   if (shelfQuery.hidden) {
    shelfQuery.value = ''
    drawOutline()
   } else shelfQuery.focus({preventScroll: true})
  }
 }
 here.onclick = () => {
  if (shelfQuery) shelfQuery.value = ''
  drawOutline()
  nav.querySelector('[aria-current]')?.focus({preventScroll: true})
 }
 nav.onscroll = updateHere
 syncControls()
 updateProgress()
 showSection(section)
 makeReader(section, offset)
 queuePosition()
}
function savePosition() {
 clearTimeout(saveTimer)
 if (!pager || !current) return
 const y = Math.max(0, pager.offset())
 offsets.set(current.id, y)
 if (features.resume) {
  prefs.last = current.id
  prefs.y = y
  store('position', {last: prefs.last, y})
 }
}
function queuePosition() {
 if (!pager) return
 clearTimeout(saveTimer)
 saveTimer = setTimeout(savePosition, 160)
}

function sectionRow(section, description = sectionIndex(section).summary, activity) {
 return `<a class="result atlas-result" href="${bookPath(section.id, activity)}">${I('book', 18)}
  <span class="grow"><small>${esc(section.chapter)} · ${esc(section.label)}</small>
  <b>${esc(section.title)}</b>${description ? `<span>${esc(description)}</span>` : ''}</span>${I('chev', 15)}</a>`
}
function card(section, className = '') {
 return `<a class="panel card atlas-concept ${className}" href="${bookPath(section.id)}"><small>${esc(section.label)} · ${esc(section.chapter)}</small>
  <h3>${esc(section.title)}</h3><p>${esc(sectionIndex(section).summary)}</p>
  <span class="textlink">교재에서 읽기 ${I('arrow', 15)}</span></a>`
}
function matchingSections(query) {
 const words = normalize(query.trim()).split(/\s+/).filter(Boolean)
 return words.length ? sections.filter(section => words.every(word => sectionIndex(section).text.includes(word))) : sections
}
function drawSearch(input, result) {
 const matches = matchingSections(input.value)
 result.innerHTML = matches.length ?
  `<small class="atlas-result-count" role="status">${matches.length}개 절</small>${matches.map(section => sectionRow(section)).join('')}` :
  '<p role="status">일치하는 절이 없습니다.</p>'
}
function showSearch(trigger = document.activeElement) {
 if (!features.search || dialog.open) return
 dialog.className = 'atlas-search-dialog'
 dialog.setAttribute('aria-labelledby', 'atlas-search-title')
 dialog.innerHTML = `<header class="row spread"><h2 id="atlas-search-title">통합 검색</h2>
  ${headingButton('atlas-search-close', 'close', '검색 닫기')}</header>
  <input id="q" type="search" aria-label="교재 검색어" placeholder="절 제목과 본문 검색" autofocus>
  <div class="atlas-search-results"></div>`
 const query = $('#q')
 const result = dialog.querySelector('.atlas-search-results')
 query.oninput = () => drawSearch(query, result)
 dialog.onkeydown = event => cycleTab(event, dialog)
 dialog.onclose = () => { if (trigger?.isConnected) trigger.focus({preventScroll: true}) }
 $('#atlas-search-close').onclick = () => dialog.close()
 dialog.showModal()
 drawSearch(query, result)
}

function drawMap(section) {
 const selected = section ?? current ?? firstSection
 const outline = [...parts].map(([partNumber, part]) =>
  `<details${partNumber === selected.partNumber ? ' open' : ''}><summary>${partNumber}부 · ${esc(part.title)}</summary>
   ${[...part.chapters].map(([chapterNumber, chapter]) =>
    `<details${chapterNumber === selected.chapterNumber ? ' open' : ''}><summary>${chapterNumber}장 · ${esc(chapter.title)}</summary>
     <div>${chapter.items.map(item => `<a class="result" href="${mapPath(item.id)}"${item === selected ? ' aria-current="page"' : ''}>${sectionTitle(item)}</a>`).join('')}</div></details>`).join('')}</details>`).join('')
 const neighbors = (title, ids, kind) => {
  const items = linked(ids)
  if (!items.length) return ''
  return `<div class="atlas-map-relation ${kind}"><h3>${title}</h3><div class="atlas-map-chips">${items.map(item =>
   `<a class="chip" href="${mapPath(item.id)}">${sectionTitle(item)}</a>`).join('')}</div></div>`
 }
 main.innerHTML = `<h1 class="section-title" tabindex="-1">지식맵</h1>
  <div class="atlas-map-layout">
   <nav class="panel atlas-map-outline" aria-label="지식맵 목차">${outline}</nav>
   <div class="canvas atlas-map">
    ${neighbors('선수 지식', selected.prerequisites, 'before')}
    ${card(selected, 'atlas-map-current')}
    ${neighbors('응용', selected.applications, 'after')}
    ${neighbors('관련 개념', selected.related, 'along')}
   </div>
  </div>`
}
function drawGlossary() {
 main.innerHTML = `<h1 class="section-title" tabindex="-1">개념 사전</h1>
  ${features.search ? '<input type="search" class="atlas-page-search" aria-label="개념 검색" placeholder="개념 제목과 설명 검색">' : ''}
  <div class="atlas-card-grid"></div>`
 const grid = main.querySelector('.atlas-card-grid')
 const input = main.querySelector('input')
 const list = () => {
  const items = input ? matchingSections(input.value) : sections
  grid.innerHTML = items.map(section => card(section)).join('') || '<p role="status">일치하는 개념이 없습니다.</p>'
 }
 if (input) input.oninput = list
 list()
}
function drawActivity(kind) {
 const title = kind === 'quiz' ? '이해 확인' : 'Playground'
 const items = sections.filter(section => sectionIndex(section).activities[kind])
 main.innerHTML = `<h1 class="section-title" tabindex="-1">${title}</h1>
  <div class="panel atlas-page-list">${items.map(section => {
   const count = sectionIndex(section).activities[kind]
   return sectionRow(section, `${kind === 'quiz' ? '퀴즈' : '실험'} ${count}개`, kind)
  }).join('') || `<p>등록된 ${kind === 'quiz' ? '퀴즈' : '실험'}가 없습니다.</p>`}</div>`
}
function drawRecords() {
 const lists = [
  features.bookmark && ['북마크', bookmarks, '북마크한 절이 없습니다.'],
  features.progress && ['읽음으로 표시한 절', read, '읽음으로 표시한 절이 없습니다.'],
  features.notes && ['메모', notes, '작성한 메모가 없습니다.']
 ].filter(Boolean)
 const resume = byId.get(prefs.last)
 main.innerHTML = `<h1 class="section-title" tabindex="-1">나의 학습</h1>
  ${features.resume ? `<a class="guide-resume" href="${bookPath(resume?.id ?? firstSection.id)}">${I('book', 22)}
   <span><b>${resume ? '이어서 읽기' : '교재 읽기'}</b>${resume ? `　${sectionTitle(resume)}` : ''}</span>${I('arrow', 18)}</a>` : ''}
  ${features.progress ? `<div class="atlas-record-progress"><b>${readCount()}</b>
   <progress aria-label="교재 진도" max="${sections.length}" value="${read.size}"></progress></div>` : ''}
  <div class="grid2 record-columns">${lists.map(([title, items, empty]) => `<section><h2>${title} <small>${items.size}</small></h2>
   ${sections.filter(section => items.has(section.id)).map(section =>
    sectionRow(section, items === notes ? notes.get(section.id) : '')).join('') || `<p>${empty}</p>`}</section>`).join('')}</div>`
}
function drawSearchPage() {
 main.innerHTML = `<h1 class="section-title" tabindex="-1">통합 검색</h1>
  <input class="atlas-page-search" type="search" aria-label="교재 검색어" placeholder="절 제목과 본문 검색">
  <div class="panel atlas-page-list"></div>`
 const input = main.querySelector('input')
 const results = main.querySelector('.atlas-page-list')
 input.oninput = () => drawSearch(input, results)
 drawSearch(input, results)
}

function parseLocation() {
 const [requested, raw, kind] = location.hash.slice(1).split('/')
 let id
 try { id = decodeURIComponent(raw ?? '') } catch {}
 const name = pageToGroup.has(requested) ? requested : 'book'
 const section = byId.get(id)
 return {name, section, kind: Object.hasOwn(blocks, kind) ? kind : undefined}
}
let focusNext = false
function render() {
 const {name, section, kind} = parseLocation()
 closeShelf()
 if (dialog.open) dialog.close()
 savePosition()
 pager?.stop()
 pager = null
 page = name
 const reading = name === 'book'
 const selected = section ?? current ?? firstSection
 route = reading ? bookPath(selected?.id) : name === 'map' && section ? mapPath(section.id) : '#' + name
 if (location.hash !== route) history.replaceState(history.state, '', route)
 if (reading) current = selected
 body.dataset.page = name
 body.classList.toggle('book-mode', reading && !!selected)
 body.classList.toggle('has-shelf', reading && !!selected)
 body.classList.toggle('focused', reading && body.classList.contains('focused'))
 workspace(name, route)
 controls.innerHTML = searchButton()
 if (reading && selected) {
  const y = kind ? 0 : offsets.get(selected.id) ?? (features.resume && selected.id === prefs.last ? prefs.y : 0)
  drawReader(selected, y)
  if (kind) jumpActivity(kind)
  else if (focusNext) currentArticle()?.querySelector('h1').focus({preventScroll: true})
 } else {
  syncControls()
  shelf.replaceChildren()
  tools.replaceChildren()
  body.classList.remove('tools-pinned')
  nav = null
  here = null
  document.title = (tabs.querySelector('[aria-current]')?.textContent ?? '') + ' · ' + book.title
  const pages = {map: () => drawMap(section), concept: drawGlossary, lab: () => drawActivity('experiment'),
   quiz: () => drawActivity('quiz'), mine: drawRecords, search: drawSearchPage}
  if (selected && pages[name]) pages[name]()
  else main.innerHTML = `<h1 tabindex="-1">${esc(book.title)}</h1>${book.description ? `<p class="lead">${esc(book.description)}</p>` : ''}<p>등록된 절이 없습니다.</p>`
  window.scrollTo({top: 0, behavior: 'instant'})
  if (focusNext) main.querySelector('h1')?.focus({preventScroll: true})
 }
 focusNext = false
}

document.addEventListener('click', event => {
 const button = event.target.closest('button')
 if (button) {
  if (button.id === 'atlas-search') showSearch(button)
  if (button.id === 'focus-book') toggleFocus()
  if (button.id === 'type-size') {
   prefs.large = !prefs.large
   preserve(syncControls)
   store('large', prefs.large, true)
  }
  if (button.id === 'book-star') toggleBookmark()
  if (button.id === 'open-tools') openTools()
  if (button.id === 'close-tools') closeTools()
  if (button.classList.contains('read-toggle')) toggleRead(button)
  if (tools.contains(button) && button.dataset.tab) {
   prefs.tool = button.dataset.tab
   drawTools()
   tools.querySelector('[aria-pressed="true"]').focus({preventScroll: true})
   store('tool', prefs.tool, true)
  }
  return
 }
 const link = event.target.closest('a[href^="#"]')
 if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
 const [targetPage, id, activity] = link.hash.slice(1).split('/')
 if (!pageToGroup.has(targetPage)) return
 if (dialog.open) dialog.close()
 closeShelf()
 if (link.hash === route && !activity) {
  if (link.closest('#toc-list,.atlas-article-nav')) {
   event.preventDefault()
   pager?.jump()
   currentArticle()?.querySelector('h1').focus({preventScroll: true})
  }
  return
 }
 focusNext = !activity
 if (id && targetPage === 'book' && !link.matches('.guide-resume') && !link.closest('#workspace-rail,#workspace-pages')) {
  // 명시적으로 선택한 절은 맨 위에서 읽는다. 탭 복귀나 새로고침에서는 읽던 위치를 사용한다.
  try { offsets.set(decodeURIComponent(id), 0) } catch {}
 }
})
document.addEventListener('keydown', event => {
 if (features.search && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
  event.preventDefault()
  showSearch()
  return
 }
 if (event.key === 'Escape' && !dialog.open) {
  if (body.classList.contains('toc-open') || body.classList.contains('tools-open')) closeShelf()
  else if (body.classList.contains('focused')) toggleFocus()
 }
})
$('#toc-veil').onclick = closeShelf
mobile.addEventListener('change', () => {
 if (page !== 'book') return
 resizePanel(shelf, $('#toc-toggle'), mobile.matches)
 revealCurrent()
 updateHere()
})
compact.addEventListener('change', () => {
 if (page === 'book' && toolTabs.length) resizePanel(tools, $('#open-tools'), compact.matches)
})
window.addEventListener('hashchange', render)
window.addEventListener('scroll', queuePosition, {passive: true})
window.addEventListener('pagehide', savePosition)
document.addEventListener('visibilitychange', () => { if (document.hidden) savePosition() })
render()
