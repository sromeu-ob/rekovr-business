import { useEffect, useState } from 'react';
import { Copy, Check, Sparkles, Unplug } from 'lucide-react';
import api from '../api';
import { useI18n } from '../contexts/I18nContext';
import { mcpText } from './strings';

/** Settings card: the connector URL and the AI assistants connected to the organization. */
export default function McpConnectionsSection() {
  const { language } = useI18n();
  const m = (key, vars) => mcpText(language, key, vars);
  const [status, setStatus] = useState(null);
  const [connections, setConnections] = useState([]);
  const [copied, setCopied] = useState(false);

  const load = () => api.get('/business/mcp/connections')
    .then(res => setConnections(res.data.connections || []))
    .catch(() => {});

  useEffect(() => {
    api.get('/business/mcp/status').then(res => {
      setStatus(res.data);
      if (res.data.enabled) load();
    }).catch(() => setStatus({ enabled: false }));
  }, []);

  if (!status?.enabled) return null;

  const fmt = (iso) => (iso ? new Date(iso).toLocaleDateString(language, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(status.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard not available */ }
  };

  const revoke = async (grantId) => {
    if (!window.confirm(m('sectionRevokeConfirm'))) return;
    await api.delete(`/business/mcp/connections/${grantId}`).catch(() => {});
    load();
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden" data-testid="mcp-section">
      <div className="px-6 py-5 border-b border-slate-100">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Sparkles size={15} className="text-teal-600" /> {m('sectionTitle')}
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">{m('sectionDesc')}</p>
      </div>
      <div className="px-6 py-5 space-y-5">
        <div>
          <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1.5">{m('sectionUrlLabel')}</label>
          <div className="flex gap-2">
            <input readOnly value={status.url} data-testid="mcp-url"
              className="flex-1 min-w-0 h-10 px-3 bg-slate-50 border border-slate-200 rounded-md text-sm text-slate-700 font-mono" />
            <button type="button" onClick={copy}
              className="flex items-center gap-1.5 px-3 h-10 rounded-md text-sm font-medium bg-slate-100 text-slate-700 hover:bg-slate-200">
              {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
              {copied ? m('sectionCopied') : m('sectionCopy')}
            </button>
          </div>
          <p className="text-xs text-slate-400 mt-1.5">{m('sectionHowTo')}</p>
        </div>

        {connections.length === 0 ? (
          <p className="text-sm text-slate-500">{m('sectionNone')}</p>
        ) : (
          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-md" data-testid="mcp-connections">
            {connections.map(c => (
              <li key={c.grant_id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {c.client_name || m('connectUnknownClient')}
                    {!c.mine && c.user_name && <span className="font-normal text-slate-500"> · {m('sectionBy', { user: c.user_name })}</span>}
                  </p>
                  <p className="text-xs text-slate-400">
                    {m('sectionConnectedOn', { date: fmt(c.created_at) })} · {c.last_used_at ? m('sectionLastUsed', { date: fmt(c.last_used_at) }) : m('sectionNeverUsed')}
                  </p>
                </div>
                <button type="button" onClick={() => revoke(c.grant_id)} data-testid="mcp-revoke"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-red-600 hover:bg-red-50">
                  <Unplug size={13} /> {m('sectionRevoke')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
