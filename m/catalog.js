// Dates are in December 2026, and times are local to Montréal.
function normalizeListings(listings) {
  if (!Array.isArray(listings)) throw new Error('Invalid event catalog');
  const known = new Set();
  return listings.flatMap(({ slots, ...listing }) => {
    if (!Array.isArray(slots) || !slots.length) throw new Error('Missing event times');
    return slots.map(slot => {
      const event = { ...listing, ...slot };
      const fields = [event.id, event.title, event.category, event.venue, event.detail];
      const hasTime = typeof event.time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(event.time);
      if (!fields.every(field => typeof field === 'string' && field.trim()) ||
          typeof event.url !== 'string' || new URL(event.url).protocol !== 'https:' ||
          (event.time !== null && !hasTime) || !Array.isArray(event.days) || !event.days.length) {
        throw new Error('Invalid event listing');
      }

      for (const day of event.days) {
        const key = day + '-' + event.id;
        if (!Number.isInteger(day) || day < 11 || day > 22 || known.has(key)) {
          throw new Error('Invalid or duplicate event date');
        }
        known.add(key);
      }
      return event;
    });
  });
}

export async function loadEvents() {
  const url = new URL('./events.json', import.meta.url);
  // GitHub Pages' shared cache can serve the old URL even to a browser with an empty cache.
  url.searchParams.set('refresh', Math.random().toString(36).slice(2));
  const response = await fetch(url, { cache: 'no-store' });
  if (response.status !== 200) throw new Error('Event catalog request failed: ' + response.status);
  return normalizeListings(await response.json());
}
