import type { MusicItem, SearchResults } from './types';

/**
 * Search when InnerTube's `search` call is bot-walled — which is the one call
 * a datacenter relay (Cloudflare Workers) gets refused or hung on most often.
 *
 * The public YouTube results page (`www.youtube.com/results?search_query=…`,
 * read through the relay as `/api/yt?url=…`) is served reliably and contains
 * `ytInitialData` with 19–20 `videoRenderer`s. Its playable rows are mapped to
 * the same view model `mapSearch` produces, so the page can search and play
 * even while InnerTube is refusing traffic. A successful InnerTube search
 * never uses this. The Music search page (`/search?q=…`) is parsed too, for
 * callers that hand it that page.
 */

type Json = Record<string, unknown>;

const textOf = (value: unknown): string => {
  const node = value as { runs?: { text?: string }[]; simpleText?: string } | null | undefined;
  if (typeof node?.simpleText === 'string') return node.simpleText;
  return (node?.runs ?? []).map((run) => run.text ?? '').join('').trim();
};

/** The JSON object assigned to `ytInitialData` on a YouTube results page. */
function ytInitialData(html: string): Json | null {
  const match = /(?:var\s+ytInitialData|window\["ytInitialData"\]|ytInitialData)\s*=\s*/.exec(html);
  if (!match) return null;
  let start = -1;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = match.index + match[0].length; i < html.length; i++) {
    const ch = html[i]!;
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && start >= 0) {
        try {
          const parsed = JSON.parse(html.slice(start, i + 1)) as unknown;
          return parsed && typeof parsed === 'object' ? (parsed as Json) : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function collectVideos(node: unknown, out: Json[]): void {
  if (Array.isArray(node)) {
    for (const child of node) collectVideos(child, out);
  } else if (node && typeof node === 'object') {
    const obj = node as Json;
    if (obj.videoRenderer && typeof obj.videoRenderer === 'object') out.push(obj.videoRenderer as Json);
    for (const value of Object.values(obj)) collectVideos(value, out);
  }
}

function parseDurationText(value: string): number | null {
  const match = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) return null;
  const [, a, b, c] = match;
  return c ? Number(a) * 3600 + Number(b) * 60 + Number(c) : Number(a) * 60 + Number(b);
}

function parseDurationParts(subtitle: string): number | null {
  for (const part of subtitle.split(' • ')) {
    const seconds = parseDurationText(part);
    if (seconds !== null) return seconds;
  }
  return null;
}

/** The YouTube results page: every videoRenderer becomes a playable song row. */
function parseYoutubeResults(data: Json): SearchResults {
  const raw: Json[] = [];
  collectVideos(data, raw);
  const items: MusicItem[] = [];
  const seen = new Set<string>();
  for (const video of raw) {
    const videoId = typeof video.videoId === 'string' ? video.videoId : '';
    const title = textOf(video.title);
    if (!videoId || !title || seen.has(videoId)) continue;
    const owner = textOf(video.ownerText ?? video.longBylineText);
    const length = textOf(video.lengthText);
    const views = textOf(video.viewCountText);
    const published = textOf(video.publishedTimeText);
    const thumbnails = ((video.thumbnail as { thumbnails?: { url: string; width?: number; height?: number }[] } | undefined)?.thumbnails ?? []);
    const thumbnail = [...thumbnails].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url ?? null;
    const artist = owner.split(' • ')[0]?.trim() || owner;
    seen.add(videoId);
    items.push({
      kind: 'song',
      id: videoId,
      title,
      // Search only shows the second line; keep the channel as the artist and
      // any view/published context for the subtitle.
      subtitle: [owner, views, published].filter(Boolean).join(' • '),
      artists: artist ? [{ name: artist, id: null }] : [],
      album: null,
      thumbnail,
      wide: false,
      durationSec: parseDurationText(length),
      explicit: false,
    });
  }
  const top = items.slice(0, 5);
  return { top, songs: items, artists: [], albums: [], playlists: [], videos: [] };
}

// ---- Music search page (`music.youtube.com/search?q=…`) --------------------------

/** Find the `data` string of the `/search` initialData push and decode its JS escapes. */
function musicSearchData(html: string): Json | null {
  const marker = "path: '\\/search'";
  const at = html.indexOf(marker);
  if (at < 0) return null;
  const dataAt = html.indexOf("data: '", at);
  if (dataAt < 0) return null;
  let raw = '';
  let escaped = false;
  for (let i = dataAt + 7; i < html.length; i++) {
    const ch = html[i]!;
    if (escaped) {
      raw += `\\${ch}`;
      escaped = false;
    } else if (ch === '\\') {
      escaped = true;
    } else if (ch === "'") {
      break;
    } else {
      raw += ch;
    }
  }
  // One pass over the JS string literal: \xNN, \uNNNN, \\, \', \", \/ and the
  // usual control escapes. The decoded text is JSON.
  let decoded = '';
  for (let i = 0; i < raw.length; ) {
    const ch = raw[i]!;
    if (ch !== '\\') {
      decoded += ch;
      i++;
      continue;
    }
    const next = raw[i + 1] ?? '';
    if (next === 'x' && /^[0-9a-fA-F]{2}$/.test(raw.slice(i + 2, i + 4))) {
      decoded += String.fromCharCode(parseInt(raw.slice(i + 2, i + 4), 16));
      i += 4;
    } else if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(raw.slice(i + 2, i + 6))) {
      decoded += String.fromCharCode(parseInt(raw.slice(i + 2, i + 6), 16));
      i += 6;
    } else if (next === 'n') {
      decoded += '\n';
      i += 2;
    } else if (next === 't') {
      decoded += '\t';
      i += 2;
    } else if (next === 'r') {
      decoded += '\r';
      i += 2;
    } else {
      decoded += next;
      i += 2;
    }
  }
  try {
    const parsed = JSON.parse(decoded) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Json) : null;
  } catch {
    return null;
  }
}

