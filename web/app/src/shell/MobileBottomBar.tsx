import { useEffect, useRef } from 'react';
import { PrefetchNavLink } from '@/components/PrefetchLink';
import { ForwardIcon, PauseIcon, PlayIcon } from '@/components/icons/Transport';
import { HomeIcon, LibraryIcon, NewIcon, RadioIcon, SearchIcon } from '@/components/icons/NavIcons';
import { Artwork } from '@/components/music/Artwork';
import { getDuration, getPlayhead, usePlayer } from '@/state/player';
import { useUi } from '@/state/ui';

/**
 * The phone's bottom chrome, as Apple Music's iOS 26 "Liquid Glass" layout:
 * a floating glass tab pill 10px off the bottom edge, with a separate floating
 * glass mini player stacked 8px above it when a track is loaded. The page
 * clears whatever height they end up taking (--mobile-bottom-chrome and
 * --mobile-bottom-chrome-with-player in tokens.css).
 *
 * The five tabs and their order are Apple Music's: Home, New, Radio, Library,
 * Search. Home is "Home"; New is YouTube Music's Explore (new releases); Radio
 * is the station/mood page; Library opens the index of the sidebar sections;
 * Search is last, as on the phone.
 */
const TABS = [
  { to: '/home', label: 'Home', Icon: HomeIcon, end: true },
  { to: '/new', label: 'New', Icon: NewIcon, end: false },
  { to: '/radio', label: 'Radio', Icon: RadioIcon, end: false },
  { to: '/library', label: 'Library', Icon: LibraryIcon, end: false },
  { to: '/search', label: 'Search', Icon: SearchIcon, end: true },
] as const;

const item =
  'flex min-w-0 flex-1 flex-col items-center justify-center gap-[2px] rounded-[22px] pt-[3px] pb-[2px] text-secondary transition-colors duration-150 aria-[current=page]:text-key';
const glyph = 'grid size-6 place-items-center';
const label = 'type-caption-2 leading-[12px]';

export function MobileBottomBar() {
  const hasTrack = usePlayer((s) => s.nowPlaying !== null);
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[calc(var(--z-web-chrome)-3)] flex flex-col gap-[var(--mobile-chrome-gap)] px-3 pb-[calc(env(safe-area-inset-bottom)+var(--mobile-chrome-inset))] md:hidden"
      data-with-player={hasTrack || undefined}
    >
      <MiniPlayer />
      <nav aria-label="Main" className="pointer-events-auto mx-auto w-full max-w-[440px]">
        <ul className="glass-pill relative flex h-(--mobile-tab-bar-height) items-stretch rounded-[29px] px-2">
          {TABS.map(({ to, label: name, Icon, end }) => (
            <li key={to} className="flex flex-1">
              <PrefetchNavLink to={to} end={end} className={item}>
                <span className={glyph}>
                  <Icon size={22} />
                </span>
                <span className={label}>{name}</span>
              </PrefetchNavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

/**
 * The mini player: a floating glass card, artwork + names, play/pause and
 * next, with a 2px progress line along its bottom edge. Its names open the
 * now-playing screen; the two buttons don't.
 */
function MiniPlayer() {
  const nowPlaying = usePlayer((s) => s.nowPlaying);
  const playing = usePlayer((s) => s.status === 'playing' || s.status === 'buffering');
  const { togglePlay, next } = usePlayer.getState();
  const open = useUi((s) => s.setNowPlayingOpen);
  const bar = useRef<HTMLSpanElement>(null);

  // Drawn from the media clock every frame, as the pill's is: no React state,
  // so a playing bar doesn't re-render the app.
  useEffect(() => {
    if (!nowPlaying) return;
    let frame = 0;
    const draw = () => {
      const head = getPlayhead();
      const duration = getDuration();
      const fraction = head && Number.isFinite(duration) && duration > 0 ? Math.min(1, Math.max(0, head.sec / duration)) : 0;
      bar.current?.style.setProperty('--progress', String(fraction));
      if (!(head?.paused ?? true)) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [nowPlaying, playing]);

  if (!nowPlaying) return null;

  return (
    <div className="glass-pill pointer-events-auto relative mx-auto flex h-(--mobile-mini-height) w-full max-w-[440px] items-center gap-1.5 rounded-[22px] px-2.5">
      <span
        className="pointer-events-none absolute inset-x-5 bottom-[6px] h-[2px] overflow-hidden rounded-full bg-quaternary"
        aria-hidden="true"
      >
        <span ref={bar} className="block size-full origin-left scale-x-(--progress) bg-primary opacity-60 [--progress:0]" />
      </span>
      <button
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[14px] py-1 text-start"
        aria-label="Open Now Playing"
        onClick={() => open(true)}
      >
        <span className="w-10 flex-none">
          <Artwork src={nowPlaying.artworkUrl} displayWidth={40} radius="var(--radius-artwork-small)" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate type-title-3-emphasized">{nowPlaying.title}</span>
          <span className="truncate type-callout text-secondary">{nowPlaying.artist}</span>
        </span>
      </button>
      <button className="grid size-9 flex-none place-items-center rounded-full text-primary" aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay}>
        {playing ? <PauseIcon size={22} /> : <PlayIcon size={22} />}
      </button>
      <button className="grid size-9 flex-none place-items-center rounded-full text-primary" aria-label="Next" onClick={next}>
        <ForwardIcon size={20} />
      </button>
    </div>
  );
}
