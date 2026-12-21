// 정준영 · 2026-12-18
// @highlightjs/cdn-assets 11.11.1의 es/core와 es/languages에서 교재가 쓰는 모듈만 포함한다.
import {cycleTab} from './shelf.js'
import hljs from './highlight-core.min.js'
import python from './highlight-python.min.js'
import javascript from './highlight-javascript.min.js'
import bash from './highlight-bash.min.js'
import json from './highlight-json.min.js'
import kotlin from './highlight-kotlin.min.js'
import swift from './highlight-swift.min.js'
import java from './highlight-java.min.js'
import xml from './highlight-xml.min.js'
import sql from './highlight-sql.min.js'

hljs.registerLanguage('python',python)
hljs.registerLanguage('javascript',javascript)
hljs.registerLanguage('json',json)
hljs.registerLanguage('swift',swift)
hljs.registerLanguage('java',java)
hljs.registerLanguage('xml',xml)
hljs.registerLanguage('bash',api=>{
 const grammar=bash(api)
 // 기본 Bash 문법에서 일반 텍스트로 남는 실습 명령, 환경 변수, 옵션을 구분한다.
 grammar.contains.unshift(
  // 행 첫머리의 실행 파일
  {scope:'built_in',match:/^[ \t]*(?:[./\w-]+\/)?[\w-]+(?=\s|$)/},
  {scope:'built_in',match:/\b(?:python3?|curl)\b/},
  {scope:'variable',match:/\b[A-Za-z_]\w*(?==)/},
  {scope:'attr',match:/(?<=\s)--?[\w-]+/}
 )
 return grammar
})

hljs.registerLanguage('kotlin',api=>{
 const grammar=kotlin(api)
 // Compose 호출과 이름 있는 인자는 함수 선언 없이 한 줄만 인용할 때도 구분한다.
 grammar.contains.push(
  {scope:'title.function',match:/\b(?!if\b|for\b|while\b|when\b|catch\b)[a-zA-Z_]\w*(?=\s*\()/},
  {scope:'attr',match:/\b[a-z_]\w*(?=\s*=(?!=))/},
  {scope:'type',match:/\b[A-Z]\w*\b/}
 )
 return grammar
})
hljs.registerLanguage('sql',api=>{
 const grammar=sql(api)
 grammar.keywords.keyword.push('pragma') // SQLite 설정 조회
 return grammar
})
// 실행 로그와 자막을 인용한 text 블록에서는 시각, 구간, 필드명과 값만 구분한다.
hljs.registerLanguage('text',()=>({
 contains:[
  {scope:'meta',match:/\b(?:\d{2,}:)?\d{2}:\d{2}(?:\.\d{3})?\b/},
  {scope:'operator',match:/-->/},
  {scope:'attr',match:/\b[a-zA-Z_]\w*(?==)/},
  {scope:'literal',match:/\b(?:true|false|null)\b/},
  {scope:'number',match:/\b\d+(?:\.\d+)?(?:ms|s)?\b/}
 ]
}))

export function codeBlock(source,language){
 // 교재의 JSON은 `...`으로 일부를 생략하곤 한다. 문법에 어긋난 글자를 만나도 나머지는 강조한다.
 const {value}=hljs.highlight(source,{language,ignoreIllegals:true})
 return `<pre><code class="language-${language}">${value}</code></pre>`
}

function action(label, handler) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  button.addEventListener('click', handler)
  return button
}

// 번호는 빈 요소에 그린다. 문자열과 여러 줄 주석의 강조 범위, 원래 개행 문자를 보존한다.
function numberLines(code, start) {
  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT)
  const length = code.textContent.length
  let offset = 0
  let line = start
  function marker() {
    const span = document.createElement('span')
    span.dataset.line = line++
    span.setAttribute('aria-hidden', 'true')
    return span
  }
  code.prepend(marker())
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const end = node.data.indexOf('\n') + 1
    offset += end || node.length
    if (!end || offset === length) continue
    const rest = node.splitText(end)
    rest.before(marker())
  }
  code.style.setProperty('--digits', Math.max(2, String(line - 1).length) + 'ch')
  return line - start
}

