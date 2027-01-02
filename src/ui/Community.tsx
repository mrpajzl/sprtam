import { COMMUNITY, INSTAGRAM } from '../about'
import { IArrow } from './icons'

// The Discord community (COMMUNITY in src/about.ts) with Discord's mark, so it is recognisable everywhere it shows:
// a row (Domů, Já), a button (O aplikaci) and an inline link (after a report). Instagram (INSTAGRAM) has the same row
// and button. server/pages.ts draws the same rows.

export const IDiscord = () => (
  <svg class="discord-mark" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={COMMUNITY.mark} /></svg>
)

export function CommunityRow({ class: c = '' }: { class?: string }) {
  return (
    <a class={`row discord-key ${c}`} style={COMMUNITY.style} href={COMMUNITY.href} target="_blank" rel="noopener">
      <span class="skey m"><IDiscord /></span>
      <span class="txt"><b>{COMMUNITY.label}</b><small>{COMMUNITY.hint}</small></span><IArrow />
    </a>
  )
}

export const IInstagram = () => (
  <svg class="instagram-mark" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={INSTAGRAM.mark} /></svg>
)

export function InstagramRow({ class: c = '' }: { class?: string }) {
  return (
    <a class={`row instagram-key ${c}`} style={INSTAGRAM.style} href={INSTAGRAM.href} target="_blank" rel="noopener">
      <span class="skey m"><IInstagram /></span>
      <span class="txt"><b>{INSTAGRAM.label}</b><small>{INSTAGRAM.hint}</small></span><IArrow />
    </a>
  )
}
