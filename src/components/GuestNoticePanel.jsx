import { useState } from 'react';
import { BellRing, RotateCcw } from 'lucide-react';
import api from '../api';
import { useI18n } from '../contexts/I18nContext';

/**
 * Item page: where the item was found (room, court…) and what happened with
 * the guest notice — still waiting on the home list, notified (with the
 * invitation's masked address and state), or dismissed. An admin can put a
 * dismissed item back on the list.
 */

const INVITE_STATE_LABEL = {
  usable: 'claimInviteStateWaiting',
  already_accepted: 'claimInviteStateAccepted',
  expired: 'claimInviteStateExpired',
  cancelled: 'claimInviteStateCancelled',
  purged: 'claimInviteStateExpired',
};

function when(iso, language) {
  if (!iso) return '';
  return new Date(iso).toLocaleString(language, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function GuestNoticePanel({ item, spotLabel, isAdmin, onRestored }) {
  const { t, language } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const notice = item.guest_notice;

  if (!item.spot && !notice) return null;

  const restore = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post(`/business/guest-notices/${item.item_id}/restore`);
      onRestored();
    } catch {
      setError(t('gnError'));
    } finally {
      setBusy(false);
    }
  };

  const fill = (key) => t(key)
    .replace('{date}', when(notice?.at, language))
    .replace('{name}', notice?.by_name || '—');

  return (
    <div data-testid="item-guest-notice" className="bg-white rounded-lg border border-slate-200">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
        <BellRing size={14} className="text-slate-400" strokeWidth={1.5} />
        <span className="text-xs font-semibold text-slate-600">{t('gnPanelTitle')}</span>
      </div>
      <div className="px-4 py-3.5 space-y-2">
        {item.spot && (
          <p className="text-sm font-semibold text-slate-900">
            {`${spotLabel || t('gnSpotFallback')} ${item.spot}`}
          </p>
        )}

        {!notice && (
          <p className="text-xs text-slate-500">{t('gnPanelPending')}</p>
        )}

        {notice?.state === 'notified' && (
          <>
            <p className="text-xs text-slate-600">{fill('gnPanelNotified')}</p>
            {notice.invite && (
              <p className="text-xs text-slate-500">
                {notice.invite.email && <span className="font-mono">{notice.invite.email}</span>}
                {notice.invite.email && ' · '}
                {t(INVITE_STATE_LABEL[notice.invite.state] || 'claimInviteStateWaiting')}
              </p>
            )}
          </>
        )}

        {notice?.state === 'dismissed' && (
          <>
            <p className="text-xs text-slate-600">{fill('gnPanelDismissed')}</p>
            <p className="text-xs text-slate-400">{t('gnPanelDismissedNote')}</p>
            {isAdmin && (
              <button
                type="button"
                data-testid="item-guest-notice-restore"
                onClick={restore}
                disabled={busy}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 disabled:opacity-40"
              >
                <RotateCcw size={12} /> {t('gnPanelRestore')}
              </button>
            )}
          </>
        )}
        {error && <p className="text-xs text-rose-600">{error}</p>}
      </div>
    </div>
  );
}