function copyButton(code) {
  const copy = action('복사', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent)
      copy.textContent = '복사됨'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(code)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      copy.textContent = '선택됨'
    }
    setTimeout(() => { copy.textContent = '복사' }, 2200)
  })
  copy.setAttribute('aria-live', 'polite')
  return copy
}

function iconButton(label, path, handler) {
  const button = action('', handler)
  button.title = label
  button.setAttribute('aria-label', label)
  button.innerHTML = `<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="${path}"/>
  </svg>`
  return button
}

function wrapButton(pre) {
  const button = iconButton('줄바꿈', 'M3 5h18M3 11h14a4 4 0 0 1 0 8h-4m3-3-3 3 3 3M3 18h5', () => {
    button.setAttribute('aria-pressed', pre.classList.toggle('atlas-wrap'))
  })
  button.setAttribute('aria-pressed', pre.classList.contains('atlas-wrap'))
  return button
}

function expandCode(pre, title) {
  const dialog = document.createElement('dialog')
  dialog.className = 'atlas-code-viewer'
  dialog.setAttribute('aria-label', title)
  const header = document.createElement('header')
  const name = document.createElement('span')
  name.textContent = title
  const clone = pre.cloneNode(true)
  clone.tabIndex = 0
  header.append(name, copyButton(clone.querySelector('code')), wrapButton(clone), action('닫기', () => dialog.close()))
  dialog.append(header, clone)
  dialog.onkeydown = event => {
    event.stopPropagation()
    cycleTab(event, dialog)
  }
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
}

const aliases = new Map([
  ['py', 'python'], ['js', 'javascript'], ['mjs', 'javascript'],
  ['sh', 'bash'], ['shell', 'bash'], ['zsh', 'bash'], ['kt', 'kotlin'], ['kts', 'kotlin']
])

function prepareCode(code, formatCaption) {
  const pre = code.parentElement
  let figure = pre.closest('figure.atlas-code')
  if (figure?.querySelector('button')) return
  if (!figure) {
    figure = document.createElement('figure')
    figure.className = 'atlas-code'
    pre.replaceWith(figure)
    figure.append(document.createElement('figcaption'), pre)
  }
  const caption = figure.querySelector('figcaption')
  const file = figure.dataset.file
  const label = [...code.classList].find(name => name.startsWith('language-'))?.slice(9)
  const key = (label ?? file?.split('.').pop())?.toLowerCase()
  const language = aliases.get(key) ?? key
  const grammar = language && hljs.getLanguage(language)
  if (grammar) {
    code.classList.add('language-' + language)
    code.innerHTML = hljs.highlight(code.textContent, {language, ignoreIllegals: true}).value
  }
  const name = document.createElement('span')
  const title = file?.split('/').pop() || grammar?.name || label || '코드'
  name.textContent = formatCaption?.({file, language, title}) ?? title
  name.title = caption.textContent || name.textContent
  const lines = numberLines(code, Number(figure.dataset.start ?? 1))
  pre.classList.add('atlas-wrap')
  const wrap = wrapButton(pre)
  const expand = iconButton('넓게 보기', 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
    () => expandCode(pre, name.title))
  expand.setAttribute('aria-haspopup', 'dialog')
  wrap.hidden = expand.hidden = true
  caption.replaceChildren(name, copyButton(code), wrap, expand)
  // 본문 폭이나 글자 크기가 바뀌면 실제로 줄이 접히는지 다시 확인한다.
  new ResizeObserver(() => {
    const lineHeight = parseFloat(getComputedStyle(code).lineHeight)
    const wide = code.offsetHeight > lines * lineHeight + 1 || pre.scrollWidth > pre.clientWidth + 1
    wrap.hidden = !wide
    expand.hidden = !wide && lines < 12
  }).observe(pre)
}

// 기본 리더와 별도 출판 모듈이 원고를 DOM에 넣은 뒤 같은 처리를 쓸 수 있다.
export function prepareCodeBlocks(root, formatCaption) {
  root.querySelectorAll('pre > code').forEach(code => prepareCode(code, formatCaption))
}
