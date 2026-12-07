import { useState } from 'react';
import { BellRing, Package, AlertTriangle, CheckCircle2 } from 'lucide-react';
import api from '../api';
import { useI18n } from '../contexts/I18nContext';

/**
 * Admin-only home card: found items that carry a spot (room, court, locker),
 * grouped by site, spot and day. Reception types the guest's email and the
 * ordinary claim invitation goes out — the address is stored only on the
 * invitation, never on the item.
 */

function groupKey(g) {
  return `${g.site_id || ''}|${g.spot}|${g.day}`;
}

function timeOf(iso, language) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(language, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// The languages the invitation email is written in.
const EMAIL_LANGUAGES = [
  { code: 'ca', label: 'CA' },
  { code: 'es', label: 'ES' },
  { code: 'en', label: 'EN' },
];

function NoticeGroup({ group, onDone, defaultLanguage }) {
  const { t, language } = useI18n();
  const [email, setEmail] = useState('');
  // A hotel guest often reads a different language from the organization's.
  const [emailLanguage, setEmailLanguage] = useState(defaultLanguage);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [needsAck, setNeedsAck] = useState(false);
  // Dismissing takes the items off this list for good, so it asks first.
  const [confirmDismiss, setConfirmDismiss] = useState(false);

  const ids = group.items.map(i => i.item_id);
  const place = [group.site_name, `${group.spot_label || ''} ${group.spot}`.trim()].filter(Boolean).join(' · ');
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const fail = (err) => {
    const detail = err?.response?.data?.detail;
    if (detail === 'unverifiable_item') {
      setNeedsAck(true);
      return;
    }
    setError(detail === 'items_changed' ? t('gnItemsChanged') : t('gnError'));
  };

  const notify = async (ack = false) => {
    setBusy(true);
    setError('');
    try {
      await api.post('/business/guest-notices/notify', {
        item_ids: ids, email: email.trim(), acknowledge_unverifiable: ack, language: emailLanguage,
      });
      onDone(group, t('gnSent').replace('{email}', email.trim()));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const dismiss = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/business/guest-notices/dismiss', { item_ids: ids });
      onDone(group, t('gnDismissed'));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="guest-notice-group" className="px-4 py-3">
      <div className="flex items-baseline gap-2">
        <p className="text-[13.5px] font-semibold text-slate-900 truncate">{place}</p>
        <span className="ml-auto text-[11px] text-slate-400 whitespace-nowrap">
          {timeOf(group.items[0]?.found_at, language)}
        </span>
      </div>

      <div className="flex flex-wrap gap-2 mt-2">
        {group.items.map(item => (
          <div key={item.item_id} className="flex items-center gap-2 bg-slate-50 rounded-md pr-2.5 max-w-full">
            {item.photo ? (
              <img src={item.photo} alt="" className="w-10 h-10 rounded-md object-cover flex-shrink-0" />
            ) : (
              <div className="w-10 h-10 rounded-md bg-slate-100 flex items-center justify-center flex-shrink-0">
                <Package size={14} className="text-slate-300" />
              </div>
            )}
            <span className="text-[12px] text-slate-600 truncate">{item.title || '—'}</span>
          </div>
        ))}
      </div>

      <form
        className="flex flex-wrap items-center gap-2 mt-3"
        onSubmit={(e) => { e.preventDefault(); if (emailOk && !busy) notify(false); }}
      >
        <input
          data-testid="guest-notice-email"
          type="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setNeedsAck(false); setError(''); }}
          placeholder={t('gnEmailPlaceholder')}
          className="flex-1 min-w-[220px] h-9 px-3 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
        />
        <select
          data-testid="guest-notice-language"
          value={emailLanguage}
          onChange={(e) => setEmailLanguage(e.target.value)}
          aria-label={t('gnEmailLanguage')}
          title={t('gnEmailLanguage')}
          className="h-9 px-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500"
        >
          {EMAIL_LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
        <button
          data-testid="guest-notice-send"
          type="submit"
          disabled={!emailOk || busy}
          className="h-9 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-md disabled:opacity-40 transition-colors"
        >
          {t('gnNotify')}
        </button>
        <button
          data-testid="guest-notice-dismiss"
          type="button"
          onClick={() => setConfirmDismiss(true)}
          disabled={busy || confirmDismiss}
          className="h-9 px-3 text-[12.5px] font-medium text-slate-500 hover:text-slate-800 disabled:opacity-40"
        >
          {t('gnDismiss')}
        </button>
      </form>

      {confirmDismiss && (
        <div data-testid="guest-notice-dismiss-confirm" className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
          <p className="text-[12px] text-slate-700 flex-1 min-w-[200px]">{t('gnDismissConfirm')}</p>
          <button
            type="button"
            data-testid="guest-notice-dismiss-yes"
            onClick={() => { setConfirmDismiss(false); dismiss(); }}
            disabled={busy}
            className="h-7 px-3 text-[12px] font-semibold text-white bg-slate-800 hover:bg-slate-900 rounded disabled:opacity-40"
          >
            {t('gnDismissYes')}
          </button>
          <button
            type="button"
            onClick={() => setConfirmDismiss(false)}
            className="h-7 px-2 text-[12px] font-medium text-slate-500 hover:text-slate-800"
          >
            {t('cancel')}
          </button>
        </div>
      )}

      {needsAck && (
        <div className="mt-2 flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
          <AlertTriangle size={14} className="text-amber-600 mt-0.5 flex-shrink-0" />
          <div className="text-[12px] text-amber-800">
            <p>{t('gnThinWarning')}</p>
            <button
              type="button"
              onClick={() => notify(true)}
              disabled={busy}
              className="mt-1 font-semibold underline disabled:opacity-40"
            >
              {t('gnSendAnyway')}
            </button>
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-[12px] text-rose-600">{error}</p>}
    </div>
  );
}

export default function GuestNoticeCard({ data, onChange, orgLanguage }) {
  const { t, language } = useI18n();
  const known = (l) => EMAIL_LANGUAGES.some(x => x.code === l);
  const defaultLanguage = known(orgLanguage) ? orgLanguage : known(language) ? language : 'en';
  const [flash, setFlash] = useState('');
  const groups = data?.groups || [];

  if (groups.length === 0 && !flash) return null;

  const done = (group, message) => {
    setFlash(message);
    onChange(groups.filter(g => groupKey(g) !== groupKey(group)));
  };

  return (
    <section data-testid="home-guest-notices" className="bg-white rounded-lg border border-slate-200">
      <header className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100">
        <BellRing size={14} className="text-slate-400" strokeWidth={1.8} />
        <h2 className="text-[13px] font-bold text-slate-900">{t('gnTitle')}</h2>
        {groups.length > 0 && (
          <span className="inline-flex items-center justify-center min-w-[20px] h-[18px] px-1.5 rounded-full text-[10.5px] font-bold tabular-nums bg-orange-100 text-orange-700">
            {groups.length}
          </span>
        )}
      </header>
      <p className="px-4 pt-2.5 text-[11.5px] text-slate-400">{t('gnHint')}</p>
      {flash && (
        <p className="mx-4 mt-2 flex items-center gap-1.5 text-[12px] text-emerald-700">
          <CheckCircle2 size={13} /> {flash}
        </p>
      )}
      <div className="divide-y divide-slate-50">
        {groups.map(g => (
          <NoticeGroup key={groupKey(g)} group={g} onDone={done} defaultLanguage={defaultLanguage} />
        ))}
      </div>
    </section>
  );
}
