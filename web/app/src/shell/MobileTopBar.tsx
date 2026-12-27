import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { PrefetchLink } from '@/components/PrefetchLink';
import { useYtAuth } from '@/extension/useYtAuth';

/**
 * The phone's top bar, as Apple Music's: at the top of the page it is just the
 * account glyph over the content — no brand strip — with the page's large
 * title in the page itself. Once the page scrolls, the bar picks up a glass
 * material and the title in small type, like Apple's collapsed navigation bar.
 */
export function MobileTopBar() {
  const { pathname } = useLocation();
  const scrolled = useScrolled(pathname);
  const title = pageTitle(pathname);
  return (
    <header
      className={`hidden max-md:fixed max-md:inset-x-0 max-md:top-0 max-md:z-[calc(var(--z-web-chrome)-2)] max-md:flex max-md:h-[calc(var(--mobile-top-bar-height)+env(safe-area-inset-top))] max-md:items-center max-md:justify-between max-md:gap-3 max-md:px-4 max-md:pt-[env(safe-area-inset-top)] max-md:transition-[background-color,border-color,backdrop-filter] max-md:duration-200 md:hidden ${
        scrolled
          ? 'max-md:border-b max-md:border-b-divider max-md:bg-header-material max-md:[backdrop-filter:saturate(180%)_blur(20px)]'
          : 'max-md:border-b max-md:border-b-transparent max-md:bg-transparent'
      }`}
    >
      <span
        className={`min-w-0 truncate type-title-3-emphasized transition-opacity duration-200 ${
          scrolled ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden={!scrolled}
      >
        {title}
      </span>
      <AccountLink />
    </header>
  );
}

/** True once the page's scroll container has moved; resets when the route changes. */
function useScrolled(pathname: string): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const el = document.getElementById('scrollable-page');
    if (!el) return;
    const update = () => setScrolled(el.scrollTop > 8);
    update();
    el.addEventListener('scroll', update, { passive: true });
    return () => el.removeEventListener('scroll', update);
  }, [pathname]);
  return scrolled;
}

/** Apple's inline title: the page behind the tab, or the section for a detail page. */
function pageTitle(pathname: string): string {
  if (pathname.startsWith('/album/')) return 'Album';
  if (pathname.startsWith('/artist/')) return 'Artist';
  if (pathname.startsWith('/playlist/') || pathname.startsWith('/spotify/playlist/')) return 'Playlist';
  if (pathname.startsWith('/library/')) return 'Library';
  if (pathname.startsWith('/settings')) return 'Settings';
  const known: Record<string, string> = {
    '/home': 'Home',
    '/new': 'New',
    '/radio': 'Radio',
    '/library': 'Library',
    '/search': 'Search',
    '/extension': 'Extension',
    '/spotify': 'Spotify',
    '/listen-together': 'Listen Together',
    '/debug': 'Debug',
  };
  return known[pathname] ?? 'BitChord';
}

/** The account, in the corner: the avatar when signed in, a person glyph when not. It opens Settings. */
function AccountLink() {
  const auth = useYtAuth();
  const avatar = auth.state === 'ready' && auth.auth.signedIn ? auth.auth.active?.avatarUrl : null;
  const name = auth.state === 'ready' && auth.auth.signedIn ? auth.auth.active?.name : null;
  return (
    <PrefetchLink
      to="/settings"
      className="grid size-9 flex-none place-items-center rounded-full bg-quinary text-primary"
      aria-label={name ? `Settings, signed in as ${name}` : 'Settings'}
    >
      {avatar ? (
        <img className="size-8 rounded-full bg-quinary object-cover" src={avatar} alt="" referrerPolicy="no-referrer" />
      ) : (
        <svg width={19} height={19} viewBox="0 0 22 22" fill="currentColor" aria-hidden="true">
          <circle cx="11" cy="7.5" r="3.6" />
          <path d="M3.6 18.4c0-3.4 3.3-5.4 7.4-5.4s7.4 2 7.4 5.4z" />
        </svg>
      )}
    </PrefetchLink>
  );
}

