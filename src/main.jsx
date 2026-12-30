import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import GlassSurface from './GlassSurface';
import './app.css';

const MARGIN = 12;
const MIN_W = 200;
const MIN_H = 60;
const MAX_W = 760;
const MAX_H = 460;
const KEY = 'glass.widgets.v1';
const SETTINGS_KEY = 'glass.settings.v1';
const SHAPES = [
  { id: 'pill', label: 'Pill' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'square', label: 'Square' },
  { id: 'circle', label: 'Circle' }
];
const CLOCK_STYLES = [
  { id: 'normal', label: 'Normal' },
  { id: 'seven', label: 'Seven segment' },
  { id: 'neon', label: 'Neon' },
  { id: 'ruler', label: 'Ruler' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'outline', label: 'Outline' }
];
const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI Variable Display", "Segoe UI", Inter, Roboto, sans-serif';
const DEFAULT_BACKGROUND =
  'https://images.unsplash.com/photo-1517685352821-92cf88aee5a5?auto=format&fit=crop&w=2000&q=80';
const RECENT_KEY = 'glass.recent.v1';
const MAX_RECENT = 8;
const SUGGEST_URL = 'https://suggestqueries.google.com/complete/search?client=chrome&q=';
/* Fixed sizes for the suggestion list, so the glass box can grow to fit it. */
const LIST_LABEL_H = 24;
const LIST_ROW_H = 34;
const LIST_PAD = 6;
const LIST_MAX_H = 320;
const SHORTCUTS = [
  { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com', domain: 'youtube.com' },
  { id: 'gmail', name: 'Gmail', url: 'https://mail.google.com', domain: 'mail.google.com' },
  { id: 'drive', name: 'Drive', url: 'https://drive.google.com', domain: 'drive.google.com' },
  { id: 'maps', name: 'Maps', url: 'https://www.google.com/maps', domain: 'maps.google.com' },
  { id: 'github', name: 'GitHub', url: 'https://github.com', domain: 'github.com' },
  { id: 'x', name: 'X', url: 'https://x.com', domain: 'x.com' },
  { id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com', domain: 'instagram.com' },
  { id: 'reddit', name: 'Reddit', url: 'https://www.reddit.com', domain: 'reddit.com' },
  { id: 'wikipedia', name: 'Wikipedia', url: 'https://www.wikipedia.org', domain: 'wikipedia.org' },
  { id: 'whatsapp', name: 'WhatsApp', url: 'https://web.whatsapp.com', domain: 'whatsapp.com' },
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com', domain: 'chatgpt.com' },
  { id: 'linkedin', name: 'LinkedIn', url: 'https://www.linkedin.com', domain: 'linkedin.com' },
  { id: 'spotify', name: 'Spotify', url: 'https://open.spotify.com', domain: 'spotify.com' },
  { id: 'netflix', name: 'Netflix', url: 'https://www.netflix.com', domain: 'netflix.com' }
];
const DEFAULT_SHORTCUTS = ['youtube', 'gmail', 'github', 'maps'];
const DEFAULT_BLOCKED = [
  'facebook.com',
  'instagram.com',
  'x.com',
  'twitter.com',
  'tiktok.com',
  'reddit.com',
  'snapchat.com',
  'pinterest.com',
  'threads.net',
  'linkedin.com'
];
const FOCUS_KEY = 'glass.focus.v1';
const STREAK_KEY = 'glass.focus.streak.v1';
const FOCUS_PARTY_KEY = 'glass.focus.party.v1';
const FOCUS_PRESETS = [15, 25, 45, 60];
const BREAK_MINUTES = 5;
/* For the first five minutes of a session the Stop button is still there. */
const STOP_GRACE = 5 * 60;
/* Easter eggs for keeping a streak alive. */
const MILESTONES = {
  3: { icon: '🌱', title: '3-day streak', text: 'The habit is born. Keep going!' },
  10: { icon: '🔥', title: '10-day streak', text: 'You are on fire!' },
  20: { icon: '⚡', title: '20-day streak', text: 'Unstoppable focus!' },
  50: { icon: '💎', title: '50-day streak', text: 'Diamond focus!' },
  100: { icon: '👑', title: '100-day streak', text: 'Focus legend!' }
};

/* Accept "example.com" or a full link, and keep only web addresses. */
const normalizeUrl = value => {
  const text = String(value || '').trim();
  if (!text) return null;
  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withProtocol);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.href;
  } catch {
    return null;
  }
};

const hostOf = url => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
};

/* "https://www.Facebook.com/x" -> "facebook.com". Null when it is not a site. */
const normalizeDomain = value => {
  let text = String(value || '').trim().toLowerCase();
  if (!text) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(text)) text = `https://${text}`;
  try {
    const host = new URL(text).hostname.replace(/^www\./, '');
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
    return host;
  } catch {
    return null;
  }
};

/* Open a link in a new tab. In the extension use the tabs API so the home tab
   never navigates away; on a plain page fall back to window.open. */
