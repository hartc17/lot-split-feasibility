import { ZONING_DEFAULTS } from './zoningFields.js';

/**
 * Sites saved in this browser, one record each, so two tabs never overwrite each other's whole list.
 *
 * People keep these for months. When the shape of a site changes, raise VERSION and convert older
 * records in `read`. Never drop them.
 */
const PREFIX = 'site:';
const VERSION = 2;

/** Version 1 had no lot depth or density. Leaving the zoning out makes the app look it up again, with both. */
function convert(site, version) {
  if (version === VERSION) return site;
  const { zoning: _, ...rest } = site;
  return { ...rest, zoningForm: { ...ZONING_DEFAULTS, ...site.zoningForm } };
}

function read(text) {
  try {
    const { version, site } = JSON.parse(text);
    // Requests that were running when the page closed never finish.
    return version >= 1 && version <= VERSION ? { ...convert(site, version), loading: false, splitSectionsLoading: false } : null;
  } catch {
    return null;
  }
}

export function loadSites(storage) {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  return keys
    .filter((key) => key.startsWith(PREFIX))
    .map((key) => read(storage.getItem(key)))
    .filter(Boolean)
    .sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Writes the sites that changed since the last call and deletes the ones that are gone.
 * `saved` maps each id to the site as last saved, and is updated in place.
 * Returns whether everything was saved. Storage can be full or blocked.
 */
export function saveSites(storage, saved, sites) {
  const ids = new Set(sites.map((s) => s.id));
  let isSaved = true;
  // Deleting comes first, to make room.
  for (const id of [...saved.keys()].filter((key) => !ids.has(key))) {
    storage.removeItem(PREFIX + id);
    saved.delete(id);
  }
  for (const site of sites.filter((s) => saved.get(s.id) !== s)) {
    const record = { ...site, loading: false, splitSectionsLoading: false };
    try {
      storage.setItem(PREFIX + site.id, JSON.stringify({ version: VERSION, site: record }));
      saved.set(site.id, site);
    } catch {
      isSaved = false;
    }
  }
  return isSaved;
}

/** What another tab changed: `{id, site}`, with a null site when it was removed. Null when unrelated. */
export function readChange({ key, newValue }) {
  if (!key?.startsWith(PREFIX)) return null;
  const site = newValue === null ? null : read(newValue);
  if (newValue !== null && !site) return null;
  return { id: key.slice(PREFIX.length), site };
}
