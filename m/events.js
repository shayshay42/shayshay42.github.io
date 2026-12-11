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
  }
];

export const events = listings.flatMap(({ slots, ...listing }) =>
  slots.map(slot => ({ ...listing, ...slot }))
);