const openTab = url => {
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    chrome.tabs.create({ url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
};

/* Selected ids -> shortcut objects (presets first, then custom ones). */
const resolveShortcuts = settings =>
  settings.shortcuts
    .map(id => SHORTCUTS.find(shortcut => shortcut.id === id) || settings.custom.find(item => item.id === id))
    .filter(Boolean);

const radiusFor = (shape, box) => {
  if (shape === 'square') return 6;
  if (shape === 'rounded') return 22;
  if (shape === 'circle') return Math.min(box.w, box.h) / 2;
  return Math.min(38, Math.round(box.h / 2));
};

const loadSettings = () => {
  const fallback = {
    shape: 'pill',
    clockStyle: 'normal',
    font: null,
    fontName: '',
    background: null,
    title: '',
    shortcuts: DEFAULT_SHORTCUTS,
    custom: [],
    focusEnabled: false,
    blocked: DEFAULT_BLOCKED
  };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return fallback;
    const blocked = Array.isArray(saved.blocked)
      ? saved.blocked.map(normalizeDomain).filter((domain, index, list) => domain && list.indexOf(domain) === index)
      : DEFAULT_BLOCKED;
    const custom = Array.isArray(saved.custom)
      ? saved.custom
          .filter(item => item && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.url === 'string')
          .map(item => ({ id: item.id, name: item.name, url: item.url }))
      : [];
    const shortcuts = Array.isArray(saved.shortcuts)
      ? saved.shortcuts.filter(
          id => SHORTCUTS.some(shortcut => shortcut.id === id) || custom.some(item => item.id === id)
        )
      : DEFAULT_SHORTCUTS;
    return {
      shape: SHAPES.some(shape => shape.id === saved.shape) ? saved.shape : 'pill',
      clockStyle: CLOCK_STYLES.some(style => style.id === saved.clockStyle) ? saved.clockStyle : 'normal',
      font: typeof saved.font === 'string' ? saved.font : null,
      fontName: typeof saved.fontName === 'string' ? saved.fontName : '',
      background: typeof saved.background === 'string' ? saved.background : null,
      title: typeof saved.title === 'string' ? saved.title : '',
      shortcuts,
      custom,
      focusEnabled: saved.focusEnabled === true,
      blocked
    };
  } catch {
    return fallback;
  }
};

const readFile = file =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/* ------------------------------------------------------------ wallpaper -- */

/* Size of the image after a 90-degree rotation. */
const rotatedSize = (image, rotate) => {
  const rot = ((rotate % 360) + 360) % 360;
  const swapped = rot === 90 || rot === 270;
  return swapped
    ? { iw: image.naturalHeight, ih: image.naturalWidth }
    : { iw: image.naturalWidth, ih: image.naturalHeight };
};

/* Fit shows the whole image, Fill covers the frame, Stretch fills and distorts. */
const wallpaperScale = (image, W, H, opts) => {
  const { iw, ih } = rotatedSize(image, opts.rotate);
  const base = opts.mode === 'contain' ? Math.min(W / iw, H / ih) : Math.max(W / iw, H / ih);
  return { iw, ih, scale: base * (opts.mode === 'contain' ? 1 : opts.zoom) };
};

/* Keep the image covering the frame: no empty edges in Fill mode. */
const clampOffsets = (image, W, H, opts) => {
  if (opts.mode !== 'fill') return { ...opts, ox: 0, oy: 0 };
  const { iw, ih, scale } = wallpaperScale(image, W, H, opts);
  const maxX = Math.max(0, (iw * scale - W) / 2) / W;
  const maxY = Math.max(0, (ih * scale - H) / 2) / H;
  return { ...opts, ox: clamp(opts.ox, -maxX, maxX), oy: clamp(opts.oy, -maxY, maxY) };
};

const drawWallpaper = (ctx, W, H, image, opts) => {
  const rot = ((opts.rotate % 360) + 360) % 360;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0b1a33';
  ctx.fillRect(0, 0, W, H);
  if (opts.mode === 'stretch') {
    const swapped = rot === 90 || rot === 270;
    const dw = swapped ? H : W;
    const dh = swapped ? W : H;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(image, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
    return;
  }
  const { scale } = wallpaperScale(image, W, H, opts);
  const dw = image.naturalWidth * scale;
  const dh = image.naturalHeight * scale;
  const fit = opts.mode === 'contain';
  ctx.save();
  ctx.translate(W / 2 + (fit ? 0 : opts.ox * W), H / 2 + (fit ? 0 : opts.oy * H));
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(image, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
};

/* Keep a whole box inside the window, respecting the minimum size. */
const clampBox = ({ x, y, w, h }) => {
  const width = clamp(w, MIN_W, Math.min(MAX_W, Math.max(MIN_W, window.innerWidth - MARGIN * 2)));
  const height = clamp(h, MIN_H, Math.min(MAX_H, Math.max(MIN_H, window.innerHeight - MARGIN * 2)));
  return {
    w: width,
    h: height,
    x: clamp(x, MARGIN, Math.max(MARGIN, window.innerWidth - width - MARGIN)),
    y: clamp(y, MARGIN, Math.max(MARGIN, window.innerHeight - height - MARGIN))
  };
};

const defaultBoxes = () => {
  const clock = { w: 320, h: 76, x: 0, y: Math.round(window.innerHeight * 0.3) };
  clock.x = Math.round((window.innerWidth - clock.w) / 2);
  const search = { w: 440, h: 64, x: 0, y: clock.y + clock.h + 26 };
  search.x = Math.round((window.innerWidth - search.w) / 2);
  const focus = { w: 300, h: 176, x: MARGIN + 6, y: MARGIN + 6 };
  return { clock: clampBox(clock), search: clampBox(search), focus: clampBox(focus) };
};

function loadBoxes() {
  const fallback = defaultBoxes();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && saved.clock && saved.search) {
        return {
          clock: clampBox(saved.clock),
          search: clampBox(saved.search),
          focus: saved.focus ? clampBox(saved.focus) : fallback.focus
        };
      }
    }
  } catch {
    /* ignore a malformed saved layout */
  }
  return fallback;
}

/* ---------------------------------------------------------------- clock -- */

const SEGMENTS = {
  0: 'abcdef',
  1: 'bc',
  2: 'abdeg',
  3: 'abcdg',
  4: 'bcfg',
  5: 'acdfg',
  6: 'acdefg',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg'
};
const SEG_LINES = [
  ['a', '7 5 25 5'],
  ['b', '27 7 27 27'],
  ['c', '27 33 27 53'],
  ['d', '7 55 25 55'],
  ['e', '5 33 5 53'],
  ['f', '5 7 5 27'],
  ['g', '7 30 25 30']
];

/* One digit on a seven-segment display. */
const SegDigit = ({ value }) => {
  const on = SEGMENTS[value] || '';
  return (
    <svg className="seg" viewBox="0 0 32 60" aria-hidden="true">
      {SEG_LINES.map(([id, points]) => (
        <polyline key={id} points={points} className={on.includes(id) ? 'on' : 'off'} />
      ))}
    </svg>
  );
};

function Clock({ style = 'normal' }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer = 0;
    const tick = () => {
      setNow(new Date());
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    timer = window.setTimeout(tick, 1000 - (Date.now() % 1000));
    return () => window.clearTimeout(timer);
  }, []);

  const pad = value => String(value).padStart(2, '0');
  const hours = now.getHours();
  const time = `${pad(hours)}:${pad(now.getMinutes())}`;
  const date = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric'
  });

  if (style === 'seven') {
    return (
      <div className="clock clock--seven">
        <div className="clock__segments">
          {time.split('').map((ch, index) =>
            ch === ':' ? (
              <span key={index} className="seg__colon">
                :
              </span>
            ) : (
              <SegDigit key={index} value={Number(ch)} />
            )
          )}
        </div>
        <div className="clock__date">{date}</div>
      </div>
    );
  }

  if (style === 'ruler') {
    const minutesOfDay = hours * 60 + now.getMinutes() + now.getSeconds() / 60;
    return (
      <div className="clock clock--ruler">
        <div className="clock__ruler" aria-hidden="true">
          <span className="clock__ruler-mark" style={{ left: `${(minutesOfDay / 1440) * 100}%` }} />
        </div>
        <div className="clock__row">
          <span className="clock__time">{time}</span>
          <span className="clock__meridiem">{hours >= 12 ? 'PM' : 'AM'}</span>
        </div>
        <div className="clock__date">{date}</div>
      </div>
    );
  }

  if (style === 'minimal') {
    return (
      <div className="clock clock--minimal">
        <span className="clock__time">{time}</span>
      </div>
    );
  }

  return (
    <div className={`clock clock--${style}`}>
      <div className="clock__row">
        <span className="clock__time">{time}</span>
        <span className="clock__meridiem">{hours >= 12 ? 'PM' : 'AM'}</span>
      </div>
      <div className="clock__date">{date}</div>
    </div>
  );
}

