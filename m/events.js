// All dates are in December 2026. Times are local to Montréal.
const listings = [
  {
    id: 'tout-ca',
    category: 'theatre',
    title: 'Tout ça',
    venue: 'Théâtre de Quat’Sous',
    url: 'https://quatsous.com/programmation/saison-2026-2027/tout-ca',
    detail: 'French solo play · 1 hour',
    slots: [
      { time: '19:30', days: [11, 15, 16] },
      { time: '16:00', days: [12] },
      { time: '15:00', days: [13] }
    ]
  },
  {
    id: 'suzanne',
    category: 'theatre',
    title: 'Suzanne va sortir',
    venue: 'Théâtre La Licorne',
    url: 'https://theatrelalicorne.com/pieces/suzanne/',
    detail: 'French theatre + discussion · Check returns',
    slots: [
      { time: '20:00', days: [11, 18] },
      { time: '16:00', days: [12, 19] },
      { time: '15:00', days: [13] },
      { time: '19:00', days: [15, 16, 17] }
    ]
  },
  {
    id: 'kit',
    category: 'dance',
    title: 'KiT!',
    venue: 'La Chapelle Scènes Contemporaines',
    url: 'https://www.lachapelle.org/fr/spectacles/kit',
    detail: 'Dance · English and French surtitles · 75 min',
    slots: [{ time: '19:30', days: [14, 15, 17, 18] }]
  },
  {
    id: 'zagazow',
    category: 'comedy',
    title: 'Zagazow',
    venue: 'Théâtre Sainte-Catherine',
    url: 'https://lepointdevente.com/billets/tsc261211001',
    detail: 'French stand-up · Doors at 7:30 PM',
    slots: [{ time: '20:00', days: [11] }]
  },
  {
    id: 'sunday-improv',
    category: 'comedy',
    title: 'Sunday Night Improv',
    venue: 'Théâtre Sainte-Catherine',
    url: 'https://thepointofsale.com/tickets/sundaynightimprov2?lang=en',
    detail: 'English improv · Doors at 6:30 PM',
    slots: [{ time: '19:00', days: [13, 20] }]
  },
  {
    id: 'prince',
    category: 'comedy',
    title: 'Prince and Friends',
    venue: 'Théâtre Sainte-Catherine',
    url: 'https://lepointdevente.com/billets/tsc261125001',
    detail: 'Stand-up · Doors at 7 PM · Check returns',
    slots: [{ time: '19:30', days: [16] }]
  },
  {
    id: 'liz-miele',
    category: 'comedy',
    title: 'Liz Miele · Live Laugh Leave',
    venue: 'Théâtre Sainte-Catherine',
    url: 'https://lepointdevente.com/billets/livelaughleave',
    detail: 'English stand-up · Doors at 7:30 PM',
    slots: [{ time: '20:00', days: [18] }]
  },
  {
    id: 'big-book',
    category: 'comedy',
    title: 'The Big Book of Improv',
    venue: 'Mile End Improv · Theatre VME',
    url: 'https://www.mileendimprov.ca/events/bbofimprov',
    detail: 'English improv · $5 or pay what you can at the door',
    slots: [{ time: '20:30', days: [11] }]
  },
  {
    id: 'lignes-de-fuite',
    category: 'fashion',
    title: 'Lignes de fuite — VIEWING',
    venue: 'Atelier Textile · Corridor',
    url: 'https://lignesdefuite.studio/happenings/events/viewing',
    detail: '6–8 PM · Seven emerging designers · 4710 rue Saint-Ambroise · RSVP',
    slots: [{ time: '18:00', days: [13] }]
  },
  {
    id: 'dogma',
    category: 'circus',
    title: 'DOGMA',
    venue: 'USINE C · Salle 1',
    url: 'https://usine-c.com/spectacle/dogma',
    detail: 'Wordless circus by People Watching · 80 min · $65 regular',
    slots: [{ time: '15:00', days: [12] }]
  },
  {
    id: 'sovereign-stitches',
    category: 'fashion',
    title: 'Sovereign Stitches + Wild Weaves',
    venue: 'McCord Stewart Museum',
    url: 'https://www.musee-mccord-stewart.ca/en/exhibitions/sovereign-stitches/',
    detail: 'Suggested meetup at 6 PM · Indigenous fashion and textiles · Open until 9 PM · $10 online or $12 at the door',
    slots: [{ time: '18:00', days: [16] }]
  },
  {
    id: 'vent-du-nord',
    category: 'music',
    title: 'Le Vent du Nord with the OSM',
    venue: 'Maison symphonique de Montréal',
    url: 'https://www.placedesarts.com/evenement/le-vent-du-nord-osm',
    detail: 'Québec folk with the Montréal Symphony Orchestra · 8–9:15 PM · Dancing in the foyer afterward · $91.98–177.06',
    slots: [{ time: '20:00', days: [17] }]
  },
  {
    id: 'nutcracker',
    category: 'dance',
    title: 'The Nutcracker (Casse-Noisette)',
    venue: 'Place des Arts · Salle Wilfrid-Pelletier',
    url: 'https://www.placedesarts.com/evenement/casse-noisette-grands-ballets',
    detail: 'Les Grands Ballets with live orchestra · 2 h 10 including intermission · $79–194',
    slots: [{ time: '19:30', days: [22] }]
  }
];

export const events = listings.flatMap(({ slots, ...listing }) =>
  slots.map(slot => ({ ...listing, ...slot }))
);
