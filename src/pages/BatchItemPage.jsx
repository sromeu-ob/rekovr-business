import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Camera, CheckCircle2, Combine, ImagePlus, Layers, Loader2, MapPin,
  RotateCcw, Split, Upload, X, XCircle, Check, Info,
} from 'lucide-react';
import api, { photoUrl } from '../api';
import { useI18n } from '../contexts/I18nContext';
import LocationSearchInput from '../components/LocationSearchInput';
import useSites from '../hooks/useSites';

const UPLOAD_CONCURRENCY = 3;
const POLL_MS = 2000;
const DRAG_THRESHOLD_PX = 8;

let nextId = 0;
const newId = (prefix) => `${prefix}_${++nextId}`;

function nowLocal() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

const inputCls = 'w-full h-10 px-3 bg-white border border-slate-300 rounded-md text-sm text-slate-800 outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-colors';
const labelCls = 'block text-xs font-medium text-slate-500 uppercase tracking-wide mb-1.5';

// ── Photo tile of one group (one object) ────────────────────────────────────

function GroupTile({ group, index, selected, selectMode, isDropTarget, isDragging, onPointerDown, onRemove, t }) {
  const [first, second] = group.photos;
  const count = group.photos.length;
  const busy = group.photos.some(p => p.uploading);
  const failed = group.photos.some(p => p.error);

  return (
    <div
      data-group-id={group.id}
      data-testid={`batch-group-${index}`}
      onPointerDown={(e) => onPointerDown(e, group.id)}
      style={{ touchAction: 'none' }}
      className={`relative aspect-square select-none cursor-grab active:cursor-grabbing transition-transform ${
        isDragging ? 'opacity-40' : ''
      } ${isDropTarget ? 'scale-105' : ''}`}
    >
      {/* Stack effect: a second card peeking out when the object has several photos */}
      {count > 1 && (
        <div className="absolute inset-0 translate-x-1.5 -translate-y-1.5 rounded-lg overflow-hidden bg-slate-200 border-2 border-white shadow-sm">
          {second?.preview && <img src={second.preview} alt="" draggable={false} className="w-full h-full object-cover opacity-70" />}
        </div>
      )}
      <div className={`absolute inset-0 rounded-lg overflow-hidden bg-slate-100 border-2 shadow-sm ${
        isDropTarget ? 'border-teal-500 ring-4 ring-teal-500/25'
          : selected ? 'border-teal-600' : failed ? 'border-red-300' : 'border-white'
      }`}>
        {first?.preview && <img src={first.preview} alt="" draggable={false} className="w-full h-full object-cover" />}
        {busy && (
          <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
            <Loader2 size={20} className="text-slate-500 animate-spin" />
          </div>
        )}
        {failed && !busy && (
          <div className="absolute inset-x-0 bottom-0 bg-red-600/90 text-white text-[10px] font-medium px-1.5 py-1 text-center">
            {t('batchUploadFailed')}
          </div>
        )}
      </div>

      {/* Object number + photo count */}
      <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/60 text-white text-[11px] font-medium tabular-nums pointer-events-none">
        {index + 1}
      </span>
      {count > 1 && (
        <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 px-1.5 py-0.5 rounded bg-teal-600 text-white text-[11px] font-medium tabular-nums pointer-events-none">
          <Layers size={11} /> {count}
        </span>
      )}

      {selectMode ? (
        <span className={`absolute top-1.5 left-1.5 w-6 h-6 rounded-full border-2 flex items-center justify-center pointer-events-none ${
          selected ? 'bg-teal-600 border-teal-600' : 'bg-white/80 border-white'
        }`}>
          {selected && <Check size={14} className="text-white" />}
        </span>
      ) : (
        <button
          type="button"
          data-testid={`batch-group-remove-${index}`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); onRemove(group.id); }}
          aria-label={t('batchRemoveObject')}
          className="absolute top-1.5 right-1.5 w-6 h-6 bg-black/60 hover:bg-black/75 rounded-full flex items-center justify-center"
        >
          <X size={13} className="text-white" />
        </button>
      )}
    </div>
  );
}

// ── Progress / result after submitting ───────────────────────────────────────

const STATUS_ICON = {
  pending: <span className="w-4 h-4 rounded-full border-2 border-slate-200" />,
  processing: <Loader2 size={16} className="text-teal-600 animate-spin" />,
  created: <CheckCircle2 size={16} className="text-emerald-600" />,
  failed: <XCircle size={16} className="text-red-500" />,
};

