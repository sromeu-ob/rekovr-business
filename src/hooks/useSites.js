import { useEffect, useState } from 'react';
import api from '../api';

/**
 * The organization's sites (centres), fresh from the API.
 *
 * The session (`auth.organization.sites`) is loaded once per app load, so a
 * site created a minute ago would be missing from it; pages that let the user
 * pick a site read the list here instead. Starts from the session's copy so
 * the first render is not empty.
 */
export default function useSites(auth) {
  const [sites, setSites] = useState(auth?.organization?.sites || []);
  const [mySiteIds, setMySiteIds] = useState(auth?.site_ids ?? null);
  const [orgSpot, setOrgSpot] = useState(null);

  useEffect(() => {
    let alive = true;
    api.get('/business/sites')
      .then(res => {
        if (!alive) return;
        setSites(res.data.sites || []);
        setMySiteIds(res.data.my_site_ids ?? null);
        setOrgSpot(res.data.organization_spot || null);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  /** {enabled, label} for an item held at `siteId` ('' = organization level). */
  const spotFor = (siteId) => {
    const site = siteId ? sites.find(s => s.site_id === siteId) : null;
    return (site ? site.spot : orgSpot) || { enabled: false, label: '' };
  };

  return { sites, mySiteIds, spotFor };
}
