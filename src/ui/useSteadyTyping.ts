import { useEffect } from 'preact/hooks'
import type { RefObject } from 'preact'

// A practice field holds the screen still while it takes typing. With the keyboard open a phone lets the page
// scroll by the keyboard's height, and every time the keyboard changes height (its suggestion strip comes and
// goes with some letters) it scrolls the page again to keep the caret in view: the question jumped under the
// fingers. While the field has focus the page is as tall as the part of the screen above the keyboard and the
// window itself never scrolls; if the content does not fit, the app scrolls inside that part.

const LOCK = 'steady-typing'

export function useSteadyTyping(field: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = field.current, vv = window.visualViewport
    if (!el || !vv) return
    const root = document.documentElement, app = document.getElementById('app')
    let on = false
    const fit = () => {
      if (!on) return
      root.style.setProperty('--seen-h', `${Math.round(vv.height)}px`)
      // A pinch-zoomed page is the reader's own: no pulling it back.
      if (vv.scale <= 1.01 && scrollY) scrollTo(0, 0)
    }
    const lock = () => {
      if (on) return
      on = true
      const y = scrollY
      root.classList.add(LOCK)
      fit()
      if (app) app.scrollTop = y
    }
    const unlock = () => {
      if (!on) return
      on = false
      const y = app?.scrollTop ?? 0
      root.classList.remove(LOCK)
      root.style.removeProperty('--seen-h')
      scrollTo(0, y)
    }
    el.addEventListener('focus', lock)
    el.addEventListener('blur', unlock)
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    addEventListener('scroll', fit, { passive: true })
    if (document.activeElement === el) lock()
    return () => {
      el.removeEventListener('focus', lock)
      el.removeEventListener('blur', unlock)
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
      removeEventListener('scroll', fit)
      unlock()
    }
  }, [])
}
