import { useNavigate } from 'react-router-dom';
import { ChevronRight, Building2 } from 'lucide-react';
import { useI18n } from '../contexts/I18nContext';

// Order of the segments in each bar, left to right: done first, then what
// the org owes, then what waits on someone else, then what nobody claimed.
export const SITE_SEGMENTS = [
  { key: 'recovered',         color: 'bg-emerald-500', label: 'siteSegRecovered' },
  { key: 'awaiting_pickup',   color: 'bg-teal-300',    label: 'siteSegAwaitingPickup' },
  { key: 'needs_action',      color: 'bg-amber-400',   label: 'siteSegNeedsAction' },
  { key: 'awaiting_claimant', color: 'bg-sky-300',     label: 'siteSegAwaitingClaimant' },
  { key: 'unclaimed',         color: 'bg-slate-300',   label: 'siteSegUnclaimed' },
  { key: 'closed',            color: 'bg-slate-200',   label: 'siteSegClosed' },
];

function StackedBar({ counts, total, t }) {
  if (!total) return <div className="h-2 rounded-full bg-slate-100" />;
  return (
    <div className="flex h-2 rounded-full overflow-hidden bg-slate-100">
      {SITE_SEGMENTS.map(seg => {
        const n = counts[seg.key] || 0;
        if (!n) return null;
        return (
          <div
            key={seg.key}
            className={seg.color}
            style={{ width: `${(n / total) * 100}%` }}
            title={`${t(seg.label)}: ${n}`}
          />
        );
      })}
    </div>
  );
}

export default function SitesBreakdown({ data }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  if (!data?.sites?.length) return null;

  const { sites, totals } = data;
  const used = SITE_SEGMENTS.filter(s => (totals.counts[s.key] || 0) > 0);

  return (
    <section data-testid="sites-breakdown" className="bg-white rounded-lg border border-slate-200 mt-6">
      <div className="px-5 py-4 border-b border-slate-100">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p className="text-sm font-medium text-slate-900">{t('sitesBreakdownTitle')}</p>
            <p className="text-xs text-slate-500 mt-0.5">{t('sitesBreakdownDesc')}</p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {totals.counts.needs_action > 0 && (
              <span data-testid="sites-total-needs-action" className="px-2 py-1 rounded-md bg-amber-50 text-amber-800 font-medium tabular-nums">
                {totals.counts.needs_action} {t('siteNeedAction')}
              </span>
            )}
            {totals.counts.awaiting_pickup > 0 && (
              <span className="px-2 py-1 rounded-md bg-teal-50 text-teal-800 font-medium tabular-nums">
                {totals.counts.awaiting_pickup} {t('siteAwaitingPickupShort')}
              </span>
            )}
          </div>
        </div>
        {used.length > 0 && (
          <div className="flex items-center gap-x-4 gap-y-1 flex-wrap mt-3">
            {used.map(seg => (
              <span key={seg.key} className="flex items-center gap-1.5 text-xs text-slate-500">
                <span className={`w-2.5 h-2.5 rounded-sm ${seg.color}`} />
                {t(seg.label)}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="hidden md:grid grid-cols-[minmax(0,14rem)_minmax(0,1fr)_4rem_8rem_7rem_1rem] gap-4 px-5 py-2 text-[11px] font-medium text-slate-400 uppercase tracking-wide border-b border-slate-100">
        <span>{t('siteColSite')}</span>
        <span>{t('siteColStates')}</span>
        <span className="text-right">{t('siteColTotal')}</span>
        <span>{t('siteColAction')}</span>
        <span>{t('siteColOldest')}</span>
        <span />
      </div>

      <div className="divide-y divide-slate-100">
        {sites.map(site => {
          const needs = site.counts.needs_action || 0;
          const name = site.site_id === 'none' ? t('itemSiteOrgLevel') : site.name;
          return (
            <button
              key={site.site_id}
              data-testid={`site-row-${site.site_id}`}
              onClick={() => navigate(`/items?site=${encodeURIComponent(site.site_id)}`)}
              className="w-full grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_4rem_8rem_7rem_1rem] gap-x-4 gap-y-2 items-center px-5 py-3 text-left hover:bg-slate-50 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Building2 size={14} className="text-slate-400 flex-shrink-0" />
                <span className={`text-sm truncate ${site.site_id === 'none' ? 'text-slate-500 italic' : 'font-medium text-slate-900'}`}>{name}</span>
              </span>
              <span className="col-span-2 md:col-span-1 order-last md:order-none">
                <StackedBar counts={site.counts} total={site.total} t={t} />
              </span>
              <span className="text-sm text-slate-900 tabular-nums text-right">{site.total}</span>
              <span className="hidden md:block">
                {needs > 0 ? (
                  <span className="inline-flex px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-xs font-medium tabular-nums">
                    {needs} {t('siteNeedAction')}
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )}
              </span>
              <span className="hidden md:block text-xs text-slate-500 tabular-nums">
                {site.oldest_open_days == null
                  ? '—'
                  : site.oldest_open_days === 0
                    ? t('siteOldestToday')
                    : t('siteOldestDays').replace('{n}', site.oldest_open_days)}
              </span>
              <ChevronRight size={14} className="hidden md:block text-slate-300" />
            </button>
          );
        })}
      </div>
    </section>
  );
}
