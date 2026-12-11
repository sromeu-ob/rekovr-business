import { useState, useEffect, useRef, useCallback, Fragment } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, MapPin, Clock, Tag, Sparkles, ChevronRight, CalendarDays,
  Pencil, HandshakeIcon, X, AlertTriangle, CheckCircle2, Loader2,
  Link, QrCode, Copy, Check, IdCard, UserCheck, Eye, EyeOff, Phone, Package,
  Mail, Hourglass, Building2, ArrowRightLeft, Truck, ExternalLink,
} from 'lucide-react';
import QRCode from 'qrcode';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import ImageViewer from '../components/ImageViewer';
import SignaturePad from '../components/SignaturePad';
import DeliveryRecordCard from '../components/DeliveryRecordCard';
import api, { photoUrl } from '../api';
import { useI18n } from '../contexts/I18nContext';
import ClaimInviteModal from '../components/ClaimInviteModal';
import GuestNoticePanel from '../components/GuestNoticePanel';
import { ScoreRing, Button, Modal, Select, Textarea, Label } from '../components/ui';
import useSites from '../hooks/useSites';
import { timeAgo } from '../lib/timeAgo';
import { matchStatusLabel, coverageSubtext, matchStatusHint } from '../lib/matchStatus';
import { shipmentStatusLabel, shipmentStatusTone } from '../lib/shipmentStatus';

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;

function ItemMap({ lng, lat }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || !lng || !lat) return;
    let map;
    try {
      map = new mapboxgl.Map({
        container: containerRef.current,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [lng, lat],
        zoom: 14,
        interactive: false,
      });
    } catch (err) {
      // WebGL unavailable (headless browsers, VMs, old kiosks) — degrade to no map
      console.warn('Mapbox map unavailable:', err?.message);
      return;
    }
    new mapboxgl.Marker({ color: '#0f172a' })
      .setLngLat([lng, lat])
      .addTo(map);
    return () => map.remove();
  }, [lng, lat]);

  return <div ref={containerRef} className="w-full h-40 rounded-lg overflow-hidden border border-slate-100" />;
}

// ── Direct Delivery Modal ────────────────────────────────────────────────────

function QRDisplay({ url }) {
  const { t } = useI18n();
  const canvasRef = useRef(null);
  useEffect(() => {
    if (canvasRef.current && url) {
      QRCode.toCanvas(canvasRef.current, url, { width: 220, margin: 2 });
    }
  }, [url]);
  return (
    <div className="flex flex-col items-center gap-2">
      <canvas ref={canvasRef} className="rounded-lg border border-slate-200" />
      <p className="text-xs text-slate-400 text-center">{t('ddQrHint')}</p>
    </div>
  );
}

