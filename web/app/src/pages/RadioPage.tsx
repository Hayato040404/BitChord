import { PlayIcon } from '@/components/icons/Transport';
import { PageHeader } from '@/components/PageHeader';
import { PrefetchLink } from '@/components/PrefetchLink';
import { CategoryTiles } from '@/components/music/CategoryTiles';
import { Shelves } from '@/components/music/ShelfView';
import { hrefFor } from '@/components/music/links';
import { LoadError, NeedsExtension } from '@/components/music/States';
import { useCategories, useHome, useYouTubeReady } from '@/data/music/queries';
import type { MusicItem, Shelf } from '@/data/music/types';
import { sizedArtwork } from '@/lib/artwork';
import { ShelfSkeleton } from '@/skeletons/ShelfSkeleton';
import { RadioSkeleton } from '@/skeletons/PageSkeletons';

/** Shelves that read as stations/mixes: the home feed's "Song mixes", "Rewind, replay", "for you" rows. */
const MIX_SHELF = /mix|radio|station|for you|rewind|replay|chill|focus|mood|vibe|feel/i;

function stationShelves(shelves: Shelf[]): Shelf[] {
  const matched = shelves.filter((shelf) => MIX_SHELF.test(shelf.title) && shelf.items.length > 0);
  return (matched.length ? matched : shelves.filter((shelf) => shelf.items.length > 0)).slice(0, 2);
}

/** The mix/album featured at the top of the tab: the first playable-looking item of the feed. */
function featuredItem(shelves: Shelf[]): MusicItem | null {
  for (const shelf of shelves) {
    for (const item of shelf.items) {
      if ((item.kind === 'playlist' || item.kind === 'album') && item.thumbnail) return item;
    }
  }
  return shelves.flatMap((shelf) => shelf.items).find((item) => item.thumbnail) ?? null;
}

/**
 * Apple Music's Radio tab, built from what YouTube Music has: a featured
 * station/mix at the top, the home feed's mix rows ("Song mixes", "Rewind,
 * replay", …) and the Moods & Genres categories as a grid of tinted station
 * sleeves. A mix opens its playlist; a mood opens its browse page.
 */
export default function RadioPage() {
  const { missing } = useYouTubeReady();
  const home = useHome();
  const categories = useCategories();

  if (missing) {
    return (
      <>
        <PageHeader title="Radio" />
        <NeedsExtension what="radio" />
      </>
    );
  }
  if (!home.data && !categories.data) {
    if (home.isError && categories.isError) {
      return (
        <>
          <PageHeader title="Radio" />
          <LoadError error={home.error} onRetry={() => void Promise.all([home.refetch(), categories.refetch()])} />
        </>
      );
    }
    return <RadioSkeleton />;
  }

  const shelves = home.data?.pages.flatMap((page) => page.data) ?? [];
  const hero = featuredItem(shelves);
  const stations = stationShelves(shelves);

  return (
    <>
      <PageHeader title="Radio" />
      {hero && <StationHero item={hero} />}
      {home.isError && shelves.length === 0 && (
        <p className="mx-(--body-gutter) mt-4 type-body text-secondary">The mixes couldn’t load right now. Try again in a moment.</p>
      )}
      {stations.length > 0 && <Shelves shelves={stations} />}
      {!home.data && home.isLoading && (
        <div className="mt-4">
          <ShelfSkeleton kind="square" title={false} />
        </div>
      )}
      {categories.data && categories.data.length > 0 && (
        <div className="mt-2">
          <CategoryTiles groups={categories.data} />
        </div>
      )}
      {!categories.data && categories.isLoading && (
        <div className="mt-6">
          <ShelfSkeleton kind="square" title={false} />
        </div>
      )}
    </>
  );
}

/**
 * The wide glass-edged station card at the top of Radio. It opens the mix;
 * the white pill is the Apple-style call to listen.
 */
function StationHero({ item }: { item: MusicItem }) {
  const href = hrefFor(item);
  const label = item.kind === 'album' ? 'Featured album' : 'Featured station';
  const body = (
    <div className="relative block overflow-hidden rounded-artwork-lg bg-joe">
      {item.thumbnail && (
        <img
          src={sizedArtwork(item.thumbnail, 1400)}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-panel group-hover/hero:scale-[1.03]"
        />
      )}
      <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.86)_0%,rgba(0,0,0,0.38)_48%,rgba(0,0,0,0.04)_100%)]" />
      <div className="relative flex min-h-[210px] flex-col justify-end gap-1.5 p-5 text-white md:min-h-[270px] md:p-7">
        <span className="type-subhead-emphasized tracking-[0.09em] text-white/80 uppercase">{label}</span>
        <span className="line-clamp-2 type-[700_26px/30px] tracking-[-0.015em] sm:type-[700_34px/38px]">{item.title}</span>
        <span className="line-clamp-1 type-body text-white/75">
          {item.artists.length ? item.artists.map((a) => a.name).join(', ') : item.subtitle}
        </span>
        <span className="mt-3 inline-flex h-9 w-fit items-center gap-1.5 rounded-pill bg-white px-4 type-title-3-emphasized text-black">
          <PlayIcon size={16} />
          Listen
        </span>
      </div>
    </div>
  );
  return (
    <section className="mx-(--body-gutter) mt-1" aria-label={label}>
      {href ? (
        <PrefetchLink to={href} className="group/hero block rounded-artwork-lg outline-offset-2">
          {body}
        </PrefetchLink>
      ) : (
        <div className="group/hero">{body}</div>
      )}
    </section>
  );
}