/* --------------------------------------------------------------- search -- */

const looksLikeUrl = value => /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(value.trim());

const loadRecent = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter(item => typeof item === 'string').slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
};

const saveRecent = list => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* storage may be unavailable */
  }
};

function SearchBox({ box, onListHeight }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState(loadRecent);
  const [remote, setRemote] = useState([]);
  const [active, setActive] = useState(-1);
  const inputRef = useRef(null);

  /* "/" focuses the field, like every other search bar. */
  useEffect(() => {
    const onKey = event => {
      if (event.key === '/' && !event.metaKey && !event.ctrlKey) {
        const active = document.activeElement;
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* Ask Google for live suggestions while typing. */
  const trimmed = query.trim();
  useEffect(() => {
    if (!trimmed) {
      setRemote([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`${SUGGEST_URL}${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        .then(response => (response.ok ? response.json() : null))
        .then(data => {
          if (!data || !Array.isArray(data[1])) return;
          setRemote(data[1].filter(item => typeof item === 'string').slice(0, 7));
        })
        .catch(() => {
          if (!controller.signal.aborted) setRemote([]);
        });
    }, 140);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  const items = trimmed
    ? remote.length
      ? remote.map(value => ({ value, kind: 'suggest' }))
      : recent
          .filter(value => value.toLowerCase().includes(trimmed.toLowerCase()))
          .map(value => ({ value, kind: 'recent' }))
    : recent.map(value => ({ value, kind: 'recent' }));

  const remember = value => {
    const next = [value, ...recent.filter(item => item.toLowerCase() !== value.toLowerCase())].slice(0, MAX_RECENT);
    setRecent(next);
    saveRecent(next);
  };

  const forget = value => {
    const next = recent.filter(item => item !== value);
    setRecent(next);
    saveRecent(next);
  };

  const run = value => {
    const text = String(value || '').trim();
    if (!text) return;
    const isUrl = looksLikeUrl(text);
    if (!isUrl) remember(text);
    setQuery(text);
    setOpen(false);
    setActive(-1);
    inputRef.current?.blur();
    const target = isUrl ? `https://${text}` : `https://www.google.com/search?q=${encodeURIComponent(text)}`;
    openTab(target);
  };

  const submit = event => {
    event.preventDefault();
    const chosen = active >= 0 && items[active] ? items[active].value : query;
    run(chosen);
  };

  const onKeyDown = event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive(index => Math.min(index + 1, items.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(index => Math.max(index - 1, -1));
    } else if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        setActive(-1);
      } else {
        inputRef.current?.blur();
      }
    }
  };

  const showList = open && items.length > 0;
  /* The glass box grows by this much to hold the list, but never off-screen. */
  const room = Math.max(LIST_LABEL_H + LIST_ROW_H * 2 + LIST_PAD, window.innerHeight - box.y - box.h - MARGIN - 4);
  const listHeight = showList
    ? Math.min(LIST_LABEL_H + items.length * LIST_ROW_H + LIST_PAD, LIST_MAX_H, room)
    : 0;

  useEffect(() => {
    onListHeight(listHeight);
  }, [listHeight, onListHeight]);

  useEffect(() => () => onListHeight(0), [onListHeight]);

  return (
    <form className="search" onSubmit={submit} role="search">
      <div className="search__row">
        <svg className="search__icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7.5" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          ref={inputRef}
          className="search__input"
          type="search"
          value={query}
          onChange={event => {
            setQuery(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search the web"
          aria-label="Search the web"
          autoComplete="off"
          spellCheck="false"
        />
        <button className="search__go" type="submit" aria-label="Search">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <line x1="4" y1="12" x2="19" y2="12" />
            <polyline points="12 5 19 12 12 19" />
          </svg>
        </button>
      </div>

      {showList && (
        <div
          className="suggest"
          role="listbox"
          aria-label={trimmed ? 'Search suggestions' : 'Recent searches'}
          style={{ height: `${listHeight}px` }}
        >
          <div className="suggest__label">{trimmed ? 'Suggestions' : 'Recent searches'}</div>
          {items.map((item, index) => (
            <div
              key={`${item.kind}-${item.value}`}
              className={`suggest__item${index === active ? ' on' : ''}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={event => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => run(item.value)}
            >
              <svg className="suggest__icon" viewBox="0 0 24 24" aria-hidden="true">
                {item.kind === 'recent' ? (
                  <>
                    <circle cx="12" cy="12" r="9" />
                    <polyline points="12 7 12 12 15.5 14" />
                  </>
                ) : (
                  <>
                    <circle cx="11" cy="11" r="7.5" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </>
                )}
              </svg>
              <span className="suggest__text">{item.value}</span>
              {item.kind === 'recent' && (
                <button
                  className="suggest__remove"
                  type="button"
                  aria-label={`Remove ${item.value} from recent searches`}
                  onMouseDown={event => event.preventDefault()}
                  onClick={event => {
                    event.stopPropagation();
                    forget(item.value);
                  }}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </form>
  );
}

/* ------------------------------------------------------------ shortcuts -- */

function Shortcuts({ box, items, shape, hidden }) {
  if (!items.length) return null;
  const top = Math.min(box.y + box.h + 18, Math.max(MARGIN, window.innerHeight - 84));
  const radius = Math.min(radiusFor(shape, { w: 52, h: 52 }), 26);
  return (
    <div
      className={`shortcuts${hidden ? ' shortcuts--hidden' : ''}`}
      style={{ left: `${box.x}px`, top: `${top}px`, width: `${box.w}px` }}
      aria-hidden={hidden || undefined}
    >
      {items.map(item => {
        const domain = item.domain || hostOf(item.url);
        return (
          <a
            key={item.id}
            className="shortcut"
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            title={item.name}
            onClick={event => {
              /* A plain click opens a new tab and keeps this home tab as it is. */
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              openTab(item.url);
            }}
          >
            <GlassSurface
              width={52}
              height={52}
              borderRadius={radius}
              distortionScale={-180}
              displace={0.5}
              backgroundOpacity={0.1}
              className="shortcut__glass"
            >
              <span className="shortcut__icon">
                <span className="shortcut__letter" aria-hidden="true">
                  {item.name[0].toUpperCase()}
                </span>
                <img
                  src={`https://www.google.com/s2/favicons?domain=${domain}&sz=64`}
                  alt=""
                  width="26"
                  height="26"
                  onError={event => {
                    event.currentTarget.style.display = 'none';
                  }}
                />
              </span>
            </GlassSurface>
            <span className="shortcut__name">{item.name}</span>
          </a>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------- version -- */

const APP_VERSION = 'v2.2.0';
const RELEASES_URL = 'https://github.com/Akash7037/Glass-Widget-/releases';
const LATEST_RELEASE_URL = 'https://api.github.com/repos/Akash7037/Glass-Widget-/releases/latest';
const VERSION_KEY = 'glass.version-check';
const DAY = 24 * 60 * 60 * 1000;

const numbers = tag => {
  const parts = String(tag).match(/\d+/g);
  /* Only full x.y.z tags are comparable — legacy tags like `glass-w-3` are not. */
  return parts && parts.length >= 3 ? parts.slice(0, 3).map(Number) : null;
};

/* Is the released tag ahead of the running version? (v2.0.2 > v2.0.1) */
const isNewer = (tag, current) => {
  const a = numbers(tag);
  const b = numbers(current);
  if (!a || !b) return false;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff) return diff > 0;
  }
  return false;
};

function VersionBadge() {
  const [state, setState] = useState('idle'); // idle | checking | current | update | error
  const [latest, setLatest] = useState('');

  const check = async showSpinner => {
    if (showSpinner) setState('checking');
    try {
      const response = await fetch(LATEST_RELEASE_URL, {
        headers: { Accept: 'application/vnd.github+json' }
      });
      if (!response.ok) throw new Error(String(response.status));
      const release = await response.json();
      const tag = release.tag_name || '';
      setLatest(tag);
      setState(isNewer(tag, APP_VERSION) ? 'update' : 'current');
      try {
        localStorage.setItem(VERSION_KEY, JSON.stringify({ tag, at: Date.now() }));
      } catch {
        /* storage may be unavailable */
      }
    } catch {
      setState('error');
    }
  };

  /* On load: trust a day-old answer, otherwise ask GitHub once. */
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(VERSION_KEY) || 'null');
      if (saved && Date.now() - saved.at < DAY) {
        setLatest(saved.tag || '');
        setState(isNewer(saved.tag, APP_VERSION) ? 'update' : 'current');
        return;
      }
    } catch {
      /* ignore a malformed cache */
    }
    check(false);
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  if (state === 'update') {
    return (
      <a
        className="version version--update"
        href={RELEASES_URL}
        target="_blank"
        rel="noopener noreferrer"
        title={`${latest} is out on GitHub Releases — click to open`}
      >
        {latest} available ↗
      </a>
    );
  }

  const label = {
    idle: APP_VERSION,
    checking: 'checking…',
    current: `${APP_VERSION} ✓`,
    error: `${APP_VERSION} · retry`
  }[state];

  return (
    <button
      className={`version${state === 'error' ? ' version--error' : ''}`}
      type="button"
      onClick={() => check(true)}
      title={`Running ${APP_VERSION} — check GitHub Releases for updates`}
      aria-label={`Version ${APP_VERSION}. Check GitHub Releases for updates`}
    >
      {label}
    </button>
  );
}

/* ----------------------------------------------------------- focus mode -- */

const dayKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const yesterdayKey = () => {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return dayKey(date);
};

const loadFocus = () => {
  const fallback = { mode: 'focus', minutes: 25, remaining: 25 * 60, running: false, endAt: null };
  try {
    const saved = JSON.parse(localStorage.getItem(FOCUS_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return fallback;
    const minutes = FOCUS_PRESETS.includes(saved.minutes) ? saved.minutes : 25;
    /* A timer whose end time has passed is still "running" at 0, so it finishes
       (and counts for the streak) as soon as the page opens. */
    const running = saved.running === true && typeof saved.endAt === 'number';
    const remaining = Number.isFinite(saved.remaining) ? Math.max(0, Math.min(saved.remaining, 24 * 60 * 60)) : minutes * 60;
    return {
      mode: saved.mode === 'break' ? 'break' : 'focus',
      minutes,
      remaining: running ? Math.max(0, Math.ceil((saved.endAt - Date.now()) / 1000)) : Math.round(remaining),
      running,
      endAt: running ? saved.endAt : null
    };
  } catch {
    return fallback;
  }
};

const loadStreak = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STREAK_KEY) || 'null');
    if (saved && typeof saved.count === 'number' && typeof saved.lastDay === 'string') {
      return { count: Math.max(0, Math.floor(saved.count)), lastDay: saved.lastDay };
    }
  } catch {
    /* ignore a malformed streak */
  }
  return { count: 0, lastDay: '' };
};

const milestoneFor = count => {
  let best = 0;
  for (const mark of Object.keys(MILESTONES).map(Number)) {
    if (count >= mark && mark > best) best = mark;
  }
  return best ? { day: best, ...MILESTONES[best] } : null;
};

const hasExtensionRuntime = () => typeof chrome !== 'undefined' && !!chrome.runtime?.id && !!chrome.runtime?.sendMessage;

/* Tell the background worker which sites to block (endAt null = unblock). */
const syncFocusRules = (blocked, endAt) =>
  new Promise(resolve => {
    if (!hasExtensionRuntime()) {
      resolve({ ok: false, extension: false });
      return;
    }
    try {
      chrome.runtime.sendMessage({ type: 'focus:sync', blocked, endAt }, response => {
        void chrome.runtime.lastError;
        resolve(response || { ok: false });
      });
    } catch {
      resolve({ ok: false });
    }
  });

function FocusWidget({ blocked }) {
  const [focus, setFocus] = useState(loadFocus);
  const [streak, setStreak] = useState(loadStreak);
  const [now, setNow] = useState(() => Date.now());
  const [popOpen, setPopOpen] = useState(false);
  const [party, setParty] = useState(false);
  const [pick, setPick] = useState(25);
  const [custom, setCustom] = useState('');
  const focusRef = useRef(focus);
  focusRef.current = focus;
  const blockedKey = blocked.join(',');

  const saveFocus = next => {
    setFocus(next);
    try {
      localStorage.setItem(FOCUS_KEY, JSON.stringify(next));
    } catch {
      /* storage may be unavailable */
    }
  };

  const dismissParty = () => {
    setParty(false);
    try {
      localStorage.setItem(FOCUS_PARTY_KEY, dayKey());
    } catch {
      /* storage may be unavailable */
    }
  };

  /* Show the milestone easter egg again on the same day until it is closed. */
  useEffect(() => {
    const saved = loadStreak();
    const today = dayKey();
    if (saved.lastDay !== today || !MILESTONES[saved.count]) return;
    try {
      if (localStorage.getItem(FOCUS_PARTY_KEY) !== today) setParty(true);
    } catch {
      setParty(true);
    }
  }, []);

  useEffect(() => {
    if (!focus.running) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [focus.running]);

  const remaining = focus.running ? Math.max(0, Math.ceil((focus.endAt - now) / 1000)) : 0;
  const totalSeconds = focus.mode === 'break' ? BREAK_MINUTES * 60 : focus.minutes * 60;
  const elapsed = totalSeconds - remaining;
  /* Stop is only there for the first five minutes of a session. */
  const showStop = focus.running && elapsed < STOP_GRACE;

  const finish = () => {
    const current = focusRef.current;
    saveFocus({ mode: 'focus', minutes: current.minutes, remaining: 0, running: false, endAt: null });
    syncFocusRules([], null);
    if (current.mode !== 'focus') return;
    const today = dayKey();
    const prev = loadStreak();
    let count = 1;
    if (prev.lastDay === today) count = prev.count;
    else if (prev.lastDay === yesterdayKey()) count = prev.count + 1;
    const next = { count, lastDay: today };
    setStreak(next);
    try {
      localStorage.setItem(STREAK_KEY, JSON.stringify(next));
    } catch {
      /* storage may be unavailable */
    }
    if (MILESTONES[count] && prev.lastDay !== today) {
      let dismissed = '';
      try {
        dismissed = localStorage.getItem(FOCUS_PARTY_KEY) || '';
      } catch {
        /* storage may be unavailable */
      }
      if (dismissed !== today) setParty(true);
    }
  };

  /* Count the session as done when the timer reaches zero. */
  useEffect(() => {
    if (!focus.running || remaining > 0) return;
    finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus.running, remaining]);

  const startSession = (minutes, isBreak) => {
    const mins = isBreak ? BREAK_MINUTES : clamp(Math.round(Number(minutes) || 25), 1, 240);
    const seconds = mins * 60;
    const endAt = Date.now() + seconds * 1000;
    const next = {
      mode: isBreak ? 'break' : 'focus',
      minutes: isBreak ? focusRef.current.minutes : mins,
      remaining: seconds,
      running: true,
      endAt
    };
    setNow(Date.now());
    saveFocus(next);
    setPopOpen(false);
    setCustom('');
    if (isBreak) syncFocusRules([], null);
    else syncFocusRules(blocked, endAt);
  };

  const stop = () => {
    if (!showStop) return;
    const current = focusRef.current;
    saveFocus({ mode: 'focus', minutes: current.minutes, remaining: 0, running: false, endAt: null });
    syncFocusRules([], null);
  };

  /* Keep the block rules right when the list changes during a session. */
  useEffect(() => {
    const current = focusRef.current;
    if (current.running && current.mode === 'focus' && current.endAt) syncFocusRules(blocked, current.endAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockedKey]);

  /* Pick up timer and streak changes made in another home tab. */
  useEffect(() => {
    const current = focusRef.current;
    if (current.running && current.mode === 'focus' && current.endAt) syncFocusRules(blocked, current.endAt);
    const onStorage = event => {
      if (event.key === FOCUS_KEY) setFocus(loadFocus());
      if (event.key === STREAK_KEY) setStreak(loadStreak());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const today = dayKey();
  const liveStreak = streak.lastDay === today || streak.lastDay === yesterdayKey() ? streak.count : 0;
  const badge = milestoneFor(liveStreak);
  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');
  const extension = hasExtensionRuntime();
  const isBreak = focus.mode === 'break';

  const openPop = () => {
    if (focusRef.current.running) return;
    setPick(focusRef.current.minutes || 25);
    setCustom('');
    setPopOpen(true);
  };

  return (
    <div className="focus">
      {focus.running ? (
        <>
          <div className="focus__label">{isBreak ? 'Break' : 'Focusing'}</div>
          <div className="focus__time">
            {mm}:{ss}
          </div>
          {showStop && (
            <button className="focus__stop" type="button" onClick={stop}>
              Stop
            </button>
          )}
          {!isBreak && (
            <div className="focus__note">
              {blocked.length} site{blocked.length === 1 ? '' : 's'} blocked
            </div>
          )}
        </>
      ) : (
        <button className="focus__idle" type="button" onClick={openPop} title="Set focus time" aria-label="Set focus time">
          <span className="focus__time focus__time--idle">00:00</span>
          <span className="focus__streak" title="Days in a row with a finished focus session">
            {badge ? badge.icon : '🔥'} {liveStreak} day{liveStreak === 1 ? '' : 's'} streak
          </span>
        </button>
      )}

      {popOpen && !focus.running && (
        <div className="focus__pop" role="dialog" aria-label="Focus timer">
          <div className="focus__pop-head">
            <span>Focus time</span>
            <button className="focus__pop-x" type="button" onClick={() => setPopOpen(false)} aria-label="Close">
              ×
            </button>
          </div>
          <div className="focus__presets">
            {FOCUS_PRESETS.map(minutes => (
              <button
                key={minutes}
                className={`focus__preset${pick === minutes ? ' on' : ''}`}
                type="button"
                aria-pressed={pick === minutes}
                onClick={() => {
                  setPick(minutes);
                  setCustom('');
                }}
              >
                {minutes}m
              </button>
            ))}
          </div>
          <div className="focus__pop-row">
            <input
              className="focus__input"
              type="number"
              min="1"
              max="240"
              placeholder="Min"
              value={custom}
              aria-label="Custom minutes"
              onChange={event => {
                const value = event.target.value;
                setCustom(value);
                const number = Number(value);
                if (number >= 1 && number <= 240) setPick(Math.round(number));
              }}
            />
            <button className="focus__btn focus__btn--main" type="button" onClick={() => startSession(pick, false)}>
              Start {pick}m
            </button>
          </div>
          <button className="focus__break" type="button" onClick={() => startSession(BREAK_MINUTES, true)}>
            Start {BREAK_MINUTES}m break
          </button>
          <p className="focus__pop-hint">
            {extension
              ? 'Blocked sites cannot open while the timer runs. Stop is open for the first 5 minutes only.'
              : 'Blocking works in the Chrome extension. Stop is open for the first 5 minutes only.'}
          </p>
        </div>
      )}

      {party && badge && (
        <div className="focus__party" role="status">
          <span className="focus__party-icon" aria-hidden="true">
            {badge.icon}
          </span>
          <strong>{badge.title}</strong>
          <span>{badge.text}</span>
          <button className="focus__party-close" type="button" onClick={dismissParty} aria-label="Close celebration">
            ×
          </button>
        </div>
      )}
    </div>
  );
}

/* Crop and shape a chosen wallpaper before it is saved. */
function WallpaperEditor({ src, onApply, onCancel }) {
  const [image, setImage] = useState(null);
  const [opts, setOpts] = useState({ mode: 'fill', zoom: 1, ox: 0, oy: 0, rotate: 0 });
  const [notice, setNotice] = useState('');
  const previewRef = useRef(null);
  const drag = useRef(null);
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const pw = 440;
  const ph = Math.max(120, Math.round(pw / aspect));

  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.onload = () => {
      if (alive) setImage(img);
    };
    img.onerror = () => {
      if (alive) setNotice('Could not read this image.');
    };
    img.src = src;
    return () => {
      alive = false;
    };
  }, [src]);

  /* Draw the preview with the same code that saves the wallpaper. */
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !image) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(pw * dpr);
    canvas.height = Math.round(ph * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawWallpaper(ctx, pw, ph, image, clampOffsets(image, pw, ph, opts));
  }, [image, opts, pw, ph]);

  const change = patch => setOpts(current => clampOffsets(image, pw, ph, { ...current, ...patch }));

  const onPointerDown = event => {
    if (opts.mode !== 'fill' || !image) return;
    event.preventDefault();
    drag.current = { px: event.clientX, py: event.clientY, ox: opts.ox, oy: opts.oy };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = event => {
    if (!drag.current || !image) return;
    const start = drag.current;
    change({
      ox: start.ox + (event.clientX - start.px) / pw,
      oy: start.oy + (event.clientY - start.py) / ph
    });
  };

  const onPointerUp = () => {
    drag.current = null;
  };

  const apply = () => {
    if (!image) return;
    const outW = 1600;
    const outH = Math.max(1, Math.round((outW * window.innerHeight) / window.innerWidth));
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    drawWallpaper(canvas.getContext('2d'), outW, outH, image, clampOffsets(image, pw, ph, opts));
    onApply(canvas.toDataURL('image/jpeg', 0.85));
  };

  const modes = [
    { id: 'contain', label: 'Fit' },
    { id: 'fill', label: 'Fill' },
    { id: 'stretch', label: 'Stretch' }
  ];

  return (
    <div className="wallpaper" role="dialog" aria-modal="true" aria-label="Crop wallpaper">
      <div className="wallpaper__box">
        <div className="wallpaper__head">
          <span>Set wallpaper</span>
          <button className="settings__close" type="button" onClick={onCancel} aria-label="Cancel wallpaper">
            ×
          </button>
        </div>
        <div className="wallpaper__stage">
          <canvas
            ref={previewRef}
            className={`wallpaper__canvas${opts.mode === 'fill' ? ' is-movable' : ''}`}
            style={{ width: `${pw}px`, height: `${ph}px` }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
        </div>
        <div className="wallpaper__row">
          {modes.map(mode => (
            <button
              key={mode.id}
              type="button"
              className={`settings__btn${opts.mode === mode.id ? ' on' : ''}`}
              aria-pressed={opts.mode === mode.id}
              onClick={() => change({ mode: mode.id, ox: 0, oy: 0 })}
            >
              {mode.label}
            </button>
          ))}
        </div>
        <label className="wallpaper__zoom">
          <span>Zoom</span>
          <input
            type="range"
            min="1"
            max="3"
            step="0.01"
            value={opts.zoom}
            disabled={opts.mode !== 'fill'}
            onChange={event => change({ zoom: Number(event.target.value) })}
          />
          <span>{Math.round(opts.zoom * 100)}%</span>
        </label>
        <div className="wallpaper__row">
          <button
            type="button"
            className="settings__btn"
            onClick={() => change({ rotate: (opts.rotate + 90) % 360, ox: 0, oy: 0 })}
          >
            Rotate 90°
          </button>
          <button
            type="button"
            className="settings__btn"
            onClick={() => setOpts({ mode: 'fill', zoom: 1, ox: 0, oy: 0, rotate: 0 })}
          >
            Reset
          </button>
        </div>
        <p className="wallpaper__hint">
          {opts.mode === 'fill'
            ? 'Drag the image to move it inside the frame.'
            : opts.mode === 'stretch'
              ? 'The image is stretched to fill the screen.'
              : 'The whole image is shown, with dark bars.'}
        </p>
        {notice && <p className="settings__notice">{notice}</p>}
        <div className="wallpaper__actions">
          <button type="button" className="settings__btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="settings__btn settings__btn--main" onClick={apply} disabled={!image}>
            Apply wallpaper
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ settings -- */

function SettingsPanel({ settings, onChange, onClose, warning }) {
  const [notice, setNotice] = useState('');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [urlNotice, setUrlNotice] = useState('');
  const [cropSrc, setCropSrc] = useState(null);
  const [blockedText, setBlockedText] = useState('');
  const [blockedNotice, setBlockedNotice] = useState('');
  const fontInput = useRef(null);
  const bgInput = useRef(null);
  const active = resolveShortcuts(settings);

  const apply = patch => {
    setNotice('');
    onChange(patch);
  };

  const addShortcut = id => apply({ shortcuts: [...settings.shortcuts, id] });

  const removeShortcut = id =>
    apply({
      shortcuts: settings.shortcuts.filter(item => item !== id),
      custom: settings.custom.filter(item => item.id !== id)
    });

  const addCustom = event => {
    event.preventDefault();
    const label = name.trim();
    const link = normalizeUrl(url);
    if (!label) {
      setUrlNotice('Type a name for the shortcut.');
      return;
    }
    if (!link) {
      setUrlNotice('Type a web address, like youtube.com.');
      return;
    }
    const id = `custom-${Date.now().toString(36)}`;
    setUrlNotice('');
    setName('');
    setUrl('');
    apply({
      shortcuts: [...settings.shortcuts, id],
      custom: [...settings.custom, { id, name: label, url: link }]
    });
  };

  const addBlocked = event => {
    event.preventDefault();
    const domain = normalizeDomain(blockedText);
    if (!domain) {
      setBlockedNotice('Type a web address, like facebook.com.');
      return;
    }
    if (settings.blocked.includes(domain)) {
      setBlockedNotice('That site is already on the list.');
      return;
    }
    setBlockedNotice('');
    setBlockedText('');
    apply({ blocked: [...settings.blocked, domain] });
  };

  const removeBlocked = domain => apply({ blocked: settings.blocked.filter(item => item !== domain) });

  const availablePresets = SHORTCUTS.filter(shortcut => !settings.shortcuts.includes(shortcut.id));

  const pickFont = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setNotice('Font is larger than 4 MB.');
      return;
    }
    try {
      const data = await readFile(file);
      apply({ font: data, fontName: file.name.replace(/\.[^.]+$/, '') });
    } catch {
      setNotice('Could not read this font file.');
    }
  };

  const pickBackground = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const data = await readFile(file);
      setNotice('');
      setCropSrc(data);
    } catch {
      setNotice('Could not read this image file.');
    }
  };

  return (
    <div className="settings" role="dialog" aria-label="Widget settings">
      <div className="settings__head">
        <span>Settings</span>
        <button className="settings__close" type="button" onClick={onClose} aria-label="Close settings">
          ×
        </button>
      </div>

      <section className="settings__group">
        <h2>Shape</h2>
        <div className="settings__shapes">
          {SHAPES.map(shape => (
            <button
              key={shape.id}
              className={`settings__shape${settings.shape === shape.id ? ' on' : ''}`}
              type="button"
              aria-pressed={settings.shape === shape.id}
              onClick={() => apply({ shape: shape.id })}
            >
              <span className={`settings__swatch settings__swatch--${shape.id}`} aria-hidden="true" />
              {shape.label}
            </button>
          ))}
        </div>
      </section>

      <section className="settings__group">
        <h2>Clock style</h2>
        <div className="settings__shapes">
          {CLOCK_STYLES.map(item => (
            <button
              key={item.id}
              className={`settings__shape${settings.clockStyle === item.id ? ' on' : ''}`}
              type="button"
              aria-pressed={settings.clockStyle === item.id}
              onClick={() => apply({ clockStyle: item.id })}
            >
              <span className={`settings__clock-swatch settings__clock-swatch--${item.id}`} aria-hidden="true">
                12
              </span>
              {item.label}
            </button>
          ))}
        </div>
      </section>

      <section className="settings__group">
        <h2>Font</h2>
        <p className="settings__value">{settings.font ? settings.fontName : 'Default font'}</p>
        <div className="settings__buttons">
          <button className="settings__btn" type="button" onClick={() => fontInput.current?.click()}>
            Import font
          </button>
          {settings.font && (
            <button className="settings__btn" type="button" onClick={() => apply({ font: null, fontName: '' })}>
              Default
            </button>
          )}
        </div>
        <input
          ref={fontInput}
          className="settings__file"
          type="file"
          accept=".ttf,.otf,.woff,.woff2,font/*"
          onChange={pickFont}
        />
      </section>

      <section className="settings__group">
        <h2>Tab title</h2>
        <input
          className="settings__input"
          type="text"
          value={settings.title}
          onChange={event => apply({ title: event.target.value })}
          placeholder="Home"
          aria-label="Tab title"
          maxLength={30}
        />
      </section>

      <section className="settings__group">
        <h2>Shortcuts</h2>
        {active.length > 0 ? (
          <div className="settings__shortcuts">
            {active.map(item => (
              <span key={item.id} className="settings__shortcut on">
                {item.name}
                <button
                  className="settings__shortcut-x"
                  type="button"
                  aria-label={`Remove ${item.name} shortcut`}
                  title={`Remove ${item.name}`}
                  onClick={() => removeShortcut(item.id)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        ) : (
          <p className="settings__value">No shortcuts</p>
        )}
        {availablePresets.length > 0 && (
          <div className="settings__presets">
            {availablePresets.map(shortcut => (
              <button
                key={shortcut.id}
                className="settings__preset"
                type="button"
                onClick={() => addShortcut(shortcut.id)}
                aria-label={`Add ${shortcut.name} shortcut`}
              >
                + {shortcut.name}
              </button>
            ))}
          </div>
        )}
        <form className="settings__add" onSubmit={addCustom}>
          <input
            className="settings__input"
            type="text"
            value={name}
            onChange={event => {
              setName(event.target.value);
              setUrlNotice('');
            }}
            placeholder="Name"
            aria-label="Shortcut name"
            maxLength={24}
          />
          <input
            className="settings__input"
            type="text"
            value={url}
            onChange={event => {
              setUrl(event.target.value);
              setUrlNotice('');
            }}
            placeholder="youtube.com"
            aria-label="Shortcut web address"
            spellCheck="false"
          />
          <button className="settings__btn" type="submit">
            Add shortcut
          </button>
        </form>
        {urlNotice && <p className="settings__notice">{urlNotice}</p>}
      </section>

      <section className="settings__group">
        <h2>Background</h2>
        <p className="settings__value">{settings.background ? 'Custom image' : 'Default sky'}</p>
        <div className="settings__buttons">
          <button className="settings__btn" type="button" onClick={() => bgInput.current?.click()}>
            Choose image
          </button>
          {settings.background && (
            <button className="settings__btn" type="button" onClick={() => apply({ background: null })}>
              Default
            </button>
          )}
        </div>
        <input ref={bgInput} className="settings__file" type="file" accept="image/*" onChange={pickBackground} />
      </section>

      <section className="settings__group">
        <h2>Focus mode</h2>
        <label className="settings__check">
          <input
            type="checkbox"
            checked={settings.focusEnabled}
            onChange={event => apply({ focusEnabled: event.target.checked })}
          />
          Show focus widget
        </label>
        {settings.focusEnabled && (
          <>
            <p className="settings__value">
              {settings.blocked.length} blocked site{settings.blocked.length === 1 ? '' : 's'}
            </p>
            {settings.blocked.length > 0 ? (
              <div className="settings__shortcuts">
                {settings.blocked.map(domain => (
                  <span key={domain} className="settings__shortcut on">
                    {domain}
                    <button
                      className="settings__shortcut-x"
                      type="button"
                      aria-label={`Unblock ${domain}`}
                      title={`Unblock ${domain}`}
                      onClick={() => removeBlocked(domain)}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="settings__value">No blocked sites</p>
            )}
            <form className="settings__add" onSubmit={addBlocked}>
              <input
                className="settings__input"
                type="text"
                value={blockedText}
                onChange={event => {
                  setBlockedText(event.target.value);
                  setBlockedNotice('');
                }}
                placeholder="Add a site, like facebook.com"
                aria-label="Site to block"
                spellCheck="false"
              />
              <button className="settings__btn" type="submit">
                Block site
              </button>
            </form>
            {blockedNotice && <p className="settings__notice">{blockedNotice}</p>}
            <p className="settings__hint">
              These sites stay blocked while the focus timer runs. Blocking works in the Chrome extension.
            </p>
          </>
        )}
      </section>

      {notice && <p className="settings__notice">{notice}</p>}
      {cropSrc && (
        <WallpaperEditor
          src={cropSrc}
          onApply={data => {
            setCropSrc(null);
            apply({ background: data });
          }}
          onCancel={() => setCropSrc(null)}
        />
      )}
      {warning && <p className="settings__notice">The change is active, but the browser storage is full. It will reset on reload.</p>}
    </div>
  );
}

/* -------------------------------------------------------------- widget --- */

function GlassWidget({ label, box, setBox, editing, toggleEditing, shape, extraH = 0, children }) {
  const [mode, setMode] = useState(null); // 'drag' | 'resize' | null
  const origin = useRef(null);

  const begin = (event, nextMode) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    /* Buttons keep their own behaviour — the pencil, the submit arrow. */
    if (event.target.closest?.('button, a')) return;
    event.stopPropagation();

    const editable = event.target.closest?.('input, textarea, [contenteditable]');
    /* A plain click on the search field must still place the caret. */
    if (!editable) event.preventDefault();

    origin.current = {
      px: event.clientX,
      py: event.clientY,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      moved: false,
      field: event.target.tagName === 'INPUT' ? event.target : null
    };
    setMode(nextMode);

    /* Window listeners: a fast drag that leaves the widget keeps tracking. */
    const onMove = moveEvent => {
      const start = origin.current;
      if (!start) return;
      const dx = moveEvent.clientX - start.px;
      const dy = moveEvent.clientY - start.py;

      if (nextMode === 'resize') {
        setBox(prev => clampBox({ ...prev, w: start.w + dx, h: start.h + dy }));
        return;
      }

      if (!start.moved) {
        if (Math.hypot(dx, dy) < 4) return; /* below the threshold it is a click */
        start.moved = true;
        /* Drop the text selection the drag would otherwise have started. */
        try {
          start.field?.setSelectionRange(start.field.value.length, start.field.value.length);
        } catch {
          /* not every input type exposes a caret */
        }
      }
      setBox(prev => clampBox({ ...prev, x: start.x + dx, y: start.y + dy }));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      origin.current = null;
      setMode(null);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  /* Keyboard: arrows nudge the widget; with the grip focused they resize it. */
  const onKeyDown = event => {
    /* Never steal keys from the search field. */
    const tag = event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target.isContentEditable) return;
    const step = event.shiftKey ? 4 : 12;
    const map = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step]
    };
    const delta = map[event.key];
    if (!delta) return;
    event.preventDefault();
    const resizing = event.target.classList?.contains('resize-handle');
    if (resizing) {
      setBox(prev => clampBox({ ...prev, w: prev.w + delta[0], h: prev.h + delta[1] }));
    } else {
      setBox(prev => clampBox({ ...prev, x: prev.x + delta[0], y: prev.y + delta[1] }));
    }
  };

  /* extraH lets a widget grow for its open list without changing its saved box. */
  const shownH = box.h + extraH;
  const radius = radiusFor(shape, { w: box.w, h: shownH });

  return (
    <div
      className={[
        'widget',
        mode === 'drag' ? 'is-dragging' : '',
        mode === 'resize' ? 'is-resizing' : '',
        editing ? 'is-editing' : ''
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        left: `${box.x}px`,
        top: `${box.y}px`,
        width: `${box.w}px`,
        height: `${shownH}px`,
        borderRadius: `${radius}px`,
        '--widget-h': `${box.h}px`
      }}
      onPointerDown={event => {
        if (event.target.closest('.resize-handle, button, a, .suggest')) return;
        begin(event, 'drag');
      }}
      onKeyDown={onKeyDown}
      role="group"
      tabIndex={0}
      aria-label={`${label} widget. Arrow keys to move${editing ? ', grip or shift-arrow to resize' : ''}.`}
    >
      <button
        className={`edit-btn${editing ? ' on' : ''}`}
        type="button"
        aria-pressed={editing}
        aria-label={editing ? 'Done editing widgets' : 'Edit widgets'}
        title={editing ? 'Done editing' : 'Edit widgets'}
        onPointerDown={event => event.stopPropagation()}
        onClick={event => {
          event.stopPropagation();
          toggleEditing();
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
        </svg>
      </button>

      <GlassSurface width="100%" height="100%" borderRadius={radius} distortionScale={-180} displace={0.5} backgroundOpacity={0.1}>
        {children}
      </GlassSurface>

      {editing && (
        <div
          className="resize-handle"
          role="button"
          aria-label={`Resize ${label} with the arrow keys`}
          tabIndex={0}
          onPointerDown={event => begin(event, 'resize')}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ app -- */

function App() {
  const [boxes, setBoxes] = useState(loadBoxes);
  /* One pencil arms every widget: grips appear on all of them at once. */
  const [editing, setEditing] = useState(false);
  const [settings, setSettings] = useState(loadSettings);
  const [panelOpen, setPanelOpen] = useState(false);
  const [saveWarning, setSaveWarning] = useState(false);
  /* Height of the open suggestion list; the search glass grows by this much. */
  const [listH, setListH] = useState(0);

  const updateSettings = patch =>
    setSettings(current => {
      const next = { ...current, ...patch };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
        setSaveWarning(false);
      } catch {
        setSaveWarning(true);
      }
      return next;
    });

  /* Tab title: the setting, or "Home" when it is empty. */
  useEffect(() => {
    document.title = settings.title.trim() || 'Home';
  }, [settings.title]);

  /* Load the imported font into the page when it changes. */
  useEffect(() => {
    if (!settings.font) return undefined;
    let alive = true;
    const face = new FontFace('GlassWidgetFont', `url("${settings.font}")`);
    face
      .load()
      .then(loaded => {
        if (alive) document.fonts.add(loaded);
      })
      .catch(() => {
        /* keep the default font if the file is not a valid font */
      });
    return () => {
      alive = false;
      try {
        document.fonts.delete(face);
      } catch {
        /* face was never added */
      }
    };
  }, [settings.font]);

  /* Persist every change; clamp everything when the window changes shape. */
  const commit = next => {
    setBoxes(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage may be unavailable */
    }
  };

  useEffect(() => {
    const onResize = () => {
      const next = {};
      for (const id of Object.keys(boxes)) next[id] = clampBox(boxes[id]);
      commit(next);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [boxes]);

  useEffect(() => {
    const onKey = event => {
      if (event.key === 'Escape') {
        setEditing(false);
        setPanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const setBox = id => updater =>
    setBoxes(current => {
      const prev = current[id];
      const next = typeof updater === 'function' ? updater(prev) : updater;
      const merged = { ...current, [id]: next };
      try {
        localStorage.setItem(KEY, JSON.stringify(merged));
      } catch {
        /* storage may be unavailable */
      }
      return merged;
    });
  const toggleEditing = () => setEditing(current => !current);

  const stageStyle = {
    '--widget-font': settings.font ? `"GlassWidgetFont", ${FONT_STACK}` : FONT_STACK,
    '--stage-bg': `url("${settings.background || DEFAULT_BACKGROUND}")`
  };

  return (
    <div className="stage" style={stageStyle}>
      <GlassWidget
        label="Clock"
        box={boxes.clock}
        setBox={setBox('clock')}
        editing={editing}
        toggleEditing={toggleEditing}
        shape={settings.shape}
      >
        <Clock style={settings.clockStyle} />
      </GlassWidget>

      <GlassWidget
        label="Search"
        box={boxes.search}
        setBox={setBox('search')}
        editing={editing}
        toggleEditing={toggleEditing}
        shape={settings.shape}
        extraH={listH}
      >
        <SearchBox box={boxes.search} onListHeight={setListH} />
      </GlassWidget>

      {settings.focusEnabled && (
        <GlassWidget
          label="Focus"
          box={boxes.focus}
          setBox={setBox('focus')}
          editing={editing}
          toggleEditing={toggleEditing}
          shape={settings.shape}
        >
          <FocusWidget blocked={settings.blocked} />
        </GlassWidget>
      )}

      <Shortcuts box={boxes.search} items={resolveShortcuts(settings)} shape={settings.shape} hidden={listH > 0} />

      <VersionBadge />

      <button
        className={`gear${panelOpen ? ' on' : ''}`}
        type="button"
        aria-expanded={panelOpen}
        aria-label={panelOpen ? 'Close settings' : 'Open settings'}
        title="Settings"
        onClick={() => setPanelOpen(open => !open)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>

      {panelOpen && (
        <SettingsPanel
          settings={settings}
          onChange={updateSettings}
          onClose={() => setPanelOpen(false)}
          warning={saveWarning}
        />
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
