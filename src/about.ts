// What Šprtám is and how it works, in a few lines. One text for the app's /o-aplikaci screen
// (src/screens/About.tsx) and the page the server renders (server/pages.ts). Inline markup as in content.

import { CONTENT_AUTHOR, JOIN_URL, MODERATORS_URL } from './content/verified'

// The community on Discord (server Šprtám.cz). A permanent invite to #vítej; Discord itself asks for 13+, so every
// link says so. Linked from /o-aplikaci, Já and the thank-you after a report – a plain link, nothing is tracked.
export const COMMUNITY = {
  href: 'https://discord.gg/X7FwseUtP2',
  label: 'Komunita na Discordu',
  hint: 'otázky, nápady, chyby · od 13 let',
  /** Discord's own mark (24×24, filled) and colour, so the link is recognisable at a glance – as Discord asks. */
  mark: 'M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z',
  style: '--c: #5865f2; --on-c: #fff',
}

export const ABOUT = {
  title: 'O aplikaci',
  description: 'Co je Šprtám a jak funguje: vysvětlení, procvičování a doporučení, co zopakovat. Zdarma, bez účtů, bez reklam a bez sledování.',
  lead: '**Šprtám** je na opakování učiva od 1. třídy ZŠ po 4. ročník gymnázia a odborných předmětů středních odborných škol. Je zdarma, nemá účty ani reklamy a nic o tobě nesbírá.',
  sections: [
    {
      title: 'Jak to funguje',
      items: [
        '**Vyber si ročník a téma.** Každé téma je vysvětlené dvěma různými způsoby, od úplných základů.',
        '**Procvič si ho:** rychlý kvíz, opakování, písemka se známkou nebo slovním hodnocením, zkoušení nahlas.',
        '**Podívej se do „Na řadě“.** Podle výsledků ti Šprtám řekne, co zopakovat, co ti nejde a na čem z nižšího ročníku to stojí.',
        '**Slovíčka** s výslovností: angličtina od A1 do C1, němčina, francouzština a španělština od A1 do B1.',
      ],
    },
    {
      title: 'Soukromí',
      items: [
        'Nikde se nepřihlašuješ a nic o sobě nevyplňuješ.',
        'Pokrok je jen v tomhle zařízení. Na jiné ho přeneseš přes QR kód, napřímo a šifrovaně.',
        'Nesledujeme tě. Žádné cookies, reklamy, analytika ani anonymní statistiky. Aplikace o tobě nikam nic neposílá.',
        'Zdrojový kód je veřejný, takže nám to nemusíš věřit. Můžeš si to ověřit.',
      ],
    },
    {
      title: 'Tipy',
      items: [
        'Přidej si Šprtám na plochu. Pak se otevírá jako aplikace a funguje i offline.',
        'Klávesa `/` otevře hledání odkudkoli.',
        'Téma, které chceš opakovat, si připni. Uvidíš ho hned na úvodní obrazovce.',
      ],
    },
  ],
  // Open source: the code, the content mirror and the issue tracker (README.md, CONTRIBUTING.md, docs/OBSAH.md).
  code: {
    title: 'Otevřený kód a učivo',
    repo: 'https://github.com/mrpajzl/sprtam',
    links: [
      { label: 'Zdrojový kód', hint: 'GitHub · licence MIT', href: 'https://github.com/mrpajzl/sprtam' },
      { label: 'Učivo ke stažení', hint: 'GitHub · licence CC BY-SA 4.0', href: 'https://github.com/mrpajzl/sprtam-content' },
      { label: 'Kdo učivo kontroluje', hint: 'Profily moderátorů', href: MODERATORS_URL },
      { label: 'Nahlásit chybu nebo nápad', hint: 'GitHub Issues', href: 'https://github.com/mrpajzl/sprtam/issues/new/choose' },
    ],
  },
  join: {
    title: 'Zapoj se',
    lead: 'Pomoz nám, ať je učivo správně a srozumitelně.',
    items: [
      `**Zkontroluj učivo.** Celé ho zatím napsala AI (${CONTENT_AUTHOR}). U každého tématu je vidět, jestli ho už zkontroloval člověk. Učíš, nebo se v oboru vyznáš? Přihlas se jako moderátor/ka.`,
      '**Pomoz s kvalitou obsahu.** Vidíš chybu, nebo víš, jak něco vysvětlit líp?',
      '**Máš pro Šprtám využití**, ale potřebuješ, aby fungoval trochu jinak?',
      '**Zajímá tě víc?** Chceš projekt podpořit?',
      '**Pokecej s námi na Discordu.** Ptej se na učivo, posílej nápady a hlas chyby. Discord je od 13 let.',
    ],
    email: 'info@sprtam.cz',
    form: { label: 'Chci kontrolovat učivo', href: JOIN_URL },
    community: { label: 'Přidej se na Discord', href: COMMUNITY.href, style: COMMUNITY.style },
  },
}