function BatchProgress({ batch, onRetry, retrying, onNewBatch, t }) {
  const navigate = useNavigate();
  const done = batch.status === 'done';
  const pct = batch.total ? Math.round(((batch.created + batch.failed) / batch.total) * 100) : 0;
  const errorText = (code) => ({
    ai_failed: t('batchErrAi'),
    photos_unavailable: t('batchErrPhotos'),
    interrupted: t('batchErrInterrupted'),
  }[code] || t('batchErrGeneric'));

  return (
    <div className="max-w-2xl mx-auto" data-testid="batch-progress">
      <div className="bg-white rounded-lg border border-slate-200 p-5 mb-4">
        <div className="flex items-center gap-3 mb-3">
          {done
            ? (batch.failed ? <XCircle size={22} className="text-amber-500" /> : <CheckCircle2 size={22} className="text-emerald-600" />)
            : <Loader2 size={22} className="text-teal-600 animate-spin" />}
          <div>
            <p className="text-base font-semibold text-slate-900" data-testid="batch-progress-title">
              {done
                ? (batch.failed ? t('batchDoneWithErrors') : t('batchDone'))
                : t('batchProcessing')}
            </p>
            <p className="text-sm text-slate-500 tabular-nums" data-testid="batch-progress-count">
              {t('batchCreatedOf').replace('{n}', batch.created).replace('{total}', batch.total)}
              {batch.failed > 0 && ` · ${t('batchFailedCount').replace('{n}', batch.failed)}`}
            </p>
          </div>
        </div>
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden flex">
          <div className="bg-emerald-500 transition-all" style={{ width: `${batch.total ? (batch.created / batch.total) * 100 : 0}%` }} />
          <div className="bg-red-400 transition-all" style={{ width: `${batch.total ? (batch.failed / batch.total) * 100 : 0}%` }} />
        </div>
        {!done && <p className="text-xs text-slate-400 mt-2">{t('batchProcessingHint')} ({pct}%)</p>}
      </div>

      <ul className="bg-white rounded-lg border border-slate-200 divide-y divide-slate-100">
        {batch.groups.map(g => {
          const clickable = g.status === 'created' && g.item_id;
          return (
            <li key={g.index} data-testid={`batch-result-${g.index}`}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && navigate(`/items/${g.item_id}`)}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left ${clickable ? 'hover:bg-slate-50' : 'cursor-default'}`}
              >
                <div className="relative w-12 h-12 flex-shrink-0">
                  <img src={photoUrl(g.photos[0])} alt="" className="w-12 h-12 rounded-md object-cover bg-slate-100" />
                  {g.photos.length > 1 && (
                    <span className="absolute -bottom-1 -right-1 px-1 rounded bg-teal-600 text-white text-[10px] font-medium tabular-nums">
                      {g.photos.length}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm truncate ${g.title ? 'font-medium text-slate-900' : 'text-slate-500'}`}>
                    {g.title || t('batchObjectN').replace('{n}', g.index + 1)}
                  </p>
                  <p className={`text-xs ${g.status === 'failed' ? 'text-red-600' : 'text-slate-400'}`}>
                    {g.status === 'failed' ? errorText(g.error)
                      : g.status === 'created' ? t('batchStatusCreated')
                        : g.status === 'processing' ? t('batchStatusProcessing')
                          : t('batchStatusPending')}
                  </p>
                </div>
                {STATUS_ICON[g.status]}
              </button>
            </li>
          );
        })}
      </ul>

      {done && (
        <div className="flex flex-col sm:flex-row gap-3 mt-5">
          {batch.failed > 0 && (
            <button
              type="button"
              data-testid="batch-retry-btn"
              onClick={onRetry}
              disabled={retrying}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 btn-brand text-white rounded-md text-sm font-medium disabled:opacity-60"
            >
              {retrying ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />}
              {t('batchRetryFailed').replace('{n}', batch.failed)}
            </button>
          )}
          <button
            type="button"
            data-testid="batch-view-items-btn"
            onClick={() => navigate('/items')}
            className={`flex-1 py-2.5 rounded-md text-sm font-medium ${batch.failed > 0 ? 'bg-slate-100 text-slate-700 hover:bg-slate-200' : 'btn-brand text-white'}`}
          >
            {t('viewItems')}
          </button>
          <button
            type="button"
            data-testid="batch-new-btn"
            onClick={onNewBatch}
            className="flex-1 py-2.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-md text-sm font-medium"
          >
            {t('batchNew')}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function BatchItemPage({ auth }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t, language } = useI18n();
  const cameraInputRef = useRef(null);
  const fileInputRef = useRef(null);

  const [maxPhotos, setMaxPhotos] = useState(10);
  const [groups, setGroups] = useState([]); // [{ id, photos: [{ id, preview, url, uploading, error }] }]
  const [notice, setNotice] = useState(null);
  const [fileDragOver, setFileDragOver] = useState(false);

  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState([]);
  const [openGroupId, setOpenGroupId] = useState(null);

  // Common data for every object of the batch
  const { sites, mySiteIds, spotFor } = useSites(auth);
  const selectableSites = useMemo(
    () => (mySiteIds === null ? sites : sites.filter(s => mySiteIds.includes(s.site_id))),
    [sites, mySiteIds],
  );
  const orgDefaultLocation = auth?.organization?.default_location;
  const [siteId, setSiteId] = useState('');
  // A round of housekeeping crosses many rooms, so each object gets its own spot.
  const spotConfig = spotFor(siteId);
  const setGroupSpot = (groupId, value) =>
    setGroups(prev => prev.map(g => (g.id === groupId ? { ...g, spot: value } : g)));
  const [location, setLocation] = useState(
    orgDefaultLocation
      ? { latitude: orgDefaultLocation.latitude, longitude: orgDefaultLocation.longitude, address: orgDefaultLocation.address || '' }
      : null,
  );
  const [dateTime, setDateTime] = useState(nowLocal);
  const [eventId, setEventId] = useState('');
  const [activeEvents, setActiveEvents] = useState([]);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [batch, setBatch] = useState(null);
  const [retrying, setRetrying] = useState(false);
  const batchId = searchParams.get('batch');

  useEffect(() => {
    api.get('/business/items/batch/config').then(res => setMaxPhotos(res.data.max_photos || 10)).catch(() => {});
    api.get('/business/events', { params: { status: 'active' } })
      .then(res => setActiveEvents(res.data.events || []))
      .catch(() => {});
  }, []);

  const chooseSite = useCallback((id) => {
    setSiteId(id);
    const loc = sites.find(s => s.site_id === id)?.default_location;
    if (loc) setLocation({ latitude: loc.latitude, longitude: loc.longitude, address: loc.address || '' });
  }, [sites]);

  // A member limited to one site registers there.
  useEffect(() => {
    if (mySiteIds !== null && selectableSites.length === 1 && !siteId) chooseSite(selectableSites[0].site_id);
  }, [mySiteIds, selectableSites, siteId, chooseSite]);

  // ── Photos ────────────────────────────────────────────────────────────────

  const photoCount = groups.reduce((n, g) => n + g.photos.length, 0);
  const remaining = Math.max(0, maxPhotos - photoCount);

  const updatePhoto = (photoId, patch) => {
    setGroups(prev => prev.map(g => ({
      ...g,
      photos: g.photos.map(p => (p.id === photoId ? { ...p, ...patch } : p)),
    })));
  };

  const addFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    setNotice(null);
    const accepted = files.slice(0, remaining);
    if (accepted.length < files.length) {
      setNotice(t('batchLimitReached').replace('{n}', maxPhotos));
    }
    if (!accepted.length) return;

    const entries = accepted.map(file => ({
      file,
      photo: { id: newId('p'), preview: URL.createObjectURL(file), url: null, uploading: true, error: false },
    }));
    setGroups(prev => [...prev, ...entries.map(e => ({ id: newId('g'), photos: [e.photo] }))]);

    const queue = [...entries];
    const worker = async () => {
      while (queue.length) {
        const { file, photo } = queue.shift();
        try {
          const fd = new FormData();
          fd.append('file', file);
          const res = await api.post('/business/items/upload', fd);
          updatePhoto(photo.id, { url: res.data.url, uploading: false });
        } catch (err) {
          console.error('Upload failed:', err);
          updatePhoto(photo.id, { uploading: false, error: true });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(UPLOAD_CONCURRENCY, entries.length) }, worker));
  };

  const onInputChange = (e) => {
    addFiles(e.target.files);
    e.target.value = '';
  };

  const removeGroup = (groupId) => {
    setGroups(prev => {
      const g = prev.find(x => x.id === groupId);
      g?.photos.forEach(p => p.preview && URL.revokeObjectURL(p.preview));
      return prev.filter(x => x.id !== groupId);
    });
    setSelected(prev => prev.filter(id => id !== groupId));
    if (openGroupId === groupId) setOpenGroupId(null);
  };

  const mergeGroups = useCallback((sourceIds, targetId) => {
    setGroups(prev => {
      const target = prev.find(g => g.id === targetId);
      if (!target) return prev;
      const moving = prev.filter(g => sourceIds.includes(g.id) && g.id !== targetId).flatMap(g => g.photos);
      return prev
        .filter(g => !sourceIds.includes(g.id) || g.id === targetId)
        .map(g => (g.id === targetId ? { ...g, photos: [...g.photos, ...moving] } : g));
    });
  }, []);

  const splitPhoto = (groupId, photoId) => {
    setGroups(prev => {
      const idx = prev.findIndex(g => g.id === groupId);
      const group = prev[idx];
      if (!group || group.photos.length < 2) return prev;
      const photo = group.photos.find(p => p.id === photoId);
      const next = [...prev];
      next[idx] = { ...group, photos: group.photos.filter(p => p.id !== photoId) };
      next.splice(idx + 1, 0, { id: newId('g'), photos: [photo] });
      if (next[idx].photos.length < 2) setOpenGroupId(null);
      return next;
    });
  };

  const removePhotoFromGroup = (groupId, photoId) => {
    setGroups(prev => prev
      .map(g => {
        if (g.id !== groupId) return g;
        const p = g.photos.find(x => x.id === photoId);
        if (p?.preview) URL.revokeObjectURL(p.preview);
        return { ...g, photos: g.photos.filter(x => x.id !== photoId) };
      })
      .filter(g => g.photos.length));
  };

  // ── Drag one object onto another to join them (mouse and finger) ─────────

  const dragRef = useRef(null);
  const [drag, setDrag] = useState(null); // { groupId, x, y, overId }

  const groupIdAt = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest('[data-group-id]');
    return el?.getAttribute('data-group-id') || null;
  };

  const onTilePointerDown = (e, groupId) => {
    if (e.button !== undefined && e.button !== 0) return;
    dragRef.current = { groupId, startX: e.clientX, startY: e.clientY, active: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  useEffect(() => {
    const onMove = (e) => {
      const d = dragRef.current;
      if (!d) return;
      if (!d.active) {
        if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < DRAG_THRESHOLD_PX) return;
        d.active = true;
      }
      const over = groupIdAt(e.clientX, e.clientY);
      setDrag({ groupId: d.groupId, x: e.clientX, y: e.clientY, overId: over && over !== d.groupId ? over : null });
    };
    const onUp = (e) => {
      const d = dragRef.current;
      dragRef.current = null;
      if (!d) return;
      if (d.active) {
        const over = groupIdAt(e.clientX, e.clientY);
        if (over && over !== d.groupId) mergeGroups([d.groupId], over);
        setDrag(null);
        return;
      }
      // A tap, not a drag
      if (selectMode) {
        setSelected(prev => (prev.includes(d.groupId) ? prev.filter(id => id !== d.groupId) : [...prev, d.groupId]));
      } else {
        setOpenGroupId(prev => (prev === d.groupId ? null : d.groupId));
      }
    };
    const onCancel = () => { dragRef.current = null; setDrag(null); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [selectMode, mergeGroups]);

  const joinSelected = () => {
    if (selected.length < 2) return;
    const ordered = groups.filter(g => selected.includes(g.id)).map(g => g.id);
    mergeGroups(ordered, ordered[0]);
    setSelected([]);
    setSelectMode(false);
  };

  // ── Submit and follow progress ────────────────────────────────────────────

  const uploading = groups.some(g => g.photos.some(p => p.uploading));
  const hasFailedUploads = groups.some(g => g.photos.some(p => p.error));
  const siteRequired = mySiteIds !== null && !siteId;
  const canSubmit = groups.length > 0 && location && !uploading && !hasFailedUploads && !siteRequired && !submitting;

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await api.post('/business/items/batch', {
        groups: groups.map(g => ({
          photos: g.photos.map(p => p.url),
          ...(spotConfig.enabled && g.spot?.trim() && { spot: g.spot.trim() }),
        })),
        latitude: location.latitude,
        longitude: location.longitude,
        address: location.address || null,
        date_time: dateTime || null,
        ...(siteId && { site_id: siteId }),
        ...(eventId && { event_id: eventId }),
        language,
      });
      groups.forEach(g => g.photos.forEach(p => p.preview && URL.revokeObjectURL(p.preview)));
      setGroups([]);
      setBatch(res.data);
      setSearchParams({ batch: res.data.batch_id }, { replace: true });
    } catch (err) {
      const detail = err.response?.data?.detail;
      setSubmitError(typeof detail === 'string' ? detail : t('failedToSave'));
    } finally {
      setSubmitting(false);
    }
  };

  // Poll while the batch is being processed (also resumes after a reload).
  useEffect(() => {
    if (!batchId) { setBatch(null); return undefined; }
    let alive = true;
    let timer;
    const tick = async () => {
      try {
        const res = await api.get(`/business/items/batch/${batchId}`);
        if (!alive) return;
        setBatch(res.data);
        if (res.data.status !== 'done') timer = setTimeout(tick, POLL_MS);
      } catch {
        if (alive) timer = setTimeout(tick, POLL_MS * 2);
      }
    };
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, [batchId, retrying]);

  const retry = async () => {
    setRetrying(true);
    try {
      const res = await api.post(`/business/items/batch/${batchId}/retry`);
      setBatch(res.data);
    } catch (err) {
      console.error('Retry failed:', err);
    } finally {
      setRetrying(false);
    }
  };

  const newBatch = () => {
    setBatch(null);
    setSearchParams({}, { replace: true });
    setDateTime(nowLocal());
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const header = (
    <div className="flex items-center gap-3 mb-6">
      <button
        type="button"
        data-testid="back-btn"
        onClick={() => navigate('/items')}
        className="w-8 h-8 rounded-md bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors"
      >
        <ArrowLeft size={15} className="text-slate-600" />
      </button>
      <div>
        <h2 className="text-2xl font-semibold text-slate-900" data-testid="batch-heading">{t('batchTitle')}</h2>
        <p className="text-sm text-slate-500">{t('batchSubtitle')}</p>
      </div>
    </div>
  );

  if (batchId) {
    return (
      <div className="max-w-5xl mx-auto">
        {header}
        {batch
          ? <BatchProgress batch={batch} onRetry={retry} retrying={retrying} onNewBatch={newBatch} t={t} />
          : <div className="flex justify-center py-20"><Loader2 size={20} className="text-slate-400 animate-spin" /></div>}
      </div>
    );
  }

  const openGroup = groups.find(g => g.id === openGroupId && g.photos.length > 1);
  const draggedGroup = drag && groups.find(g => g.id === drag.groupId);

  return (
    <div className="max-w-5xl mx-auto pb-24 lg:pb-0">
      {header}

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Photos and grouping */}
        <div className="flex-1 min-w-0 space-y-4">
          <div
            className={`bg-white rounded-lg border p-4 transition-colors ${fileDragOver ? 'border-teal-500 bg-teal-50/40' : 'border-slate-200'}`}
            onDragOver={(e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); setFileDragOver(true); } }}
            onDragLeave={() => setFileDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setFileDragOver(false); addFiles(e.dataTransfer.files); }}
          >
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-slate-900">{t('batchPhotos')}</p>
              <span data-testid="batch-photo-count" className={`text-xs tabular-nums ${remaining === 0 ? 'text-amber-600 font-medium' : 'text-slate-500'}`}>
                {photoCount} / {maxPhotos}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                data-testid="batch-camera-btn"
                disabled={remaining === 0}
                onClick={() => cameraInputRef.current?.click()}
                className="flex-1 lg:hidden flex items-center justify-center gap-2 py-2.5 btn-brand text-white rounded-md text-sm font-medium disabled:opacity-50"
              >
                <Camera size={16} /> {t('takePhoto')}
              </button>
              <button
                type="button"
                data-testid="batch-files-btn"
                disabled={remaining === 0}
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-slate-100 text-slate-700 hover:bg-slate-200 lg:bg-linear-135 lg:from-teal-600 lg:to-cyan-600 lg:hover:from-teal-700 lg:hover:to-cyan-700 lg:text-white rounded-md text-sm font-medium disabled:opacity-50"
              >
                <Upload size={16} />
                <span className="lg:hidden">{t('batchFromGallery')}</span>
                <span className="hidden lg:inline">{t('uploadPhotos')}</span>
              </button>
            </div>
            <p className="hidden lg:block text-xs text-slate-400 mt-2 text-center">{t('batchDropHint')}</p>
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={onInputChange} className="hidden" data-testid="batch-camera-input" />
            <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={onInputChange} className="hidden" data-testid="batch-file-input" />

            {notice && (
              <p data-testid="batch-notice" className="mt-3 text-xs text-amber-700 bg-amber-50 rounded-md px-3 py-2">{notice}</p>
            )}
          </div>

          {groups.length === 0 ? (
            <div className="bg-white rounded-lg border border-dashed border-slate-300 p-8 text-center">
              <ImagePlus size={28} className="text-slate-300 mx-auto mb-3" />
              <p className="text-sm text-slate-600 font-medium">{t('batchEmptyTitle')}</p>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">{t('batchEmptyHint')}</p>
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-slate-200 p-4">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <p className="text-sm font-medium text-slate-900" data-testid="batch-object-count">
                    {t('batchObjectsCount').replace('{n}', groups.length)}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 flex items-start gap-1">
                    <Info size={12} className="mt-0.5 flex-shrink-0" />
                    {selectMode ? t('batchSelectHint') : t('batchJoinHint')}
                  </p>
                </div>
                {groups.length > 1 && (
                  selectMode ? (
                    <div className="flex gap-2 flex-shrink-0">
                      <button type="button" onClick={() => { setSelectMode(false); setSelected([]); }}
                        className="px-3 py-1.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200">
                        {t('cancel')}
                      </button>
                      <button type="button" data-testid="batch-join-btn" disabled={selected.length < 2} onClick={joinSelected}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium btn-brand text-white disabled:opacity-50">
                        <Combine size={13} /> {t('batchJoin').replace('{n}', selected.length)}
                      </button>
                    </div>
                  ) : (
                    <button type="button" data-testid="batch-select-btn" onClick={() => { setSelectMode(true); setOpenGroupId(null); }}
                      className="flex-shrink-0 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200">
                      {t('batchSelect')}
                    </button>
                  )
                )}
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 pt-1.5 pr-1.5">
                {groups.map((g, i) => (
                  <div key={g.id}>
                    <GroupTile
                      group={g}
                      index={i}
                      t={t}
                      selectMode={selectMode}
                      selected={selected.includes(g.id)}
                      isDropTarget={drag?.overId === g.id}
                      isDragging={drag?.groupId === g.id}
                      onPointerDown={onTilePointerDown}
                      onRemove={removeGroup}
                    />
                    {spotConfig.enabled && (
                      <input
                        data-testid={`batch-group-spot-${i}`}
                        value={g.spot || ''}
                        maxLength={40}
                        onChange={(e) => setGroupSpot(g.id, e.target.value)}
                        placeholder={spotConfig.label}
                        aria-label={`${spotConfig.label} ${i + 1}`}
                        className="mt-1.5 w-full h-7 px-2 text-xs border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 placeholder:text-slate-400"
                      />
                    )}
                  </div>
                ))}
              </div>

              {openGroup && (
                <div data-testid="batch-open-group" className="mt-4 border border-slate-200 rounded-md p-3 bg-slate-50/60">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-medium text-slate-600">
                      {t('batchObjectN').replace('{n}', groups.indexOf(openGroup) + 1)} · {t('batchPhotosInObject').replace('{n}', openGroup.photos.length)}
                    </p>
                    <button type="button" onClick={() => setOpenGroupId(null)} className="text-slate-400 hover:text-slate-600" aria-label={t('close')}>
                      <X size={14} />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {openGroup.photos.map(p => (
                      <div key={p.id} className="relative aspect-square rounded-md overflow-hidden bg-slate-100">
                        <img src={p.preview} alt="" className="w-full h-full object-cover" />
                        <div className="absolute inset-x-0 bottom-0 flex">
                          <button type="button" data-testid="batch-split-photo" onClick={() => splitPhoto(openGroup.id, p.id)}
                            className="flex-1 flex items-center justify-center gap-1 py-1 bg-black/60 hover:bg-black/75 text-white text-[10px] font-medium">
                            <Split size={11} /> {t('batchSplit')}
                          </button>
                          <button type="button" onClick={() => removePhotoFromGroup(openGroup.id, p.id)} aria-label={t('batchRemovePhoto')}
                            className="w-7 flex items-center justify-center bg-black/70 hover:bg-black/85 text-white">
                            <X size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Common data */}
        <div className="w-full lg:w-[340px] flex-shrink-0">
          <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-4 lg:sticky lg:top-4">
            <div>
              <p className="text-sm font-medium text-slate-900">{t('batchCommonTitle')}</p>
              <p className="text-xs text-slate-500 mt-0.5">{t('batchCommonHint')}</p>
            </div>

            {selectableSites.length > 0 && (
              <div>
                <label className={labelCls}>{t('itemSite')}</label>
                <select data-testid="batch-site-select" value={siteId} onChange={(e) => chooseSite(e.target.value)} className={inputCls}>
                  {mySiteIds === null
                    ? <option value="">{t('itemSiteOrgLevel')}</option>
                    : selectableSites.length > 1 && <option value="" disabled>{t('itemSiteChoose')}</option>}
                  {selectableSites.map(st => <option key={st.site_id} value={st.site_id}>{st.name}</option>)}
                </select>
              </div>
            )}

            <div>
              <label className={labelCls}><MapPin size={12} className="inline mr-1" />{t('locationRequired')} *</label>
              <LocationSearchInput
                onSelect={({ latitude, longitude, address }) => setLocation({ latitude, longitude, address })}
                near={orgDefaultLocation}
                language={language}
                placeholder={t('searchForAddress')}
              />
              <p data-testid="batch-location-address" className={`mt-1.5 text-xs line-clamp-2 break-words ${location ? 'text-slate-500' : 'text-amber-600'}`}>
                {location ? (location.address || `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`) : t('batchNoLocation')}
              </p>
            </div>

            <div>
              <label className={labelCls}>{t('dateTimeFound')}</label>
              <input data-testid="batch-datetime-input" type="datetime-local" value={dateTime} onChange={(e) => setDateTime(e.target.value)} className={inputCls} />
            </div>

            {activeEvents.length > 0 && (
              <div>
                <label className={labelCls}>{t('evtSelectEvent')}</label>
                <select value={eventId} onChange={(e) => setEventId(e.target.value)} className={inputCls}>
                  <option value="">{t('evtNoEvent')}</option>
                  {activeEvents.map(evt => <option key={evt.event_id} value={evt.event_id}>{evt.name}</option>)}
                </select>
              </div>
            )}

            <p className="text-xs text-slate-400 flex items-start gap-1.5">
              <Info size={12} className="mt-0.5 flex-shrink-0" />
              {t('batchNoDocuments')}
            </p>

            {submitError && <p data-testid="batch-submit-error" className="text-xs text-red-600">{submitError}</p>}

            {/* On phones the button stays at the bottom of the screen */}
            <div className="fixed lg:static inset-x-0 bottom-0 z-20 p-3 lg:p-0 bg-white/95 lg:bg-transparent border-t border-slate-200 lg:border-0 backdrop-blur lg:backdrop-blur-none">
              <button
                type="button"
                data-testid="batch-submit-btn"
                disabled={!canSubmit}
                onClick={submit}
                className="w-full flex items-center justify-center gap-2 py-3 btn-brand text-white rounded-md text-sm font-medium disabled:opacity-50"
              >
                {submitting || uploading ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                {uploading
                  ? t('batchUploading')
                  : t(groups.length === 1 ? 'batchSubmitOne' : 'batchSubmit').replace('{n}', groups.length)}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* The object being dragged follows the pointer */}
      {drag && draggedGroup && (
        <div
          className="fixed z-50 w-20 h-20 rounded-lg overflow-hidden shadow-xl border-2 border-white pointer-events-none -translate-x-1/2 -translate-y-1/2 rotate-3"
          style={{ left: drag.x, top: drag.y }}
        >
          <img src={draggedGroup.photos[0]?.preview} alt="" className="w-full h-full object-cover" />
          {draggedGroup.photos.length > 1 && (
            <span className="absolute bottom-1 right-1 px-1 rounded bg-teal-600 text-white text-[10px] font-medium">{draggedGroup.photos.length}</span>
          )}
        </div>
      )}
    </div>
  );
}
