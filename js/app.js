/* CalorAI — UI layer. Reads and writes everything through Store. */
(() => {
  const MEALS = [
    { id: 'breakfast', label: 'Breakfast' },
    { id: 'lunch', label: 'Lunch' },
    { id: 'dinner', label: 'Dinner' },
    { id: 'snack', label: 'Snacks' }
  ];
  const RING_CIRCUMFERENCE = 2 * Math.PI * 52;
  const OFF_TIMEOUT_MS = 8000;

  const ICONS = {
    remove: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    globe: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18"/></svg>',
    auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">' +
      '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none"/></svg>',
    light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
      'stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/>' +
      '<path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/></svg>',
    dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
      'stroke-linejoin="round"><path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2z"/></svg>'
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    dateInput: $('date-input'),
    dateLabel: $('date-label'),
    prevDay: $('prev-day'),
    nextDay: $('next-day'),
    todayBtn: $('today-btn'),
    ring: $('ring-value'),
    consumed: $('consumed'),
    statGoal: $('stat-goal'),
    statRemaining: $('stat-remaining'),
    statRemainingLabel: $('stat-remaining-label'),
    statCount: $('stat-count'),
    summaryNote: $('summary-note'),
    addForm: $('add-form'),
    foodName: $('food-name'),
    suggestions: $('food-suggestions'),
    portionField: $('portion-field'),
    foodPortion: $('food-portion'),
    qtyField: $('qty-field'),
    foodQty: $('food-qty'),
    foodCalories: $('food-calories'),
    resetCalories: $('reset-calories'),
    matchNote: $('match-note'),
    foodMeal: $('food-meal'),
    quickAdd: $('quick-add'),
    quickAddList: $('quick-add-list'),
    mealList: $('meal-list'),
    emptyState: $('empty-state'),
    weekChart: $('week-chart'),
    weekAverage: $('week-average'),
    settings: $('settings-dialog'),
    openSettings: $('open-settings'),
    goalInput: $('goal-input'),
    saveGoal: $('save-goal'),
    exportBtn: $('export-btn'),
    importBtn: $('import-btn'),
    importFile: $('import-file'),
    clearBtn: $('clear-btn'),
    storageInfo: $('storage-info'),
    themeToggle: $('theme-toggle'),
    toast: $('toast')
  };

  let selectedDate = toISODate(new Date());
  let toastTimer = null;

  // Lookup state. `chosen` is the food behind the current calorie figure;
  // `calorieMode` says whether that figure is still ours to recompute.
  let chosen = null;              // { name, kcal, portions, brand, source }
  let calorieMode = 'manual';     // 'manual' | 'auto' | 'custom'
  let options = [];               // rows currently in the dropdown
  let activeIndex = -1;
  let offRequest = null;          // in-flight Open Food Facts lookup
  let blurTimer = null;           // pending close after focus leaves the combobox

  /* ---------- Dates ---------- */

  function toISODate(date) {
    // Local calendar day, not UTC — a 10pm snack belongs to today.
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 10);
  }

  function fromISODate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function shiftDate(iso, days) {
    const date = fromISODate(iso);
    date.setDate(date.getDate() + days);
    return toISODate(date);
  }

  function friendlyDate(iso) {
    const today = toISODate(new Date());
    if (iso === today) return 'Today';
    if (iso === shiftDate(today, -1)) return 'Yesterday';
    if (iso === shiftDate(today, 1)) return 'Tomorrow';
    return fromISODate(iso).toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric'
    });
  }

  /* ---------- Rendering ---------- */

  function render() {
    renderDate();
    renderSummary();
    renderEntries();
    renderQuickAdd();
    renderWeek();
  }

  function renderDate() {
    const today = toISODate(new Date());
    el.dateInput.value = selectedDate;
    el.dateInput.max = today;
    el.dateLabel.textContent = friendlyDate(selectedDate);
    // Logging a future day is almost always a mistake, and "Today" is dead weight
    // when you're already there.
    el.nextDay.disabled = selectedDate >= today;
    el.todayBtn.disabled = selectedDate === today;
  }

  function renderSummary() {
    const goal = Store.getGoal();
    const total = Store.totalFor(selectedDate);
    const count = Store.entriesFor(selectedDate).length;
    const remaining = goal - total;
    const ratio = goal > 0 ? Math.min(total / goal, 1) : 0;

    el.consumed.textContent = total.toLocaleString();
    el.statGoal.textContent = goal.toLocaleString();
    el.statCount.textContent = count;

    el.ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - ratio));
    el.ring.classList.toggle('over', total > goal);

    if (remaining >= 0) {
      el.statRemainingLabel.textContent = 'Remaining';
      el.statRemaining.textContent = remaining.toLocaleString();
      el.statRemaining.classList.remove('over');
    } else {
      el.statRemainingLabel.textContent = 'Over';
      el.statRemaining.textContent = Math.abs(remaining).toLocaleString();
      el.statRemaining.classList.add('over');
    }

    if (count === 0) {
      el.summaryNote.textContent = '';
    } else if (remaining >= 0) {
      el.summaryNote.textContent =
        `${Math.round(ratio * 100)}% of your goal — ${remaining.toLocaleString()} kcal left.`;
    } else {
      el.summaryNote.textContent =
        `${Math.abs(remaining).toLocaleString()} kcal over your goal.`;
    }
  }

  function renderEntries() {
    const entries = Store.entriesFor(selectedDate);
    el.mealList.textContent = '';
    el.emptyState.hidden = entries.length > 0;

    MEALS.forEach((meal) => {
      const items = entries.filter((entry) => entry.meal === meal.id);
      if (items.length === 0) return;

      const total = items.reduce((sum, entry) => sum + entry.calories, 0);
      const group = document.createElement('section');
      group.className = 'meal-group';

      const head = document.createElement('div');
      head.className = 'meal-head';
      const name = document.createElement('span');
      name.className = 'meal-name';
      name.textContent = meal.label;
      const sum = document.createElement('span');
      sum.className = 'meal-total';
      sum.textContent = `${total.toLocaleString()} kcal`;
      head.append(name, sum);

      const list = document.createElement('ul');
      list.className = 'entry-list';
      items.forEach((entry) => list.append(entryRow(entry)));

      group.append(head, list);
      el.mealList.append(group);
    });
  }

  function entryRow(entry) {
    const row = document.createElement('li');
    row.className = 'entry';

    const name = document.createElement('span');
    name.className = 'entry-name';
    name.textContent = entry.name;
    if (entry.serving) {
      const serving = document.createElement('span');
      serving.className = 'entry-serving';
      serving.textContent = entry.serving;
      name.append(serving);
    }

    const cals = document.createElement('span');
    cals.className = 'entry-cals';
    cals.textContent = `${entry.calories.toLocaleString()} kcal`;

    const del = document.createElement('button');
    del.className = 'entry-del';
    del.type = 'button';
    del.innerHTML = ICONS.remove;
    del.title = `Remove ${entry.name}`;
    del.setAttribute('aria-label', `Remove ${entry.name}`);
    del.addEventListener('click', () => deleteEntry(entry.id));

    row.append(name, cals, del);
    return row;
  }

  function renderQuickAdd() {
    const foods = Store.recentFoods(6);
    el.quickAdd.hidden = foods.length === 0;
    el.quickAddList.textContent = '';

    foods.forEach((food) => {
      const chip = document.createElement('button');
      chip.className = 'chip';
      chip.type = 'button';
      const label = document.createElement('strong');
      label.textContent = food.name;
      chip.append(label, document.createTextNode(` · ${food.calories}`));
      chip.title = `Add ${food.name} (${food.calories} kcal)`;
      chip.addEventListener('click', () => {
        addEntry({
          date: selectedDate,
          name: food.name,
          calories: food.calories,
          meal: el.foodMeal.value || food.meal,
          serving: food.serving,
          source: food.source
        });
      });
      el.quickAddList.append(chip);
    });
  }

  function renderWeek() {
    const goal = Store.getGoal();
    const days = [];
    for (let i = 6; i >= 0; i -= 1) {
      const iso = shiftDate(selectedDate, -i);
      days.push({ iso, total: Store.totalFor(iso) });
    }

    const peak = Math.max(goal, ...days.map((day) => day.total));
    el.weekChart.textContent = '';

    days.forEach((day) => {
      const col = document.createElement('button');
      col.className = 'week-col';
      col.type = 'button';
      if (day.iso === selectedDate) col.classList.add('today');
      if (day.total > goal) col.classList.add('over');
      col.title = `${friendlyDate(day.iso)}: ${day.total.toLocaleString()} kcal`;
      col.addEventListener('click', () => setDate(day.iso));

      const cals = document.createElement('span');
      cals.className = 'week-cal';
      cals.textContent = day.total > 0 ? day.total.toLocaleString() : '–';

      const bar = document.createElement('span');
      bar.className = 'week-bar';
      bar.style.height = `${peak > 0 ? Math.max((day.total / peak) * 100, 1.5) : 1.5}%`;

      const label = document.createElement('span');
      label.className = 'week-day';
      label.textContent = fromISODate(day.iso).toLocaleDateString(undefined, { weekday: 'short' });

      col.append(cals, bar, label);
      el.weekChart.append(col);
    });

    const logged = days.filter((day) => day.total > 0);
    el.weekAverage.textContent = logged.length
      ? `Average over ${logged.length} logged day${logged.length === 1 ? '' : 's'}: ` +
        `${Math.round(logged.reduce((sum, day) => sum + day.total, 0) / logged.length).toLocaleString()} kcal`
      : 'No days logged in this window yet.';
  }

  /* ---------- Food lookup ---------- */

  function openSuggestions() {
    const query = el.foodName.value.trim();
    if (query.length < 2) return closeSuggestions();

    const matches = searchFoods(query).map((food) => ({
      kind: 'food',
      food: { name: food.name, kcal: food.kcal, portions: food.portions, source: 'db' }
    }));
    drawSuggestions(matches, query);
  }

  /**
   * Paints the dropdown. `extra` lets an in-flight or failed Open Food Facts
   * lookup say so in the footer without losing the offline matches above it.
   */
  function drawSuggestions(rows, query, extra = {}) {
    // A close scheduled by an earlier blur must not wipe the list we're opening.
    clearTimeout(blurTimer);
    options = rows;
    activeIndex = -1;
    el.suggestions.textContent = '';

    if (rows.length === 0 && !extra.loading) {
      const empty = document.createElement('li');
      empty.className = 'suggestion-empty';
      empty.textContent = extra.error
        ? extra.error
        : 'No match in the offline database — type the calories in yourself.';
      el.suggestions.append(empty);
    }

    rows.forEach((row, index) => {
      const item = document.createElement('li');
      item.className = 'suggestion';
      item.id = `suggestion-${index}`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', 'false');

      const name = document.createElement('span');
      name.className = 'suggestion-name';
      name.textContent = row.food.name;
      if (row.food.brand) {
        const brand = document.createElement('span');
        brand.className = 'suggestion-brand';
        brand.textContent = row.food.brand;
        name.append(brand);
      }

      const kcal = document.createElement('span');
      kcal.className = 'suggestion-kcal';
      const [, grams] = row.food.portions[0];
      kcal.textContent = `${caloriesFor(row.food.kcal, grams)} kcal`;

      item.append(name, kcal);
      // mousedown, not click: blur would close the list before click fires.
      item.addEventListener('mousedown', (event) => {
        event.preventDefault();
        chooseFood(row.food);
      });
      el.suggestions.append(item);
    });

    if (query.length >= 2) el.suggestions.append(onlineRow(query, extra));

    el.suggestions.hidden = false;
    el.foodName.setAttribute('aria-expanded', 'true');
  }

  function onlineRow(query, extra) {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'suggestion-action';
    action.innerHTML = ICONS.globe;
    const text = document.createElement('span');

    if (extra.loading) {
      text.textContent = 'Searching Open Food Facts…';
      action.disabled = true;
    } else if (extra.searched) {
      text.textContent = 'Search Open Food Facts again';
    } else {
      text.textContent = `Search Open Food Facts for “${query}”`;
    }

    action.append(text);
    action.addEventListener('mousedown', (event) => {
      event.preventDefault();
      lookupOnline(query);
    });
    return action;
  }

  function closeSuggestions() {
    clearTimeout(blurTimer);
    el.suggestions.hidden = true;
    el.suggestions.textContent = '';
    el.foodName.setAttribute('aria-expanded', 'false');
    el.foodName.removeAttribute('aria-activedescendant');
    options = [];
    activeIndex = -1;
  }

  function highlight(index) {
    const items = [...el.suggestions.querySelectorAll('.suggestion')];
    if (items.length === 0) return;

    activeIndex = (index + items.length) % items.length;
    items.forEach((item, i) => {
      const on = i === activeIndex;
      item.classList.toggle('active', on);
      item.setAttribute('aria-selected', String(on));
      if (on) {
        el.foodName.setAttribute('aria-activedescendant', item.id);
        item.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function chooseFood(food) {
    chosen = food;
    calorieMode = 'auto';

    el.foodName.value = food.name;
    el.foodPortion.textContent = '';
    food.portions.forEach(([label, grams], index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = label;
      el.foodPortion.append(option);
    });
    el.foodPortion.value = '0';
    el.foodQty.value = '1';
    el.portionField.hidden = false;
    el.qtyField.hidden = false;

    recomputeCalories();
    closeSuggestions();
    el.foodName.focus();
  }

  function clearSelection() {
    chosen = null;
    calorieMode = 'manual';
    el.portionField.hidden = true;
    el.qtyField.hidden = true;
    el.resetCalories.hidden = true;
    updateMatchNote();
  }

  function currentPortion() {
    if (!chosen) return null;
    const index = Number(el.foodPortion.value) || 0;
    return chosen.portions[index] || chosen.portions[0];
  }

  function currentQty() {
    const qty = Number(el.foodQty.value);
    return Number.isFinite(qty) && qty > 0 ? qty : 1;
  }

  function computedCalories() {
    const portion = currentPortion();
    if (!portion) return null;
    return caloriesFor(chosen.kcal, portion[1] * currentQty());
  }

  function recomputeCalories() {
    if (calorieMode !== 'auto') return updateMatchNote();
    const value = computedCalories();
    if (value !== null) el.foodCalories.value = String(value);
    el.resetCalories.hidden = true;
    updateMatchNote();
  }

  /** "2 × 1 slice (58 g)" — what actually gets stored alongside the entry. */
  function servingLabel() {
    const portion = currentPortion();
    if (!portion) return null;
    const qty = currentQty();
    const label = `${qty === 1 ? '' : `${qty} × `}${portion[0]}`;
    // Only spell out the weight when the label doesn't already carry a unit,
    // so "100 g" stays "100 g" rather than becoming "100 g (100 g)".
    if (/\d\s*(g|ml|oz)\b/i.test(label)) return label;
    return `${label} (${Math.round(portion[1] * qty)} g)`;
  }

  function updateMatchNote() {
    el.matchNote.classList.remove('custom');

    if (!chosen) {
      const typed = el.foodName.value.trim();
      el.matchNote.textContent = typed.length >= 2
        ? 'No food selected — the calories you enter are used as-is.'
        : '';
      return;
    }

    const per100 = `${chosen.kcal} kcal per 100 g`;
    const origin = chosen.source === 'openfoodfacts' ? 'Open Food Facts' : 'offline database';

    if (calorieMode === 'custom') {
      el.matchNote.classList.add('custom');
      el.matchNote.innerHTML =
        `<strong>Custom calories.</strong> ${servingLabel()} of ${chosen.name} ` +
        `would be ${computedCalories()} kcal (${per100}).`;
    } else {
      el.matchNote.innerHTML =
        `<strong>${servingLabel()}</strong> of ${chosen.name} · ${per100} · ${origin}`;
    }
  }

  /* ---------- Open Food Facts ---------- */

  /**
   * Branded and packaged products the offline list can't cover. This is the one
   * place the app talks to the network, and only when the user asks it to.
   */
  async function lookupOnline(query) {
    if (offRequest) offRequest.abort();
    const controller = new AbortController();
    offRequest = controller;
    const timer = setTimeout(() => controller.abort(), OFF_TIMEOUT_MS);

    const offline = searchFoods(query).map((food) => ({
      kind: 'food',
      food: { name: food.name, kcal: food.kcal, portions: food.portions, source: 'db' }
    }));
    drawSuggestions(offline, query, { loading: true });

    try {
      const products = await fetchOpenFoodFacts(query, controller.signal);
      const rows = products.map((food) => ({ kind: 'food', food }));
      drawSuggestions(offline.concat(rows), query, { searched: true });
      if (rows.length === 0) showToast(`Open Food Facts had nothing for “${query}”.`);
    } catch (err) {
      if (err.name === 'AbortError') return;
      drawSuggestions(offline, query, {
        searched: true,
        error: 'Could not reach Open Food Facts. Check your connection, or enter the calories yourself.'
      });
    } finally {
      clearTimeout(timer);
      if (offRequest === controller) offRequest = null;
    }
  }

  async function fetchOpenFoodFacts(query, signal) {
    const fields = 'product_name,brands,nutriments,serving_size,serving_quantity';
    const term = encodeURIComponent(query);
    // v2 is the documented search endpoint; the older cgi one is still the
    // fallback that works on some mirrors.
    const endpoints = [
      `https://world.openfoodfacts.org/api/v2/search?search_terms=${term}&fields=${fields}&page_size=12`,
      `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${term}` +
        `&search_simple=1&action=process&json=1&page_size=12&fields=${fields}`
    ];

    let lastError = new Error('No endpoint responded');
    for (const url of endpoints) {
      try {
        const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        const products = Array.isArray(data.products) ? data.products : [];
        const mapped = products.map(toFood).filter(Boolean);
        if (mapped.length > 0) return mapped;
        lastError = null;
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        lastError = err;
      }
    }
    if (lastError) throw lastError;
    return [];
  }

  /** Open Food Facts product -> the same shape the offline database uses. */
  function toFood(product) {
    const name = String(product.product_name || '').trim();
    if (!name) return null;

    const nutriments = product.nutriments || {};
    let kcal = Number(nutriments['energy-kcal_100g']);
    if (!Number.isFinite(kcal) || kcal <= 0) {
      // Some products only carry kilojoules.
      const kj = Number(nutriments.energy_100g);
      if (Number.isFinite(kj) && kj > 0) kcal = kj / 4.184;
    }
    if (!Number.isFinite(kcal) || kcal <= 0 || kcal > 1000) return null;

    const portions = [];
    const servingGrams = Number(product.serving_quantity);
    if (Number.isFinite(servingGrams) && servingGrams > 0 && servingGrams <= 2000) {
      const label = String(product.serving_size || 'serving').trim().slice(0, 30);
      portions.push([label, servingGrams]);
    }
    portions.push(['100 g', 100]);

    return {
      name: name.slice(0, 80),
      kcal: Math.round(kcal),
      portions,
      brand: String(product.brands || '').split(',')[0].trim().slice(0, 40) || 'Open Food Facts',
      source: 'openfoodfacts'
    };
  }

  /* ---------- Actions ---------- */

  function setDate(iso) {
    const today = toISODate(new Date());
    selectedDate = iso > today ? today : iso;
    render();
  }

  function addEntry(data) {
    const entry = Store.addEntry(data);
    if (!entry) {
      showToast('That entry looked invalid.');
      return;
    }
    render();
    showToast(`Added ${entry.name}`);
  }

  function deleteEntry(id) {
    const removed = Store.removeEntry(id);
    if (!removed) return;
    render();
    showToast(`Removed ${removed.name}`, {
      label: 'Undo',
      action: () => {
        Store.restoreEntry(removed);
        render();
      }
    });
  }

  function showToast(message, undo) {
    clearTimeout(toastTimer);
    el.toast.textContent = message;
    if (undo) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = undo.label;
      btn.addEventListener('click', () => {
        undo.action();
        hideToast();
      });
      el.toast.append(btn);
    }
    el.toast.hidden = false;
    toastTimer = setTimeout(hideToast, undo ? 6000 : 2600);
  }

  function hideToast() {
    el.toast.hidden = true;
    el.toast.textContent = '';
  }

  /* ---------- Theme ---------- */

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    el.themeToggle.title = `Theme: ${theme} (click to change)`;
    el.themeToggle.innerHTML = ICONS[theme] || ICONS.auto;
  }

  function cycleTheme() {
    const order = ['auto', 'light', 'dark'];
    const next = order[(order.indexOf(Store.getTheme()) + 1) % order.length];
    Store.setTheme(next);
    applyTheme(next);
  }

  /* ---------- Settings ---------- */

  function openSettings() {
    el.goalInput.value = Store.getGoal();
    el.storageInfo.textContent = Store.isAvailable()
      ? `${Store.entryCount()} entries stored in this browser.`
      : 'Local storage is blocked — data will be lost when you close this tab.';
    el.settings.showModal();
  }

  function exportData() {
    const blob = new Blob([Store.exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `calorai-${toISODate(new Date())}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Exported');
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const count = Store.importJSON(String(reader.result));
        applyTheme(Store.getTheme());
        render();
        showToast(`Imported ${count} entr${count === 1 ? 'y' : 'ies'}`);
        el.settings.close();
      } catch (err) {
        showToast("That file isn't valid CalorAI JSON.");
      }
    };
    reader.onerror = () => showToast('Could not read that file.');
    reader.readAsText(file);
  }

  function clearData() {
    const ok = confirm('Erase every logged entry and reset your goal? This cannot be undone.');
    if (!ok) return;
    Store.clearAll();
    applyTheme(Store.getTheme());
    selectedDate = toISODate(new Date());
    render();
    el.settings.close();
    showToast('All data erased');
  }

  /* ---------- Wiring ---------- */

  el.prevDay.addEventListener('click', () => setDate(shiftDate(selectedDate, -1)));
  el.nextDay.addEventListener('click', () => setDate(shiftDate(selectedDate, 1)));
  el.todayBtn.addEventListener('click', () => setDate(toISODate(new Date())));
  el.dateInput.addEventListener('change', () => {
    if (el.dateInput.value) setDate(el.dateInput.value);
  });

  el.foodName.addEventListener('input', () => {
    // Editing the name away from the match means we're no longer describing it.
    if (chosen && el.foodName.value.trim() !== chosen.name) clearSelection();
    openSuggestions();
    if (!chosen) updateMatchNote();
  });

  el.foodName.addEventListener('focus', () => {
    if (!chosen) openSuggestions();
  });

  el.foodName.addEventListener('blur', () => {
    // Let a mousedown on a row land first.
    clearTimeout(blurTimer);
    blurTimer = setTimeout(closeSuggestions, 120);
  });

  el.foodName.addEventListener('keydown', (event) => {
    const open = !el.suggestions.hidden;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (open) highlight(activeIndex + 1);
      else openSuggestions();
    } else if (event.key === 'ArrowUp' && open) {
      event.preventDefault();
      highlight(activeIndex - 1);
    } else if (event.key === 'Enter' && open && activeIndex >= 0) {
      event.preventDefault();
      chooseFood(options[activeIndex].food);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      closeSuggestions();
    }
  });

  el.foodPortion.addEventListener('change', () => {
    // Picking a different amount is a request to recalculate.
    calorieMode = 'auto';
    recomputeCalories();
  });
  el.foodQty.addEventListener('input', () => {
    calorieMode = 'auto';
    recomputeCalories();
  });

  el.foodCalories.addEventListener('input', () => {
    if (!chosen) return;
    if (String(computedCalories()) === el.foodCalories.value) return;
    calorieMode = 'custom';
    el.resetCalories.hidden = false;
    updateMatchNote();
  });

  el.resetCalories.addEventListener('click', () => {
    calorieMode = 'auto';
    recomputeCalories();
    el.foodCalories.focus();
  });

  el.addForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = el.foodName.value.trim();
    const calories = Number(el.foodCalories.value);
    if (!name || !Number.isFinite(calories) || calories < 0) return;

    addEntry({
      date: selectedDate,
      name,
      calories,
      meal: el.foodMeal.value,
      serving: chosen ? servingLabel() : null,
      source: chosen ? chosen.source : 'manual'
    });

    el.addForm.reset();
    clearSelection();
    closeSuggestions();
    el.foodMeal.value = suggestMeal();
    el.foodName.focus();
  });

  /** Default the meal picker to whatever fits the current hour. */
  function suggestMeal() {
    const hour = new Date().getHours();
    if (hour < 11) return 'breakfast';
    if (hour < 15) return 'lunch';
    if (hour < 21) return 'dinner';
    return 'snack';
  }

  el.openSettings.addEventListener('click', openSettings);
  el.saveGoal.addEventListener('click', () => {
    const goal = Store.setGoal(Number(el.goalInput.value));
    el.goalInput.value = goal;
    render();
    showToast(`Goal set to ${goal.toLocaleString()} kcal`);
  });
  el.exportBtn.addEventListener('click', exportData);
  el.importBtn.addEventListener('click', () => el.importFile.click());
  el.importFile.addEventListener('change', () => {
    const [file] = el.importFile.files;
    if (file) importData(file);
    el.importFile.value = '';
  });
  el.clearBtn.addEventListener('click', clearData);
  el.themeToggle.addEventListener('click', cycleTheme);

  document.addEventListener('keydown', (event) => {
    if (event.target.matches('input, select, textarea')) return;
    if (event.key === 'ArrowLeft') setDate(shiftDate(selectedDate, -1));
    if (event.key === 'ArrowRight') setDate(shiftDate(selectedDate, 1));
    if (event.key === 't') setDate(toISODate(new Date()));
  });

  Store.setErrorHandler(showToast);

  applyTheme(Store.getTheme());
  el.foodMeal.value = suggestMeal();
  render();

  if (!Store.isAvailable()) {
    showToast("This browser blocks local storage — entries won't be saved.");
  }
})();
