const storagePrefix = 'm.montreal.2026.';
const activeKey = storagePrefix + 'active';
const planIdPattern = /^[a-f0-9]{16}$/;
const customIdPattern = /^c-[a-f0-9]{16}$/;

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function storageRead(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageWrite(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The page can still exchange picks by link when storage is unavailable.
  }
}

function validCustom(day, time, title) {
  return day === 17 &&
    typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) &&
    typeof title === 'string' && title.trim().length > 0 && title.length <= 120 &&
    !/[\u0000-\u001f\u007f]/.test(title);
}

function parseSnapshot(json) {
  if (!json) return null;
  try {
    const data = JSON.parse(json);
    if (data?.version === 1 && typeof data.id === 'string' && planIdPattern.test(data.id) &&
        (data.side === 0 || data.side === 1) && Array.isArray(data.custom) &&
        Array.isArray(data.votes) && data.votes.length === 2 &&
        data.votes.every(vote => vote && Number.isSafeInteger(vote.rev) &&
          vote.rev >= -1 && vote.rev < Number.MAX_SAFE_INTEGER && Array.isArray(vote.picks)) &&
        data.votes[data.side].rev >= 0) {
      return data;
    }
  } catch {
    // Older, incomplete, or malformed snapshots are ignored.
  }
  return null;
}

function incomingSnapshot() {
  if (!location.hash.startsWith('#m=')) return null;
  try {
    const encoded = location.hash.slice(3).replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
    return parseSnapshot(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

function readPlan(id) {
  if (typeof id !== 'string' || !planIdPattern.test(id)) return null;
  const plan = parseSnapshot(storageRead(storagePrefix + id));
  return plan?.id === id ? plan : null;
}

export function createPlan(validSlotIds) {
  const incoming = incomingSnapshot();
  const saved = readPlan(incoming?.id ?? storageRead(activeKey));
  const id = saved?.id ?? incoming?.id ?? randomId();
  // This browser keeps its side on every subsequent visit to the same plan.
  const side = saved?.side ?? (incoming ? 1 - incoming.side : 0);
  let known = new Set(validSlotIds);
  const custom = [];
  const votes = Array.from({length: 2}, () => ({rev: -1, picks: new Set()}));
  const mine = votes[side];
  const theirs = votes[1 - side];

  function merge(snapshot) {
    if (!snapshot) return;
    for (const slot of snapshot.custom) {
      if (typeof slot?.id !== 'string' || !customIdPattern.test(slot.id) || known.has(slot.id) ||
          !validCustom(slot.day, slot.time, slot.title)) continue;
      custom.push({id: slot.id, day: slot.day, time: slot.time, title: slot.title.trim()});
      known.add(slot.id);
    }
    // Separate revision counters preserve independent edits made between exchanges.
    snapshot.votes.forEach((received, person) => {
      const current = votes[person];
      if (received.rev <= current.rev) return;
      current.rev = received.rev;
      current.picks.clear();
      for (const pick of received.picks) {
        if (known.has(pick)) current.picks.add(pick);
      }
    });
  }

  function serialize() {
    return JSON.stringify({
      version: 1, id, side, custom,
      votes: votes.map(vote => ({rev: vote.rev, picks: [...vote.picks]}))
    });
  }

  function save() {
    storageWrite(storagePrefix + id, serialize());
    storageWrite(activeKey, id);
  }

  merge(saved);
  merge(incoming);
  mine.rev = Math.max(0, mine.rev);
  save();

  return {
    mine: mine.picks,
    theirs: theirs.picks,
    custom,
    get shared() {
      return theirs.rev >= 0;
    },
    updateListedSlots(validSlotIds) {
      known = new Set(validSlotIds);
      for (const slot of custom) known.add(slot.id);
      merge(readPlan(id));
      for (const { picks } of votes) {
        for (const pick of picks) {
          if (!known.has(pick)) picks.delete(pick);
        }
      }
      // A background refresh must not activate this plan over another tab's plan.
      storageWrite(storagePrefix + id, serialize());
    },
    toggle(slotId, checked) {
      merge(readPlan(id));
      if (!known.has(slotId)) return;
      const selected = checked ?? !mine.picks.has(slotId);
      if (mine.picks.has(slotId) === selected) return;
      if (selected) mine.picks.add(slotId);
      else mine.picks.delete(slotId);
      mine.rev++;
      save();
    },
    addCustom(day, time, title) {
      if (!validCustom(day, time, title)) return null;
      merge(readPlan(id));
      const slotId = 'c-' + randomId();
      custom.push({id: slotId, day, time, title: title.trim()});
      known.add(slotId);
      mine.picks.add(slotId);
      mine.rev++;
      save();
      return slotId;
    },
    shareUrl() {
      merge(readPlan(id));
      const bytes = new TextEncoder().encode(serialize());
      const binary = Array.from(bytes, byte => String.fromCharCode(byte)).join('');
      const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const url = new URL(location.href);
      url.searchParams.set('v', '5');
      url.hash = 'm=' + encoded;
      return url.href;
    }
  };
}
