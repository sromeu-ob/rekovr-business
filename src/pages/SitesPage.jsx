import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Plus, ChevronRight, Package, Users, Loader2 } from 'lucide-react';
import api from '../api';
import { useI18n } from '../contexts/I18nContext';
import { Badge, Button, Card, EmptyState, Input, Label, Modal, PageHeader } from '../components/ui';
import LocationSearchInput from '../components/LocationSearchInput';
import LocationPreview from '../components/LocationPreview';

export default function SitesPage({ auth }) {
  const { t, language } = useI18n();
  const [sites, setSites] = useState(null);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);

  const load = () =>
    api.get('/business/sites')
      .then(res => setSites(res.data.sites))
      .catch(() => setError(t('sitesLoadError')));

  useEffect(() => { load(); }, []);

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={t('sitesTitle')}
        subtitle={t('sitesSubtitle')}
        actions={
          <Button variant="accent" leftIcon={Plus} onClick={() => setCreating(true)} data-testid="site-new">
            {t('sitesNew')}
          </Button>
        }
      />

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {sites === null && !error && (
        <div className="flex justify-center py-20">
          <Loader2 className="w-5 h-5 animate-spin text-slate-300" />
        </div>
      )}

      {sites?.length === 0 && (
        <Card>
          <EmptyState
            icon={MapPin}
            title={t('sitesEmptyTitle')}
            description={t('sitesEmptyDesc')}
            action={
              <Button variant="secondary" leftIcon={Plus} onClick={() => setCreating(true)}>
                {t('sitesNew')}
              </Button>
            }
          />
        </Card>
      )}

      {sites?.length > 0 && (
        <Card padding="none">
          <ul className="divide-y divide-slate-100">
            {sites.map(site => (
              <li key={site.site_id}>
                <Link
                  to={`/sites/${site.site_id}`}
                  data-testid={`site-row-${site.site_id}`}
                  className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors"
                >
                  <div className="w-9 h-9 rounded-md bg-slate-100 flex items-center justify-center flex-shrink-0">
                    <MapPin className="w-4 h-4 text-slate-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 truncate">{site.name}</p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {site.default_location?.address || t('sitesUsesOrgLocation')}
                    </p>
                    {site.custom_groups.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {site.custom_groups.map(g => (
                          <Badge key={g} variant="info">{t(`siteGroup_${g}`)}</Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="hidden sm:flex items-center gap-4 text-xs text-slate-500 tabular-nums">
                    <span className="flex items-center gap-1"><Package className="w-3.5 h-3.5" />{site.item_count}</span>
                    <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" />{site.member_count}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <CreateSiteModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => { setCreating(false); load(); }}
        t={t}
        language={language}
        near={auth?.organization?.default_location}
      />
    </div>
  );
}

function CreateSiteModal({ open, onClose, onCreated, t, language, near }) {
  const [name, setName] = useState('');
  const [location, setLocation] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) { setName(''); setLocation(null); setError(null); }
  }, [open]);

  async function submit(e) {
    e?.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post('/business/sites', { name, default_location: location });
      onCreated();
    } catch (err) {
      setError(err?.response?.data?.detail || t('failedToSave'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('sitesNew')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
          <Button variant="accent" loading={saving} disabled={!name.trim()} onClick={submit} data-testid="site-create-submit">
            {t('sitesCreate')}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label htmlFor="site-name">{t('siteName')}</Label>
          <Input
            id="site-name"
            data-testid="site-name-input"
            autoFocus
            value={name}
            maxLength={120}
            placeholder={t('siteNamePlaceholder')}
            onChange={e => setName(e.target.value)}
          />
        </div>
        <div>
          <Label>{t('siteLocation')}</Label>
          {location ? (
            <LocationPreview
              location={location}
              action={(
                <button
                  type="button"
                  onClick={() => setLocation(null)}
                  className="text-xs text-slate-500 hover:text-slate-900 underline underline-offset-2 flex-shrink-0"
                  data-testid="site-location-remove"
                >
                  {t('locationChange')}
                </button>
              )}
            />
          ) : (
            <>
              <LocationSearchInput
                language={language}
                near={near}
                placeholder={t('siteLocationPlaceholder')}
                onSelect={({ latitude, longitude, address }) => setLocation({ latitude, longitude, address })}
              />
              <p className="text-xs text-slate-400 mt-1.5">{t('siteLocationHint')}</p>
            </>
          )}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </Modal>
  );
}
