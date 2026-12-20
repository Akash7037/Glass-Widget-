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
    font: null,
    fontName: '',
    background: null,
    title: '',
    shortcuts: DEFAULT_SHORTCUTS,
    custom: []
  };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return fallback;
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
      font: typeof saved.font === 'string' ? saved.font : null,
      fontName: typeof saved.fontName === 'string' ? saved.fontName : '',
      background: typeof saved.background === 'string' ? saved.background : null,
      title: typeof saved.title === 'string' ? saved.title : '',
      shortcuts,
      custom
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

/* Shrink big photos before saving so the background fits in localStorage. */
const imageToDataUrl = file =>
  readFile(file).then(
    src =>
      new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
          const maxSide = 1920;
          const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        image.onerror = () => reject(new Error('Not an image'));
        image.src = src;
      })
  );

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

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
  return { clock: clampBox(clock), search: clampBox(search) };
};

function loadBoxes() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && saved.clock && saved.search) {
        return { clock: clampBox(saved.clock), search: clampBox(saved.search) };
      }
    }
  } catch {
    /* ignore a malformed saved layout */
  }
  return defaultBoxes();
}

/* ---------------------------------------------------------------- clock -- */

function Clock() {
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
  const date = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric'
  });

  return (
    <div className="clock">
      <div className="clock__row">
        <span className="clock__time">
          {pad(hours)}:{pad(now.getMinutes())}
        </span>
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

const APP_VERSION = 'v2.1.2';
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

/* ------------------------------------------------------------ settings -- */

function SettingsPanel({ settings, onChange, onClose, warning }) {
  const [notice, setNotice] = useState('');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [urlNotice, setUrlNotice] = useState('');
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
      const data = await imageToDataUrl(file);
      apply({ background: data });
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

      {notice && <p className="settings__notice">{notice}</p>}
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
    const onResize = () =>
      commit({
        clock: clampBox(boxes.clock),
        search: clampBox(boxes.search)
      });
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
        <Clock />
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
