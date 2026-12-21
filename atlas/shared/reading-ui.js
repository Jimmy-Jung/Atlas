// JunyoungJung · 2026-12-16 · 교재는 주소와 내용을 제공하고 Atlas는 공통 화면을 그린다.
import {esc} from './html.js'
import {icon} from './icons.js'
import {cycleTab} from './shelf.js'

export function createNavigation(groups, title, {help = '', aliases = {}} = {}) {
 const rail = document.querySelector('#workspace-rail')
 const tabs = document.querySelector('#workspace-pages')
 const routes = new Map()
 const groupFor = page => groups.find(group => group.pages.some(([id]) => id === page))
 const category = page => Object.hasOwn(aliases, page) ? aliases[page] : page
 function remember(page, hash) {
  const group = groupFor(category(page))
  if (group) routes.set(group, hash)
 }
 function show(page, hash, links = {}, activeTab = page) {
  const active = category(activeTab)
  const selected = groupFor(active) ?? groups[0]
  routes.set(selected, hash)
  if (!rail.children.length) {
   rail.innerHTML = `<img width="34" height="34" src="mark.svg" alt="${esc(title)}">` +
    groups.map(group => `<a>${icon(group.icon,21)}<span>${esc(group.title)}</span></a>`).join('') + help
  }
  rail.querySelectorAll('a').forEach((a, i) => {
   const group = groups[i]
   a.href = routes.get(group) ?? '#' + group.pages[0][0]
   if (group === selected) a.setAttribute('aria-current', 'page')
   else a.removeAttribute('aria-current')
  })
  tabs.setAttribute('aria-label', selected.title + ' 메뉴')
  tabs.innerHTML = selected.pages.map(([id, label]) =>
   `<a href="${esc(links[id] ?? '#' + id)}"${id === active ? ' aria-current="page"' : ''}><span>${esc(label)}</span></a>`).join('')
  const current = tabs.querySelector('[aria-current]')
  if (current && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = current.offsetLeft - (tabs.clientWidth - current.offsetWidth) / 2
  document.body.dataset.page = page
  return current?.textContent
 }
 return {remember, show}
}

export function introArticle({id, title, caption, html, next, nextTitle}) {
 const article = document.createElement('article')
 article.className = 'reading textbook book-intro'
 article.dataset.bookId = id
 article.innerHTML = `<div class="book-part">${esc(caption)}</div><h1 tabindex="-1">${esc(title)}</h1>${html}
  <a class="textlink" href="${esc(next)}">${esc(nextTitle)} ${icon('arrow',16)}</a>`
 return article
}

// 절 데이터의 형태와 검색어 확장은 교재가 정한다. 검색 중에는 다른 장의 절도 보인다.
export function outline({parts, activePart, activeChapter, query, matches, href, link, progress, opening = ''}) {
 function row(item) {
  const anchor = link(item)
  if (!progress) return anchor
  const {id, label, read} = progress(item)
  return `<div class="toc-row"><button type="button" class="read-toggle" data-read-id="${esc(id)}"
   aria-label="${esc(label)} 읽음" aria-pressed="${read}" title="${readTitle(read)}">${icon('check', 16)}</button>${anchor}</div>`
 }
 const q = query.trim().normalize('NFC').toLowerCase()
 const number = q.match(/^(\d+)\s*([부장])$/)
 return opening + parts.map(part => {
  const rows = part.chapters.map(ch => {
   const current = ch.number === activeChapter
   const items = q ? ch.items.filter(item => number
    ? (number[2] === '부' ? part.number : ch.number) === Number(number[1])
    : matches(item, q)) : current ? ch.items : []
   if (q && !items.length) return ''
   return `<a data-chapter="${ch.number}" class="toc-chapter${current ? ' current' : ''}" href="${esc(href(ch.items[0]))}">
    <small>${ch.number}장</small><span>${esc(ch.title)}</span></a>
    ${items.length ? `<div class="toc-sections">${items.map(row).join('')}</div>` : ''}`
  }).join('')
  if (!rows) return ''
  return `<div class="toc-part"><a class="toc-heading-link${part.number === activePart ? ' current' : ''}" href="${esc(href(part.chapters[0].items[0]))}">
   <small>${part.number}부</small><span>${esc(part.title)}</span></a>${rows}</div>`
 }).join('') || '<p>일치하는 절이 없습니다.</p>'
}

// 본문을 스크롤할 때만 목차가 따라간다. 주소와 현재 절은 애니메이션 전에 갱신한다.
export function followOutline(nav, update, updateHere) {
 const previous = nav.querySelector('a[aria-current]')
 if (!previous || !nav.clientHeight || document.querySelector('#toc-query')?.value.trim() ||
     matchMedia('(prefers-reduced-motion: reduce)').matches) return update()

 const before = previous.getBoundingClientRect()
 const scroll = nav.scrollTop
 const outgoing = previous.closest('.toc-sections')
 const chapter = outgoing?.previousElementSibling?.dataset.chapter
 // 펼치는 중에 방향을 바꾸면 두 목록 모두 현재 보이는 높이에서 이어 간다.
 const folding = nav.querySelector('.toc-sections[inert]')
 const foldingChapter = folding?.previousElementSibling.dataset.chapter
 const foldingFrame = folding && listFrame(folding)
 const outgoingFrame = outgoing && listFrame(outgoing)
 update()
 const current = nav.querySelector('a[aria-current]')
 if (!current || current === previous) return

 // 새 목록의 최종 위치를 먼저 측정한다. 화면 안의 절은 그대로 두고 가장자리에서만 따라간다.
 const bounds = nav.getBoundingClientRect()
 const rect = current.getBoundingClientRect()
 const y = rect.top - bounds.top + nav.scrollTop
 const inset = Math.min(72, nav.clientHeight * .15)
 const desired = Math.max(y + rect.height + inset - nav.clientHeight, Math.min(scroll, y - inset))
 const target = Math.max(0, Math.min(nav.scrollHeight - nav.clientHeight, desired))
 const incoming = current.closest('.toc-sections')
 if (outgoing === incoming) {
  const delta = before.top - bounds.top + scroll - y
  if (Math.abs(delta) < nav.clientHeight / 2) {
   current.style.setProperty('--toc-from', `translateY(${delta}px) scaleY(${before.height / rect.height})`)
  }
 } else {
  const motions = []
  // 교체된 절 목록은 접히는 동안에만 남겨 두고 탭 탐색과 읽음 처리에서 제외한다.
  const heading = chapter && nav.querySelector(`[data-chapter="${CSS.escape(chapter)}"]`)
  if (heading) {
   previous.removeAttribute('aria-current')
   outgoing.inert = true
   heading.after(outgoing)
   const closing = animateSections(outgoing, outgoingFrame, collapsed)
   motions.push(closing.finished)
  }
  if (incoming) {
   const resume = foldingChapter === incoming.previousElementSibling.dataset.chapter
   const opening = animateSections(incoming, resume ? foldingFrame : collapsed, listFrame(incoming))
   motions.push(opening.finished)
  }
  // 전환 중에는 절이 목차 밖에 잠깐 놓일 수 있다.
  Promise.allSettled(motions).then(() => {
   if (heading) outgoing.remove()
   if (nav.isConnected && current.isConnected) updateHere()
  })
 }
 nav.scrollTop = scroll
 if (Math.abs(nav.scrollTop - target) > 1) nav.scrollTo({top: target, behavior: 'smooth'})
}

const collapsed = {height: '0px', marginBlock: '0px', opacity: 0}

function listFrame(list) {
 const {height, marginBlock, opacity} = getComputedStyle(list)
 return {height, marginBlock, opacity}
}

function animateSections(list, from, to) {
 // 왼쪽으로 내민 체크 버튼은 자르지 않는다.
 const frames = [from, to].map(frame => ({...frame, clipPath: 'inset(0 -12px)'}))
 return list.animate(frames, {duration: 240, easing: 'cubic-bezier(.38,0,.2,1)', fill: to === collapsed ? 'forwards' : 'none'})
}

const readTitle = read => read ? '읽음 표시 취소' : '읽음으로 표시'

// 링크와 별개인 버튼을 갱신해 목차 위치와 키보드 초점을 유지한다.
export function bindReadToggles(nav, setRead) {
 nav.addEventListener('click', event => {
  const button = event.target.closest('button[data-read-id]')
  if (!button) return
  const read = button.getAttribute('aria-pressed') !== 'true'
  setRead(button.dataset.readId, read)
  button.setAttribute('aria-pressed', read)
  button.title = readTitle(read)
 })
}

export function toolPanel(tabs, selected, content) {
 return `<header class="row spread"><b>학습 도구</b>
  <button id="close-tools" class="icon" aria-label="학습 도구 접기" title="학습 도구 접기">${icon('close',19)}</button></header>
  <div class="book-tabs">${tabs.map(([id, glyph, label]) =>
   `<button data-tab="${esc(id)}" aria-pressed="${id === selected}">${icon(glyph,15)}${esc(label)}</button>`).join('')}</div>
  <div class="tool-body">${content}</div>`
}

// 학습 도구에서 연 주제만 모달 안에서 탐색한다. 새 탭으로 여는 링크 동작은 유지한다.
export function bindBasics(tools, render, follow = 'a[href^="#foundations"]') {
 const plain = e => !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
 for (const link of tools.querySelectorAll('.basics-list a')) {
  link.setAttribute('aria-haspopup', 'dialog')
  link.onclick = e => {
   if (!plain(e)) return
   e.preventDefault()
   e.stopPropagation()
   open(link)
  }
 }
 function open(trigger) {
  const dialog = document.createElement('dialog')
  dialog.className = 'book-basics'
  dialog.innerHTML = `<header class="row spread"><b>기초 지식</b>
   <button class="icon" aria-label="닫기" autofocus>${icon('close', 21)}</button></header>
   <div class="basics-content"></div>`
  const content = dialog.lastElementChild
  const close = dialog.querySelector('button')
  function show(link) {
   dialog.setAttribute('aria-label', link.textContent.trim())
   render(content, link)
   content.scrollTop = 0
  }
  close.onclick = () => dialog.close()
  content.onclick = e => {
   const link = e.target.closest('a[href]')
   if (!link || !plain(e)) return
   if (!link.matches(follow)) return dialog.close()
   e.preventDefault()
   e.stopPropagation()
   show(link)
   close.focus({preventScroll: true})
  }
  dialog.onkeydown = e => {
   e.stopPropagation()
   cycleTab(e, dialog)
  }
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  show(trigger)
  trigger.focus({preventScroll: true})
  dialog.showModal()
 }
}
