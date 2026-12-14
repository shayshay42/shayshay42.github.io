const categories = {
  pottery:   { label: 'Pottery', color: '#f6dccb', handsOn: true },
  sculpture: { label: 'Sculpture', color: '#dcebcf', handsOn: true },
  painting:  { label: 'Painting', color: '#f7e8b8', handsOn: true },
  drawing:   { label: 'Drawing', color: '#d8e9f9', handsOn: true },
  theatre:   { label: 'Theatre', color: '#e1dbf3' },
  dance:     { label: 'Dance', color: '#f7d8d5' },
  circus:    { label: 'Circus', color: '#d3eddf' },
  comedy:    { label: 'Comedy', color: '#f7edbe' },
  dinner:    { label: 'Dinner', color: '#f0d9ec' },
  music:     { label: 'Music', color: '#d2e5f8' },
  film:      { label: 'Film', color: '#cfe9e6' },
  custom:    { label: 'Suggested', color: '#e8e5e1' }
};

export function categoryOf(slot) {
  return Object.hasOwn(categories, slot.category) ? categories[slot.category] : categories.custom;
}