type Renderer = {
  flexColumns?: { musicResponsiveListItemFlexColumnRenderer?: { text?: unknown } }[];
  overlay?: unknown;
  thumbnail?: { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: { url: string; width: number; height: number }[] } } };
};

function collectMusicItems(node: unknown, out: Json[]): void {
  if (Array.isArray(node)) {
    for (const child of node) collectMusicItems(child, out);
  } else if (node && typeof node === 'object') {
    const obj = node as Json;
    if (obj.musicResponsiveListItemRenderer) out.push(obj.musicResponsiveListItemRenderer as Json);
    for (const value of Object.values(obj)) collectMusicItems(value, out);
  }
}

/** The first watchEndpoint videoId anywhere under [node] (overlay play button, or a row link). */
function videoIdOf(node: unknown): string | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const id = videoIdOf(child);
      if (id) return id;
    }
  } else if (node && typeof node === 'object') {
    const obj = node as Json;
    const watch = obj.watchEndpoint as { videoId?: string } | undefined;
    if (watch?.videoId) return watch.videoId;
    for (const value of Object.values(obj)) {
      const id = videoIdOf(value);
      if (id) return id;
    }
  }
  return null;
}

function parseMusicSearch(data: Json): SearchResults {
  const raw: Json[] = [];
  collectMusicItems(data, raw);
  const songs: MusicItem[] = [];
  const videos: MusicItem[] = [];
  const seen = new Set<string>();
  for (const entry of raw as Renderer[]) {
    const item = entry;
    if (!item) continue;
    const columns = (item.flexColumns ?? []).map((c) => c.musicResponsiveListItemFlexColumnRenderer);
    const title = textOf(columns[0]?.text);
    const subtitle = textOf(columns[1]?.text);
    const videoId = videoIdOf(item.overlay) ?? videoIdOf(item.flexColumns);
    if (!title || !videoId || seen.has(videoId)) continue;
    const mvt = JSON.stringify(item.overlay ?? '').match(/MUSIC_VIDEO_TYPE_([A-Z_]+)/)?.[1] ?? '';
    // ATV is a song (art track); UGC/OMV is a music video. Episodes and
    // podcasts aren't playable from this fallback.
    if (mvt !== 'ATV' && mvt !== 'UGC' && mvt !== 'OMV') continue;
    const kind: MusicItem['kind'] = mvt === 'ATV' ? 'song' : 'video';
    const parts = subtitle.split(' • ').map((p) => p.trim()).filter(Boolean);
    // "Song • Radiohead" → artist; "Video • channel • …" or "channel • views • …" → channel.
    const artist = parts[0] === 'Song' || parts[0] === 'Video' ? (parts[1] ?? '') : (parts[0] ?? '');
    const thumbnails = item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ?? [];
    const thumbnail = [...thumbnails].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url ?? null;
    const musicItem: MusicItem = {
      kind,
      id: videoId,
      title,
      subtitle,
      artists: artist ? [{ name: artist, id: null }] : [],
      album: null,
      thumbnail,
      wide: kind === 'video',
      durationSec: parseDurationParts(subtitle),
      explicit: false,
    };
    seen.add(videoId);
    (kind === 'song' ? songs : videos).push(musicItem);
  }
  const top = [...songs.slice(0, 3), ...videos.slice(0, 2)].slice(0, 5);
  return { top, songs, artists: [], albums: [], playlists: [], videos };
}

/** Map either the YouTube results HTML or the Music search HTML to playable rows. */
export function parseSearchHtml(html: string): SearchResults {
  if (/ytInitialData/.test(html)) {
    const data = ytInitialData(html);
    if (data) return parseYoutubeResults(data);
  }
  const data = musicSearchData(html);
  if (data) return parseMusicSearch(data);
  return { top: [], songs: [], artists: [], albums: [], playlists: [], videos: [] };
}
