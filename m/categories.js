const categories = {
  theatre: { label: 'Theatre', color: '#e1dbf3' },
  dance:   { label: 'Dance', color: '#f7d8d5' },
  circus:  { label: 'Circus', color: '#d3eddf' },
  comedy:  { label: 'Comedy', color: '#f7edbe' },
  art:     { label: 'Art & craft', color: '#f7dfc8' },
  music:   { label: 'Music', color: '#d2e5f8' },
  film:    { label: 'Film', color: '#cfe9e6' },
  fashion: { label: 'Fashion', color: '#f0d9ec' },
  market:  { label: 'Markets', color: '#eaddbd' },
  active:  { label: 'Recreation', color: '#deebce' },
  custom:  { label: 'Suggested', color: '#e8e5e1' }
};

export function categoryOf(slot) {
  return Object.hasOwn(categories, slot.category) ? slot.category : 'custom';
}

export function categoryLabel(id) {
  return categories[id].label;
}

export function categoryBadge(id) {
  const badge = document.createElement('span');
  badge.className = 'category-badge';
  badge.dataset.category = id;
  badge.style.setProperty('--swatch', categories[id].color);
  badge.textContent = categoryLabel(id);
  return badge;
}

export function renderCategoryLegend(container, categoryIds) {
  const present = new Set(categoryIds);
  const ordered = Object.keys(categories).filter(id => present.has(id));
  container.replaceChildren(...ordered.map(categoryBadge));
}

export function colorTimeBlock(button, activities) {
  const ids = [...new Set(activities.map(categoryOf))];
  button.dataset.categories = ids.join(' ');
  if (ids.length === 1) {
    button.style.setProperty('--block-fill', categories[ids[0]].color);
    return;
  }
  // Adjacent bands keep the category of every simultaneous option visible.
  const stops = ids.map((id, i) =>
    categories[id].color + ' ' + (100 * i / ids.length) + '% ' + (100 * (i + 1) / ids.length) + '%'
  );
  button.style.setProperty('--block-fill', 'linear-gradient(to right, ' + stops.join(', ') + ')');
}
