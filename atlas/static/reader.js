// 정준영 · 2026-12-18
import {createNavigation, introArticle, outline, followOutline, bindFolds, bindReadToggles, toolPanel, bindBasics} from './reading-ui.js'
import {extension} from './reader-extension.js'
import {book} from './book-data.js'
import {prepareCodeBlocks} from './code-block.js'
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
const frontMatter = book.frontMatter ?? (book.intro ? [book.intro] : [])
const readingOrder = [...frontMatter, ...sections]
const isOpening = item => frontMatter.includes(item)
// 교재별 학습 메뉴에서 도입부를 별도 탭으로 열어도 연속 읽기 안에 머문다.
const openingTabs = new Set(extension.frontMatterTabs ?? [])
const openingRoutes = new Set([...openingTabs].map(id => '#' + encodeURIComponent(id)))
const byId = new Map(readingOrder.map(section => [section.id, section]))
const positions = new Map(readingOrder.map((section, index) => [section.id, index]))
const firstSection = sections[0]
function bookPath(id, activity) {
 if (id == null) return '#book'
 if (openingTabs.has(id)) return '#' + encodeURIComponent(id)
 return '#book/' + encodeURIComponent(id) + (activity ? '/' + activity : '')
}
const mapPath = id => '#map/' + encodeURIComponent(id)
const bookmarkMark = `<span class="toc-bookmark" role="img" aria-label="북마크">${I('save', 13)}</span>`
const headingButton = (id, icon, label) =>
 `<button class="icon" id="${id}"${id === 'atlas-search' ? ' data-action="search"' : ''} aria-label="${label}" title="${label}">${I(icon, 19)}</button>`
const sectionTitle = section => esc([section.label, section.title].filter(Boolean).join(' '))
const top = () => bar.offsetHeight

const parts = new Map()
for (const section of sections) {
 const {partNumber, chapterNumber} = section
 if (!parts.has(partNumber)) parts.set(partNumber, {title: section.part, chapters: new Map()})
 const {chapters} = parts.get(partNumber)
 if (!chapters.has(chapterNumber)) chapters.set(chapterNumber, {title: section.chapter, items: []})
 chapters.get(chapterNumber).items.push(section)
}

