import { useState } from 'react'
import { ChevronDown } from 'lucide-react'

// Only the rendered window is bounded. Counts, downloads and the selected
// evidence always refer to the entire filtered result set.
export function useWindow(key:string,total:number,step=36) {
  const [window,update]=useState({key,limit:step})
  const limit=window.key===key ? window.limit : step
  if (window.key!==key) update({key,limit})
  const more=total>limit && <div className="window-more">
    <button className="secondary" onClick={()=>update({key,limit:limit+step})}>
      查看更多（剩余 {total-limit} 条）<ChevronDown size={16}/>
    </button>
  </div>
  return {limit,more}
}
