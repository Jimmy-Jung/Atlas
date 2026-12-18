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
export function outline({parts, activePart, activeChapter, query, matches, href, link, opening = ''}) {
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
    ${items.length ? `<div class="toc-sections">${items.map(link).join('')}</div>` : ''}`
  }).join('')
  if (!rows) return ''
  return `<div class="toc-part"><a class="toc-heading-link${part.number === activePart ? ' current' : ''}" href="${esc(href(part.chapters[0].items[0]))}">
   <small>${part.number}부</small><span>${esc(part.title)}</span></a>${rows}</div>`
 }).join('') || '<p>일치하는 절이 없습니다.</p>'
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
