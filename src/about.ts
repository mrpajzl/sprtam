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

// Šprtám on Instagram. Also 13+ and also a plain link: nothing is embedded or loaded from Instagram.
export const INSTAGRAM: typeof COMMUNITY = {
  href: 'https://www.instagram.com/sprtam.cz/',
  label: 'Šprtám na Instagramu',
  hint: '@sprtam.cz · od 13 let',
  mark: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
  style: '--c: #d62976; --on-c: #fff',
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
      '**Sleduj nás na Instagramu.** Krátká videa, kvízy a hádanky. Instagram je taky od 13 let.',
    ],
    email: 'info@sprtam.cz',
    form: { label: 'Chci kontrolovat učivo', href: JOIN_URL },
    community: { label: 'Přidej se na Discord', href: COMMUNITY.href, style: COMMUNITY.style },
    instagram: { label: 'Sleduj nás na Instagramu', href: INSTAGRAM.href, style: INSTAGRAM.style },
  },
}
