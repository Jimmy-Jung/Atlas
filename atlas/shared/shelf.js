// JunyoungJung · 2026-12-15
import {icon} from './icons.js?v=7'

const $=selector=>document.querySelector(selector)

// 닫힌 details나 숨겨진 검색창 등, 현재 Tab 이동 대상이 아닌 요소를 건너뛴다.
export function cycleTab(e,panel){
 if(e.key!=='Tab')return
 const items=[...panel.querySelectorAll('a[href],button,select,input,textarea,summary,[tabindex]')]
  .filter(el=>el.tabIndex>=0&&!el.disabled&&el.getClientRects().length)
 const first=items[0],last=items.at(-1)
 if(e.target!==(e.shiftKey?first:last))return
 e.preventDefault()
 const next=e.shiftKey?last:first
 next.focus()
}

let overlay
export function openOverlay(panel,trigger,returnTo=trigger){
 overlay={panel,trigger,returnTo}
 const shelf=$('#shelf')
 document.body.classList.add(panel===shelf?'toc-open':'tools-open')
 $('.page').inert=$('#workspace-rail').inert=true
 shelf.inert=panel!==shelf
 trigger.setAttribute('aria-expanded','true')
 panel.onkeydown=e=>cycleTab(e,panel)
}

// 브라우저가 미디어 쿼리 변경을 알리기 전에 숨은 요소에서 초점을 해제할 수도 있다.
export function trackPanel(panel,trigger){
 trigger.setAttribute('aria-controls',panel.id)
 trigger.setAttribute('aria-expanded',!!panel.getClientRects().length)
 panel.addEventListener('focusout',onPanelBlur)
 trigger.addEventListener('focusout',onPanelBlur)
}

function onPanelBlur({target,currentTarget,relatedTarget}){
 if(relatedTarget||!target.isConnected||target.getClientRects().length)return
 const id=currentTarget.getAttribute('aria-controls')||currentTarget.id
 requestAnimationFrame(()=>{
  const trigger=$(`button[aria-controls="${id}"]`)
  if(document.activeElement===document.body&&trigger)focusVisible($('#'+id),trigger,target)
 })
}

// 화면 폭을 바꿀 때 고정 패널과 여는 버튼 중 실제로 보이는 쪽으로 초점을 넘긴다.
export function resizePanel(panel,trigger,narrow){
 const active=document.activeElement
 if(!trigger)return
 if(overlay?.panel===panel){
  if(narrow)return
  closeShelf()
 }
 trigger.setAttribute('aria-expanded',!!panel.getClientRects().length)
 focusVisible(panel,trigger,active)
}

function focusVisible(panel,trigger,active){
 const visible=!!panel.getClientRects().length
 if(!visible&&panel.contains(active))trigger.focus({preventScroll:true})
 if(visible&&(active===trigger||panel.contains(active)&&!active.getClientRects().length)){
  const next=panel.querySelector('[aria-current]')??panel.querySelector('button')
  next?.focus({preventScroll:true})
 }
}

export function closeShelf(){
 if(!overlay)return
 const {panel,trigger,returnTo}=overlay
 overlay=null
 panel.onkeydown=null
 document.body.classList.remove('toc-open','tools-open')
 $('.page').inert=$('#workspace-rail').inert=$('#shelf').inert=false
 trigger.setAttribute('aria-expanded','false')
 ;(returnTo.isConnected?returnTo:trigger).focus({preventScroll:true})
}

export function showPosition(number,title){
 const position=$('.reading-position')
 position.textContent=position.title=number+' '+title
}

export function showProgress(counter,value,text){
 const bar=$('#shelf progress')
 $(counter).textContent=text
 bar.value=value
 bar.setAttribute('aria-valuetext',text)
}

export function setupShelf({label,search='',query='',footer,reveal}){
 const shelf=$('#shelf')
 shelf.setAttribute('aria-label',label+' 탐색')
 shelf.innerHTML=`<div class="shelf-title"><b>${label} 목차</b>${search}
   <button id="toc-close" class="icon" aria-label="목차 닫기" title="목차 닫기">${icon('close',19)}</button></div>
  ${query}<nav id="toc-list" aria-label="${label} 목차"></nav>
  <div class="shelf-bottom">${footer}</div>`
 $('#page-controls').insertAdjacentHTML('afterbegin',
  `<button id="toc-toggle">${icon('book',19)} 목차</button>
   <span class="reading-position"></span>`)
 trackPanel(shelf,$('#toc-toggle'))
 $('#toc-toggle').onclick=e=>{
  openOverlay(shelf,e.currentTarget)
  reveal()
  $('#toc-close').focus({preventScroll:true})
 }
 $('#toc-close').onclick=closeShelf
 return $('#toc-list')
}
