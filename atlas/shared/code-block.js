// JunyoungJung · 2026-12-16
// @highlightjs/cdn-assets 11.11.1의 es/core와 es/languages에서 교재가 쓰는 모듈만 포함한다.
import hljs from './highlight-core.min.js'
import python from './highlight-python.min.js'
import javascript from './highlight-javascript.min.js'
import bash from './highlight-bash.min.js'
import json from './highlight-json.min.js'

hljs.registerLanguage('python',python)
hljs.registerLanguage('javascript',javascript)
hljs.registerLanguage('json',json)
hljs.registerLanguage('bash',api=>{
 const grammar=bash(api)
 // 기본 Bash 문법에서 일반 텍스트로 남는 실습 명령, 환경 변수, 옵션을 구분한다.
 grammar.contains.unshift(
  {scope:'built_in',match:/\b(?:python3?|curl)\b/},
  {scope:'variable',match:/\b[A-Za-z_]\w*(?==)/},
  {scope:'attr',match:/(?<=\s)--?[\w-]+/}
 )
 return grammar
})

export function codeBlock(source,language){
 // 교재의 JSON은 `...`으로 일부를 생략하곤 한다. 문법에 어긋난 글자를 만나도 나머지는 강조한다.
 const {value}=hljs.highlight(source,{language,ignoreIllegals:true})
 return `<pre><code class="language-${language}">${value}</code></pre>`
}
