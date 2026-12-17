import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Ellipsis } from 'lucide-react'

// Non-modal, labelled groups of ordinary buttons. Keep native Tab order,
// dismiss on outside interaction, restore focus on Escape.
export function Disclosure({ label, trigger, children, className = '', active = false }: {
  label:string
  trigger?:ReactNode
  children:ReactNode
  className?:string
  active?:boolean
}) {
  const [shown, set] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    if (!shown) return
    const place = () => {
      const element = list.current
      const rect = button.current?.getBoundingClientRect()
      if (!element || !rect) return
      const below = innerHeight - rect.bottom - 18
      const above = rect.top - 18
      const flip = below < element.scrollHeight && above > below
      element.toggleAttribute('data-above',flip)
      element.style.maxHeight = Math.max(96,Math.min(530,flip ? above : below)) + 'px'
    }
    place()
    window.addEventListener('resize',place)
    window.addEventListener('scroll',place,{passive:true})
    return () => {
      window.removeEventListener('resize',place)
      window.removeEventListener('scroll',place)
    }
  },[shown])
  useEffect(() => {
    if (!shown) return
    const outside = (e:Event) => {
      if (!ref.current?.contains(e.target as Node)) set(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        set(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('focusin',outside)
    document.addEventListener('keydown',escape)
    return () => {
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('focusin',outside)
      document.removeEventListener('keydown',escape)
    }
  },[shown])
  return <div className={'disclosure '+className} ref={ref}>
    <button className={'disclosure-trigger' + (active ? ' active' : '')} type="button" ref={button}
      title={label} aria-label={label} aria-expanded={shown} aria-controls={shown ? id : undefined} onClick={() => set(!shown)}>
      {trigger ?? <Ellipsis size={20}/>}
    </button>
    {shown && <div ref={list} className="disclosure-body" role="group" aria-label={label} id={id} onClick={e=>{
      if ((e.target as Element).closest('button')) {
        set(false)
        button.current?.focus()
      }
    }}>{children}</div>}
  </div>
}
