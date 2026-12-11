// All dates are in December 2026. Times are local to Montréal.
const weekdays = [11, 14, 15, 16, 17, 18, 21, 22];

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
    id: 'paradise-lost',
    category: 'theatre',
    title: 'Paradise Lost',
    venue: 'Monument-National',
    url: 'https://ent-nts.ca/en/spectacle/paradise-lost/',
    detail: 'English theatre · National Theatre School',
    slots: [
      { time: '19:30', days: [11] },
      { time: '13:00', days: [12] }
    ]
  },
  {
    id: 'le-cid',
    category: 'theatre',
    title: 'Le Cid',
    venue: 'Lab2M · Théâtre Les 2 Mondes',
    url: 'https://theatre.uqam.ca/non-classe/le-cid-de-corneille-aut26/',
    detail: 'French theatre · UQAM · Check returns',
    slots: [
      { time: '19:00', days: [15, 16, 17, 18] },
      { time: '14:00', days: [19] }
    ]
  },
  {
    id: 'printemps',
    category: 'theatre',
    title: 'L’éveil du printemps',
    venue: 'Studio-d’essai Claude-Gauvreau',
    url: 'https://evenements.uqam.ca/evenements/l-eveil-du-printemps-de-david-paquet/34878',
    detail: 'French theatre · UQAM · Check returns',
    slots: [
      { time: '19:00', days: [11] },
      { time: '14:00', days: [12] }
    ]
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
    id: 'noel',
    category: 'dance',
    title: 'Un Noël Rated G',
    venue: 'Le Gesù',
    url: 'https://legesu.com/evenement/un-noel-rated-g/',
    detail: 'Student dance showcase · Arrive before curtain',
    slots: [{ time: '13:00', days: [13] }]
  },
  {
    id: 'vav',
    category: 'art',
    title: 'VAV Gallery',
    venue: 'Concordia · Visual Arts Building',
    url: 'https://www.concordia.ca/maps/buildings/va.html',
    detail: 'Free · Public access 9 AM–5 PM · Check the exhibition',
    slots: [{ time: null, days: weekdays }]
  },
  {
    id: 'fofa',
    category: 'art',
    title: 'FOFA Gallery',
    venue: 'Concordia · EV Building',
    url: 'https://www.concordia.ca/finearts/about/galleries-venues/fofa-gallery/visit.html',
    detail: 'Free · 11 AM–6 PM · Check the exhibition',
    slots: [{ time: null, days: weekdays }]
  },
  {
    id: 'drypoint',
    title: 'Drypoint with Lucie Palombi',
    category: 'art',
    venue: 'Maison de la culture Marie-Uguay',
    url: 'https://montreal.ca/evenements/carnet-04-atelier-de-gravure-avec-lucie-palombi-120408',
    detail: 'Etch a drawing into plexiglass · 1–2:30 PM · Free with registration',
    slots: [{ time: '13:00', days: [12] }]
  },
  {
    id: 'crafterhours',
    title: 'CRAFTERHOURS · Bookbinding',
    category: 'art',
    venue: 'Atelier Retailles',
    url: 'https://www.atelierretailles.com/programmation-cours-et-formations/crafterhours-reliure',
    detail: 'Sew paper keepsakes into a notebook · 5:30–8 PM · $17.39 with supplies and snacks',
    slots: [{ time: '17:30', days: [16] }]
  },
  {
    id: 'puces-pop',
    title: 'Puces POP',
    category: 'market',
    venue: 'Église Saint-Denis · Laurier métro',
    url: 'https://popmontreal.com/about/puces-pop',
    slots: [
      { time: '15:00', days: [11, 18], detail: 'Local artisans · Drop in 3–7 PM · Free entry' },
      { time: '10:00', days: [12, 19], detail: 'Local artisans · Drop in 10 AM–5 PM · Free entry' },
      { time: '11:00', days: [13, 20], detail: 'Local artisans · Drop in 11 AM–5 PM · Free entry' }
    ]
  },
  {
    id: 'infinite-zine',
    title: 'Infinite zine workshop',
    category: 'art',
    venue: 'Bibliothèque Frontenac',
    url: 'https://montreal.ca/evenements/ruche-de-zine-un-zine-pour-ouvrir-mots-et-images-linfini-adultes-116786',
    detail: 'Fold and collage a zine · 2–4 PM · Free · Register at 514-872-7888',
    slots: [{ time: '14:00', days: [19] }]
  },
  {
    id: 'giri-kedaton',
    title: 'Giri Kedaton · Balinese gamelan',
    category: 'music',
    venue: 'Salle Claude-Champagne',
    url: 'https://calendrier.umontreal.ca/activite/latelier-de-gamelan-et-giri-kedaton-en-concert-2',
    detail: 'Balinese percussion with the UdeM gamelan ensemble · Free',
    slots: [{ time: '19:30', days: [19] }]
  },
  {
    id: 'disco-patin',
    title: 'Disco skating',
    category: 'active',
    venue: 'Aréna Camillien-Houde',
    url: 'https://montreal.ca/evenements/disco-patin-120442',
    detail: 'Drop in 8–10 PM · Free · Limited loaner skates',
    slots: [{ time: '20:00', days: [19] }]
  },
  {
    id: 'mitaine-perdue',
    title: 'Prière pour une mitaine perdue',
    category: 'film',
    venue: 'Cinéma Moderne',
    url: 'https://cinemamoderne.com/films/priere-pour-une-mitaine-perdue-cine-rencontre/',
    detail: '79-minute documentary + filmmaker Q&A · English subtitles · $16.25',
    slots: [{ time: '18:00', days: [21] }]
  },
  {
    id: 'drink-and-draw',
    title: 'Drink & Draw',
    category: 'art',
    venue: 'Tiers Lieu Montréal · 5031 rue Saint-Denis',
    detail: 'Drop in 6:30–9:30 PM · $5 · Bring a sketchbook',
    slots: [
      { time: '18:30', days: [15], url: 'https://www.meetup.com/mardis-drink-and-draw/events/snfsztyjcqbtb/' },
      { time: '18:30', days: [22], url: 'https://www.meetup.com/mardis-drink-and-draw/events/snfsztyjcqbdc/' }
    ]
  },
  {
    id: 'paruline',
    title: 'Paruline',
    category: 'music',
    venue: 'Parc La Fontaine · Noël dans le parc',
    url: 'https://noeldansleparc.com/events/mardi-19h-paruline/',
    detail: 'Outdoor indie folk inspired by Québec traditions · 7–8:30 PM · Free',
    slots: [{ time: '19:00', days: [22] }]
  }
];

export const events = listings.flatMap(({ slots, ...listing }) =>
  slots.map(slot => ({ ...listing, ...slot }))
);
