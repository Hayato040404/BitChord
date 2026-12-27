# Apple Music UI pass (2026-12-27)

The first phone-only deployment worked; this pass makes the app read more like
Apple Music itself, especially on iPhone. The underlying screens and data are
unchanged; this was a chrome, navigation, type and Radio pass.

## What changed

### Type: SF Pro on Apple devices, Inter elsewhere
- `--font-family` is now `-apple-system, BlinkMacSystemFont, 'SF Pro Display',
  'SF Pro Text', 'Helvetica Neue', Arial, sans-serif` on iPhone/iPad/Mac
  (`html[data-apple]`, set from `navigator.platform`/userAgent before first
  paint), so the app uses the same SF Pro face as Apple Music's app.
- Everywhere else it is `Inter` from Google Fonts — the closest open face to
  SF Pro — replacing DM Sans. The old lyric face (`BitChord SF Pro Display`)
  stays for lyrics; its fallback is Inter now too.
- Large headings get the slight negative tracking SF Pro/Inter need
  (`h1, h2, h3 { letter-spacing: -0.012em }`).

### Navigation matches Apple Music's tabs
- Phone tabs are now **Home · New · Radio · Library · Search**, in that order,
  in a five-item bar. Previously Home · New · Search · Library.
- The desktop sidebar adds **Radio** after New: Search, Home, New, Radio,
  Library. (Apple's web sidebar in Japan is 検索 / ホーム / 新着おすすめ / ラジオ.)
- Icons: Home / New / Radio / Library / Search are now all the filled
  `NavIcons` set (Radio and Library were added as drawn glyphs), so the tab
  bar and sidebar use the same Apple-style family.

### Radio page (`/radio`)
- A wide **Featured station** card at the top: the first mix/album from the
  home feed, 16:9 artwork, a bottom scrim, eyebrow, title, artists and a white
  "Listen" pill. It opens the mix.
- The home feed's mix rows (`Song mixes`, `Rewind, replay`, `…for you`,
  `…Radio`) are shown as a **Stations for you** shelf group.
- YouTube Music's **Moods & Genres** categories render as tinted station
  sleeves (the existing `CategoryTiles`), so the tab has genres/stations even
  when the home feed is sparse.
- Skeleton `RadioSkeleton` and route registration in `pageRegistry.tsx`.

### Phone chrome: floating Liquid Glass
- `MobileTopBar`: at the top of a page it is just the account glyph over the
  content — no brand wordmark strip. After 8px of scroll it picks up the glass
  material, a hairline and the page title in small type; the account stays on
  the right. The page's large title remains in the content, as in Apple Music.
- `MobileBottomBar`: the flat full-width bar is replaced by two floating glass
  pills: a **58px tab pill** 10px off the bottom edge (with the home indicator
  inset) and a separate **58px mini player** 8px above it when a track is
  loaded. The mini player has the artwork, two-line names, play/pause, next
  and a 2px progress line along its bottom edge.
- Tokens (`tokens.css`): `--mobile-tab-bar-height: 58px`,
  `--mobile-mini-height: 58px`, `--mobile-chrome-gap: 8px`,
  `--mobile-chrome-inset: 10px`; `--mobile-bottom-chrome` and
  `--mobile-bottom-chrome-with-player` now include the gaps so page content
  clears the new chrome. They also include a 15px `--mobile-shelf-bleed` for
  the shelf rows' `-my-[15px]` hover-shadow bleed, and the content wrapper
  (`AppShell`) now carries `data-with-player` itself — the Tailwind
  `data-with-player:` variant matches the element it is on, not the `<main>`
  ancestor, so before this the mini player's 66px was never added to the page
  padding and the last row ended up behind it.
- `SearchPage`: a large **Search** title on the phone above the field. The
  field's sticky bar sticks at the top of the scrolling content, which starts
  below the top bar (the shell's `pt-[calc(52px + safe-area)]` already offsets
  it), so it sits immediately under the glass header while scrolling rather
  than under it.

## Verified in a local preview (Chrome 155, 390×844 and 1440×900)

- Inter is the actual rendered platform font on Linux (`CSS.getPlatformFontsForNode`
  reports `Inter`); `html[data-apple]` switches the stack to `-apple-system` on
  Apple platforms (not testable on this Pi, but it is a plain CSS custom-property
  override).
- Home: large title at y=84; transparent top bar at scrollTop 0; after 220px
  scroll the bar becomes `rgba(30,30,30,.8)` with `saturate(1.8) blur(20px)`,
  inline title "Home" visible. No horizontal overflow (`scrollWidth == 390`).
- Tab pill 366×58 at x=12, y=776 (10px above the bottom with the inset);
  mini player 366×58 at y=710 (8px gap) when a track is loading.
- Search: title + field at y=140; clicking *Black Star* from Top Results opens
  the now-playing sheet at 390×844 (scrollWidth 390), with the mini player
  present behind it.
- Radio: hero 340×210 at y=128; body shows `FEATURED STATION · J-Pop
  Christmas`, the station shelves and `Moods & moments` / `Genres`.
- Bottom clearance at maximum scroll: Home with no player — last shelf ends
  at y=768, tab pill starts at 776 (8px gap); Search with the mini player —
  last shelf ends at y=702, mini player starts at 710, tab pill at 776 (8px
  gaps). No horizontal overflow on any page (`scrollWidth == 390`).
- Desktop: sidebar now reads Search, Home, New, Radio, BitChord Extension;
  no change to the 260px sidebar / 668px floating pill geometry.

## Screenshots

Captured from the local preview after the build; they are review artifacts, not
committed to the repo: `ui-review/` (git-ignored). Files:
`home-dark.png`, `home-dark-scrolled.png`, `home-light.png`, `search-dark.png`,
`search-dark-scrolled.png`, `radio-dark.png`, `mini.png`, and the desktop
`home-desktop.png`, `radio-desktop.png`, `search-desktop.png`.