const outlineParts = [...parts].map(([number, part]) => ({
 number, title: part.title, chapters: [...part.chapters].map(([number, chapter]) => ({number, ...chapter}))
}))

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
const groups = extension.groups ?? [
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
for (const id of openingTabs) {
 if (id === 'book' || !isOpening(byId.get(id)) || !pageToGroup.has(id) || pageToGroup.get(id) !== pageToGroup.get('book')) {
  throw Error('학습 메뉴와 도입부에 같은 ID가 필요합니다. ' + id)
 }
}
const aliases = extension.aliases ?? {}
for (const [alias, target] of Object.entries(aliases)) {
 if (pageToGroup.has(target)) pageToGroup.set(alias, pageToGroup.get(target))
}
const navigation = createNavigation(groups, book.title, {
 aliases, help: extension.help ? headingButton('help', 'help', '사용 방법') : ''
})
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
// 목차에서 펼친 장과 접은 부. 부는 처음에 모두 펼쳐 두고 장은 읽는 장만 펼친다.
const folds = load('outline')
const openChapters = new Set(Array.isArray(folds?.open) ? folds.open : [])
const closedParts = new Set(Array.isArray(folds?.closed) ? folds.closed : [])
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

let current = byId.get(prefs.last) ?? readingOrder[0]
let pager, page, route, nav, shelfQuery, here, toolTab, saveTimer
const offsets = new Map()
const openDetails = new Map()
const toolTabs = (extension.tools ?? [
 hasActivity.experiment && ['experiment', 'lab', '실험'],
 hasActivity.quiz && ['quiz', 'cap', '퀴즈'],
 features.knowledgeMap && sections.some(section => section.prerequisites.length) && ['basics', 'book', '기초 지식'],
 (features.glossary || features.knowledgeMap) && ['words', 'blocks', '관련 개념'],
 features.notes && ['memo', 'pen', '메모']
]).filter(Boolean)
history.scrollRestoration = 'manual'

function searchButton() {
 return features.search ? headingButton('atlas-search', 'search', '통합 검색') : ''
}
function workspace(pageName, key) {
 const tab = pageName === 'book' && openingTabs.has(current?.id) ? current.id : pageName
 const target = openingTabs.has(current?.id) ? readingOrder.find(item => !openingTabs.has(item.id)) : current
 navigation.show(pageName, key, {book: bookPath(target?.id)}, tab)
}
function readCount() {
 return `${sections.length}절 중 ${read.size}절 읽음`
}
function saveFolds() {
 store('outline', {open: [...openChapters], closed: [...closedParts]})
}
function rememberFold(kind, number, open) {
 const [numbers, add] = kind === 'part' ? [closedParts, !open] : [openChapters, open]
 if (add) numbers.add(number)
 else numbers.delete(number)
 saveFolds()
}
// 읽는 절이 목차에 보이도록 그 장과 부를 펼친다.
function unfold(section) {
 openChapters.add(section.chapterNumber)
 closedParts.delete(section.partNumber)
 saveFolds()
}
// 접어 둔 장이나 부 안의 현재 절은 보이는 제목 가운데 가장 가까운 것이 대신한다.
function currentRow() {
 for (const selector of ['[aria-current]', '.toc-chapter.current', '.toc-heading-link.current']) {
  const row = nav?.querySelector(selector)
  if (row?.getClientRects().length) return row
 }
}
function revealCurrent() {
 const link = currentRow()
 if (!link || !nav.clientHeight) return
 const bounds = nav.getBoundingClientRect()
 const rect = link.getBoundingClientRect()
 if (rect.top < bounds.top || rect.bottom > bounds.bottom) nav.scrollTop += rect.top - bounds.top - nav.clientHeight * .32
}
function updateHere() {
 if (!here) return
 const link = nav.querySelector('[aria-current]')
 // 접힌 목록 안의 현재 절은 보이지 않는 것으로 본다.
 const selected = link?.getClientRects().length ? link.getBoundingClientRect() : null
 const bounds = nav.getBoundingClientRect()
 here.hidden = !nav.clientHeight || !!(selected && selected.top >= bounds.top && selected.bottom <= bounds.bottom)
}
function drawOutline() {
 const query = normalize(shelfQuery?.value.trim() ?? '')
 const scroll = nav.scrollTop
 const opening = frontMatter.filter(item => normalize(item.title).includes(query))
  .map(item => `<a class="toc-intro" href="${bookPath(item.id)}"${current === item ? ' aria-current="page"' : ''}>${esc(item.title)}</a>`).join('')
 nav.innerHTML = outline({
  parts: outlineParts, activePart: current.partNumber, activeChapter: current.chapterNumber, query, opening,
  isOpen: (kind, number) => kind === 'part' ? !closedParts.has(number) : openChapters.has(number),
  matches: (item, q) => sectionIndex(item).outline.includes(q), href: item => bookPath(item.id),
  progress: features.progress ? item => ({id: item.id, label: item.label + ' ' + item.title, read: read.has(item.id)}) : null,
  link: item => `<a href="${bookPath(item.id)}" data-section="${esc(item.id)}"${item === current ? ' aria-current="page"' : ''}>
   <small>${esc(item.label)}</small><span>${esc(item.title)}${features.bookmark && bookmarks.has(item.id) ? bookmarkMark : ''}</span></a>`
 })
 // 다시 그려도 보던 위치를 지키고, 현재 절이 화면 밖일 때만 옮긴다.
 nav.scrollTop = query ? 0 : scroll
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
function basicsMenu(section) {
 const extra = extension.basics?.(section) ?? ''
 const topics = linked(section.prerequisites)
 if (!topics.length) return extra || '<p>등록된 선수 지식이 없습니다.</p>'
 return extra + `<nav class="basics-list" aria-label="선수 지식"><b>선수 지식</b>
  ${topics.map(item => `<a href="${bookPath(item.id)}">${sectionTitle(item)} ${I('chev', 16)}</a>`).join('')}</nav>`
}
function showBasics(content, link) {
 const [route, raw] = link.hash.slice(1).split('/')
 if (route !== 'book') return extension.showBasics(content, link)
 const section = byId.get(decodeURIComponent(raw))
 content.innerHTML = `<article class="reading textbook" data-lesson="${esc(section.id)}">
  <h1>${sectionTitle(section)}</h1>${section.html}</article>`
 prepareCodeBlocks(content, extension.codeCaption)
 restoreExperiments(content, section.id)
}
function activityHTML(section, selector) {
 const template = document.createElement('template')
 template.innerHTML = section.html
 return [...template.content.querySelectorAll(selector)].map(node => node.outerHTML).join('')
}

// 기존 교재의 첫 실험 저장 키를 유지하며 같은 절의 다른 실험은 별도로 저장한다.
function experimentKey(id, number) {
 return 'experiment:' + id + (number ? ':' + number : '')
}
function restoreExperiments(root, id) {
 root.querySelectorAll(blocks.experiment).forEach((figure, number) => {
  const index = load(experimentKey(id, number))
  if (Number.isInteger(index)) selectChoice(figure, index)
 })
}
function selectChoice(figure, index) {
 const choices = figure.querySelectorAll('[data-atlas-choice]')
 if (!choices[index]) return
 choices.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)))
 figure.querySelectorAll('[data-atlas-feedback]').forEach((node, i) => { node.hidden = i !== index })
}
function saveExperiment(button) {
 const parent = button.closest('[data-lesson],[data-book-id]')
 if (!parent) return
 const id = parent.dataset.lesson ?? parent.dataset.bookId
 const number = [...parent.querySelectorAll(blocks.experiment)].indexOf(button.closest(blocks.experiment))
 if (number < 0) return
 const index = Number(button.dataset.atlasChoice)
 store(experimentKey(id, number), index, true)
 document.querySelectorAll('[data-lesson],[data-book-id]').forEach(node => {
  if ((node.dataset.lesson ?? node.dataset.bookId) !== id) return
  const figure = node.querySelectorAll(blocks.experiment)[number]
  if (figure) selectChoice(figure, index)
 })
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
  basics: () => basicsMenu(current),
  words: () => {
   const related = toolLinks('관련 개념', [...current.related, ...current.prerequisites]) + toolLinks('응용', current.applications)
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
 const panel = toolTab === 'experiment' && activities.experiment
  ? activityTools('experiment', '본문 실험으로 이동') + activityHTML(current, blocks.experiment)
  : title + view[toolTab]()
 tools.innerHTML = toolPanel(toolTabs, toolTab, panel)
 if (toolTab === 'basics') bindBasics(tools, showBasics, 'a[href^="#foundations"],a[href^="#book/"]')
 tools.querySelector('.tool-body').dataset.lesson = current.id
 restoreExperiments(tools, current.id)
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
 const tabChanged = current !== section && (openingTabs.has(current?.id) || openingTabs.has(section.id))
 current = section
 route = bookPath(section.id)
 if (tabChanged) workspace('book', route)
 else {
  navigation.remember('book', route)
  rail.querySelector('[aria-current]').href = route
  tabs.querySelector('[aria-current]').href = route
 }
 document.title = [section.label, section.title].filter(Boolean).join(' ') + ' · ' + book.title
 showPosition(section.label ?? '', section.title)
 const bookmark = $('#book-star')
 if (bookmark) {
  bookmark.hidden = isOpening(section)
  bookmark.setAttribute('aria-pressed', bookmarks.has(section.id))
 }
 const opener = $('#open-tools')
 if (opener) opener.hidden = isOpening(section)
 if (isOpening(section)) {
  body.classList.remove('tools-pinned')
  opener?.setAttribute('aria-expanded', 'false')
  tools.replaceChildren()
  drawOutline()
  return
 }
 // 새로 들어간 장은 펼친다. 같은 장 안에서는 독자가 접어 둔 상태를 따른다.
 const entered = !sameChapter || !nav.hasChildNodes()
 if (entered) unfold(section)
 if (entered || shelfQuery?.value.trim()) drawOutline()
 else {
  nav.querySelector('[aria-current]')?.removeAttribute('aria-current')
  nav.querySelector(`[data-section="${CSS.escape(section.id)}"]`)?.setAttribute('aria-current', 'page')
  revealCurrent()
  updateHere()
 }
 drawTools()
}
function updateProgress() {
 if (features.progress) showProgress('#book-count', read.size, readCount())
}
function setRead(id, value) {
 if (value) read.add(id)
 else read.delete(id)
 updateProgress()
 store('read:' + id, value, true)
}
function toggleBookmark() {
 if (bookmarks.has(current.id)) bookmarks.delete(current.id)
 else bookmarks.add(current.id)
 const saved = bookmarks.has(current.id)
 $('#book-star').setAttribute('aria-pressed', saved)
 // 목차에서는 북마크한 절의 제목 끝에 표시한다.
 const title = nav.querySelector(`[data-section="${CSS.escape(current.id)}"] > span`)
 title?.querySelector('.toc-bookmark')?.remove()
 if (saved) title?.insertAdjacentHTML('beforeend', bookmarkMark)
 store('bookmark:' + current.id, saved, true)
}

function sectionArticle(section) {
 if (isOpening(section)) {
  const next = readingOrder[positions.get(section.id) + 1]
  const article = introArticle({
   ...section, caption: [book.title, book.subtitle].filter(Boolean).join(' · '),
   next: bookPath(next.id), nextTitle: [next.label, next.title].filter(Boolean).join(' ')
  })
  prepareCodeBlocks(article, extension.codeCaption)
  restoreExperiments(article, section.id)
  return article
 }
 const article = document.createElement('article')
 article.className = 'reading textbook'
 article.dataset.bookId = section.id
 article.setAttribute('aria-label', section.label + ' ' + section.title)
 const last = section === sections.at(-1)
 if (last) article.classList.add('atlas-last-section')
 article.innerHTML = `<div class="book-part"><b>${section.partNumber}부</b> ${esc(section.part)} ${I('chev', 14)} ${section.chapterNumber}장　${esc(section.chapter)}</div>
  <h1 tabindex="-1"><span>${esc(section.label)}</span> ${esc(section.title)}${section.subtitle ? ` <small>${esc(section.subtitle)}</small>` : ''}</h1>
  ${section.html}
  ${last && pageToGroup.has('mine') ? '<footer><a class="textlink" href="#mine">나의 학습 보기</a></footer>' : ''}`
 for (const [kind, selector] of Object.entries(blocks)) {
  if (!enabledBlock[kind]) article.querySelectorAll(selector).forEach(node => node.remove())
 }
 prepareCodeBlocks(article, extension.codeCaption)
 extension.decorateArticle?.(article, section)
 restoreExperiments(article, section.id)
 article.querySelectorAll('details').forEach((detail, i) => {
  if (openDetails.get(section.id)?.has(i)) detail.open = true
 })
 return article
}
function makeReader(section, offset) {
 pager = scrollReader({
  root: main, sections: readingOrder, start: positions.get(section.id), offset, top,
  create: sectionArticle,
  leave(node, item) {
   const indexes = [...node.querySelectorAll('details')].flatMap((detail, i) => detail.open ? [i] : [])
   openDetails.set(item.id, new Set(indexes))
  },
  change(item) {
   if (location.hash !== route) return
   followOutline(nav, () => showSection(item), updateHere)
   history.replaceState(history.state, '', route)
   queuePosition()
  }
 })
}
function currentArticle() {
 return current && main.querySelector(`[data-book-id="${CSS.escape(current.id)}"]`)
}
function jumpActivity(kind, number) {
 if (!enabledBlock[kind]) return
 const target = currentArticle()?.querySelectorAll(blocks[kind])[number]
 if (!target) return
 const focus = target.querySelector('summary') ?? target
 if (focus === target) focus.tabIndex = -1
 focus.focus({preventScroll: true})
 target.scrollIntoView({block: 'start', behavior: 'instant'})
}
function drawReader(section, offset) {
 // 목차에서 다른 절을 골라도 보던 목차 위치에서 이어 간다.
 const outlineScroll = nav?.isConnected ? nav.scrollTop : 0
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
 bindFolds(nav, rememberFold, updateHere)
 if (features.progress) bindReadToggles(nav, setRead)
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
  if (!isOpening(current)) unfold(current)
  drawOutline()
  nav.querySelector('[aria-current]')?.focus({preventScroll: true})
 }
 nav.onscroll = updateHere
 syncControls()
 updateProgress()
 showSection(section)
 if (outlineScroll) {
  nav.scrollTop = outlineScroll
  revealCurrent()
  updateHere()
 }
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
 const words = normalize(input.value.trim()).split(/\s+/).filter(Boolean)
 const hits = []
 function add(href, label, title, text) {
  const name = normalize(title)
  const full = normalize([name, label, text].join(' '))
  if (!words.every(word => full.includes(word))) return
  const rank = words.filter(word => name.includes(word)).length
  hits.push({rank, html: `<a class="result" href="${esc(href)}"><span class="tag">${esc(label)}</span>${esc(title)}</a>`})
 }
 for (const item of frontMatter) add(bookPath(item.id), '교재', item.title, '서문 ' + sectionIndex(item).text)
 for (const section of sections) {
  const {id, label, title, subtitle, summary} = section
  const name = [title, subtitle].filter(Boolean).join(' · ')
  add(bookPath(id), '교재 ' + label, name, sectionIndex(section).text + ' ' + (notes.get(id) ?? ''))
  if (features.glossary) add('#concept/' + encodeURIComponent(id), '개념 사전', name, summary)
  extension.search?.(section, add)
 }
 result.innerHTML = hits.sort((a,b) => b.rank - a.rank).map(hit => hit.html).join('') ||
  '<p role="status">검색 결과가 없습니다. 검색어를 짧게 바꿔 보세요.</p>'
}
function showSearch(trigger = document.activeElement) {
 if (!features.search || dialog.open) return
 dialog.className = 'atlas-search-dialog'
 dialog.setAttribute('aria-labelledby', 'atlas-search-title')
 dialog.innerHTML = `<header class="row spread"><h2 id="atlas-search-title">통합 검색</h2>
  ${headingButton('atlas-search-close', 'close', '검색 닫기')}</header>
  <input id="q" type="search" aria-label="교재 검색어" placeholder="교재 검색" autofocus>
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
 const selected = section ?? (isOpening(current) ? firstSection : current)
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
function drawGlossary(section) {
 main.innerHTML = `<h1 class="section-title" tabindex="-1">개념 사전</h1>
  ${features.search ? '<input type="search" class="atlas-page-search" aria-label="개념 검색" placeholder="개념 제목과 설명 검색">' : ''}
  <div class="atlas-card-grid"></div>`
 const grid = main.querySelector('.atlas-card-grid')
 const input = main.querySelector('input')
 const list = () => {
  const items = input ? matchingSections(input.value) : sections
  grid.innerHTML = items.map(section => card(section)).join('') || '<p role="status">일치하는 개념이 없습니다.</p>'
 }
 if (input) {
  input.value = section?.title ?? ''
  input.oninput = list
 }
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
 if (extension.records) {
  const resume = byId.get(prefs.last) ?? readingOrder[0]
  main.innerHTML = extension.records({resume, read, bookmarks, notes, readCount: readCount()})
  return
 }
 const lists = [
  features.bookmark && ['북마크', bookmarks, '북마크한 절이 없습니다.'],
  features.progress && ['읽음으로 표시한 절', read, '읽음으로 표시한 절이 없습니다.'],
  features.notes && ['메모', notes, '작성한 메모가 없습니다.']
 ].filter(Boolean)
 const resume = byId.get(prefs.last)
 main.innerHTML = `<h1 class="section-title" tabindex="-1">나의 학습</h1>
  ${features.resume ? `<a class="guide-resume" href="${bookPath(resume?.id ?? readingOrder[0].id)}">${I('book', 22)}
   <span><b>${resume ? '이어서 읽기' : '교재 읽기'}</b>${resume ? `　${sectionTitle(resume)}` : ''}</span>${I('arrow', 18)}</a>` : ''}
  ${features.progress ? `<div class="atlas-record-progress"><b>${readCount()}</b>
   <progress aria-label="교재 진도" max="${sections.length}" value="${read.size}"></progress></div>` : ''}
  <div class="grid2 record-columns">${lists.map(([title, items, empty]) => `<section><h2>${title} <small>${items.size}</small></h2>
   ${sections.filter(section => items.has(section.id)).map(section =>
    sectionRow(section, items === notes ? notes.get(section.id) : '')).join('') || `<p>${empty}</p>`}</section>`).join('')}</div>`
}
function drawSearchPage() {
 main.innerHTML = `<h1 class="section-title" tabindex="-1">통합 검색</h1>
  <input class="atlas-page-search" type="search" aria-label="교재 검색어" placeholder="교재 검색">
  <div class="panel atlas-page-list"></div>`
 const input = main.querySelector('input')
 const results = main.querySelector('.atlas-page-list')
 input.oninput = () => drawSearch(input, results)
 drawSearch(input, results)
}

function routeParts(hash) {
 if (openingRoutes.has(hash)) return ['book', hash.slice(1)]
 return hash.slice(1).split('/')
}
function parseLocation() {
 const [requested, raw, kind, number] = routeParts(location.hash)
 let id
 try { id = decodeURIComponent(raw ?? '') } catch {}
 const name = pageToGroup.has(requested) ? requested : 'book'
 const item = byId.get(id)
 const section = name !== 'book' && isOpening(item) ? undefined : item
 return {name, section, number: /^\d+$/.test(number) ? Number(number) : 0,
  kind: Object.hasOwn(blocks, kind) || (kind === 'memo' && features.notes) ? kind : undefined}
}
let focusNext = false
function render() {
 const {name, section, kind, number} = parseLocation()
 $('.book-basics[open]')?.close()
 closeShelf()
 if (dialog.open) dialog.close()
 savePosition()
 pager?.stop()
 pager = null
 page = name
 const reading = name === 'book'
 const selected = section ?? (reading || !isOpening(current) ? current : firstSection)
 route = reading ? bookPath(selected?.id) : '#' + name + (section ? '/' + encodeURIComponent(section.id) : '')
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
  if (kind === 'memo' && !isOpening(selected)) {
   prefs.tool = 'memo'
   drawTools()
   openTools()
   tools.querySelector('textarea')?.focus({preventScroll: true})
  } else if (kind) jumpActivity(kind, number)
  else if (focusNext) currentArticle()?.querySelector('h1').focus({preventScroll: true})
 } else {
  syncControls()
  shelf.replaceChildren()
  tools.replaceChildren()
  body.classList.remove('tools-pinned')
  nav = null
  here = null
  document.title = (tabs.querySelector('[aria-current]')?.textContent ?? '') + ' · ' + book.title
  const pages = {map: () => drawMap(section), concept: () => drawGlossary(section), lab: () => drawActivity('experiment'),
   quiz: () => drawActivity('quiz'), mine: drawRecords, search: drawSearchPage}
  if (Object.hasOwn(extension.pages ?? {}, name)) {
   extension.pages[name](main, selected, (id, number) => load(experimentKey(id, number)))
   main.querySelectorAll('[data-lesson]').forEach(node => restoreExperiments(node, node.dataset.lesson))
  } else if (selected && pages[name]) pages[name]()
  else main.innerHTML = `<h1 tabindex="-1">${esc(book.title)}</h1>${book.description ? `<p class="lead">${esc(book.description)}</p>` : ''}<p>등록된 절이 없습니다.</p>`
  window.scrollTo({top: 0, behavior: 'instant'})
  if (focusNext) main.querySelector('h1')?.focus({preventScroll: true})
 }
 focusNext = false
}

document.addEventListener('click', event => {
 const button = event.target.closest('button')
 if (button) {
  if (button.id === 'help') extension.help?.(dialog, button, cycleTab)
  if (button.matches('[data-atlas-choice]')) saveExperiment(button)
  if (button.matches('.book-practice') && button.closest('article[data-book-id]') && pager && toolTabs.some(([key]) => key === 'experiment')) {
   pager.activate(button.closest('article'))
   prefs.tool = 'experiment'
   drawTools()
   openTools(button)
  }
  if (button.id === 'atlas-search') showSearch(button)
  if (button.id === 'focus-book') toggleFocus()
  if (button.id === 'type-size') {
   prefs.large = !prefs.large
   preserve(syncControls)
   store('large', prefs.large, true)
  }
  if (button.id === 'book-star' && !isOpening(current)) toggleBookmark()
  if (button.id === 'open-tools' && !isOpening(current)) openTools()
  if (button.id === 'close-tools') closeTools()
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
 const [targetPage, id, activity] = routeParts(link.hash)
 if (!pageToGroup.has(targetPage)) return
 if (dialog.open) dialog.close()
 closeShelf()
 if (link.hash === route && !activity) {
  if (link.closest('#toc-list') || (link.closest('#workspace-pages') && isOpening(current))) {
   event.preventDefault()
   pager?.jump()
   currentArticle()?.querySelector('h1').focus({preventScroll: true})
  }
  return
 }
 focusNext = !activity
 const explicitTab = link.closest('#workspace-pages') && (openingTabs.has(current?.id) || openingRoutes.has(link.hash))
 if (id && targetPage === 'book' && !link.matches('.guide-resume') &&
     (explicitTab || !link.closest('#workspace-rail,#workspace-pages'))) {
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
