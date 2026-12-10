import { useI18n } from '../contexts/I18nContext';

export const PARCEL_SIZES = ['small', 'medium', 'large'];
export const DEFAULT_PARCEL_SIZE = 'small';

const KEYS = {
  small: ['parcelSizeSmall', 'parcelSizeSmallDesc'],
  medium: ['parcelSizeMedium', 'parcelSizeMediumDesc'],
  large: ['parcelSizeLarge', 'parcelSizeLargeDesc'],
};

/**
 * The bag or box an item ships in if its owner asks for home delivery. The
 * carrier charges big parcels by volume, so the price the owner pays is
 * quoted for this size. Small fits most found items and is the default.
 */
export default function ParcelSizePicker({ value, onChange, testId = 'parcel-size' }) {
  const { t } = useI18n();
  const current = value || DEFAULT_PARCEL_SIZE;
  return (
    <div role="radiogroup" className="grid grid-cols-3 gap-2" data-testid={testId}>
      {PARCEL_SIZES.map((size) => {
        const [label, desc] = KEYS[size];
        const active = current === size;
        return (
          <button
            key={size}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(size)}
            data-testid={`${testId}-${size}`}
            className={`text-left rounded-md border px-3 py-2 transition-colors ${
              active
                ? 'border-teal-500 bg-teal-50/60 ring-2 ring-teal-500/20'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <span className={`block text-[13px] font-semibold ${active ? 'text-teal-800' : 'text-slate-800'}`}>
              {t(label)}
            </span>
            <span className="block text-[11px] text-slate-500 leading-snug mt-0.5">{t(desc)}</span>
          </button>
        );
      })}
    </div>
  );
}
