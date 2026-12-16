// JunyoungJung · 2026-12-14
// 절을 앞에 추가하거나 제거할 때 기준 절의 화면상 위치를 보존한다.
export function scrollReader({root,viewport=window,sections,start,offset=0,top,create,leave,change}){
 const nodes=new Map()
 let current=start,frame,anchor,width
 const position=()=>nodes.get(current).getBoundingClientRect().top
 const move=delta=>viewport.scrollBy({top:delta,behavior:'instant'})
 function fill(){
  const low=Math.max(0,current-2),high=Math.min(sections.length-1,current+2)
  for(let i=low;i<=high;i++){
   if(nodes.has(i))continue
   const article=create(sections[i])
   nodes.set(i,article)
   root.insertBefore(article,i>low?nodes.get(i-1).nextSibling:root.firstChild)
  }
  for(const [i,article] of nodes){
   if(i>=low&&i<=high)continue
   leave(article,sections[i])
   article.remove()
   nodes.delete(i)
  }
 }
 // 크기가 바뀌어 앞 절의 줄 수가 달라져도 같은 문단을 기준으로 맞춘다.
 function remember(){
  width=root.clientWidth
  const article=nodes.get(current)
  const edge=top()
  const point=[...article.children].find(el=>el.getBoundingClientRect().bottom>edge)??article
  anchor={point,y:point.getBoundingClientRect().top-edge}
 }
 function restore(){
  move(anchor.point.getBoundingClientRect().top-top()-anchor.y)
 }
 function update(){
  if(width!==root.clientWidth)restore()

  const line=top()+Math.min(145,innerHeight*.18)
  let next=current
  while(nodes.has(next+1)&&nodes.get(next+1).getBoundingClientRect().top<=line)next++
  while(nodes.has(next-1)&&nodes.get(next).getBoundingClientRect().top>line)next--
  if(current===next){remember();return}
  current=next
  const before=position()
  fill()
  move(position()-before)
  change(sections[current])
  remember()
 }
 function schedule(){
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(update)
 }
 root.replaceChildren()
 fill()
 function jump(y=0){
  move(position()-top()+Math.min(y,nodes.get(current).offsetHeight-160))
  remember()
 }
 jump(offset)
 window.addEventListener('resize',schedule)
 viewport.addEventListener('scroll',schedule,{passive:true})
 return {
  jump,
  offset:()=>top()-position(),
  activate(article){
   if(article===nodes.get(current))return
   move(article.getBoundingClientRect().top-top())
   update()
  },
  preserve(action){
   remember()
   action()
   restore()
   remember()
  },
  stop(){
   window.removeEventListener('resize',schedule)
   viewport.removeEventListener('scroll',schedule)
   cancelAnimationFrame(frame)
   for(const [i,node] of nodes)leave(node,sections[i])
  }
 }
}
