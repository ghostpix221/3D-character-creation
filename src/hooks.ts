import {useEffect, useRef} from 'react'
export function useOutside(close:()=>void){
 const ref=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  const away=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))close()}
  document.addEventListener('pointerdown',away)
  return()=>document.removeEventListener('pointerdown',away)
 },[close]);return ref
}
