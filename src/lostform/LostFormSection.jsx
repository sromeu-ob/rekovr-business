import { useEffect, useRef, useState } from 'react';
import { ClipboardList, Copy, Check, ExternalLink, Loader2, Upload } from 'lucide-react';
import api, { photoUrl } from '../api';
import { useI18n } from '../contexts/I18nContext';
import { lostFormText } from './strings';

/** Settings card: the organization's public lost-report form — on/off, branding, address, counts. */
export default function LostFormSection() {
  const { language } = useI18n();
  const m = (key, vars) => lostFormText(language, key, vars);
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(''); // '' | 'saved' | 'error'
  const [copied, setCopied] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  const apply = (d) => {
    setData(d);
    setDraft({ enabled: d.enabled, color: d.color, logo_url: d.logo_url, intro: d.intro || '' });
  };

  useEffect(() => {
    api.get('/business/lost-form').then(res => apply(res.data)).catch(() => {});
  }, []);

  if (!data || !draft) return null;

  const embed = `<iframe src="${data.url}" style="width:100%;min-height:900px;border:0" title="Lost property"></iframe>`;

  const copy = async (text, which) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied(''), 1500);
    } catch { /* clipboard not available */ }
  };

  const save = async (patch = {}) => {
    setSaving(true);
    setStatus('');
    try {
      const res = await api.put('/business/lost-form', { ...draft, ...patch });
      apply(res.data);
      setStatus('saved');
      setTimeout(() => setStatus(''), 2000);
    } catch {
      setStatus('error');
    } finally {
      setSaving(false);
    }
  };

  const uploadLogo = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await api.post('/business/lost-form/logo', form);
      setDraft(d => ({ ...d, logo_url: res.data.url }));
    } catch {
      setStatus('error');
    } finally {
      setUploading(false);
    }
  };

  const canEnable = data.has_location;
  const counts = data.last_30_days;

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden" data-testid="lost-form-section">
      <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <ClipboardList size={15} className="text-teal-600" /> {m('title')}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">{m('desc')}</p>
        </div>
        <label className={`flex items-center gap-2 text-sm font-medium flex-shrink-0 ${canEnable || draft.enabled ? 'text-slate-700' : 'text-slate-400'}`}>
          <input type="checkbox" data-testid="lost-form-enabled" className="w-4 h-4" checked={draft.enabled}
            disabled={saving || (!canEnable && !draft.enabled)}
            onChange={e => { setDraft(d => ({ ...d, enabled: e.target.checked })); save({ enabled: e.target.checked }); }} />
          {m('enabled')}
        </label>
      </div>

      <div className="px-6 py-5 space-y-5">
        {!canEnable && <p className="text-sm text-amber-700 bg-amber-50 rounded-md px-3 py-2">{m('noLocation')}</p>}

        {data.url && (
          <div>
            <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1.5">{m('url')}</label>
            <div className="flex gap-2">
              <input readOnly value={data.url} data-testid="lost-form-url"
                className="flex-1 min-w-0 h-10 px-3 bg-slate-50 border border-slate-200 rounded-md text-sm text-slate-700 font-mono" />
              <button type="button" onClick={() => copy(data.url, 'url')}
                className="flex items-center gap-1.5 px-3 h-10 rounded-md text-sm font-medium bg-slate-100 text-slate-700 hover:bg-slate-200">
                {copied === 'url' ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                {copied === 'url' ? m('copied') : m('copy')}
              </button>
              <a href={data.url} target="_blank" rel="noreferrer"
                className="flex items-center gap-1.5 px-3 h-10 rounded-md text-sm font-medium bg-slate-100 text-slate-700 hover:bg-slate-200">
                <ExternalLink size={14} /> {m('open')}
              </a>
            </div>
            <p className="text-xs text-slate-400 mt-2">{m('howTo')}</p>
            <div className="flex gap-2 mt-1.5">
              <code className="flex-1 min-w-0 truncate px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600">{embed}</code>
              <button type="button" onClick={() => copy(embed, 'embed')}
                className="flex items-center gap-1.5 px-3 rounded-md text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200">
                {copied === 'embed' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1.5">{m('color')}</label>
            <div className="flex items-center gap-2">
              <input type="color" value={draft.color} data-testid="lost-form-color"
                onChange={e => setDraft(d => ({ ...d, color: e.target.value }))}
                className="w-10 h-10 rounded-md border border-slate-200 cursor-pointer" />
              <span className="text-sm font-mono text-slate-600">{draft.color.toUpperCase()}</span>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1.5">{m('logo')}</label>
            <div className="flex items-center gap-3">
              {draft.logo_url && <img src={photoUrl(draft.logo_url)} alt="" className="h-10 max-w-[120px] object-contain" />}
              <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
                className="flex items-center gap-1.5 px-3 h-10 rounded-md text-sm font-medium bg-slate-100 text-slate-700 hover:bg-slate-200">
                {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {m('logoUpload')}
              </button>
              {draft.logo_url && (
                <button type="button" onClick={() => setDraft(d => ({ ...d, logo_url: null }))}
                  className="text-sm text-slate-500 hover:text-red-600">{m('logoRemove')}</button>
              )}
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                onChange={e => uploadLogo(e.target.files?.[0])} />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1.5">{m('intro')}</label>
          <textarea rows={2} maxLength={300} value={draft.intro} placeholder={m('introPh')} data-testid="lost-form-intro"
            onChange={e => setDraft(d => ({ ...d, intro: e.target.value }))}
            className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm text-slate-700" />
        </div>

        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-slate-500" data-testid="lost-form-stats">
            {m('stats', { sent: counts.sent, confirmed: counts.confirmed, matched: counts.matched })}
          </p>
          <div className="flex items-center gap-3">
            {status === 'saved' && <span className="text-sm text-emerald-600">{m('saved')}</span>}
            {status === 'error' && <span className="text-sm text-red-600">{m('error')}</span>}
            <button type="button" onClick={() => save()} disabled={saving} data-testid="lost-form-save"
              className="flex items-center gap-1.5 px-4 h-9 rounded-md text-sm font-medium btn-brand text-white disabled:opacity-60">
              {saving && <Loader2 size={14} className="animate-spin" />} {m('save')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
