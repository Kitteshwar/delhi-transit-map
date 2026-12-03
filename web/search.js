// Search for the page: a typed query against DMRC's station names in English and Hindi (hi), OSM's
// spelling of them, other names (alt) and DMRC codes, ignoring case, spaces and punctuation. Lines and places go in the
// same list, each with an `order` (stations 0) that breaks ties. Pure, for the tests.
const norm = text => (text || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');  // letters with their vowel signs, in any script
const words = text => (text || '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

// Up to `limit` of stations ({code, name, hi?, osmName, alt?, order?}) matching query, best first: an
// exact name or code, then a name or code starting with it, then a word starting with it, then
// anywhere in a name. Ties go by order, then alphabetically.
export function findStations(stations, query, limit = 8) {
  const q = norm(query);
  if (!q) return [];
  const found = [];
  for (const st of stations) {
    const names = [st.name, st.hi, st.osmName, ...(st.alt || [])].filter(Boolean), keys = [...names, st.code].map(norm);
    const rank = keys.includes(q) ? 0 : keys.some(k => k.startsWith(q)) ? 1
      : names.flatMap(words).some(w => w.startsWith(q)) ? 2 : keys.some(k => k.includes(q)) ? 3 : -1;
    if (rank >= 0) found.push([rank, st]);
  }
  return found.sort((a, b) => a[0] - b[0] || (a[1].order || 0) - (b[1].order || 0) || a[1].name.localeCompare(b[1].name)).slice(0, limit).map(([, st]) => st);
}
