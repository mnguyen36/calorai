/**
 * Persistence layer for CalorAI.
 *
 * Everything lives in a single localStorage key so export/import is a
 * straight JSON round-trip. If localStorage is unavailable (private mode,
 * blocked cookies) the app keeps working against an in-memory copy and
 * tells the user their data won't survive a reload.
 */
const Store = (() => {
  const KEY = 'calorai.v1';
  const SCHEMA_VERSION = 1;
  const DEFAULT_GOAL = 2000;

  let available = true;
  try {
    const probe = '__calorai_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
  } catch (err) {
    available = false;
  }

  const emptyState = () => ({
    version: SCHEMA_VERSION,
    goal: DEFAULT_GOAL,
    theme: 'auto',
    entries: []
  });

  /** Drop anything that doesn't look like an entry we wrote. */
  function sanitize(raw) {
    const state = emptyState();
    if (!raw || typeof raw !== 'object') return state;

    if (Number.isFinite(raw.goal)) {
      state.goal = clampGoal(raw.goal);
    }
    if (raw.theme === 'light' || raw.theme === 'dark' || raw.theme === 'auto') {
      state.theme = raw.theme;
    }
    if (Array.isArray(raw.entries)) {
      state.entries = raw.entries
        .map(sanitizeEntry)
        .filter(Boolean);
    }
    return state;
  }

  function sanitizeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const date = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
      ? raw.date
      : null;
    const calories = Math.round(Number(raw.calories));
    if (!date || !Number.isFinite(calories) || calories < 0) return null;

    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
      date,
      name: String(raw.name || 'Untitled').slice(0, 80),
      calories: Math.min(calories, 20000),
      meal: ['breakfast', 'lunch', 'dinner', 'snack'].includes(raw.meal) ? raw.meal : 'snack',
      // Optional: how the amount was described ("1 medium (182 g)") and where the
      // number came from. Entries logged before lookup existed simply lack these.
      serving: raw.serving ? String(raw.serving).slice(0, 60) : null,
      source: ['db', 'openfoodfacts', 'manual'].includes(raw.source) ? raw.source : 'manual',
      createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now()
    };
  }

  function clampGoal(value) {
    return Math.min(20000, Math.max(500, Math.round(value)));
  }

  function newId() {
    if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  let state = emptyState();
  if (available) {
    try {
      const stored = localStorage.getItem(KEY);
      if (stored) state = sanitize(JSON.parse(stored));
    } catch (err) {
      console.warn('CalorAI: stored data was unreadable, starting fresh.', err);
    }
  }

  let onError = () => {};

  function persist() {
    if (!available) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      onError(err.name === 'QuotaExceededError'
        ? 'Storage is full — export and clear some data.'
        : 'Could not save to this browser.');
    }
  }

  return {
    isAvailable: () => available,
    setErrorHandler(fn) { onError = fn; },

    getGoal: () => state.goal,
    setGoal(value) {
      state.goal = clampGoal(value);
      persist();
      return state.goal;
    },

    getTheme: () => state.theme,
    setTheme(theme) {
      state.theme = theme;
      persist();
    },

    /** Entries for one YYYY-MM-DD, oldest first. */
    entriesFor(date) {
      return state.entries
        .filter((entry) => entry.date === date)
        .sort((a, b) => a.createdAt - b.createdAt);
    },

    totalFor(date) {
      return state.entries.reduce(
        (sum, entry) => (entry.date === date ? sum + entry.calories : sum),
        0
      );
    },

    addEntry({ date, name, calories, meal, serving, source }) {
      const entry = sanitizeEntry({
        id: newId(),
        date,
        name,
        calories,
        meal,
        serving,
        source,
        createdAt: Date.now()
      });
      if (!entry) return null;
      state.entries.push(entry);
      persist();
      return entry;
    },

    removeEntry(id) {
      const index = state.entries.findIndex((entry) => entry.id === id);
      if (index === -1) return null;
      const [removed] = state.entries.splice(index, 1);
      persist();
      return removed;
    },

    restoreEntry(entry) {
      const clean = sanitizeEntry(entry);
      if (!clean) return;
      state.entries.push(clean);
      persist();
    },

    /** Most frequently logged foods, newest wins on calorie ties. */
    recentFoods(limit = 6) {
      const seen = new Map();
      [...state.entries]
        .sort((a, b) => b.createdAt - a.createdAt)
        .forEach((entry) => {
          const key = entry.name.toLowerCase() + '|' + entry.calories;
          const hit = seen.get(key);
          if (hit) hit.count += 1;
          else seen.set(key, {
            name: entry.name,
            calories: entry.calories,
            meal: entry.meal,
            serving: entry.serving,
            source: entry.source,
            count: 1
          });
        });
      return [...seen.values()]
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);
    },

    entryCount: () => state.entries.length,

    exportJSON() {
      return JSON.stringify(state, null, 2);
    },

    /** Replaces everything. Returns the number of entries imported. */
    importJSON(text) {
      const parsed = JSON.parse(text);
      state = sanitize(parsed);
      persist();
      return state.entries.length;
    },

    clearAll() {
      state = emptyState();
      if (available) {
        try { localStorage.removeItem(KEY); } catch (err) { /* nothing to do */ }
      }
    }
  };
})();
