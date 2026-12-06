import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Package, IdCard, UserCheck, Search, X, SlidersHorizontal, Bell, PhoneCall, ChevronUp, ChevronDown, List, LayoutGrid, Layers } from 'lucide-react';
import api from '../api';
import { useI18n } from '../contexts/I18nContext';
import useSites from '../hooks/useSites';

const STATUS_COLORS = {
  active:    'bg-emerald-50 text-emerald-700',
  recovered: 'bg-slate-100 text-slate-600',
  returned:  'bg-slate-100 text-slate-600',
  expired:   'bg-slate-100 text-slate-500',
};

const STATUSES = ['active', 'recovered', 'returned', 'expired'];

const CATEGORIES = [
  'electronics', 'documents', 'clothing', 'keys', 'bags',
  'jewelry', 'pets', 'sports', 'toys', 'accessories', 'other',
];

const PAGE_SIZE = 30;

const FILTERS_STORAGE_KEY = 'items_filters_v1';
// List or cards: a working preference, so it outlives the tab (unlike filters)
const VIEW_STORAGE_KEY = 'items_view_v1';

// Orders offered in the cards view, which has no column headers to click
const CARD_SORTS = [
  { value: 'created_at:desc', label: 'sortRegisteredNewest' },
  { value: 'date_time:desc',  label: 'sortFoundNewest' },
  { value: 'date_time:asc',   label: 'sortFoundOldest' },
  { value: 'title:asc',       label: 'sortTitleAZ' },
];

function formatWhen(item) {
  const d = new Date(item.date_time || item.created_at);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString()} · ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