function DirectDeliveryModal({ itemId, onClose, onDelivered }) {
  const { t } = useI18n();
  const [signMode, setSignMode] = useState('B');
  const [name, setName] = useState('');
  const [dni, setDni] = useState('');
  const [sigDataUrl, setSigDataUrl] = useState(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [sessionUrl, setSessionUrl] = useState(null);
  const [copied, setCopied] = useState(false);
  const [creatingSession, setCreatingSession] = useState(false);

  const canConfirmB = name.trim() && dni.trim() && sigDataUrl;

  async function handleDirectDeliver() {
    setError(null);
    setSubmitting(true);
    try {
      await api.post(`/business/items/${itemId}/direct-deliver`, {
        recipient_name: name.trim(),
        recipient_dni: dni.trim(),
        signature_data_url: sigDataUrl,
        notes: notes.trim() || null,
      });
      onDelivered();
    } catch (err) {
      setError(err?.response?.data?.detail || 'Error en confirmar el lliurament.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateSession() {
    setError(null);
    setCreatingSession(true);
    try {
      const res = await api.post(`/business/items/${itemId}/direct-deliver-session`);
      setSessionUrl(res.data.signing_url);
    } catch (err) {
      setError(err?.response?.data?.detail || 'Error en crear la sessió.');
    } finally {
      setCreatingSession(false);
    }
  }

  function copyUrl() {
    navigator.clipboard?.writeText(sessionUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const MODES = [
    { id: 'B', icon: () => <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/></svg>, label: t('ddModeInlineLabel'), desc: t('ddModeInlineDesc') },
    { id: 'A', icon: () => <Link size={16} strokeWidth={1.5} />, label: t('ddModeLinkLabel'), desc: t('ddModeLinkDesc') },
    { id: 'C', icon: () => <QrCode size={16} strokeWidth={1.5} />, label: t('ddModeQrLabel'), desc: t('ddModeQrDesc') },
  ];

  return (
    <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl border border-slate-200 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{t('ddTitle')}</h3>
            <p className="text-xs text-slate-400 mt-0.5">{t('ddSubtitle')}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Mode selector */}
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 mb-2">{t('ddSignModeLabel')}</p>
            <div className="grid grid-cols-3 gap-2">
              {MODES.map(m => (
                <button key={m.id} onClick={() => { setSignMode(m.id); setSessionUrl(null); setError(null); }}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border text-center transition-colors ${
                    signMode === m.id ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:border-slate-300'
                  }`}>
                  <span className={signMode === m.id ? 'text-slate-900' : 'text-slate-400'}><m.icon /></span>
                  <span className={`text-[11px] font-semibold leading-tight ${signMode === m.id ? 'text-slate-900' : 'text-slate-500'}`}>
                    {m.label}
                  </span>
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400 mt-1.5 text-center">
              {MODES.find(m => m.id === signMode)?.desc}
            </p>
          </div>

          {/* Mode B */}
          {signMode === 'B' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-slate-500 mb-1.5">{t('ddFullName')}</label>
                  <input value={name} onChange={e => setName(e.target.value)} placeholder={t('ddFullNamePlaceholder')}
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:border-teal-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wide text-slate-500 mb-1.5">{t('ddDocument')}</label>
                  <input value={dni} onChange={e => setDni(e.target.value)} placeholder={t('ddDocumentPlaceholder')}
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:border-teal-500 focus:outline-none" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium uppercase tracking-wide text-slate-500 mb-1.5">{t('ddNotes')}</label>
                <input value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('ddNotesPlaceholder')}
                  className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:border-teal-500 focus:outline-none" />
              </div>
              <SignaturePad onChange={setSigDataUrl} />
              {error && (
                <div className="p-3 rounded-md bg-red-50 border border-red-100 flex items-start gap-2">
                  <AlertTriangle size={14} className="text-red-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}
              <button onClick={handleDirectDeliver} disabled={!canConfirmB || submitting}
                className="w-full py-3 rounded-md bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                {submitting ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                {t('ddConfirm')}
              </button>
            </div>
          )}

          {/* Modes A & C */}
          {(signMode === 'A' || signMode === 'C') && (
            <div className="space-y-4">
              {!sessionUrl ? (
                <>
                  {error && (
                    <div className="p-3 rounded-md bg-red-50 border border-red-100 flex items-start gap-2">
                      <AlertTriangle size={14} className="text-red-600 flex-shrink-0 mt-0.5" />
                      <p className="text-sm text-red-700">{error}</p>
                    </div>
                  )}
                  <button onClick={handleCreateSession} disabled={creatingSession}
                    className="w-full py-3 rounded-md btn-brand text-white text-sm font-medium transition-colors disabled:opacity-40 flex items-center justify-center gap-2">
                    {creatingSession ? <Loader2 size={15} className="animate-spin" /> : (
                      signMode === 'A' ? <Link size={15} /> : <QrCode size={15} />
                    )}
                    {signMode === 'A' ? 'Generar link' : 'Generar QR'}
                  </button>
                </>
              ) : (
                <>
                  {signMode === 'C' && <QRDisplay url={sessionUrl} />}
                  {signMode === 'A' && (
                    <div className="bg-slate-50 rounded-lg border border-slate-200 p-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500 mb-2">{t('ddSignatureLink')}</p>
                      <p className="text-xs font-mono text-slate-700 break-all leading-relaxed">{sessionUrl}</p>
                      <button onClick={copyUrl}
                        className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors">
                        {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        {copied ? t('ddCopied') : t('ddCopyLink')}
                      </button>
                    </div>
                  )}
                  <div className="bg-amber-50/60 border border-amber-100 rounded-md p-3">
                    <p className="text-xs text-amber-900 leading-relaxed">
                      <strong>{t('ddValidWarning')}</strong> {t('ddValidWarningBody')}
                    </p>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Page building blocks ─────────────────────────────────────────────────────

const MATCH_LIMIT = 5;
const ACTIVE_STATUSES = 'pending,pending_verification,pending_review';

const STATUS_DOT = {
  active:    'bg-emerald-500',
  matched:   'bg-amber-400',
  recovered: 'bg-slate-400',
  returned:  'bg-slate-400',
  expired:   'bg-slate-300',
};

const TL_DOT = {
  registered:          'bg-slate-300',
  match_created:       'bg-slate-400',
  verification_scored: 'bg-teal-300',
  info_requested:      'bg-amber-400',
  match_accepted:      'bg-teal-500',
  match_rejected:      'bg-rose-400',
  claimant_declined:   'bg-slate-400',
  delivered:           'bg-teal-500',
  moved:               'bg-slate-500',
  paid:                'bg-teal-400',
  pickup_qr_issued:    'bg-teal-300',
  pickup_confirmed:    'bg-teal-500',
  shipment_delivered:  'bg-teal-500',
  shipment_packed:     'bg-teal-300',
  shipment_in_transit: 'bg-teal-400',
  shipment_out_for_delivery: 'bg-teal-400',
  shipment_issue:      'bg-rose-400',
  shipment_returned:   'bg-rose-400',
  shipment_requeued:   'bg-amber-400',
  shipment_cancelled:  'bg-slate-400',
  document_revealed:   'bg-violet-400',
  owner_contacted:     'bg-sky-400',
  claimant_invited:    'bg-sky-400',
};

function formatMoney(amount, currency) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: (currency || 'eur').toUpperCase() }).format(amount || 0);
  } catch {
    return `${amount ?? 0} ${currency || ''}`.trim();
  }
}

function timelineLabel(ev, t) {
  const pct = (s) => (s != null ? `${Math.round(s * 100)}%` : '—');
  const byActor = (label) => (ev.actor_name ? `${label} · ${ev.actor_name}` : label);
  switch (ev.type) {
    case 'registered':
      return ev.actor_name
        ? t('tlRegisteredBy').replace('{name}', ev.actor_name)
        : t('tlRegistered');
    case 'match_created':
      return t('tlMatchCreated').replace('{score}', pct(ev.score));
    case 'verification_scored':
      return t('tlVerification').replace('{score}', pct(ev.verification_score));
    case 'info_requested':
      return ev.actor_name
        ? t('tlInfoRequestedBy').replace('{name}', ev.actor_name)
        : t('tlInfoRequested');
    case 'match_accepted':
      return ev.actor_name
        ? t('tlAcceptedBy').replace('{name}', ev.actor_name)
        : t('tlAccepted');
    case 'match_rejected':
      return ev.actor_name
        ? t('tlRejectedBy').replace('{name}', ev.actor_name)
        : t('tlRejected');
    case 'claimant_declined':
      return t('tlClaimantDeclined');
    case 'delivered':
      return byActor(t('tlDelivered').replace('{name}', ev.recipient_name || '—'));
    case 'paid':
      return ev.covered
        ? t('tlPaidCovered')
        : t('tlPaid').replace('{amount}', formatMoney(ev.amount, ev.currency));
    case 'pickup_qr_issued':
      return t('tlPickupQr');
    case 'pickup_confirmed':
      return byActor(ev.signed && ev.recipient_name
        ? t('tlPickupSigned').replace('{name}', ev.recipient_name)
        : t('tlPickupConfirmed'));
    case 'shipment_delivered':
      return t('tlShipmentDelivered');
    case 'shipment_packed':
      return t('tlShipmentPacked');
    case 'shipment_in_transit':
      return t('tlShipmentInTransit');
    case 'shipment_out_for_delivery':
      return t('tlShipmentOutForDelivery');
    case 'shipment_issue':
      return ev.reason
        ? t('tlShipmentIssue').replace('{reason}', ev.reason)
        : t('tlShipmentIssueNoReason');
    case 'shipment_returned':
      return t('tlShipmentReturned');
    case 'shipment_requeued':
      return t('tlShipmentRequeued');
    case 'shipment_cancelled':
      return byActor(t('tlShipmentCancelled'));
    case 'document_revealed':
      return byActor(t('tlDocRevealed'));
    case 'owner_contacted':
      return byActor(t('tlOwnerContacted'));
    case 'claimant_invited':
      return byActor(t(ev.resent ? 'tlClaimantReinvited' : 'tlClaimantInvited'));
    case 'guest_notice_dismissed':
      return byActor(t('tlGuestNoticeDismissed'));
    case 'guest_notice_restored':
      return byActor(t('tlGuestNoticeRestored'));
    case 'moved': {
      const orgLevel = t('itemSiteOrgLevel');
      const label = t('tlMoved')
        .replace('{from}', ev.from_site_name || orgLevel)
        .replace('{to}', ev.to_site_name || orgLevel);
      const withActor = ev.actor_name ? `${label} · ${ev.actor_name}` : label;
      return ev.note ? `${withActor} — “${ev.note}”` : withActor;
    }
    default:
      return ev.type;
  }
}

function FactRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <Icon size={15} className="text-slate-300 flex-shrink-0" strokeWidth={1.5} />
      <span className="text-[13px] text-slate-400 flex-1">{label}</span>
      <span className="text-[13px] font-medium text-slate-900 text-right">{value}</span>
    </div>
  );
}

function JourneyRail({ step, muted, t }) {
  const labels = [t('railRegistered'), t('railMatch'), t('railDelivered')];
  return (
    <div className="mt-6">
      <div className="flex items-center">
        {[0, 1, 2].map(i => (
          <Fragment key={i}>
            {i > 0 && (
              <div className={`flex-1 h-[2px] rounded-full mx-1.5 ${!muted && i <= step ? 'bg-teal-500' : 'bg-slate-100'}`} />
            )}
            <span
              className={`rounded-full flex-shrink-0 transition-all ${
                muted
                  ? 'w-2 h-2 bg-slate-200'
                  : i < step
                    ? 'w-2.5 h-2.5 bg-teal-500'
                    : i === step
                      ? 'w-2.5 h-2.5 bg-teal-500 ring-4 ring-teal-100'
                      : 'w-2 h-2 bg-slate-200'
              }`}
            />
          </Fragment>
        ))}
      </div>
      <div className="flex justify-between mt-2">
        {labels.map((label, i) => (
          <span
            key={i}
            className={`text-[10px] font-semibold uppercase tracking-wider ${
              i === 1 ? 'text-center' : i === 2 ? 'text-right' : ''
            } ${!muted && i <= step ? 'text-slate-900' : 'text-slate-300'}`}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

//: How each invitation state reads at a glance. `usable` is the only one the
//: operator might still act on; the rest are history.
const INVITE_TONE = {
  usable: { icon: Hourglass, chip: 'bg-teal-50 text-teal-600', label: 'claimInviteStateWaiting' },
  pending: { icon: Hourglass, chip: 'bg-teal-50 text-teal-600', label: 'claimInviteStateWaiting' },
  already_accepted: { icon: CheckCircle2, chip: 'bg-emerald-50 text-emerald-600', label: 'claimInviteStateAccepted' },
  expired: { icon: Clock, chip: 'bg-slate-100 text-slate-400', label: 'claimInviteStateExpired' },
  cancelled: { icon: X, chip: 'bg-slate-100 text-slate-400', label: 'claimInviteStateCancelled' },
};


function PanelCard({ icon: Icon, title, chip, children, testId }) {
  return (
    <div data-testid={testId} className="bg-white rounded-lg border border-slate-200">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
        <Icon size={14} className="text-slate-400" strokeWidth={1.5} />
        <span className="text-xs font-semibold text-slate-600">{title}</span>
        {chip && <span className="ml-auto">{chip}</span>}
      </div>
      <div className="px-4 py-3.5">{children}</div>
    </div>
  );
}

const SHIP_CHIP = {
  amber:   'bg-amber-50 text-amber-700',
  teal:    'bg-teal-50 text-teal-700',
  slate:   'bg-slate-100 text-slate-600',
  emerald: 'bg-emerald-50 text-emerald-700',
  red:     'bg-red-50 text-red-700',
};

// Where a parcel on its way is, on the rail: getting it ready at the desk,
// with the courier, out for delivery, delivered.
const SHIP_RAIL = [
  ['awaiting_packing', 'packed', 'awaiting_pickup'],
  ['in_transit'],
  ['out_for_delivery'],
  ['delivered'],
];

// The item's home delivery, so whoever opens the item sees where its parcel
// is without going to the shipments queue. The latest one: a delivery called
// off and paid again leaves the cancelled one behind.
function ShipmentPanel({ shipment, onOpen, t }) {
  const step = SHIP_RAIL.findIndex(states => states.includes(shipment.status));
  const dest = shipment.destination || {};
  const place = [dest.city, dest.country].filter(Boolean).join(', ');
  return (
    <PanelCard
      icon={Truck}
      title={t('itemShipmentTitle')}
      testId="item-shipment-panel"
      chip={(
        <span
          data-testid="item-shipment-status"
          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold ${SHIP_CHIP[shipmentStatusTone(shipment.status)]}`}
        >
          {shipmentStatusLabel(shipment.status, t)}
        </span>
      )}
    >
      {step >= 0 && (
        <div className="flex items-center gap-1.5 mb-3" aria-hidden="true">
          {SHIP_RAIL.map((_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-teal-500' : 'bg-slate-200'}`} />
          ))}
        </div>
      )}
      {place && (
        <p className="flex items-center gap-1.5 text-xs text-slate-600 mb-2">
          <MapPin size={12} className="text-slate-400 flex-shrink-0" />
          {t('itemShipmentTo').replace('{place}', place)}
        </p>
      )}
      {shipment.tracking_number ? (
        <div className="flex items-center justify-between gap-3 text-xs mb-2">
          <span className="text-slate-400">{t('shipFactTracking')}</span>
          {shipment.tracking_url ? (
            <a
              href={shipment.tracking_url}
              target="_blank"
              rel="noreferrer"
              data-testid="item-shipment-tracking"
              className="inline-flex items-center gap-1 font-mono text-teal-700 hover:text-teal-800 truncate"
            >
              {shipment.tracking_number} <ExternalLink size={11} className="flex-shrink-0" />
            </a>
          ) : (
            <span data-testid="item-shipment-tracking" className="font-mono text-slate-900 truncate">{shipment.tracking_number}</span>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-slate-400 leading-snug mb-2">{t('itemShipmentNoTracking')}</p>
      )}
      <button
        onClick={onOpen}
        data-testid="item-shipment-open"
        className="text-xs font-semibold text-teal-700 hover:text-teal-800 transition-colors"
      >
        {t('itemShipmentOpen')} →
      </button>
    </PanelCard>
  );
}

export default function ItemDetailPage({ auth }) {
  const { itemId } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { sites, mySiteIds, spotFor } = useSites(auth);
  const [showMove, setShowMove] = useState(false);

  const [item, setItem] = useState(null);
  const [matches, setMatches] = useState([]);
  const [matchTotal, setMatchTotal] = useState(0);
  const [committedTotal, setCommittedTotal] = useState(0);
  const [discardedTotal, setDiscardedTotal] = useState(0);
  const [timeline, setTimeline] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewerIndex, setViewerIndex] = useState(null);
  const [heroIndex, setHeroIndex] = useState(0);
  const [eventName, setEventName] = useState(null);
  const [showDirectDelivery, setShowDirectDelivery] = useState(false);
  const [showClaimInvite, setShowClaimInvite] = useState(false);
  const [invites, setInvites] = useState([]);

  // Invitations sent for this item. The token never leaves the server; the
  // panel only shows who was invited and how it went.
  const loadInvites = useCallback(async () => {
    try {
      const res = await api.get(`/business/items/${itemId}/invites`);
      setInvites(res.data.invites || []);
    } catch {
      // A panel that cannot list invitations is still a usable panel.
      setInvites([]);
    }
  }, [itemId]);

  useEffect(() => { loadInvites(); }, [loadInvites]);
  const [deliveryRecord, setDeliveryRecord] = useState(null);
  const [shipment, setShipment] = useState(null);
  const [revealedDocNumber, setRevealedDocNumber] = useState(null);
  const [revealing, setRevealing] = useState(false);
  const [revealError, setRevealError] = useState(null);
  const [contactedBusy, setContactedBusy] = useState(false);
  const [contactedNotes, setContactedNotes] = useState('');
  const [showContactedForm, setShowContactedForm] = useState(false);

  const handleRevealDocNumber = async () => {
    if (revealedDocNumber) { setRevealedDocNumber(null); return; }
    setRevealing(true); setRevealError(null);
    try {
      const res = await api.post(`/business/items/${itemId}/reveal-document`);
      setRevealedDocNumber(res.data.doc_number);
    } catch (err) {
      setRevealError(err?.response?.data?.detail || t('revealDocError'));
    } finally {
      setRevealing(false);
    }
  };

  const handleMarkContacted = async () => {
    setContactedBusy(true);
    try {
      const res = await api.post(`/business/items/${itemId}/mark-externally-contacted`, {
        notes: contactedNotes.trim() || null,
      });
      setItem(prev => ({ ...prev, identified_owner: { ...prev.identified_owner, ...res.data } }));
      setShowContactedForm(false);
      setContactedNotes('');
    } catch {} finally {
      setContactedBusy(false);
    }
  };

  const handleUnmarkContacted = async () => {
    setContactedBusy(true);
    try {
      await api.delete(`/business/items/${itemId}/mark-externally-contacted`);
      setItem(prev => {
        const next = { ...prev.identified_owner };
        delete next.externally_contacted_at;
        delete next.externally_contacted_by;
        delete next.externally_contacted_notes;
        return { ...prev, identified_owner: next };
      });
    } catch {} finally {
      setContactedBusy(false);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        const itemRes = await api.get(`/business/items/${itemId}`);
        setItem(itemRes.data);
        api.get(`/business/items/${itemId}/timeline`)
          .then(r => setTimeline(r.data?.events || []))
          .catch(() => {});
        // Newest first: the parcel the item is on (or was last on).
        api.get('/business/shipments', { params: { item_id: itemId } })
          .then(r => setShipment(r.data?.shipments?.[0] || null))
          .catch(() => setShipment(null));
        if (['returned', 'recovered'].includes(itemRes.data?.status)) {
          // Delivered → the panel shows the resolution, not an open queue
          const [winRes, discRes] = await Promise.all([
            api.get('/business/items/matches/list', {
              params: { found_item_id: itemId, limit: MATCH_LIMIT, status: 'accepted,paid,recovered' },
            }),
            api.get('/business/items/matches/list', {
              params: { found_item_id: itemId, limit: 1, status: 'dismissed,rejected' },
            }),
          ]);
          setMatches(winRes.data.matches);
          setMatchTotal(winRes.data.total);
          setDiscardedTotal(discRes.data.total);
        } else {
          // Open item — a committed match (accepted/paid) is a resolution in
          // course and always surfaces first, above remaining candidates.
          const [commRes, actRes] = await Promise.all([
            api.get('/business/items/matches/list', {
              params: { found_item_id: itemId, limit: MATCH_LIMIT, status: 'accepted,paid' },
            }),
            api.get('/business/items/matches/list', {
              params: { found_item_id: itemId, limit: MATCH_LIMIT, status: ACTIVE_STATUSES },
            }),
          ]);
          setMatches([...commRes.data.matches, ...actRes.data.matches].slice(0, MATCH_LIMIT));
          setMatchTotal(actRes.data.total);
          setCommittedTotal(commRes.data.total);
        }
        if (itemRes.data?.event_id) {
          api.get(`/business/events/${itemRes.data.event_id}`)
            .then(r => setEventName(r.data?.name || null))
            .catch(() => {});
        }
        if (['returned', 'recovered'].includes(itemRes.data?.status)) {
          api.get(`/business/items/${itemId}/delivery-record`)
            .then(r => setDeliveryRecord(r.data))
            .catch(() => {});
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [itemId]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-5 h-5 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="text-center py-20">
        <p className="text-sm text-slate-500">{t('itemNotFound')}</p>
      </div>
    );
  }

  const hasPhotos = item.photos?.length > 0;
  const delivered = ['returned', 'recovered'].includes(item.status);
  const expired = item.status === 'expired';
  const journeyStep = delivered ? 2 : (matchTotal > 0 || committedTotal > 0) ? 1 : 0;

  return (
    <div className="max-w-6xl mx-auto">

      {/* Top bar: back + breadcrumb + status · actions */}
      <div className="flex flex-wrap items-center gap-3 mb-8">
        <button
          onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors flex-shrink-0"
        >
          <ArrowLeft size={15} />
        </button>
        <p className="text-xs text-slate-400 min-w-0 truncate">
          {t('navFoundItems')} / <span className="font-semibold text-slate-900">{item.title}</span>
        </p>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-900 flex-shrink-0">
          <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[item.status] || 'bg-slate-300'}`} />
          <span className="capitalize">{item.status}</span>
          {item.created_at && <span className="text-slate-400 font-medium">· {timeAgo(item.created_at, t)}</span>}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {item.status === 'active' && (
            <button
              onClick={() => setShowClaimInvite(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-md text-sm font-medium transition-colors"
              data-testid="claim-invite-open-btn"
            >
              <Mail size={13} />
              {t('claimInviteAction')}
            </button>
          )}
          {item.status === 'active' && (
            <button
              onClick={() => setShowDirectDelivery(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-sm font-medium transition-colors"
            >
              <HandshakeIcon size={13} />
              {t('ddAction')}
            </button>
          )}
          <button
            onClick={() => navigate(`/items/${itemId}/edit`)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-md text-sm font-medium transition-colors"
          >
            <Pencil size={13} />
            {t('editItem')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-8 items-start">

        {/* LEFT — evidence */}
        <div>
          {hasPhotos && (
            <div className="mb-6">
              <div
                className="relative rounded-xl overflow-hidden bg-slate-100 aspect-[16/9] cursor-pointer"
                onClick={() => setViewerIndex(heroIndex)}
              >
                <img
                  src={photoUrl(item.photos[heroIndex])}
                  alt=""
                  className="w-full h-full object-cover"
                />
                {item.photos.length > 1 && (
                  <div className="absolute bottom-3 right-3 px-2 py-0.5 rounded-full bg-slate-900/55 text-[10px] font-semibold text-white tabular-nums">
                    {heroIndex + 1} / {item.photos.length}
                  </div>
                )}
              </div>
              {item.photos.length > 1 && (
                <div className="flex gap-2 mt-2.5 overflow-x-auto pb-1">
                  {item.photos.map((photo, i) => (
                    <button
                      key={i}
                      onClick={() => setHeroIndex(i)}
                      className={`w-[52px] h-[52px] rounded-lg overflow-hidden flex-shrink-0 transition-all ${
                        i === heroIndex ? 'ring-2 ring-slate-900 ring-offset-2' : 'opacity-55 hover:opacity-100'
                      }`}
                    >
                      <img src={photoUrl(photo)} alt="" loading="lazy" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {viewerIndex !== null && hasPhotos && (
            <ImageViewer
              images={item.photos.map(p => photoUrl(p))}
              initialIndex={viewerIndex}
              onClose={() => setViewerIndex(null)}
            />
          )}

          <h1 data-testid="item-detail-title" className="text-2xl font-semibold text-slate-900 tracking-tight">
            {item.title}
          </h1>
          {item.description && (
            <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-prose">{item.description}</p>
          )}

          {/* Facts */}
          <div className="mt-6 divide-y divide-slate-100 border-y border-slate-100">
            {item.date_time && (
              <FactRow icon={Clock} label={t('dateTimeLabel')} value={new Date(item.date_time).toLocaleString()} />
            )}
            {item.category && (
              <FactRow icon={Tag} label={t('categoryLabel')} value={<span className="capitalize">{item.category}</span>} />
            )}
            {eventName && (
              <FactRow icon={CalendarDays} label={t('eventLabel')} value={eventName} />
            )}
            {sites.length > 0 && (
              <FactRow
                icon={Building2}
                label={t('itemSite')}
                value={
                  <span className="flex items-center gap-2" data-testid="item-site">
                    <span>{item.site_name || t('itemSiteOrgLevel')}</span>
                    {item.status === 'active' && (
                      <button
                        type="button"
                        data-testid="item-move-open"
                        onClick={() => setShowMove(true)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900"
                      >
                        <ArrowRightLeft size={12} />
                        {t('itemMove')}
                      </button>
                    )}
                  </span>
                }
              />
            )}
            {item.address && (
              <FactRow icon={MapPin} label={t('locationLabel')} value={item.address} />
            )}
          </div>

          {item.location?.coordinates && (
            <div className="mt-4">
              <ItemMap
                lng={item.location.coordinates[0]}
                lat={item.location.coordinates[1]}
              />
            </div>
          )}

          <JourneyRail step={journeyStep} muted={expired} t={t} />

          {/* Audit trail — who did what and when */}
          {timeline.length > 1 && (
            <div className="mt-10" data-testid="item-timeline">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">
                {t('timelineTitle')}
              </p>
              <div>
                {timeline.map((ev, i) => (
                  <div key={i} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${TL_DOT[ev.type] || 'bg-slate-300'}`} />
                      {i < timeline.length - 1 && <span className="w-px flex-1 bg-slate-100 my-1" />}
                    </div>
                    <div className="pb-4 min-w-0">
                      <p className="text-[13px] text-slate-700 leading-snug">{timelineLabel(ev, t)}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {new Date(ev.at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT — operations panel */}
        <div className="space-y-4 lg:sticky lg:top-8">

          {/* Spot and guest notice */}
          <GuestNoticePanel
            item={item}
            spotLabel={spotFor(item.site_id || '').label}
            isAdmin={auth?.org_role === 'admin'}
            onRestored={() => {
              setItem(prev => {
                const next = { ...prev };
                delete next.guest_notice;
                return next;
              });
              api.get(`/business/items/${itemId}/timeline`)
                .then(r => setTimeline(r.data?.events || []))
                .catch(() => {});
            }}
          />

          {/* Identified owner */}
          {item.identified_owner && (
            <PanelCard
              icon={IdCard}
              title={t('identifiedOwner')}
              testId="identified-owner-preview"
              chip={item.identified_owner.matched_user_id && (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                  <UserCheck size={10} />
                  {t('identifiedOwnerMatched')}
                </span>
              )}
            >
              <p className="text-sm font-semibold text-slate-900">{item.identified_owner.owner_name}</p>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-500">
                <span>
                  {item.identified_owner.doc_type_label || t(
                    item.identified_owner.doc_type === 'id_card' ? 'docTypeIdCard'
                    : item.identified_owner.doc_type === 'passport' ? 'docTypePassport'
                    : item.identified_owner.doc_type === 'driving_license' ? 'docTypeDrivingLicense'
                    : 'docTypeOther'
                  )}
                </span>
                {item.identified_owner.doc_number_masked && (
                  <span className="font-mono">
                    {revealedDocNumber || item.identified_owner.doc_number_masked}
                  </span>
                )}
              </div>
              {item.identified_owner.notes && (
                <p className="mt-1.5 text-xs text-slate-500 italic">{item.identified_owner.notes}</p>
              )}

              {/* Sensitive actions */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  onClick={handleRevealDocNumber}
                  disabled={revealing}
                  data-testid="reveal-doc-btn"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-white border border-teal-200 text-teal-700 hover:bg-teal-50 transition-colors disabled:opacity-50"
                >
                  {revealing ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : revealedDocNumber ? (
                    <EyeOff size={12} />
                  ) : (
                    <Eye size={12} />
                  )}
                  {revealedDocNumber ? t('revealDocHide') : t('revealDocShow')}
                </button>

                {!item.identified_owner.externally_contacted_at ? (
                  <button
                    onClick={() => setShowContactedForm(v => !v)}
                    data-testid="mark-contacted-btn"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <Phone size={12} />
                    {t('markContacted')}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-700">
                    <Check size={12} />
                    {t('contactedOn')} {new Date(item.identified_owner.externally_contacted_at).toLocaleDateString()}
                    <button
                      onClick={handleUnmarkContacted}
                      disabled={contactedBusy}
                      className="ml-1 text-emerald-600 hover:text-emerald-800 disabled:opacity-50"
                      aria-label={t('undoContacted')}
                    >
                      <X size={11} />
                    </button>
                  </span>
                )}
              </div>

              {revealError && (
                <p className="mt-2 text-xs text-red-600">{revealError}</p>
              )}

              {item.identified_owner.externally_contacted_notes && !showContactedForm && (
                <p className="mt-2 text-xs text-slate-500 italic">
                  {t('contactedNotes')}: {item.identified_owner.externally_contacted_notes}
                </p>
              )}

              {showContactedForm && !item.identified_owner.externally_contacted_at && (
                <div className="mt-3 flex flex-col gap-2 p-2.5 bg-white border border-slate-200 rounded-md">
                  <input
                    type="text"
                    value={contactedNotes}
                    onChange={(e) => setContactedNotes(e.target.value)}
                    placeholder={t('contactedNotesPlaceholder')}
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:border-teal-500"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleMarkContacted}
                      disabled={contactedBusy}
                      className="flex-1 px-2.5 py-1.5 rounded text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {contactedBusy ? <Loader2 size={11} className="animate-spin inline" /> : t('confirm')}
                    </button>
                    <button
                      onClick={() => { setShowContactedForm(false); setContactedNotes(''); }}
                      className="px-2.5 py-1.5 rounded text-xs font-medium bg-slate-100 text-slate-600 hover:bg-slate-200"
                    >
                      {t('cancel')}
                    </button>
                  </div>
                </div>
              )}
            </PanelCard>
          )}

          {/* Claim invitations sent for this item */}
          {invites.length > 0 && (
            <PanelCard
              icon={Mail}
              title={t('claimInvitePanelTitle')}
              testId="claim-invites-panel"
            >
              <div className="flex flex-col divide-y divide-slate-100 -my-1">
                {invites.map((inv) => {
                  const tone = INVITE_TONE[inv.state] || INVITE_TONE.pending;
                  return (
                    <div key={inv.invite_id} className="flex items-start gap-2.5 py-2.5"
                      data-testid={`claim-invite-row-${inv.invite_id}`}>
                      <span className={`w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0 ${tone.chip}`}>
                        <tone.icon size={13} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-medium text-slate-900 truncate">{inv.email}</span>
                        <span className="block text-[11px] text-slate-400 mt-0.5">
                          {t(tone.label)}
                          {inv.created_at && ` · ${timeAgo(inv.created_at, t)}`}
                        </span>
                        {inv.verifiable === false && (
                          <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold text-amber-700">
                            <AlertTriangle size={10} />
                            {t('claimInviteWasUnverifiable')}
                          </span>
                        )}
                      </span>
                      {inv.state === 'already_accepted' && inv.match_id && (
                        <button
                          onClick={() => navigate(`/matches/${inv.match_id}`)}
                          className="text-[11px] font-semibold text-teal-700 hover:text-teal-800 flex-shrink-0"
                        >
                          {t('claimInviteOpenMatch')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </PanelCard>
          )}

          {shipment && (
            <ShipmentPanel
              shipment={shipment}
              onOpen={() => navigate(`/shipments/${shipment.shipment_id}`, { state: { fromItem: itemId } })}
              t={t}
            />
          )}

          {/* Matches — state-aware: open queue vs delivered resolution */}
          <PanelCard
            icon={Sparkles}
            title={t('navMatches')}
            testId="item-matches-panel"
            chip={!delivered && matchTotal > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700">
                {matchTotal} {t('pending')}
              </span>
            )}
          >
            {matches.length === 0 ? (
              delivered ? (
                <p className="text-xs text-slate-500 leading-relaxed" data-testid="closed-without-match">
                  {t('deliveredWithoutMatch')}
                </p>
              ) : (
                <div className="py-4 text-center">
                  <Package size={22} className="text-slate-200 mx-auto mb-2" strokeWidth={1.5} />
                  <p className="text-xs font-medium text-slate-600">{t('noMatchesYet')}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{t('notifyWhenCandidate')}</p>
                </div>
              )
            ) : (
              <>
                <div className="divide-y divide-slate-100 -my-1">
                  {matches.map(match => (
                    <button
                      key={match.match_id}
                      onClick={() => navigate(`/matches/${itemId}`)}
                      data-testid={`match-row-${match.match_id}`}
                      className="w-full flex items-center gap-3 py-2.5 text-left hover:bg-slate-50 transition-colors -mx-1 px-1 rounded-md"
                    >
                      <ScoreRing score={match.score} size={34} />
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-slate-900 truncate">
                          {match.lost_item?.title || t('possibleMatch')}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate" title={matchStatusHint(match, t)}>
                          {matchStatusLabel(match, t)}
                          {coverageSubtext(match, t) && ` · ${coverageSubtext(match, t)}`}
                          {match.verification_score != null && ` · ${t('statusVerification')} ${Math.round(match.verification_score * 100)}%`}
                        </p>
                      </div>
                      <ChevronRight size={14} className="text-slate-200 flex-shrink-0" />
                    </button>
                  ))}
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <button
                    onClick={() => navigate(`/matches/${itemId}`)}
                    data-testid="review-candidates-btn"
                    className="text-xs font-semibold text-teal-700 hover:text-teal-800 transition-colors"
                  >
                    {delivered ? t('viewResolution') : t('reviewCandidates')} →
                  </button>
                  {delivered && discardedTotal > 0 && (
                    <span className="text-[11px] text-slate-400">
                      {t('discardedCountLabel').replace('{n}', discardedTotal)}
                    </span>
                  )}
                </div>
              </>
            )}
          </PanelCard>

          {/* Delivery record */}
          <DeliveryRecordCard record={deliveryRecord} itemId={itemId} />

        </div>
      </div>

      {showClaimInvite && (
        <ClaimInviteModal
          item={item}
          open
          onClose={() => setShowClaimInvite(false)}
          onInvited={loadInvites}
        />
      )}

      {showMove && (
        <MoveItemModal
          item={item}
          sites={sites}
          canHoldAtOrgLevel={mySiteIds === null}
          onClose={() => setShowMove(false)}
          onMoved={(updated, targetId) => {
            setShowMove(false);
            // Sent to a site this member does not see: the item leaves their list.
            if (mySiteIds !== null && !mySiteIds.includes(targetId)) {
              navigate('/items');
              return;
            }
            setItem(updated);
            api.get(`/business/items/${itemId}/timeline`)
              .then(r => setTimeline(r.data?.events || []))
              .catch(() => {});
          }}
          t={t}
        />
      )}

      {showDirectDelivery && (
        <DirectDeliveryModal
          itemId={itemId}
          onClose={() => setShowDirectDelivery(false)}
          onDelivered={() => {
            setShowDirectDelivery(false);
            setItem(prev => ({ ...prev, status: 'returned' }));
          }}
        />
      )}
    </div>
  );
}


function MoveItemModal({ item, sites, canHoldAtOrgLevel, onClose, onMoved, t }) {
  const current = item.site_id || '';
  const targets = sites.filter(s => s.site_id !== current);
  const [target, setTarget] = useState(targets[0]?.site_id ?? '');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      const res = await api.post(`/business/items/${item.item_id}/move`, {
        site_id: target || null,
        note: note.trim() || null,
      });
      onMoved(res.data, target || null);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(Array.isArray(detail) ? detail.join(', ') : detail || t('failedToSave'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t('itemMoveTitle')}
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
        <Button variant="primary" loading={saving} onClick={submit} data-testid="item-move-submit"
          disabled={target === current || (targets.length === 0 && !(canHoldAtOrgLevel && current))}>
          {t('itemMove')}
        </Button>
      </>}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {t('itemMoveFrom').replace('{site}', item.site_name || t('itemSiteOrgLevel'))}
        </p>
        <div>
          <Label htmlFor="move-target">{t('itemMoveTo')}</Label>
          <Select id="move-target" data-testid="item-move-target" value={target} onChange={e => setTarget(e.target.value)}>
            {targets.map(s => <option key={s.site_id} value={s.site_id}>{s.name}</option>)}
            {canHoldAtOrgLevel && current && <option value="">{t('itemSiteOrgLevel')}</option>}
          </Select>
        </div>
        <div>
          <Label htmlFor="move-note">{t('itemMoveNote')}</Label>
          <Textarea id="move-note" rows={2} maxLength={500} value={note}
            placeholder={t('itemMoveNotePlaceholder')} onChange={e => setNote(e.target.value)} />
        </div>
        <p className="text-xs text-slate-400">{t('itemMoveHint')}</p>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
