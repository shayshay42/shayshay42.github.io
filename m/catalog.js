// All sessions take place on December 17, 2026, in Montréal time.
const localTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function normalizeListings(listings) {
  if (!Array.isArray(listings)) throw new Error('Invalid event catalog');
  const known = new Set();
  return listings.flatMap(({ slots, ...listing }) => {
    if (!Array.isArray(slots) || !slots.length) throw new Error('Missing event times');
    return slots.map(slot => {
      const event = { ...listing, ...slot, activityId: listing.id };
      const fields = [event.id, event.title, event.category, event.venue, event.price, event.detail, event.activityId];
      if (!fields.every(field => typeof field === 'string' && field.trim()) ||
          new URL(event.url).protocol !== 'https:' || new URL(listing.url).protocol !== 'https:' ||
          !localTime.test(event.time) || (event.end && (!localTime.test(event.end) || event.end <= event.time)) ||
          !Array.isArray(event.days) || event.days.length !== 1 || event.days[0] !== 17) {
        throw new Error('Invalid Thursday listing');
      }
      if (known.has(event.id)) throw new Error('Duplicate session ID');
      known.add(event.id);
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