function ItemCard({ item, t, onOpen }) {
  const pending = item.pending_matches || 0;
  const owner = item.identified_owner;
  return (
    <button
      type="button"
      data-testid={`item-card-${item.item_id}`}
      onClick={onOpen}
      className="group text-left bg-white rounded-lg border border-slate-200 overflow-hidden hover:border-slate-300 hover:shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
    >
      <div className="relative aspect-[4/3] bg-slate-100">
        {item.photos?.[0] ? (
          <img src={item.photos[0]} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <Package size={28} className="text-slate-300" />
          </div>
        )}
        <div className="absolute top-2 left-2 right-2 flex items-start justify-between gap-1.5">
          {pending > 0 ? (
            <span className="inline-flex px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[11px] font-medium tabular-nums ring-1 ring-amber-200">
              {t('itemsCardPending').replace('{n}', pending)}
            </span>
          ) : <span />}
          {item.status && item.status !== 'active' && (
            <span className={`inline-flex px-1.5 py-0.5 rounded-md text-[11px] font-medium ring-1 ring-white/60 ${STATUS_COLORS[item.status] || 'bg-slate-100 text-slate-500'}`}>
              {t(`status_${item.status}`)}
            </span>
          )}
        </div>
      </div>
      <div className="px-3 py-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <p className="text-sm font-medium text-slate-900 truncate">{item.title}</p>
          {owner && (
            <span
              title={owner.owner_name || t('identifiedOwner')}
              className={`flex-shrink-0 inline-flex ${owner.matched_user_id ? 'text-emerald-600' : 'text-amber-600'}`}
            >
              {owner.matched_user_id ? <UserCheck size={13} /> : <IdCard size={13} />}
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500 truncate mt-0.5">
          {item.site_name ? `${item.site_name} · ` : ''}{formatWhen(item)}
        </p>
      </div>
    </button>
  );
}

const loadStoredFilters = () => {
  try {
    const raw = sessionStorage.getItem(FILTERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const toLocalYMD = (d) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export default function ItemsPage({ auth }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [events, setEvents] = useState([]);

  // Filters — rehydrated from sessionStorage; URL params override (deep links from Home)
  // A site deep link (from the Reports breakdown) opens that site's items on
  // their own, without filters left over from an earlier visit.
  const urlSite = searchParams.get('site');
  const stored = urlSite ? {} : (loadStoredFilters() || {});
  const urlPendingContact = searchParams.get('pending_contact') === 'true';
  const [searchInput, setSearchInput] = useState(stored.search || '');
  const [search, setSearch] = useState(stored.search || '');
  const [selectedStatuses, setSelectedStatuses] = useState(stored.selectedStatuses || []);
  const [selectedCategories, setSelectedCategories] = useState(stored.selectedCategories || []);
  const [identifiedOnly, setIdentifiedOnly] = useState(stored.identifiedOnly || false);
  const [pendingMatchesOnly, setPendingMatchesOnly] = useState(stored.pendingMatchesOnly || false);
  const [pendingContactOnly, setPendingContactOnly] = useState(urlPendingContact || stored.pendingContactOnly || false);
  const [eventFilter, setEventFilter] = useState(stored.eventFilter || '');
  const [siteFilter, setSiteFilter] = useState(urlSite || stored.siteFilter || '');
  const { sites, mySiteIds } = useSites(auth);
  const visibleSites = mySiteIds === null ? sites : sites.filter(s => mySiteIds.includes(s.site_id));
  const [dateFrom, setDateFrom] = useState(stored.dateFrom || '');
  const [dateTo, setDateTo] = useState(stored.dateTo || '');
  const [datePreset, setDatePreset] = useState(stored.datePreset || '');
  const [sortBy, setSortBy] = useState(stored.sortBy || 'created_at');
  const [sortDir, setSortDir] = useState(stored.sortDir || 'desc');

  // UI
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useState(() => {
    try { return localStorage.getItem(VIEW_STORAGE_KEY) === 'list' ? 'list' : 'cards'; } catch { return 'cards'; }
  });
  const changeView = (v) => {
    setView(v);
    try { localStorage.setItem(VIEW_STORAGE_KEY, v); } catch {}
  };
  const filtersRef = useRef(null);

  const fetchItems = useCallback(async (offset = 0, opts) => {
    const { statuses, categories, identified, pending, pendingContact, evtId, siteId, q, dFrom, dTo, sBy, sDir } = opts;
    const params = { limit: PAGE_SIZE, offset };
    if (sBy && sBy !== 'created_at') { params.sort_by = sBy; }
    if (sDir && sDir !== 'desc') { params.sort_dir = sDir; }
    if (statuses.length > 0) params.status = statuses.join(',');
    if (categories.length > 0) params.category = categories.join(',');
    if (identified) params.identified_only = true;
    if (pending) params.has_pending_matches = true;
    if (pendingContact) params.pending_contact_only = true;
    if (evtId) params.event_id = evtId;
    if (siteId) params.site_id = siteId;
    if (q) params.q = q;
    if (dFrom) params.date_from = new Date(`${dFrom}T00:00:00`).toISOString();
    if (dTo) params.date_to = new Date(`${dTo}T23:59:59.999`).toISOString();
    const res = await api.get('/business/items', { params });
    return res.data;
  }, []);

  const filterOpts = useMemo(() => ({
    statuses: selectedStatuses,
    categories: selectedCategories,
    identified: identifiedOnly,
    pending: pendingMatchesOnly,
    pendingContact: pendingContactOnly,
    evtId: eventFilter,
    siteId: siteFilter,
    q: search,
    dFrom: dateFrom,
    dTo: dateTo,
    sBy: sortBy,
    sDir: sortDir,
  }), [selectedStatuses, selectedCategories, identifiedOnly, pendingMatchesOnly, pendingContactOnly, eventFilter, siteFilter, search, dateFrom, dateTo, sortBy, sortDir]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/business/events', { params: { status: 'active' } }).catch(() => ({ data: { events: [] } })),
      fetchItems(0, filterOpts),
    ]).then(([eventsRes, itemsData]) => {
      setEvents(eventsRes.data.events || []);
      setItems(itemsData.items);
      setTotal(itemsData.total);
    }).catch(() => {}).finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setLoading(true);
    fetchItems(0, filterOpts)
      .then(data => { setItems(data.items); setTotal(data.total); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [filterOpts, fetchItems]);

  // Debounce search input → search
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Persist filters to sessionStorage so they survive in-tab navigation
  useEffect(() => {
    try {
      sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify({
        search, selectedStatuses, selectedCategories, identifiedOnly,
        pendingMatchesOnly, pendingContactOnly, eventFilter, siteFilter, dateFrom, dateTo, datePreset,
        sortBy, sortDir,
      }));
    } catch {}
  }, [search, selectedStatuses, selectedCategories, identifiedOnly,
      pendingMatchesOnly, pendingContactOnly, eventFilter, siteFilter, dateFrom, dateTo, datePreset,
      sortBy, sortDir]);

  // Close filters popover on outside click
  useEffect(() => {
    if (!filtersOpen) return;
    const onClick = (e) => {
      if (filtersRef.current && !filtersRef.current.contains(e.target)) {
        setFiltersOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [filtersOpen]);

  const toggleInArray = (setter) => (val) => {
    setter(prev => prev.includes(val) ? prev.filter(v => v !== val) : [...prev, val]);
  };
  const toggleStatus = toggleInArray(setSelectedStatuses);
  const toggleCategory = toggleInArray(setSelectedCategories);

  const applyDatePreset = (preset) => {
    const now = new Date();
    let start = new Date(now);
    if (preset === '7d') start.setDate(start.getDate() - 6);
    else if (preset === '30d') start.setDate(start.getDate() - 29);
    else if (preset !== 'today') return;
    setDatePreset(preset);
    setDateFrom(toLocalYMD(start));
    setDateTo(toLocalYMD(now));
  };

  const applyCustomDates = (from, to) => {
    setDatePreset('custom');
    setDateFrom(from || '');
    setDateTo(to || '');
  };

  const clearDates = () => {
    setDatePreset('');
    setDateFrom('');
    setDateTo('');
  };

  // Active filter count for the badge (search excluded — it has its own input)
  const activeCount = useMemo(() => {
    let n = 0;
    if (selectedStatuses.length > 0) n += 1;
    if (selectedCategories.length > 0) n += 1;
    if (identifiedOnly) n += 1;
    if (pendingMatchesOnly) n += 1;
    if (pendingContactOnly) n += 1;
    if (eventFilter) n += 1;
    if (siteFilter) n += 1;
    if (datePreset) n += 1;
    return n;
  }, [selectedStatuses, selectedCategories, identifiedOnly, pendingMatchesOnly, pendingContactOnly, eventFilter, siteFilter, datePreset]);

  const clearAll = () => {
    setSelectedStatuses([]);
    setSelectedCategories([]);
    setIdentifiedOnly(false);
    setPendingMatchesOnly(false);
    setPendingContactOnly(false);
    setEventFilter('');
    setSiteFilter('');
    clearDates();
  };

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      const data = await fetchItems(items.length, filterOpts);
      setItems(prev => [...prev, ...data.items]);
    } catch {}
    setLoadingMore(false);
  };

  // Active chips
  const chips = [];
  if (selectedStatuses.length > 0) {
    chips.push({
      key: 'status',
      label: selectedStatuses.length === 1
        ? `${t('chipStatus')}: ${t(`status_${selectedStatuses[0]}`)}`
        : `${t('chipStatus')} · ${selectedStatuses.length}`,
      onRemove: () => setSelectedStatuses([]),
    });
  }
  if (selectedCategories.length > 0) {
    chips.push({
      key: 'category',
      label: selectedCategories.length === 1
        ? `${t('chipCategory')}: ${t(`cat_${selectedCategories[0]}`)}`
        : `${t('chipCategory')} · ${selectedCategories.length}`,
      onRemove: () => setSelectedCategories([]),
    });
  }
  if (datePreset) {
    let label = t('chipDates');
    if (datePreset === 'today') label = t('dateToday');
    else if (datePreset === '7d') label = t('date7d');
    else if (datePreset === '30d') label = t('date30d');
    else if (datePreset === 'custom' && (dateFrom || dateTo)) {
      const fmt = (ymd) => ymd ? new Date(`${ymd}T00:00:00`).toLocaleDateString() : '…';
      label = `${fmt(dateFrom)} – ${fmt(dateTo)}`;
    }
    chips.push({ key: 'dates', label, onRemove: clearDates });
  }
  if (identifiedOnly) {
    chips.push({ key: 'identified', label: t('filterIdentified'), onRemove: () => setIdentifiedOnly(false) });
  }
  if (pendingMatchesOnly) {
    chips.push({ key: 'pending', label: t('chipPendingMatches'), onRemove: () => setPendingMatchesOnly(false) });
  }
  if (pendingContactOnly) {
    chips.push({ key: 'pendingContact', label: t('chipPendingContact'), onRemove: () => setPendingContactOnly(false) });
  }
  if (eventFilter) {
    const evt = events.find(e => e.event_id === eventFilter);
    chips.push({ key: 'event', label: evt ? evt.name : t('chipEvent'), onRemove: () => setEventFilter('') });
  }
  if (siteFilter) {
    const st = sites.find(s => s.site_id === siteFilter);
    const label = siteFilter === 'none' ? t('itemSiteOrgLevel') : (st ? st.name : t('chipSite'));
    chips.push({ key: 'site', label, onRemove: () => setSiteFilter('') });
  }

  const isEmpty = items.length === 0;
  const noFiltersApplied = activeCount === 0 && !search;

  // Column sorting — toggling the active column flips direction;
  // a new column starts asc for text, desc for dates.
  const handleSort = (field) => {
    if (sortBy === field) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'date_time' || field === 'created_at' ? 'desc' : 'asc');
    }
  };

  const SortableTh = ({ field, children }) => {
    const active = sortBy === field;
    return (
      <th
        onClick={() => handleSort(field)}
        aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
        className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide cursor-pointer select-none hover:text-slate-700 transition-colors"
      >
        <span className="inline-flex items-center gap-1">
          {children}
          {active && (sortDir === 'asc'
            ? <ChevronUp size={12} className="text-teal-600" />
            : <ChevronDown size={12} className="text-teal-600" />)}
        </span>
      </th>
    );
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 data-testid="items-heading" className="text-2xl font-semibold text-slate-900">{t('navFoundItems')}</h1>
          <p data-testid="items-count" className="text-sm text-slate-500 mt-1">
            {total} items
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            data-testid="batch-item-btn"
            className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md text-sm font-medium transition-colors"
            onClick={() => navigate('/items/batch')}
            title={t('batchTitle')}
          >
            <Layers size={15} />
            <span className="hidden sm:inline">{t('batchButton')}</span>
          </button>
          <button
            data-testid="new-item-btn"
            className="flex items-center gap-2 px-4 py-2 btn-brand text-white rounded-md text-sm font-medium transition-colors"
            onClick={() => navigate('/items/new')}
          >
            <Plus size={15} />
            {t('newItem')}
          </button>
        </div>
      </div>

      {/* Primary bar: search + filters trigger */}
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <div className="relative flex-1 min-w-[10rem] max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            data-testid="items-search"
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('searchItemsPlaceholder')}
            className="h-9 pl-8 pr-8 w-full bg-white border border-slate-300 rounded-md text-sm text-slate-700 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-colors"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="relative" ref={filtersRef}>
          <button
            data-testid="filters-btn"
            type="button"
            onClick={() => setFiltersOpen(o => !o)}
            className={`inline-flex items-center gap-1.5 h-9 px-3 text-sm font-medium rounded-md border transition-colors ${
              activeCount > 0
                ? 'bg-teal-50 border-teal-200 text-teal-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal size={14} />
            {t('filters')}
            {activeCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-white text-[11px] font-semibold">
                {activeCount}
              </span>
            )}
          </button>

          {filtersOpen && (
            <div className="absolute right-0 top-full mt-1 w-80 bg-white border border-slate-200 rounded-lg shadow-lg z-20 max-h-[80vh] overflow-auto">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100">
                <span className="text-sm font-semibold text-slate-900">{t('filters')}</span>
                {activeCount > 0 && (
                  <button
                    type="button"
                    onClick={clearAll}
                    className="text-xs font-medium text-slate-500 hover:text-slate-700"
                  >
                    {t('clearAll')}
                  </button>
                )}
              </div>

              {/* Status */}
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-2">{t('chipStatus')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {STATUSES.map(s => {
                    const checked = selectedStatuses.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        data-testid={`filter-status-${s}`}
                        onClick={() => toggleStatus(s)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                          checked
                            ? 'bg-teal-50 border-teal-300 text-teal-700'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {t(`status_${s}`)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Category */}
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-2">{t('chipCategory')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map(cat => {
                    const checked = selectedCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleCategory(cat)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                          checked
                            ? 'bg-teal-50 border-teal-300 text-teal-700'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {t(`cat_${cat}`)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dates */}
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-2">{t('chipDates')}</p>
                <div className="flex gap-1.5 mb-2">
                  {['today', '7d', '30d'].map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyDatePreset(preset)}
                      className={`flex-1 px-2 py-1 text-xs font-medium rounded-md border transition-colors ${
                        datePreset === preset
                          ? 'bg-teal-50 border-teal-300 text-teal-700'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {t(preset === 'today' ? 'dateToday' : preset === '7d' ? 'date7d' : 'date30d')}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => applyCustomDates(e.target.value, dateTo)}
                    className="flex-1 h-8 px-2 bg-white border border-slate-300 rounded text-xs text-slate-700 outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                  />
                  <span className="text-slate-400 text-xs">–</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => applyCustomDates(dateFrom, e.target.value)}
                    className="flex-1 h-8 px-2 bg-white border border-slate-300 rounded text-xs text-slate-700 outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Identified */}
              <div className="px-4 py-3 border-b border-slate-100">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <IdCard size={14} className="text-slate-400" />
                    {t('filterIdentified')}
                  </span>
                  <input
                    type="checkbox"
                    checked={identifiedOnly}
                    onChange={(e) => setIdentifiedOnly(e.target.checked)}
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>
              </div>

              {/* Pending matches */}
              <div className="px-4 py-3 border-b border-slate-100">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <Bell size={14} className="text-slate-400" />
                    {t('filterPendingMatches')}
                  </span>
                  <input
                    type="checkbox"
                    checked={pendingMatchesOnly}
                    onChange={(e) => setPendingMatchesOnly(e.target.checked)}
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>
              </div>

              {/* Pending external contact (identified owners) */}
              <div className="px-4 py-3 border-b border-slate-100">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <PhoneCall size={14} className="text-slate-400" />
                    {t('filterPendingContact')}
                  </span>
                  <input
                    type="checkbox"
                    checked={pendingContactOnly}
                    onChange={(e) => setPendingContactOnly(e.target.checked)}
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>
              </div>

              {/* Site (only if the organization has sites) */}
              {visibleSites.length > 1 || (mySiteIds === null && visibleSites.length > 0) ? (
                <div className="px-4 py-3 border-b border-slate-100">
                  <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-2">{t('chipSite')}</p>
                  <select
                    data-testid="items-site-filter"
                    value={siteFilter}
                    onChange={(e) => setSiteFilter(e.target.value)}
                    className="w-full h-9 px-2 bg-white border border-slate-300 rounded-md text-sm text-slate-700 outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-colors"
                  >
                    <option value="">{t('itemsAllSites')}</option>
                    {visibleSites.map(st => (
                      <option key={st.site_id} value={st.site_id}>{st.name}</option>
                    ))}
                    {mySiteIds === null && <option value="none">{t('itemSiteOrgLevel')}</option>}
                  </select>
                </div>
              ) : null}

              {/* Event (only if any exists) */}
              {events.length > 0 && (
                <div className="px-4 py-3">
                  <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-2">{t('chipEvent')}</p>
                  <select
                    value={eventFilter}
                    onChange={(e) => setEventFilter(e.target.value)}
                    className="w-full h-9 px-2 bg-white border border-slate-300 rounded-md text-sm text-slate-700 outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-colors"
                  >
                    <option value="">{t('evtAllEvents')}</option>
                    {events.map(evt => (
                      <option key={evt.event_id} value={evt.event_id}>{evt.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {view === 'cards' && (
            <select
              data-testid="items-card-sort"
              aria-label={t('sortLabel')}
              value={CARD_SORTS.some(o => o.value === `${sortBy}:${sortDir}`) ? `${sortBy}:${sortDir}` : ''}
              onChange={(e) => {
                const [field, dir] = e.target.value.split(':');
                setSortBy(field);
                setSortDir(dir);
              }}
              className="h-9 px-2.5 bg-white border border-slate-200 rounded-md text-sm text-slate-700 outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
            >
              <option value="" disabled hidden>{t('sortLabel')}</option>
              {CARD_SORTS.map(o => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
            </select>
          )}
          <div role="group" aria-label={t('viewLabel')} className="inline-flex h-9 p-0.5 bg-slate-100 rounded-md">
            {[['list', List, 'viewList'], ['cards', LayoutGrid, 'viewCards']].map(([v, Icon, label]) => (
              <button
                key={v}
                type="button"
                data-testid={`items-view-${v}`}
                aria-pressed={view === v}
                title={t(label)}
                aria-label={t(label)}
                onClick={() => changeView(v)}
                className={`inline-flex items-center justify-center w-9 rounded transition-colors ${
                  view === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Icon size={15} />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active filter chips */}
      {chips.length > 0 && (
        <div className="flex items-center flex-wrap gap-1.5 mb-6">
          {chips.map(chip => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onRemove}
              className="inline-flex items-center gap-1.5 h-7 pl-2.5 pr-2 text-xs font-medium rounded-md bg-teal-50 text-teal-700 border border-teal-200 hover:bg-teal-100 transition-colors"
            >
              {chip.label}
              <X size={12} className="opacity-70" />
            </button>
          ))}
          {activeCount > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="text-xs font-medium text-slate-500 hover:text-slate-700 ml-1"
            >
              {t('clearAll')}
            </button>
          )}
        </div>
      )}
      {chips.length === 0 && <div className="mb-6" />}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-5 h-5 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
        </div>
      ) : isEmpty ? (
        <div data-testid="items-empty" className="flex flex-col items-center justify-center py-20 text-center">
          <Package size={32} className="text-slate-300 mb-3" />
          <p className="text-sm font-medium text-slate-900">
            {noFiltersApplied ? t('noItemsYet') : t('noItemsMatching')}
          </p>
          <p className="text-sm text-slate-500 mt-1">
            {noFiltersApplied ? t('startRegistering') : t('tryAdjustFilters')}
          </p>
        </div>
      ) : (
        <>
          {view === 'cards' ? (
            <div data-testid="items-cards" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {items.map(item => (
                <ItemCard key={item.item_id} item={item} t={t} onOpen={() => navigate(`/items/${item.item_id}`)} />
              ))}
            </div>
          ) : (
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
            <table data-testid="items-table" className="w-full">
              <thead>
                <tr className="border-b border-slate-100">
                  <SortableTh field="title">{t('colItem')}</SortableTh>
                  <SortableTh field="category">{t('colCategory')}</SortableTh>
                  <SortableTh field="date_time">{t('colDate')}</SortableTh>
                  <SortableTh field="status">{t('colStatus')}</SortableTh>
                  <th className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">{t('colMatches')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.item_id} data-testid={`item-row-${item.item_id}`} className="border-b border-slate-100 hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => navigate(`/items/${item.item_id}`)}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        {item.photos?.[0] ? (
                          <img src={item.photos[0]} alt="" className="w-9 h-9 rounded-lg object-cover flex-shrink-0" />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                            <Package size={14} className="text-slate-300" />
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-medium text-slate-900 line-clamp-1">{item.title}</p>
                            {item.identified_owner && (
                              <span
                                title={item.identified_owner.owner_name || ''}
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                  item.identified_owner.matched_user_id
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {item.identified_owner.matched_user_id ? <UserCheck size={10} /> : <IdCard size={10} />}
                                {item.identified_owner.doc_number_masked || t('identifiedOwner')}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 line-clamp-1">
                            {item.site_name && <span className="font-medium text-slate-600">{item.site_name} · </span>}
                            {item.address || '—'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-sm text-slate-500 capitalize">{item.category || '—'}</span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-sm text-slate-500">
                        {item.date_time ? new Date(item.date_time).toLocaleDateString() : new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium ${STATUS_COLORS[item.status] || 'bg-slate-100 text-slate-500'}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      {item.pending_matches > 0 ? (
                        <span className="inline-flex items-center justify-center min-w-[22px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold tabular-nums">
                          {item.pending_matches}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}

          {items.length < total && (
            <button
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="w-full mt-4 py-2.5 text-sm font-medium text-slate-500 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              {loadingMore ? (
                <span className="inline-flex items-center gap-2">
                  <span className="w-3.5 h-3.5 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
                </span>
              ) : (
                `${t('loadMore')} · ${total - items.length} ${t('remaining')}`
              )}
            </button>
          )}
        </>
      )}
    </div>
  );
}
