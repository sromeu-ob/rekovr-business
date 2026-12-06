import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { useGeocodingProvider } from '../contexts/PublicConfigContext';
import { useI18n } from '../contexts/I18nContext';
import { retrievePlace, suggestPlaces } from '../lib/geocoding/search';

const MIN_CHARS = 2;
const DEBOUNCE_MS = 250;

/**
 * Search a place by name or address and get back its coordinates.
 *
 * The suggestion list is rendered in a portal with fixed positioning, so it is
 * never clipped by a scrolling modal body or an `overflow-hidden` map frame.
 *
 * onSelect({ latitude, longitude, address }) fires once the picked place has
 * been resolved to coordinates. `near` ({ latitude, longitude }) biases the
 * results towards that point.
 */
export default function LocationSearchInput({ onSelect, placeholder, language, className = '', near, autoFocus }) {
  const preferred = useGeocodingProvider();
  const { t } = useI18n();
  const listId = useId();
  const wrapperRef = useRef(null);
  const listRef = useRef(null);
  const requestRef = useRef(0);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [provider, setProvider] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | loading | done | error
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [resolving, setResolving] = useState(false);
  const [rect, setRect] = useState(null);

  const nearLat = near?.latitude;
  const nearLng = near?.longitude;

  // Fetch suggestions, debounced; a newer keystroke discards older answers.
  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN_CHARS) {
      setResults([]);
      setStatus('idle');
      return undefined;
    }
    const id = ++requestRef.current;
    const controller = new AbortController();
    setStatus('loading');
    const timer = setTimeout(async () => {
      try {
        const res = await suggestPlaces(q, {
          preferred,
          language,
          near: nearLat != null && nearLng != null ? { latitude: nearLat, longitude: nearLng } : undefined,
          signal: controller.signal,
        });
        if (id !== requestRef.current) return;
        setResults(res.suggestions);
        setProvider(res.provider);
        setActive(res.suggestions.length ? 0 : -1);
        setStatus('done');
      } catch (err) {
        if (controller.signal.aborted || id !== requestRef.current) return;
        console.error('Place search failed', err);
        setResults([]);
        setStatus('error');
      }
    }, DEBOUNCE_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, preferred, language, nearLat, nearLng]);

  const showList = open && status !== 'idle';

  // Keep the floating list glued to the input while the page or modal scrolls.
  useLayoutEffect(() => {
    if (!showList) return undefined;
    const update = () => wrapperRef.current && setRect(wrapperRef.current.getBoundingClientRect());
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [showList]);

  async function choose(suggestion) {
    setQuery(suggestion.subtitle ? `${suggestion.title}, ${suggestion.subtitle}` : suggestion.title);
    setOpen(false);
    setResolving(true);
    requestRef.current += 1; // drop any search still in flight
    try {
      const place = await retrievePlace(suggestion, { language });
      onSelect?.(place);
    } catch (err) {
      console.error('Could not resolve place', err);
      setStatus('error');
      setOpen(true);
    } finally {
      setResolving(false);
    }
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!results.length) return;
      e.preventDefault();
      setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + results.length) % results.length);
    } else if (e.key === 'Enter') {
      // Never submit the surrounding form from the search box.
      e.preventDefault();
      if (open && results[active]) choose(results[active]);
    } else if (e.key === 'Escape' && open) {
      // Close the list without closing the modal around it.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }

  function clear() {
    setQuery('');
    setResults([]);
    setOpen(false);
    wrapperRef.current?.querySelector('input')?.focus();
  }

  const busy = status === 'loading' || resolving;

  return (
    <div ref={wrapperRef} className={`relative ${className}`} data-testid="location-search">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
      <input
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        value={query}
        placeholder={placeholder || t('searchForAddress')}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        data-testid="location-search-input"
        className="w-full pl-9 pr-9 py-2.5 text-sm rounded-md bg-white border border-slate-200 shadow-sm focus:border-teal-500 focus:outline-none transition-colors"
      />
      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
        {busy ? (
          <Loader2 className="w-4 h-4 m-1 animate-spin text-slate-400" aria-label={t('locationSearching')} />
        ) : query ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={clear}
            aria-label={t('locationClear')}
            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        ) : null}
      </div>

      {showList && rect && createPortal(
        <div
          ref={listRef}
          style={{ position: 'fixed', top: rect.bottom + 4, left: rect.left, width: rect.width }}
          className="z-[1000] bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden"
          onMouseDown={(e) => e.preventDefault()}
          data-testid="location-search-results"
        >
          {status === 'loading' && results.length === 0 && (
            <p className="px-3 py-3 text-sm text-slate-500 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> {t('locationSearching')}
            </p>
          )}
          {status === 'done' && results.length === 0 && (
            <p className="px-3 py-3 text-sm text-slate-500" data-testid="location-search-empty">
              {t('locationNoResults').replace('{query}', query.trim())}
            </p>
          )}
          {status === 'error' && (
            <p className="px-3 py-3 text-sm text-red-600">{t('locationSearchError')}</p>
          )}
          {results.length > 0 && status !== 'error' && (
            <ul id={listId} role="listbox" className="max-h-72 overflow-auto py-1">
              {results.map((s, i) => (
                <li
                  key={s.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(s)}
                  className={`flex items-start gap-2.5 px-3 py-2 cursor-pointer ${i === active ? 'bg-slate-100' : ''}`}
                  data-testid="location-search-option"
                >
                  <MapPin className="w-4 h-4 mt-0.5 flex-shrink-0 text-slate-400" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{s.title}</p>
                    {s.subtitle && <p className="text-xs text-slate-500 truncate">{s.subtitle}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {provider && results.length > 0 && status !== 'error' && (
            <p className="px-3 py-1.5 text-[10px] text-slate-400 text-right border-t border-slate-100">
              {provider === 'google' ? 'Powered by Google' : '© Mapbox'}
            </p>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
