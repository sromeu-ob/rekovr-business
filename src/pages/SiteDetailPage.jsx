import { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, MapPin, Pencil, Trash2, Loader2, CheckCircle, AlertTriangle,
  Zap, ShieldCheck, QrCode, PenLine, Truck, DoorOpen,
} from 'lucide-react';
import api from '../api';
import { useI18n } from '../contexts/I18nContext';
import { Button, Card, Input, Label, Modal } from '../components/ui';
import LocationSearchInput from '../components/LocationSearchInput';
import LocationPreview from '../components/LocationPreview';
import Toggle from '../components/Toggle';
import { COUNTRIES } from '../lib/countries';

// Order and presentation of the setting groups a site may customise.
// Keys match the backend (org_settings.SITE_SETTING_GROUPS).
const GROUPS = [
  { key: 'auto_accept', icon: Zap },
  { key: 'verification', icon: ShieldCheck },
  { key: 'pickup', icon: QrCode },
  { key: 'delivery_signature', icon: PenLine },
  { key: 'shipping', icon: Truck },
  { key: 'spot', icon: DoorOpen },
];

const inputCls = 'w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 placeholder:text-slate-400 transition-colors disabled:bg-slate-50 disabled:text-slate-500';

function errorText(err, fallback) {
  const detail = err?.response?.data?.detail;
  return Array.isArray(detail) ? detail.join(', ') : detail || fallback;
}

export default function SiteDetailPage({ auth }) {
  const { siteId } = useParams();
  const navigate = useNavigate();
  const { t, language } = useI18n();
  const [settings, setSettings] = useState(null);
  const [site, setSite] = useState(null);
  const [error, setError] = useState(null);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = () =>
    Promise.all([
      api.get('/business/sites'),
      api.get(`/business/sites/${siteId}/settings`),
    ])
      .then(([listRes, settingsRes]) => {
        setSite(listRes.data.sites.find(s => s.site_id === siteId) || null);
        setSettings(settingsRes.data);
      })
      .catch(() => setError(t('sitesLoadError')));

  useEffect(() => { load(); }, [siteId]);

  async function saveLocation(location) {
    try {
      const res = await api.put(`/business/sites/${siteId}`, { default_location: location });
      setSite(s => ({ ...s, ...res.data }));
    } catch (err) {
      setError(errorText(err, t('failedToSave')));
    }
  }

  if (error && !settings) return <p className="text-sm text-red-600">{error}</p>;
  if (!settings || !site) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-5 h-5 animate-spin text-slate-300" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <Link to="/sites" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4">
        <ArrowLeft className="w-4 h-4" />
        {t('sitesTitle')}
      </Link>

      <div className="flex items-start justify-between gap-4 mb-8">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-slate-900 truncate" data-testid="site-detail-name">{site.name}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {t('siteDetailCounts').replace('{items}', site.item_count).replace('{members}', site.member_count)}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Button variant="secondary" size="sm" leftIcon={Pencil} onClick={() => setRenaming(true)}>
            {t('siteRename')}
          </Button>
          <Button variant="ghost" size="sm" leftIcon={Trash2} onClick={() => setDeleting(true)} data-testid="site-delete">
            {t('siteDelete')}
          </Button>
        </div>
      </div>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <div className="space-y-6">
        {/* Location */}
        <Card padding="none">
          <div className="px-6 py-5 border-b border-slate-100 flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-slate-100 flex items-center justify-center flex-shrink-0">
              <MapPin className="w-4 h-4 text-slate-500" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{t('siteLocation')}</h2>
              <p className="text-sm text-slate-500 mt-0.5">{t('siteLocationDesc')}</p>
            </div>
          </div>
          <div className="px-6 py-5 space-y-3">
            {site.default_location ? (
              <LocationPreview location={site.default_location} />
            ) : (
              <p className="text-sm text-slate-500">{t('sitesUsesOrgLocation')}</p>
            )}
            <LocationSearchInput
              key={site.default_location?.address || 'org'}
              language={language}
              near={site.default_location || auth?.organization?.default_location}
              placeholder={t('siteLocationPlaceholder')}
              onSelect={({ latitude, longitude, address }) => saveLocation({ latitude, longitude, address })}
            />
            {site.default_location && (
              <button
                type="button"
                onClick={() => saveLocation(null)}
                className="text-xs text-slate-500 hover:text-slate-900 underline underline-offset-2"
              >
                {t('siteLocationUseOrg')}
              </button>
            )}
          </div>
        </Card>

        {/* Settings */}
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{t('siteSettingsTitle')}</h2>
          <p className="text-sm text-slate-500 mt-0.5 mb-4">{t('siteSettingsDesc')}</p>
          <div className="space-y-4">
            {GROUPS.map(g => (
              <GroupCard
                key={g.key}
                siteId={siteId}
                groupKey={g.key}
                icon={g.icon}
                group={settings.groups[g.key]}
                onSaved={setSettings}
                t={t}
              />
            ))}
          </div>
        </div>
      </div>

      <RenameModal
        open={renaming}
        site={site}
        onClose={() => setRenaming(false)}
        onSaved={(updated) => { setSite(s => ({ ...s, ...updated })); setRenaming(false); }}
        t={t}
      />
      <DeleteModal
        open={deleting}
        site={site}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate('/sites')}
        t={t}
      />
    </div>
  );
}

