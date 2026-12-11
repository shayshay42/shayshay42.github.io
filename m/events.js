import { loadEvents } from './catalog.js';

// Retain the original named export for visitors with an earlier calendar entry script.
export const events = await loadEvents();
