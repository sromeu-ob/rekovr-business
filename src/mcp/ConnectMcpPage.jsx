import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Loader2, Sparkles, X, AlertCircle } from 'lucide-react';
import api from '../api';
import { useI18n } from '../contexts/I18nContext';
import LoginPage from '../pages/LoginPage';
import Wordmark from '../components/Wordmark';
import { mcpText } from './strings';

/**
 * Where an AI assistant sends the member to approve a connection (OAuth
 * consent). Signs in first if needed, shows what the assistant will and will
 * not be able to do, and hands the answer back to the assistant.
 */
export default function ConnectMcpPage({ auth }) {
  const { language } = useI18n();
  const m = (key, vars) => mcpText(language, key, vars);
  const [params] = useSearchParams();
  const requestId = params.get('request');

  const [signedIn, setSignedIn] = useState(Boolean(auth));
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null); // 'approve' | 'deny'

  useEffect(() => {
    if (!signedIn || !requestId) return;
    api.get(`/business/mcp/requests/${encodeURIComponent(requestId)}`)
      .then(res => setInfo(res.data))
      .catch(err => setError(err.response?.status === 404 ? m('connectExpired') : (err.response?.data?.detail || m('connectExpired'))));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, requestId]);

  const answer = async (action) => {
    setBusy(action);
    try {
      const res = await api.post(`/business/mcp/requests/${encodeURIComponent(requestId)}/${action}`);
      window.location.href = res.data.redirect_url;
    } catch (err) {
      setError(err.response?.data?.detail || m('connectExpired'));
      setBusy(null);
    }
  };

  if (!signedIn) {
    return (
      <div>
        <p className="fixed top-4 inset-x-0 text-center text-sm text-slate-600 z-10 px-4">{m('connectSignIn')}</p>
        <LoginPage onLogin={() => setSignedIn(true)} />
      </div>
    );
  }

  const client = info?.client_name || m('connectUnknownClient');

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-6"><Wordmark /></div>
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6" data-testid="mcp-consent">
          {!requestId || error ? (
            <div className="text-center py-4">
              <AlertCircle size={28} className="text-amber-500 mx-auto mb-3" />
              <p className="text-sm text-slate-700" data-testid="mcp-consent-error">{error || m('connectExpired')}</p>
            </div>
          ) : !info ? (
            <div className="flex justify-center py-10"><Loader2 size={20} className="text-slate-400 animate-spin" /></div>
          ) : busy ? (
            <div className="text-center py-8">
              <Loader2 size={20} className="text-teal-600 animate-spin mx-auto mb-3" />
              <p className="text-sm text-slate-600">{m('connectRedirecting')}</p>
            </div>
          ) : (
            <>
              <div className="w-11 h-11 rounded-full bg-teal-50 flex items-center justify-center mb-4">
                <Sparkles size={20} className="text-teal-600" />
              </div>
              <h1 className="text-lg font-semibold text-slate-900" data-testid="mcp-consent-title">
                {m('connectTitle', { client })}
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                {m('connectAs', { user: info.user_name || info.user_email, org: info.organization_name })}
              </p>
              {info.limited_to_sites?.length > 0 && (
                <p className="text-sm text-slate-600 mt-1">{m('connectSites', { sites: info.limited_to_sites.join(', ') })}</p>
              )}

              <div className="mt-5 space-y-4">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">{m('connectCan')}</p>
                  {['connectCan1', 'connectCan2'].map(k => (
                    <p key={k} className="flex items-start gap-2 text-sm text-slate-700 mb-1.5">
                      <Check size={15} className="text-emerald-600 mt-0.5 flex-shrink-0" /> {m(k)}
                    </p>
                  ))}
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">{m('connectCannot')}</p>
                  {['connectCannot1', 'connectCannot2'].map(k => (
                    <p key={k} className="flex items-start gap-2 text-sm text-slate-700 mb-1.5">
                      <X size={15} className="text-slate-400 mt-0.5 flex-shrink-0" /> {m(k)}
                    </p>
                  ))}
                </div>
              </div>

              <p className="text-xs text-slate-400 mt-5">{m('connectNote')}</p>

              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  data-testid="mcp-consent-deny"
                  onClick={() => answer('deny')}
                  className="flex-1 py-2.5 rounded-md text-sm font-medium bg-slate-100 text-slate-700 hover:bg-slate-200"
                >
                  {m('connectDeny')}
                </button>
                <button
                  type="button"
                  data-testid="mcp-consent-allow"
                  onClick={() => answer('approve')}
                  className="flex-1 py-2.5 rounded-md text-sm font-medium btn-brand text-white"
                >
                  {m('connectAllow')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