function GroupCard({ siteId, groupKey, icon: Icon, group, onSaved, t }) {
  // `draft` is null while the site inherits; an object while it is (or is
  // about to become) custom.
  const [draft, setDraft] = useState(group.custom ? { ...group.values } : null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setDraft(group.custom ? { ...group.values } : null);
  }, [group]);

  const custom = draft !== null;
  const shown = custom ? draft : group.organization_values;
  const changed = custom && (!group.custom || JSON.stringify(draft) !== JSON.stringify(group.values));

  async function put(value) {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await api.put(`/business/sites/${siteId}/settings`, { [groupKey]: value });
      onSaved(res.data);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(errorText(err, t('failedToSave')));
    } finally {
      setSaving(false);
    }
  }

  function choose(mode) {
    setError(null);
    if (mode === 'custom' && !custom) setDraft({ ...group.organization_values });
    if (mode === 'inherit' && custom) {
      if (group.custom) put(null);  // stored as custom → go back to the organization's
      else setDraft(null);          // only a local draft → just discard it
    }
  }

  const set = (key, value) => setDraft(d => ({ ...d, [key]: value }));

  return (
    <Card padding="none" data-testid={`site-group-${groupKey}`}>
      <div className="px-6 py-4 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-8 h-8 rounded-md bg-slate-100 flex items-center justify-center flex-shrink-0">
            <Icon className="w-4 h-4 text-slate-500" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900">{t(`siteGroup_${groupKey}`)}</h3>
            <p className="text-sm text-slate-500 mt-0.5">{t(`siteGroupDesc_${groupKey}`)}</p>
          </div>
        </div>
        <div className="inline-flex rounded-md border border-slate-200 p-0.5 flex-shrink-0 text-xs font-medium">
          <button
            type="button"
            data-testid={`site-group-${groupKey}-inherit`}
            onClick={() => choose('inherit')}
            disabled={saving}
            className={`px-2.5 py-1.5 rounded ${!custom ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {t('siteInherit')}
          </button>
          <button
            type="button"
            data-testid={`site-group-${groupKey}-custom`}
            onClick={() => choose('custom')}
            disabled={saving}
            className={`px-2.5 py-1.5 rounded ${custom ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {t('siteCustom')}
          </button>
        </div>
      </div>

      <div className={`px-6 pb-5 ${custom ? '' : 'opacity-70'}`}>
        {!custom && (
          <p className="text-xs text-slate-500 mb-3">{t('siteInheritNote')}</p>
        )}
        <GroupFields groupKey={groupKey} values={shown} set={set} disabled={!custom} t={t} />
      </div>

      {error && (
        <div className="mx-6 mb-4 p-3 rounded-lg bg-red-50 border border-red-100 text-xs text-red-600">{error}</div>
      )}
      {custom && (
        <div className="flex items-center justify-end gap-2 px-6 py-3 border-t border-slate-100 bg-slate-50/60">
          {saved && <span className="flex items-center gap-1 text-xs text-emerald-600"><CheckCircle className="w-3.5 h-3.5" />{t('saved')}</span>}
          <Button
            variant="primary"
            size="sm"
            loading={saving}
            disabled={!changed}
            onClick={() => put(draft)}
            data-testid={`site-group-${groupKey}-save`}
          >
            {t('saveChanges')}
          </Button>
        </div>
      )}
    </Card>
  );
}

function Row({ title, desc, children }) {
  return (
    <div className="flex items-center justify-between gap-6">
      <div>
        <p className="text-sm font-medium text-slate-900">{title}</p>
        {desc && <p className="text-sm text-slate-500 mt-0.5 leading-relaxed">{desc}</p>}
      </div>
      {children}
    </div>
  );
}

function Percent({ label, value, onChange, disabled, testId }) {
  const pct = Math.round((value ?? 0) * 100);
  return (
    <div>
      <label className="block text-sm font-medium text-slate-900 mb-1.5">{label}</label>
      <div className="flex items-center gap-3">
        <input
          type="range" min={0} max={100} value={pct} disabled={disabled} data-testid={testId}
          onChange={e => onChange(parseInt(e.target.value, 10) / 100)}
          className="flex-1 accent-teal-600 h-1.5 disabled:opacity-60"
        />
        <span className="text-sm font-semibold text-slate-800 w-12 text-right tabular-nums">{pct}%</span>
      </div>
    </div>
  );
}

function GroupFields({ groupKey, values, set, disabled, t }) {
  if (groupKey === 'auto_accept') {
    return (
      <div className="space-y-5">
        <Row title={t('autoAcceptEnabled')}>
          <Toggle testId="site-auto-accept-toggle" enabled={!!values.auto_accept_enabled} disabled={disabled}
            onChange={v => set('auto_accept_enabled', v)} />
        </Row>
        {values.auto_accept_enabled && (
          <div className="space-y-4 pl-4 border-l-2 border-teal-100">
            <Percent label={t('autoAcceptMatchThreshold')} value={values.auto_accept_match_threshold}
              disabled={disabled} testId="site-auto-accept-match" onChange={v => set('auto_accept_match_threshold', v)} />
            <Percent label={t('autoAcceptVerificationThreshold')} value={values.auto_accept_verification_threshold}
              disabled={disabled} onChange={v => set('auto_accept_verification_threshold', v)} />
            {(values.auto_accept_match_threshold < 0.6 || values.auto_accept_verification_threshold < 0.6) && (
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-amber-700 leading-relaxed">{t('autoAcceptWarning')}</p>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
  if (groupKey === 'verification') {
    return (
      <Row title={t('verificationEnabled')}>
        <Toggle enabled={!!values.verification_enabled} disabled={disabled} onChange={v => set('verification_enabled', v)} />
      </Row>
    );
  }
  if (groupKey === 'pickup') {
    return (
      <div className="space-y-4">
        <Row title={t('enableQrPickup')}>
          <Toggle enabled={!!values.pickup_qr_enabled} disabled={disabled} onChange={v => set('pickup_qr_enabled', v)} />
        </Row>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-1.5">{t('qrExpiryHours')}</label>
          <div className="flex items-center gap-3">
            <input
              type="number" min={1} max={720} disabled={disabled}
              value={values.pickup_qr_expiry_hours ?? 72}
              onChange={e => set('pickup_qr_expiry_hours', parseInt(e.target.value, 10) || 1)}
              className={`${inputCls} w-28`}
            />
            <span className="text-sm text-slate-500">{t('hoursRange')}</span>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-1.5">{t('pickupInstructions')}</label>
          <textarea
            data-testid="site-pickup-instructions"
            disabled={disabled}
            value={values.pickup_instructions || ''}
            onChange={e => set('pickup_instructions', e.target.value)}
            placeholder={t('sitePickupInstructionsPlaceholder')}
            maxLength={1000}
            rows={3}
            className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 placeholder:text-slate-400 transition-colors disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>
      </div>
    );
  }
  if (groupKey === 'delivery_signature') {
    return (
      <Row title={t('siteRequireSignature')}>
        <Toggle enabled={!!values.require_delivery_signature} disabled={disabled}
          onChange={v => set('require_delivery_signature', v)} />
      </Row>
    );
  }
  if (groupKey === 'shipping') {
    const o = values.shipping_origin || {};
    const setO = (field, value) => set('shipping_origin', { ...(values.shipping_origin || {}), [field]: value });
    return (
      <div className="space-y-4">
        <Row title={t('shipSettingsEnable')}>
          <Toggle enabled={!!values.shipping_enabled} disabled={disabled} onChange={v => set('shipping_enabled', v)} />
        </Row>
        <div>
          <p className="text-sm font-medium text-slate-900 mb-2">{t('shipSettingsOrigin')}</p>
          <div className="space-y-2.5">
            <input className={inputCls} disabled={disabled} placeholder={t('shipOriginName')}
              value={o.name || ''} onChange={e => setO('name', e.target.value)} />
            <input className={inputCls} disabled={disabled} placeholder={t('shipOriginLine1')}
              value={o.address_line1 || ''} onChange={e => setO('address_line1', e.target.value)} />
            <div className="grid grid-cols-2 gap-2.5">
              <input className={inputCls} disabled={disabled} placeholder={t('shipOriginCity')}
                value={o.city || ''} onChange={e => setO('city', e.target.value)} />
              <input className={inputCls} disabled={disabled} placeholder={t('shipOriginPostal')}
                value={o.postal_code || ''} onChange={e => setO('postal_code', e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <select className={inputCls} disabled={disabled}
                value={(o.country || '').toUpperCase()} onChange={e => setO('country', e.target.value)}>
                <option value="">{t('shipOriginCountry')}</option>
                {COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
              <input className={inputCls} disabled={disabled} placeholder={t('shipOriginPhone')}
                value={o.telephone || ''} onChange={e => setO('telephone', e.target.value)} />
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (groupKey === 'spot') {
    return <SpotFields values={values} set={set} disabled={disabled} t={t} testPrefix="site" />;
  }
  return null;
}

export function SpotFields({ values, set, disabled, t, testPrefix }) {
  return (
    <div className="space-y-4">
      <Row title={t('spotEnable')} desc={t('spotEnableDesc')}>
        <Toggle testId={`${testPrefix}-spot-toggle`} enabled={!!values.spot_enabled} disabled={disabled}
          onChange={v => set('spot_enabled', v)} />
      </Row>
      <div>
        <label className="block text-sm font-medium text-slate-900 mb-1.5">{t('spotLabel')}</label>
        <input
          data-testid={`${testPrefix}-spot-label`}
          className={inputCls}
          disabled={disabled}
          maxLength={40}
          value={values.spot_label || ''}
          onChange={e => set('spot_label', e.target.value)}
          placeholder={t('spotLabelPlaceholder')}
        />
      </div>
    </div>
  );
}

function RenameModal({ open, site, onClose, onSaved, t }) {
  const [name, setName] = useState(site.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (open) { setName(site.name); setError(null); } }, [open, site.name]);

  async function submit(e) {
    e?.preventDefault();
    setSaving(true);
    try {
      const res = await api.put(`/business/sites/${site.site_id}`, { name });
      onSaved(res.data);
    } catch (err) {
      setError(errorText(err, t('failedToSave')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t('siteRename')} size="sm"
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
        <Button variant="primary" loading={saving} disabled={!name.trim()} onClick={submit}>{t('saveChanges')}</Button>
      </>}
    >
      <form onSubmit={submit}>
        <Label htmlFor="site-rename">{t('siteName')}</Label>
        <Input id="site-rename" autoFocus value={name} maxLength={120} onChange={e => setName(e.target.value)} />
        {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
      </form>
    </Modal>
  );
}

function DeleteModal({ open, site, onClose, onDeleted, t }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (open) setError(null); }, [open]);

  async function confirm() {
    setSaving(true);
    try {
      await api.delete(`/business/sites/${site.site_id}`);
      onDeleted();
    } catch (err) {
      setError(errorText(err, t('failedToSave')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t('siteDeleteTitle')} size="sm"
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
        <Button variant="destructive" loading={saving} onClick={confirm} data-testid="site-delete-confirm">
          {t('siteDelete')}
        </Button>
      </>}
    >
      <p className="text-sm text-slate-600">{t('siteDeleteBody').replace('{name}', site.name)}</p>
      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
    </Modal>
  );
}
