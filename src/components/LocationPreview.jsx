import React, { useState } from 'react';
import { MapPin } from 'lucide-react';
import { staticMapUrl } from '../lib/geocoding/search';

/**
 * A chosen location: a small static map with the pin, the address under it,
 * and an optional action (e.g. remove) on the right.
 */
export default function LocationPreview({ location, action, className = '' }) {
  const [imgFailed, setImgFailed] = useState(false);
  if (!location) return null;
  const src = staticMapUrl(location);
  return (
    <div className={`rounded-md border border-slate-200 overflow-hidden bg-white ${className}`} data-testid="location-preview">
      {src && !imgFailed && (
        <img
          src={src}
          alt=""
          className="w-full h-[110px] object-cover bg-slate-100"
          onError={() => setImgFailed(true)}
        />
      )}
      <div className="flex items-start gap-2 px-3 py-2">
        <MapPin className="w-4 h-4 mt-0.5 flex-shrink-0 text-teal-600" />
        <p className="text-sm text-slate-700 flex-1 min-w-0" data-testid="location-preview-address">{location.address}</p>
        {action}
      </div>
    </div>
  );
}
