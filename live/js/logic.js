(function() {
  // Constants
  const STARTERS = {
    main: ["Chicken", "Mince", "Sausages", "Gammon"],
    side: ["Dauphinoise potatoes", "Cauliflower cheese", "Roast potatoes", "Jacket potatoes", "Sweetcorn cobs"],
    veg: ["Carrots", "Onions", "Broccoli", "Peppers", "Mushrooms", "Leeks", "Cabbage", "Potatoes"],
    misc: ["Milk", "Eggs", "Margarine", "Butter"]
  };
  const KINDS = ["main", "side", "veg", "misc", "cupboard"];
  // What the app calls each kind. misc is the old Misc, now "Other" (the value stays "misc")
  const KIND_LABELS = { main: "Main", side: "Side", veg: "Veg", misc: "Other", cupboard: "Cupboard" };
  function kindLabel(kind) {
    return Object.prototype.hasOwnProperty.call(KIND_LABELS, kind) ? KIND_LABELS[kind] : "";
  }
  // The fridge menu's small line: "Tue 13 Oct · Cupboard · £1.20" (Price n/a when there is none)
  function sheetLine(pack, today) {
    const when = pack.date ? formatDate(pack.date) : ageLabel(pack.added, today);
    const price = typeof pack.price === "number" ? `£${pack.price.toFixed(2)}` : "Price n/a";
    return [when, kindLabel(pack.kind), price].filter(Boolean).join(" · ");
  }

  // Everyday UK fresh foods, offered even when never bought (after STARTERS in foodCandidates)
  const COMMON_FOODS = {
    "Beef": "main", "Steak": "main", "Turkey": "main", "Pork chops": "main", "Pork belly": "main",
    "Lamb": "main", "Duck": "main", "Salmon": "main", "Cod": "main", "Haddock": "main",
    "Fish fingers": "main", "Prawns": "main", "Tuna": "main", "Chorizo": "main", "Ham": "main",
    "Bacon": "main", "Meatballs": "main", "Tofu": "main",
    "Pastry": "side", "Yorkshire puddings": "side", "Stuffing": "side", "Chips": "side", "Mash": "side",
    "Rice": "side", "Pasta": "side", "Naan bread": "side", "Garlic bread": "side", "Coleslaw": "side",
    "Couscous": "side", "Noodles": "side", "Pitta bread": "side", "Burger buns": "side",
    "Sweet potatoes": "side", "Potato wedges": "side", "Hash browns": "side", "Crusty bread": "side",
    "Mushrooms": "veg", "Spinach": "veg", "Courgette": "veg", "Sweetcorn": "veg", "Peas": "veg",
    "Green beans": "veg", "Garlic": "veg", "Tomatoes": "veg", "Lettuce": "veg", "Cucumber": "veg",
    "Aubergine": "veg", "Celery": "veg", "Butternut squash": "veg", "Cauliflower": "veg", "Kale": "veg",
    "Red onions": "veg", "Spring onions": "veg", "Parsnips": "veg", "Beetroot": "veg", "Asparagus": "veg",
    "Lemons": "veg", "Bean sprouts": "veg",
    "Gravy granules": "misc", "Tortilla wraps": "misc", "Cheese": "misc", "Grated cheese": "misc",
    "Cream": "misc", "Double cream": "misc", "Yoghurt": "misc", "Sour cream": "misc",
    "Creme fraiche": "misc", "Mayonnaise": "misc", "Ketchup": "misc", "Halloumi": "misc",
    "Hummus": "misc", "Mozzarella": "misc", "Parmesan": "misc", "Feta": "misc", "Passata": "misc",
    "Baked beans": "misc", "Pesto": "misc", "Salsa": "misc", "Soy sauce": "misc"
  };

  // Date utilities
  // Ids are strings in V2 (cloud ids), numbers in V1: compare both the same way
  function byId(a, b) {
    const x = String(a.id), y = String(b.id);
    return x < y ? -1 : x > y ? 1 : 0;
  }

  function addDays(iso, n) {
    const d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().split("T")[0];
  }

  function daysLeft(iso, today) {
    const target = new Date(iso + "T00:00:00Z");
    const todayDate = new Date(today + "T00:00:00Z");
    const diff = target - todayDate;
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  }

  function formatDate(iso) {
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    const d = new Date(iso + "T00:00:00Z");
    const weekday = weekdays[d.getUTCDay()];
    const day = d.getUTCDate();
    const month = months[d.getUTCMonth()];

    return `${weekday} ${day} ${month}`;
  }

  // A day + month date given this year that is long gone (over 60 days ago) means next year:
  // in December, "5 Jan" is next January, not 11 months out of date
  function rollToNextYear(iso, today) {
    if (!today || !/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return iso;
    if (iso.slice(0, 4) !== today.slice(0, 4) || daysLeft(iso, today) >= -60) return iso;
    const next = (Number(iso.slice(0, 4)) + 1) + iso.slice(4);
    return next.endsWith("-02-29") ? next.slice(0, 8) + "28" : next;
  }

  // Food already saved with the wrong year (added in December with last January's date):
  // nobody adds food that was over 60 days out of date, so those move on a year.
  // Returns the changed copies; the list is not touched.
  function wrongYearFixes(packs) {
    return (packs || []).filter(p => p && p.date && p.added && p.date !== rollToNextYear(p.date, p.added))
      .map(p => ({ ...p, date: rollToNextYear(p.date, p.added) }));
  }

  function parseDDMM(str, today) {
    if (!str || str.length !== 4 && str.length !== 6) return null;
    if (!/^\d+$/.test(str)) return null;

    let day, month, year;

    if (str.length === 4) {
      day = parseInt(str.substring(0, 2), 10);
      month = parseInt(str.substring(2, 4), 10);
      year = new Date(today + "T00:00:00Z").getUTCFullYear();
    } else {
      day = parseInt(str.substring(0, 2), 10);
      month = parseInt(str.substring(2, 4), 10);
      year = 2000 + parseInt(str.substring(4, 6), 10);
    }

    // Validate date
    if (month < 1 || month > 12 || day < 1) return null;

    const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) {
      daysInMonth[1] = 29;
    }
    if (day > daysInMonth[month - 1]) return null;

    const result = new Date(Date.UTC(year, month - 1, day));
    const iso = result.toISOString().split("T")[0];
    return str.length === 4 ? rollToNextYear(iso, today) : iso;
  }

  function parseDays(str, today) {
    if (!str || !/^\d+$/.test(str)) return null;
    const n = parseInt(str, 10);
    if (n < 0) return null;
    return addDays(today, n);
  }

  // Countdown and colour
  function countdown(date, today) {
    const days = daysLeft(date, today);
    if (days > 5) return formatDate(date);
    if (days >= 2 && days <= 5) return `${days} days left`;
    if (days === 1) return "1 day left";
    if (days === 0) return "Today!";
    if (days === -1) return "1 day out";
    return `${-days} days out`;
  }

  function colour(date, today) {
    const days = daysLeft(date, today);
    if (days > 3) return "green";
    if (days >= 0) return "amber";
    return "red";
  }

  // Age
  function ageLabel(added, today) {
    const age = daysLeft(today, added);
    if (age === 0) return "Added today";
    if (age === 1) return "1 day old";
    return `${age} days old`;
  }

  // Fridge row line under the bar: "added today" / "added Mon 19 Oct · 5 days ago"
  function addedLine(added, today) {
    if (!added) return "";
    const age = daysLeft(today, added);
    if (age === 0) return "added today";
    if (age === 1) return `added ${formatDate(added)} · 1 day ago`;
    return `added ${formatDate(added)} · ${age} days ago`;
  }

  function isOld(added, today) {
    return daysLeft(today, added) >= 7;
  }

  // Pack creation
  function makePacks(spec, today) {
    const { name, kind, date, dateType, count, toFreezer, noDate, dateMissing, sub, price } = spec;

    // Validation
    if (!name || !name.trim()) throw new Error("Empty name");
    if (["main", "misc", "cupboard"].includes(kind) && !date && !noDate) throw new Error(`${kind} needs a date`);

    const trimmedName = name.trim();
    const capitalizedName = trimmedName.charAt(0).toUpperCase() + trimmedName.slice(1);

    const packs = [];
    for (let i = 0; i < count; i++) {
      const pack = {
        name: capitalizedName,
        kind,
        date: date || null,
        dateType: date ? (dateType || "use_by") : null,
        status: toFreezer ? "frozen" : "in_fridge",
        added: today,
        left: null,
        frozen: toFreezer ? today : null,
        sub: sub || null,
        price: (typeof price === "number" ? price : null)
      };
      if (dateMissing === true) pack.dateMissing = true;
      packs.push(pack);
    }
    return packs;
  }

  // Pack actions
  function markUsed(pack, today) {
    return { ...pack, status: "used", left: today };
  }

  function markThrown(pack, today) {
    return { ...pack, status: "thrown_away", left: today };
  }

  function freeze(pack, today) {
    return { ...pack, status: "frozen", frozen: today };
  }

  function defrost(pack, today) {
    const nextDay = addDays(today, 1);
    return { ...pack, status: "in_fridge", date: nextDay, dateType: "use_by", frozen: null };
  }

  // Delete (a mistake): not saved as used or wasted. Kept for Undo for 1 hour (Darren 2026-10-16).
  // del is the time it was deleted (ms); older data has a date string, which counts as gone.
  function markDeleted(pack, today, now = Date.now()) {
    return { ...pack, status: "deleted", del: now };
  }

  const DELETE_KEEP_MS = 3600000;

  // Deleted in the last hour: shown in the Fridge list with Undo, newest first
  function deletedList(packs, today, now = Date.now()) {
    return packs
      .filter(p => p.status === "deleted" && typeof p.del === "number" && now - p.del < DELETE_KEEP_MS)
      .sort((a, b) => b.del - a.del);
  }

  // Deleted over an hour ago (or under the old day rule): remove from the database for good
  function expiredDeletes(packs, today, now = Date.now()) {
    return packs.filter(p => p.status === "deleted" && !(typeof p.del === "number" && now - p.del < DELETE_KEEP_MS));
  }

  // Remembered "no date" per food: the latest pack (not deleted) of that name decides
  function rememberedNoDate(allPacks, name) {
    const key = String(name ?? "").trim().toLowerCase();
    if (!key) return false;
    let latest = null;
    for (const p of allPacks || []) {
      if (p.status === "deleted") continue;
      if (String(p.name ?? "").trim().toLowerCase() !== key) continue;
      if (!latest || p.added > latest.added || (p.added === latest.added && p.id > latest.id)) latest = p;
    }
    return !!latest && (latest.date === null || latest.date === undefined || latest.date === "");
  }

  // Remembered kind per food: the latest pack (not deleted) decides, else the starter lists
  function rememberedKind(allPacks, name) {
    const key = String(name ?? "").trim().toLowerCase();
    if (!key) return null;
    let latest = null;
    for (const p of allPacks || []) {
      if (p.status === "deleted") continue;
      if (String(p.name ?? "").trim().toLowerCase() !== key) continue;
      if (!latest || p.added > latest.added || (p.added === latest.added && p.id > latest.id)) latest = p;
    }
    if (latest) return latest.kind;
    const starter = KINDS.find(k => (STARTERS[k] || []).some(s => s.toLowerCase() === key));
    return starter || null;
  }

  // Every food the Add search can offer: non-deleted pack names (deduped case-insensitively,
  // first spelling kept, kind remembered) then the starter foods. Each has a lower-case key.
  function foodCandidates(allPacks) {
    const counts = {};
    const cands = []; // { name, key, kind, count }
    const seen = new Set();
    for (const p of (allPacks || []).filter(p => p.status !== "deleted")) {
      const name = String(p.name ?? "").trim();
      const key = name.toLowerCase();
      if (!key) continue;
      counts[key] = (counts[key] || 0) + 1;
      if (seen.has(key)) continue;
      seen.add(key);
      cands.push({ name, key, kind: rememberedKind(allPacks, name), count: 0 });
    }
    for (const kind of KINDS) {
      for (const name of STARTERS[kind] || []) {
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        cands.push({ name, key, kind, count: 0 });
      }
    }
    for (const name of Object.keys(COMMON_FOODS)) {
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      cands.push({ name, key, kind: COMMON_FOODS[name], count: 0 });
    }
    for (const c of cands) c.count = counts[c.key] || 0;
    return cands;
  }

  // Add-screen search: foods (from packs, then starters) whose name contains the text.
  // Names starting with the text come first, then most-added, then alphabetical. Max 10.
  function searchFoods(allPacks, query) {
    const q = String(query ?? "").trim().toLowerCase();
    if (!q) return [];
    return foodCandidates(allPacks)
      .filter(c => c.key.includes(q))
      .map(c => ({ ...c, starts: c.key.startsWith(q) }))
      .sort((a, b) => (b.starts - a.starts) || (b.count - a.count) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      .slice(0, 10)
      .map(c => ({ name: c.name, kind: c.kind }));
  }

  // Edit distance between two strings (insert, delete, replace each cost 1)
  function editDistance(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  // Chips while typing a fresh food: searchFoods first, then spelling-slip matches (closest first,
  // then name). Blank text = nothing; under 3 letters = no slip matches. Names in `exclude` (any case)
  // are left out. Max 10.
  function suggestFoods(allPacks, query, exclude = []) {
    const q = String(query ?? "").trim().toLowerCase();
    if (!q) return [];
    const out = searchFoods(allPacks, query);
    const have = new Set(out.map(o => o.name.toLowerCase()));
    if (q.length >= 3) {
      const limit = q.length >= 6 ? 2 : 1;
      const slips = [];
      for (const c of foodCandidates(allPacks)) {
        if (have.has(c.key)) continue;
        const n = q.length;
        let best = Infinity;
        for (const L of [n - 1, n, n + 1]) {
          if (L < 1) continue;
          best = Math.min(best, editDistance(q, c.key.slice(0, L)));
        }
        best = Math.min(best, editDistance(q, c.key));
        if (best <= limit) slips.push({ name: c.name, key: c.key, kind: c.kind, dist: best });
      }
      slips.sort((a, b) => (a.dist - b.dist) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      for (const s of slips) out.push({ name: s.name, kind: s.kind });
    }
    const skip = new Set(exclude.map(e => String(e ?? "").trim().toLowerCase()));
    return out.filter(o => !skip.has(o.name.toLowerCase())).slice(0, 10);
  }

  // How many packs of this food were ever added (not counting deleted ones)
  function boughtCount(allPacks, name) {
    const key = String(name ?? "").trim().toLowerCase();
    if (!key) return 0;
    return (allPacks || []).filter(p =>
      p.status !== "deleted" && String(p.name ?? "").trim().toLowerCase() === key).length;
  }

  // Fridge view utilities
  function cards(packs, kind) {
    // Filter: in_fridge with a date and that kind
    const filtered = packs.filter(p =>
      p.status === "in_fridge" && p.date && p.kind === kind
    );

    // Sort by date
    const sorted = filtered.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return byId(a, b); // stable sort by id
    });

    // Group by name
    const grouped = {};
    const nameOrder = [];
    for (const pack of sorted) {
      if (!grouped[pack.name]) {
        grouped[pack.name] = [];
        nameOrder.push(pack.name);
      }
      grouped[pack.name].push(pack);
    }

    // Split each name's list into chunks of 2 and create result
    const result = [];
    for (const name of nameOrder) {
      const packs = grouped[name];
      for (let i = 0; i < packs.length; i += 2) {
        const chunk = packs.slice(i, i + 2);
        result.push({ name, packs: chunk });
      }
    }

    // Sort by first pack's date
    result.sort((a, b) => {
      const dateA = a.packs[0].date;
      const dateB = b.packs[0].date;
      return dateA.localeCompare(dateB);
    });

    return result;
  }

  // Use soon: fridge packs with a date 2 days or less away (today and out-of-date included)
  function useSoon(packs, today) {
    return packs
      .filter(p => p.status === "in_fridge" && p.date && daysLeft(p.date, today) <= 2)
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  function fridgeView(packs, today) {
    const inFridge = packs.filter(p => p.status === "in_fridge");
    const byAdded = (a, b) => a.added.localeCompare(b.added);

    // Mains: dated cards, plus undated mains listed under them (oldest first)
    const mains = cards(packs, "main");
    const mainsNoDate = inFridge.filter(p => p.kind === "main" && !p.date).sort(byAdded);

    // Sides: dated cards, plus undated sides (oldest first)
    const sides = cards(packs, "side");
    const sidesNoDate = inFridge.filter(p => p.kind === "side" && !p.date).sort(byAdded);

    // Veg: all veg, dated or not, oldest first
    const veg = inFridge.filter(p => p.kind === "veg").sort(byAdded);

    // Misc: every misc pack; dated soonest first, then undated oldest first
    const miscDated = inFridge.filter(p => p.kind === "misc" && p.date).sort((a, b) => a.date.localeCompare(b.date));
    const miscUndated = inFridge.filter(p => p.kind === "misc" && !p.date).sort(byAdded);
    const misc = [...miscDated, ...miscUndated];

    // Cupboard (its own tab, not in the fridge): dated soonest first, then undated oldest first
    const cupboardDated = packs.filter(p => p.status === "in_fridge" && p.kind === "cupboard" && p.date)
      .sort((a, b) => a.date.localeCompare(b.date));
    const cupboardUndated = packs.filter(p => p.status === "in_fridge" && p.kind === "cupboard" && !p.date).sort(byAdded);
    const cupboard = [...cupboardDated, ...cupboardUndated];

    const countKind = kind => inFridge.filter(p => p.kind === kind).length;

    return {
      mains,
      mainsNoDate,
      sides,
      sidesNoDate,
      veg,
      misc,
      cupboard,
      mainCount: countKind("main"),
      sideCount: countKind("side"),
      vegCount: countKind("veg"),
      miscCount: countKind("misc"),
      cupboardCount: countKind("cupboard")
    };
  }

  // Freezer
  function freezeAge(frozenIso, today) {
    const age = daysLeft(today, frozenIso);
    if (age === 0) return "today";
    if (age === 1) return "1 day";
    if (age < 14) return `${age} days`;
    if (age < 60) return `${Math.floor(age / 7)} weeks`;
    return `${Math.floor(age / 30)} months`;
  }

  function freezerList(packs, today) {
    const frozen = packs.filter(p => p.status === "frozen");

    frozen.sort((a, b) => a.frozen.localeCompare(b.frozen));

    return frozen.map(pack => {
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const d = new Date(pack.frozen + "T00:00:00Z");
      const day = d.getUTCDate();
      const month = months[d.getUTCMonth()];
      const age = freezeAge(pack.frozen, today);

      const label = `in ${day} ${month} · ${age}`;
      const frozenAge = daysLeft(today, pack.frozen);
      const old = frozenAge >= 90;

      return { pack, label, old };
    });
  }

  // Used & wasted
  function usedSummary(packs, today) {
    // Get year and month of today
    const todayDate = new Date(today + "T00:00:00Z");
    const thisYear = todayDate.getUTCFullYear();
    const thisMonth = todayDate.getUTCMonth();

    // Count used and thrown_away with left in this month
    const thisMonthPacks = packs.filter(p => {
      if ((p.status !== "used" && p.status !== "thrown_away") || !p.left) return false;
      const leftDate = new Date(p.left + "T00:00:00Z");
      return leftDate.getUTCFullYear() === thisYear && leftDate.getUTCMonth() === thisMonth;
    });

    const used = thisMonthPacks.filter(p => p.status === "used").length;
    const wasted = thisMonthPacks.filter(p => p.status === "thrown_away").length;

    // All used + thrown_away sorted by left newest first
    const allUsedThrownAway = packs
      .filter(p => (p.status === "used" || p.status === "thrown_away") && p.left)
      .sort((a, b) => b.left.localeCompare(a.left));

    return {
      used,
      wasted,
      list: allUsedThrownAway
    };
  }

  // Usuals
  function usuals(allPacks, kind) {
    const starters = STARTERS[kind] || [];
    const packs = allPacks.filter(p => p.status !== "deleted");

    // Collect all names from packs of this kind (case-insensitive dedupe, keep first spelling)
    const nameMap = {};
    const nameOrder = [];

    for (const pack of packs) {
      if (pack.kind === kind) {
        const lowerName = pack.name.toLowerCase();
        if (!nameMap[lowerName]) {
          nameMap[lowerName] = pack.name;
          nameOrder.push(lowerName);
        }
      }
    }

    // Count packs per name
    const counts = {};
    for (const lowerName of nameOrder) {
      counts[lowerName] = packs.filter(p => p.kind === kind && p.name.toLowerCase() === lowerName).length;
    }

    // Sort: by count desc, then starters first (in starter order), then alphabetically
    const allNames = [...starters];
    for (const lowerName of nameOrder) {
      const name = nameMap[lowerName];
      if (!allNames.some(n => n.toLowerCase() === lowerName)) {
        allNames.push(name);
      }
    }

    // Sort by count (for non-starters), then by order
    allNames.sort((a, b) => {
      const aIsStarter = starters.some(s => s.toLowerCase() === a.toLowerCase());
      const bIsStarter = starters.some(s => s.toLowerCase() === b.toLowerCase());

      const aLower = a.toLowerCase();
      const bLower = b.toLowerCase();

      const aCount = counts[aLower] || 0;
      const bCount = counts[bLower] || 0;

      if (aCount !== bCount) return bCount - aCount; // desc

      if (aIsStarter && !bIsStarter) return -1;
      if (!aIsStarter && bIsStarter) return 1;

      if (aIsStarter && bIsStarter) {
        return starters.findIndex(s => s.toLowerCase() === aLower) - starters.findIndex(s => s.toLowerCase() === bLower);
      }

      return a.localeCompare(b);
    });

    return allNames;
  }

  // Quick fill (JSON pasted back from Claude)
  const CLAUDE_PROMPT = [
    "I'm sending you photos of my fridge and freezer. Please:",
    "- Make one entry per photo (one food item each).",
    "- \"name\": the short main name, e.g. \"Chicken\".",
    "- \"sub\": the full packet name as printed, e.g. \"Asda chicken breasts 500g\".",
    "- \"date\": YYYY-MM-DD. Use the use-by date, else the best before date. Ignore \"display until\".",
    "- \"price\": a number only if a price is printed, e.g. 3.5 (no £ sign).",
    "- \"bb\": true only if the date is a best before date.",
    "- \"packs\": only if there is more than one pack with the same date.",
    "- Fresh veg or fruit (\"veg\"): name only, no date, e.g. {\"name\":\"Carrots\"}.",
    "- Items that never have a date (e.g. margarine, ketchup): leave out the date and add \"noDate\":true.",
    "- Do not add a \"kind\" field. The app works out the kind itself.",
    "- Never guess. If you can't read a date clearly, or you are unsure of the name, ASK me before giving the JSON.",
    "- Reply with only a JSON array in a ```json block, like this:",
    "[{\"name\":\"Chicken\",\"sub\":\"Asda chicken breasts\",\"date\":\"2026-10-12\",\"price\":3.5},{\"name\":\"Milk\",\"sub\":\"Cravendale 2L\",\"date\":\"2026-10-15\",\"bb\":true},{\"name\":\"Mince\",\"sub\":\"Tesco beef mince 5%\",\"date\":\"2026-10-10\",\"packs\":3},{\"name\":\"Carrots\"}]",
    "Keep it short and plain English."
  ].join("\n");

  function isRealDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + "T00:00:00Z");
    return !isNaN(d) && d.toISOString().split("T")[0] === s;
  }

  // "3.5", 3.5 or "£3.50" give a number; anything else (or negative) gives null
  function parsePrice(v) {
    if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
    if (typeof v !== "string") return null;
    const s = v.trim().replace(/^£\s*/, "");
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    return parseFloat(s);
  }

  // Step 7a: edit a pack. Returns a NEW pack with only the keys given in `changes` changed.
  function editPack(pack, changes) {
    const has = key => Object.prototype.hasOwnProperty.call(changes, key);
    const out = { ...pack };

    if (has("name")) {
      const trimmed = String(changes.name ?? "").trim();
      if (!trimmed) throw new Error("Needs a name");
      out.name = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    }
    if (has("sub")) {
      const trimmed = String(changes.sub ?? "").trim();
      out.sub = trimmed || null;
    }
    if (has("kind")) {
      if (!KINDS.includes(changes.kind)) throw new Error("Kind must be main, side, veg, misc or cupboard");
      out.kind = changes.kind;
    }
    if (has("date")) {
      const d = changes.date;
      if (d === "" || d === null || d === undefined) {
        out.date = null;
      } else {
        if (!isRealDate(d)) throw new Error("Date must look like 2026-10-10");
        out.date = d;
      }
    }
    if (has("dateType")) {
      if (changes.dateType !== "use_by" && changes.dateType !== "best_before") {
        throw new Error("Date type must be use_by or best_before");
      }
      out.dateType = changes.dateType;
    }
    if (has("price")) {
      const v = changes.price;
      if (v === "" || v === null || v === undefined) {
        out.price = null;
      } else {
        const s = typeof v === "string" ? v.trim().replace(/^£\s*/, "") : v;
        const n = typeof s === "number" ? s : (/^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN);
        if (!Number.isFinite(n) || n < 0) throw new Error("Price must be a number");
        out.price = n;
      }
    }

    if (out.date === null) {
      out.dateType = null;
    } else if (!out.dateType) {
      out.dateType = "use_by";
    }
    if (["main", "misc", "cupboard"].includes(out.kind) && !out.date && !out.noDate) {
      throw new Error("Needs a date");
    }
    return out;
  }

  function quickFillRow(row, allPacks = [], today = null) {
    const r = row || {};
    const rawName = String(r.name ?? "").trim();
    const name = rawName.charAt(0).toUpperCase() + rawName.slice(1);
    const sub = String(r.sub ?? "").trim() || null;
    const price = parsePrice(r.price);

    // Kind: given in the row, else remembered for this food (no kind yet = ask the user)
    let kind = String(r.kind ?? "").trim().toLowerCase();
    if (kind === "vegetable") kind = "veg";
    const kindGiven = kind !== "";
    if (!kindGiven) kind = rememberedKind(allPacks, name) || "";
    const needsKind = kind === "";

    // Date: bb or dateType best_before → best before, else use by
    const sentDate = r.date !== null && r.date !== undefined && String(r.date).trim() !== "";
    const forcedNoDate = kind === "veg" || rememberedNoDate(allPacks, name);
    const hasDate = sentDate && !forcedNoDate;
    const date = hasDate ? rollToNextYear(String(r.date).trim(), today) : null;
    const dateType = hasDate ? (r.bb === true || r.dateType === "best_before" ? "best_before" : "use_by") : null;

    // No date is fine for sides and veg, for foods marked noDate, or for foods remembered with no date
    const dateMissing = r.dateMissing === true;
    const noDate = forcedNoDate || (!hasDate && (r.noDate === true || kind === "side" || dateMissing));

    const count = Math.min(20, Math.max(1, parseInt(r.packs ?? r.count ?? 1, 10) || 1));
    const toFreezer = r.freezer === true || r.toFreezer === true;

    let problem = null;
    const failed = typeof r.fail === "string" && r.fail !== "";
    if (failed) problem = r.fail;
    else if (!name) problem = "Needs a name";
    else if (needsKind) problem = "Pick a kind";
    else if (!KINDS.includes(kind)) problem = "Kind must be main, side, veg, misc or cupboard";
    else if (hasDate && !isRealDate(date)) problem = "Date must look like 2026-10-10";
    else if (!hasDate && !noDate) problem = "Needs a date";

    return {
      name, sub, price, kind, date, dateType, count, toFreezer, noDate, dateMissing,
      check: r.check === true,
      ok: problem === null, problem, needsKind, raw: row
    };
  }

  function parseQuickFill(text, today, allPacks = []) {
    const raw = String(text || "").trim();
    if (!raw) return { error: "Paste the JSON from Claude first", items: [] };

    const readError = { error: "Couldn't read that — copy the whole JSON from Claude", items: [] };

    // Strip ``` fences, then keep from the first [ or { to its matching last ] or }
    const body = raw.replace(/```(json)?/gi, "");
    const starts = [body.indexOf("["), body.indexOf("{")].filter(i => i >= 0);
    if (starts.length === 0) return readError;
    const start = Math.min(...starts);
    const end = body.lastIndexOf(body[start] === "[" ? "]" : "}");
    if (end < start) return readError;

    let data;
    try {
      data = JSON.parse(body.slice(start, end + 1));
    } catch (e) {
      return readError;
    }

    const list = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : []);
    if (list.length === 0) return { error: "No food found in that", items: [] };

    return { error: null, items: list.map(row => quickFillRow(row, allPacks, today)) };
  }

  // Meal planner
  const SLOT_ORDER = { main: 0, side: 1, veg: 2, misc: 3 };

  // Mon..Sun of the week that contains today
  function weekDays(today) {
    const dow = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7; // Mon = 0
    const monday = addDays(today, -dow);
    return [0, 1, 2, 3, 4, 5, 6].map(i => addDays(monday, i));
  }

  // Packs that can be picked for a slot: one row per food, soonest pack first
  // Veg for meals and shopping: the veg kind, plus sides with no date
  function isVegPack(p) {
    return p.kind === "veg" || (p.kind === "side" && !p.date);
  }

  // Misc: dated packs soonest first, then undated packs oldest first (dates may be null)
  function miscOrder(a, b) {
    if (a.date && b.date) return a.date.localeCompare(b.date) || byId(a, b);
    if (a.date) return -1;
    if (b.date) return 1;
    return (a.added || "").localeCompare(b.added || "") || byId(a, b);
  }

  function mealPick(packs, slot) {
    const inSlot = slot === "misc" ? (p => p.kind === "misc")
      : slot === "veg" ? isVegPack
      : (p => p.kind === slot && !!p.date);
    const free = packs.filter(p =>
      p.status === "in_fridge" && !p.plannedFor && p.kind !== "takeaway" && inSlot(p)
    );

    const sortKey = p => (slot === "veg" ? p.added : p.date);
    const byKey = slot === "misc" ? miscOrder
      : (a, b) => sortKey(a).localeCompare(sortKey(b)) || byId(a, b);

    const groups = new Map();
    for (const p of free.sort(byKey)) {
      const key = p.name.toLowerCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }

    return [...groups.values()]
      .map(list => ({ name: list[0].name, pack: list[0], count: list.length }))
      .sort((a, b) => byKey(a.pack, b.pack));
  }

  // A planned pack or meal plan is "dinner" (midday) only when marked so; anything else is "tea"
  function mealTimeOf(x) {
    return x && x.mealTime === "dinner" ? "dinner" : "tea";
  }

  // The key a day's sitting is stored under: tea keeps the plain day, dinner gets its own
  function sitKey(day, mealTime) {
    return mealTime === "dinner" ? day + "|dinner" : day;
  }

  // Back from a sitting key to { day, mealTime }
  function sitOf(key) {
    const [day, part] = String(key).split("|");
    return { day, mealTime: part === "dinner" ? "dinner" : "tea" };
  }

  function planPack(pack, dayIso, slot, mealTime = "tea") {
    return { ...pack, plannedFor: dayIso, slot, mealTime };
  }

  function unplanPack(pack) {
    return { ...pack, plannedFor: null, slot: null, mealId: null, mealName: null, mealPlanId: null, mealTime: null };
  }

  // Days a pack is out of date on a planned day (0 if fine or undated)
  function outByDay(pack, dayIso) {
    if (!pack.date) return 0;
    return Math.max(0, daysLeft(dayIso, pack.date));
  }

  function makeTakeaway(dayIso, mealTime = "tea") {
    return { name: "Takeaway", kind: "takeaway", status: "plan", plannedFor: dayIso, slot: "main",
      date: null, dateType: null, added: dayIso, left: null, frozen: null, mealTime };
  }

  // A day's plan: planned fridge packs and takeaways, main then side then veg.
  // With a mealTime, only that sitting (dinner or tea); without one, the whole day
  function dayMeals(packs, dayIso, mealTime) {
    return packs
      .filter(p => p.plannedFor === dayIso &&
        (mealTime === undefined || mealTimeOf(p) === mealTime) &&
        (p.status === "in_fridge" || (p.kind === "takeaway" && p.status === "plan")))
      .sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot]);
  }

  // A pair of foods as one key, whatever the order or case: "chicken+chips"
  function pairKey(a, b) {
    return [a, b].map(n => String(n ?? "").trim().toLowerCase()).sort().join("+");
  }

  // A stored pair's key: the pair, plus its note (if any), so "Potatoes (chips)" and "Potatoes (mash)" are 2 rows
  function comboKey(a, b, note) {
    const n = String(note ?? "").trim().toLowerCase();
    return n ? pairKey(a, b) + "|" + n : pairKey(a, b);
  }

  // Dishes: combo records with type "dish" (a name, its foods, an optional note), A to Z by name
  function comboDishes(combos) {
    return (combos || [])
      .filter(s => s && s.type === "dish")
      .map(s => ({
        id: s.id,
        name: String(s.name ?? "").trim(),
        foods: (Array.isArray(s.foods) ? s.foods : []).map(f => String(f ?? "").trim()).filter(Boolean),
        note: String(s.note ?? "").trim()
      }))
      .filter(d => d.name)
      .sort((x, y) => x.name.localeCompare(y.name));
  }

  // Soonest first: dated packs by date, then undated packs; ties by id
  function soonestFirst(a, b) {
    if (a.date && b.date) return a.date.localeCompare(b.date) || byId(a, b);
    if (a.date) return -1;
    if (b.date) return 1;
    return byId(a, b);
  }

  // Combos (pairs): learned from meals eaten at home (a main with each other food, 2+ times),
  // plus the stored ones (by hand or AI). Returns { shown, hidden }, most had first, then A to Z.
  function comboPairs(combos, meals) {
    const learned = new Map(); // key -> { count, a, b } (casing from the first meal seen)
    for (const m of meals || []) {
      if (m.takeaway === true || !Array.isArray(m.items)) continue;
      const items = m.items.map(i => ({ name: String(i.name ?? "").trim(), slot: i.slot })).filter(i => i.name);
      const seen = new Set();
      for (const main of items.filter(i => i.slot === "main")) {
        for (const other of items) {
          if (other === main) continue;
          const key = pairKey(main.name, other.name);
          if (key === pairKey(main.name, main.name) || seen.has(key)) continue;
          seen.add(key);
          if (!learned.has(key)) learned.set(key, { count: 0, a: main.name, b: other.name });
          learned.get(key).count++;
        }
      }
    }

    const rows = new Map();
    for (const [key, c] of learned) {
      if (c.count >= 2) rows.set(key, { key, a: c.a, b: c.b, count: c.count, source: "learned", id: null, hidden: false });
    }
    const storedKeys = new Set();
    for (const s of combos || []) {
      if (s.type === "dish") continue; // dishes are not pairs (see comboDishes)
      const a = String(s.a ?? "").trim();
      const b = String(s.b ?? "").trim();
      if (!a || !b) continue;
      const note = String(s.note ?? "").trim();
      const key = comboKey(a, b, note);
      if (storedKeys.has(key)) continue; // the same pair (and note) stored twice: keep the first
      storedKeys.add(key);
      const have = rows.get(key);
      const role = s.role === "base" || s.role === "side" ? { role: s.role } : {};
      if (have) {
        have.id = s.id;
        have.hidden = !!s.hidden;
        Object.assign(have, role);
      } else {
        rows.set(key, { key, a, b, ...(note ? { note } : {}), ...role, count: 0, source: s.source || "hand", id: s.id, hidden: !!s.hidden });
      }
    }

    const byOrder = (x, y) => (y.count - x.count) || `${x.a} + ${x.b}`.localeCompare(`${y.a} + ${y.b}`)
      || (x.note || "").localeCompare(y.note || "");
    const all = [...rows.values()];
    return {
      shown: all.filter(r => !r.hidden).sort(byOrder),
      hidden: all.filter(r => r.hidden).sort(byOrder)
    };
  }

  // Combos picker: the food names of one kind (main, side, veg, misc, cupboard), A to Z
  function comboFoods(allPacks, kind) {
    return foodCandidates(allPacks)
      .filter(c => c.kind === kind)
      .map(c => c.name)
      .sort((a, b) => a.localeCompare(b));
  }

  // Combos list: rows grouped by their first food (case-insensitive), groups A to Z, rows A to Z by b.
  // A dish (see comboDishes) gets a group too, even with no rows; group.dish is its record or null.
  function comboGroups(rows, dishes = []) {
    const groups = new Map(); // lower-case name -> { name, rows, dish }
    const groupFor = name => {
      const key = String(name ?? "").trim().toLowerCase();
      if (!groups.has(key)) groups.set(key, { name: String(name ?? "").trim(), rows: [], dish: null });
      return groups.get(key);
    };
    for (const r of rows || []) groupFor(r.a).rows.push(r);
    for (const d of dishes || []) {
      const g = groupFor(d.name);
      g.name = d.name;
      g.dish = d;
    }
    return [...groups.values()]
      .sort((x, y) => x.name.localeCompare(y.name))
      .map(g => ({
        name: g.name,
        dish: g.dish,
        rows: g.rows.sort((x, y) => x.b.localeCompare(y.b) || (x.note || "").localeCompare(y.note || ""))
      }));
  }

  // Combos picker save: one new hand pair per ticked food and per note (a note with commas is one
  // pair each). picked: names or { name, note }. Skips blanks, the food itself, doubles, and pairs
  // already in existingRows (by key).
  // Two uses: the combos picker (food, picked names, existing rows) and Ask AI save (pairs, stored combos);
  // each returns the rows not stored yet
  function newComboRows(first, second, third) {
    if (!Array.isArray(first)) return pickComboRows(first, second, third);
    const have = new Set((second || []).filter(r => r.type !== "dish").map(r => r.key ?? comboKey(r.a, r.b, r.note)));
    const rows = [];
    for (const pair of first) {
      const key = comboKey(pair.a, pair.b, pair.note);
      if (have.has(key)) continue;
      have.add(key);
      rows.push({ ...pair, source: "ai", hidden: false });
    }
    return rows;
  }

  function pickComboRows(food, picked, existingRows) {
    const have = new Set((existingRows || []).map(r => r.key ?? comboKey(r.a, r.b, r.note)));
    const rows = [];
    const self = String(food ?? "").trim().toLowerCase();
    for (const raw of picked || []) {
      const item = typeof raw === "object" && raw !== null ? raw : { name: raw };
      const name = String(item.name ?? "").trim();
      if (!name || name.toLowerCase() === self) continue;
      const notes = String(item.note ?? "").split(",").map(n => n.trim()).filter(Boolean);
      for (const note of notes.length ? notes : [""]) {
        const key = comboKey(food, name, note);
        if (have.has(key)) continue;
        have.add(key);
        rows.push(note
          ? { a: food, b: name, note, source: "hand", hidden: false }
          : { a: food, b: name, source: "hand", hidden: false });
      }
    }
    return rows;
  }

  // Combos AI: the foods this household has bought (fridge, used or thrown, not deleted), by kind, A to Z
  function boughtFoods(allPacks) {
    const out = { main: [], side: [], veg: [], misc: [], cupboard: [] };
    const seen = new Set();
    for (const p of allPacks || []) {
      if (p.status === "deleted") continue;
      const name = String(p.name ?? "").trim();
      const key = name.toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const kind = rememberedKind(allPacks, name);
      (out[kind] || out.misc).push(name);
    }
    for (const k of Object.keys(out)) out[k].sort((x, y) => x.localeCompare(y));
    return out;
  }

  // Combos AI: every name the AI may use (foods bought, dishes, foods already in combos), lowercase
  function aiAllowedFoods(allPacks, combos) {
    const names = Object.values(boughtFoods(allPacks)).flat();
    for (const c of combos || []) {
      if (c.type === "dish") names.push(c.name, ...(c.foods || []));
      else names.push(c.a, c.b);
    }
    return new Set(names.map(n => String(n ?? "").trim().toLowerCase()).filter(Boolean));
  }

  // Combos AI: a pair as a line for the prompt, "A + B (note)"; and a list as lines, or "- none"
  const pairLine = r => `- ${r.a} + ${r.b}` + (r.note ? ` (${r.note})` : "");
  const orNone = lines => (lines.length ? lines.join("\n") : "- none");

  // Combos AI: the meals eaten at home in the last 4 weeks up to today, newest first, as lines
  function eatenLines(meals, today) {
    const from = addDays(today, -28);
    return (meals || [])
      .filter(m => m.takeaway !== true && m.day && m.day >= from && m.day <= today && Array.isArray(m.items))
      .map(m => ({ day: m.day, names: m.items.map(i => String(i.name ?? "").trim()).filter(Boolean) }))
      .filter(m => m.names.length)
      .sort((x, y) => y.day.localeCompare(x.day))
      .map(m => `- ${m.day}: ${m.names.join(", ")}`);
  }

  // Combos AI: what the AI is told (fixed), then this household's food (Darren 2026-10-25)
  const AI_COMBO_SYSTEM = [
    "You help a UK family plan dinners from the food they buy.",
    "Suggest pairs: a main (or one of their dishes) and a food that goes with it on the same plate.",
    "Rules:",
    "- Only use foods from their lists or their dishes, spelled exactly as written. Never add a food they don't buy.",
    "- \"a\" is a main or a dish. \"b\" is a side, veg, sauce or other food that goes with it.",
    "- \"note\" is only for a raw food that turns into different things, like Potatoes (chips, mash, roast, jacket). Give one pair per way. Leave note empty for everything else: no boiled, steamed or fried.",
    "- \"role\" is \"base\" for the starch that goes on the plate (potatoes, chips, rice, pasta, noodles, bread): one per plate. \"side\" for veg, sauce and other goes-with foods.",
    "- Normal family dinners only: pairs most people would happily eat together on one plate. No pizza toppings or breakfast foods with a roast.",
    "- Don't repeat a pair they have, and never suggest anything under \"Don't suggest\".",
    "- Give as many good pairs as you can find, up to 40. Every main and dish should get some.",
    "Reply with JSON only."
  ].join("\n");

  function aiComboPrompt({ packs, combos, meals, today }) {
    const all = comboPairs(combos, meals);
    const foods = boughtFoods(packs);
    const list = kind => foods[kind].length ? foods[kind].join(", ") : "none";
    const dishes = comboDishes(combos).map(d => `- ${d.name} (${d.foods.join(" + ")})` + (d.note ? ` · ${d.note}` : ""));
    const user = [
      `Mains: ${list("main")}`,
      `Sides: ${list("side")}`,
      `Veg: ${list("veg")}`,
      `Other: ${list("misc")}`,
      `Cupboard: ${list("cupboard")}`,
      "",
      "Their dishes:",
      orNone(dishes),
      "",
      "Pairs they have:",
      orNone(all.shown.map(pairLine)),
      "",
      "Don't suggest:",
      orNone(all.hidden.map(pairLine)),
      "",
      "Eaten in the last 4 weeks:",
      orNone(eatenLines(meals, today))
    ].join("\n");
    return { system: AI_COMBO_SYSTEM, user };
  }

  // The same, as one text to copy into an AI chat (with the reply shape spelled out)
  function aiComboText(args) {
    const p = aiComboPrompt(args);
    return `${p.system}\nLike: {"pairs":[{"a":"Chicken","b":"Potatoes","note":"mash"}]}\n\n${p.user}`;
  }

  // Combos AI: the request body for the Claude API (Haiku: cheap; the answer is forced into the pairs shape)
  const AI_COMBO_MODEL = "claude-haiku-5-5";
  function aiComboRequest(args) {
    const p = aiComboPrompt(args);
    return {
      model: AI_COMBO_MODEL,
      max_tokens: 16000,
      system: p.system,
      messages: [{ role: "user", content: p.user }],
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              pairs: {
                type: "array",
                items: {
                  type: "object",
                  properties: { a: { type: "string" }, b: { type: "string" }, note: { type: "string" }, role: { type: "string", enum: ["base", "side"] } },
                  required: ["a", "b", "note", "role"],
                  additionalProperties: false
                }
              }
            },
            required: ["pairs"],
            additionalProperties: false
          }
        }
      }
    };
  }

  // Combos AI: the text of a Claude API reply (skips thinking blocks), or "" (refused, cut off, none)
  function aiReplyText(reply) {
    if (!reply || reply.stop_reason === "refusal") return "";
    const block = (reply.content || []).find(b => b && b.type === "text");
    return block ? String(block.text || "") : "";
  }

  // The list in an AI reply: a bare array, or the array under key (the reply may have words around the JSON)
  function aiList(text, key) {
    const s = String(text ?? "").trim();
    const slices = [s];
    if (s.indexOf("{") >= 0 && s.lastIndexOf("}") > s.indexOf("{")) slices.push(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1));
    if (s.indexOf("[") >= 0 && s.lastIndexOf("]") > s.indexOf("[")) slices.push(s.slice(s.indexOf("["), s.lastIndexOf("]") + 1));
    for (const t of slices) {
      let v;
      try { v = JSON.parse(t); } catch (e) { continue; }
      const list = Array.isArray(v) ? v : (v && Array.isArray(v[key]) ? v[key] : null);
      if (list) return list;
    }
    return null;
  }

  function parseAiCombos(text, existingRows, allowed) {
    const str = v => String(v ?? "").trim();
    const list = aiList(text, "pairs");
    if (!list) return { ok: false, reason: "Couldn't read the AI's answer. Try again." };
    const have = new Set((existingRows || []).map(r => r.key ?? comboKey(r.a, r.b, r.note)));
    const rows = [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const a = str(item.a), b = str(item.b), note = str(item.note).toLowerCase();
      if (!a || !b || a.toLowerCase() === b.toLowerCase()) continue;
      if (allowed && (!allowed.has(a.toLowerCase()) || !allowed.has(b.toLowerCase()))) continue; // only foods in the app
      const key = comboKey(a, b, note);
      if (have.has(key)) continue;
      have.add(key);
      const role = str(item.role);
      const roleKey = role === "base" || role === "side" ? { role } : {};
      rows.push({ a, b, ...(note ? { note } : {}), ...roleKey, source: "ai", hidden: false });
    }
    return { ok: true, rows };
  }

  // Ask AI for dinner (Darren 2026-10-25): the AI picks 3 plates from the fridge, each 1 main, 1 base, up to 2 goes-with
  const AI_DINNER_SYSTEM = [
    "You help a UK family pick tonight's dinner from what's in their fridge.",
    "Make 3 plates. Each plate is 1 main, 1 base (or \"\" if there isn't one) and up to 2 goes-with sides.",
    "A base is potatoes (chips, mash, roast, jacket), rice, pasta, noodles or bread: one per plate.",
    "Rules:",
    "- Only use the foods under Fridge, spelled exactly as written. Never add a food that isn't listed.",
    "- Use the soonest-dated foods first.",
    "- \"note\" is only for a base that can be made different ways (potatoes: chips, mash, roast, jacket). Leave it empty otherwise.",
    "- \"why\" is a short reason for the plate, under 12 words.",
    "- Prefer plates they like. Never suggest anything under \"Don't suggest\", and avoid what they ate in the last 4 weeks.",
    "Reply with JSON only."
  ].join("\n");

  function aiDinnerPrompt({ packs, combos, meals, today }) {
    const all = comboPairs(combos, meals);
    const seen = new Set();
    const fridge = (packs || [])
      .filter(p => isFree(p) && (!p.date || p.date >= today))
      .sort(soonestFirst)
      .filter(p => {
        const key = keyOf(p.name);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map(p => `- ${p.name} (${p.kind})` + (p.date ? ` · ${p.dateType === "best_before" ? "best before" : "use by"} ${p.date}` : ""));
    const user = [
      "Fridge (free, in date, soonest first):",
      orNone(fridge),
      "",
      "Plates they like:",
      orNone(all.shown.map(pairLine)),
      "",
      "Don't suggest:",
      orNone(all.hidden.map(pairLine)),
      "",
      "Eaten in the last 4 weeks:",
      orNone(eatenLines(meals, today))
    ].join("\n");
    return { system: AI_DINNER_SYSTEM, user };
  }

  // The request body for the Claude API: plates in a fixed shape (Haiku, as the combos)
  function aiDinnerRequest(args) {
    const p = aiDinnerPrompt(args);
    const text = { type: "string" };
    return {
      model: AI_COMBO_MODEL,
      max_tokens: 4000,
      system: p.system,
      messages: [{ role: "user", content: p.user }],
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              plates: {
                type: "array",
                items: {
                  type: "object",
                  properties: { main: text, base: text, note: text, sides: { type: "array", items: text }, why: text },
                  required: ["main", "base", "note", "sides", "why"],
                  additionalProperties: false
                }
              }
            },
            required: ["plates"],
            additionalProperties: false
          }
        }
      }
    };
  }

  // The AI's plates as ideas, with the fridge packs (free, in date; soonest first, one pack per food).
  // A plate whose main or base is not in the fridge is skipped; sides not there are dropped (2 at most).
  function parseAiDinner(text, packs, today) {
    const str = v => String(v ?? "").trim();
    const list = aiList(text, "plates");
    if (!list) return { ok: false, reason: "Couldn't read the AI's answer. Try again." };
    const free = (packs || []).filter(p => isFree(p) && (!p.date || p.date >= today));
    const ideas = [];
    const keys = new Set();
    for (const plate of list) {
      if (!plate || typeof plate !== "object") continue;
      const used = new Set();
      const pick = name => {
        const found = name ? takePacks([name], free, used) : null;
        if (!found) return null;
        used.add(found[0].id);
        return found[0];
      };
      const main = pick(str(plate.main));
      if (!main) continue;
      const baseName = str(plate.base);
      const base = baseName ? pick(baseName) : null;
      if (baseName && !base) continue;
      const note = base ? str(plate.note) : "";
      const sideNames = new Set([keyOf(main.name), ...(base ? [keyOf(base.name)] : [])]);
      const sides = [];
      for (const name of Array.isArray(plate.sides) ? plate.sides : []) {
        if (sides.length === 2) break;
        const n = str(name);
        if (!n || sideNames.has(keyOf(n))) continue;
        const side = pick(n);
        if (!side) continue;
        sideNames.add(keyOf(n));
        sides.push(side);
      }
      const key = ("ai:" + [main.name, base ? base.name : "", note, ...sides.map(p => p.name)].join("|")).toLowerCase();
      if (keys.has(key)) continue;
      keys.add(key);
      const pairs = [];
      if (base) pairs.push(note ? { a: main.name, b: base.name, note, role: "base" } : { a: main.name, b: base.name, role: "base" });
      for (const side of sides) pairs.push({ a: main.name, b: side.name, role: "side" });
      const labels = [base ? (note ? `${base.name} (${note})` : base.name) : null, ...sides.map(p => p.name)].filter(Boolean);
      const foods = [main, ...(base ? [base] : []), ...sides];
      ideas.push({
        key,
        main,
        sides: base ? [base, ...sides] : sides,
        pairs,
        title: [main.name, ...labels].join(" + "),
        why: whyLine(foods, today),
        aiWhy: str(plate.why)
      });
    }
    return { ok: true, ideas };
  }

  // Stock check: the soonest date of a group of packs, with the later dates, and a state for its colour
  // (out: today or past, soon: within 2 days, ok). { main, more, state }
  function stockWhen(packs, today) {
    const dated = (packs || []).filter(p => p.date).sort((x, y) => x.date.localeCompare(y.date));
    if (!dated.length) {
      const added = (packs || []).map(p => p.added).filter(Boolean).sort();
      return { main: added.length ? "added " + dayMonth(added[0]) : "", more: "", state: "" };
    }
    const first = dated[0];
    const d = daysLeft(first.date, today);
    const words = d < 0 ? `${-d} day${d === -1 ? "" : "s"} out` : d === 0 ? "today" : d === 1 ? "1 day" : `${d} days`;
    const main = (first.dateType === "best_before" ? "BB " : "") + dayMonth(first.date) + " · " + words;
    const more = [...new Set(dated.map(p => p.date).filter(x => x !== first.date))].map(dayMonth).join(" · ");
    const state = d <= 0 ? "out" : d <= 2 ? "soon" : "ok";
    return { main, more, state };
  }

  // A plate's base (potatoes, rice, pasta...: one per plate) or side (veg, sauce, goes-with) by its name
  const BASE_FOOD = /\b(potato(es)?|chips?|mash|rice|pasta|spaghetti|penne|noodles?|couscous|naan|wraps?|bread|jacket|wedges)\b/i;
  function foodRole(name) {
    return BASE_FOOD.test(String(name ?? "")) ? "base" : "side";
  }

  // A pair's role: the role stored on it, else the role of the food that isn't mainName
  function pairRole(pair, mainName) {
    if (pair.role === "base" || pair.role === "side") return pair.role;
    const other = keyOf(pair.a) === keyOf(mainName) ? pair.b : pair.a;
    return foodRole(other);
  }

  // Ideas for tonight: each free main in the fridge with the sides its pairs can make:
  // 1 base (the soonest) and 2 goes-with at most (Darren 2026-10-25). Base first.
  // skipKeys: mains said "Not tonight". Sorted by the soonest date among the foods, then main name.
  // Dishes (comboDishes) too: a dish whose foods all have a free pack is an idea, key "dish:<name>",
  // with its goes-with items from the pairs (3 at most). Returns [{ key, main, sides, pairs, title, why }];
  // pairs are the pairs of the sides shown; why is the soonest-dated food's line and colour (whyLine).
  // meals: no repeats. A main (or a dish whose foods are all) had in a meal (not takeaway) in the last 3 days is skipped.
  function tonightIdeas(packs, pairs, today, skipKeys = [], dishes = [], meals = []) {
    const skip = new Set(skipKeys);
    const from = addDays(today, -3);
    const recent = new Set();
    for (const m of meals || []) {
      if (m.takeaway || !(m.day >= from && m.day < today)) continue;
      for (const item of m.items || []) recent.add(keyOf(item.name));
    }
    const free = (packs || []).filter(isFree);
    const mains = new Map(); // name key -> soonest free main
    for (const p of free.filter(p => p.kind === "main").sort(soonestFirst)) {
      const key = keyOf(p.name);
      if (!mains.has(key)) mains.set(key, p);
    }

    const ideas = [];
    for (const [key, main] of mains) {
      if (skip.has(key) || recent.has(key)) continue;
      const found = [];
      for (const pair of pairs || []) {
        const other = keyOf(pair.a) === key ? pair.b : keyOf(pair.b) === key ? pair.a : null;
        if (other == null || keyOf(other) === key) continue;
        const side = free
          .filter(p => p.id !== main.id && keyOf(p.name) === keyOf(other))
          .sort(soonestFirst)[0];
        if (side) found.push({ pair, side });
      }
      if (!found.length) continue;

      found.sort((x, y) => soonestFirst(x.side, y.side));
      const role = f => pairRole(f.pair, main.name);
      const pick = [];
      const names = new Set();
      for (const f of found) {
        const nk = keyOf(f.side.name);
        if (names.has(nk)) continue;
        const bases = pick.filter(x => role(x) === "base").length;
        const goes = pick.length - bases;
        if (role(f) === "base" ? bases === 1 : goes === 2) continue;
        names.add(nk);
        pick.push(f);
      }
      pick.sort((x, y) => (role(x) === "base" ? 0 : 1) - (role(y) === "base" ? 0 : 1)); // base first, dates kept
      const sides = pick.map(f => f.side);
      const shownPairs = pick.map(f => f.pair);
      const labels = pick.map(f => (role(f) === "base" && f.pair.note ? `${f.side.name} (${f.pair.note})` : f.side.name));
      ideas.push({ key, main, sides, pairs: shownPairs, title: [main.name, ...labels].join(" + ") });
    }

    // Dish ideas. A dish's foods take their soonest free packs (one each); each pair with the dish
    // resolves its other side the same way (a dish: all its foods), soonest first, 3 at most.
    const dishByKey = new Map((dishes || []).map(d => [keyOf(d.name), d]));
    for (const dish of dishes || []) {
      const key = "dish:" + keyOf(dish.name);
      if (skip.has(key)) continue;
      const foodKeys = (dish.foods || []).map(keyOf);
      if (foodKeys.length && foodKeys.every(k => recent.has(k))) continue;
      const dishPacks = takePacks(dish.foods, free, new Set());
      if (!dishPacks || !dishPacks.length) continue;
      const used = new Set(dishPacks.map(p => p.id));
      const dk = keyOf(dish.name);
      const goesWith = name => (dishByKey.get(keyOf(name)) ? dishByKey.get(keyOf(name)).foods : [name]);

      const cands = [];
      for (const pair of pairs || []) {
        const other = keyOf(pair.a) === dk ? pair.b : keyOf(pair.b) === dk ? pair.a : null;
        if (other == null || keyOf(other) === dk) continue;
        const first = takePacks(goesWith(other), free, used);
        if (first) cands.push({ pair, other, rank: first.slice().sort(soonestFirst)[0] });
      }
      cands.sort((x, y) => soonestFirst(x.rank, y.rank));

      const sides = [...dishPacks.slice(1)];
      const shownPairs = [];
      const labels = [];
      for (const c of cands) {
        if (labels.length === 3) break;
        const packs = takePacks(goesWith(c.other), free, used);
        if (!packs) continue; // its packs went to an earlier item
        packs.forEach(p => used.add(p.id));
        sides.push(...packs);
        shownPairs.push(c.pair);
        labels.push(c.pair.note ? `${c.other} (${c.pair.note})` : c.other);
      }
      if (!labels.length) continue;
      ideas.push({ key, main: dishPacks[0], sides, pairs: shownPairs, title: [dish.name, ...labels].join(" + ") });
    }

    // The soonest date among the foods (undated last), then the title (main's name for a main)
    const soonestDate = idea => [idea.main, ...idea.sides].map(p => p.date).filter(Boolean).sort()[0] || null;
    ideas.sort((x, y) => {
      const dx = soonestDate(x), dy = soonestDate(y);
      if (dx && dy && dx !== dy) return dx < dy ? -1 : 1;
      if (dx && !dy) return -1;
      if (!dx && dy) return 1;
      return (x.title || x.main.name).localeCompare(y.title || y.main.name);
    });
    return ideas.map(({ key, main, sides, pairs: used, title }) => ({ key, main, sides, pairs: used, title, why: whyLine([main, ...sides], today) }));
  }

  // My meals (saved recipes) the fridge can make on the day: every fresh food free and in date.
  // Soonest dated pack first (undated last), then title.
  function savedMealIdeas(recipes, packs, day, skipKeys = []) {
    const skip = new Set(skipKeys);
    const inDate = (packs || []).filter(p => !p.date || p.date >= day);
    const ideas = [];
    for (const r of recipes || []) {
      const meal = normMeal(r);
      if (!meal || !meal.fresh.length) continue;
      const key = "meal:" + r.id;
      if (skip.has(key)) continue;
      const names = meal.fresh.flatMap(f => Array(f.qty).fill(f.name));
      const { picks, missing } = pickFoods(names, inDate);
      if (missing.length) continue;
      const used = picks.map(x => x.pack);
      ideas.push({ key, main: used[0], sides: used.slice(1), pairs: [], title: r.name, why: whyLine(used, day), recipe: r });
    }
    const soonestDate = idea => [idea.main, ...idea.sides].map(p => p.date).filter(Boolean).sort()[0] || null;
    ideas.sort((x, y) => {
      const dx = soonestDate(x), dy = soonestDate(y);
      if (dx && dy && dx !== dy) return dx < dy ? -1 : 1;
      if (dx && !dy) return -1;
      if (!dx && dy) return 1;
      return x.title.localeCompare(y.title);
    });
    return ideas;
  }

  // A day's top 3 ideas: my meals first, then the combos. Only foods still in date that day
  function dayIdeas(packs, pairs, day, skipKeys = [], dishes = [], meals = [], recipes = []) {
    const inDate = (packs || []).filter(p => !p.date || p.date >= day);
    return [...savedMealIdeas(recipes, inDate, day, skipKeys), ...tonightIdeas(inDate, pairs, day, skipKeys, dishes, meals)].slice(0, 3);
  }

  // Plan my week: one idea per day (soonest out first), each food used once.
  // Days in skipDays are left alone; swaps[day] lists idea keys not to use that day.
  function weekPlan(packs, pairs, today, { dishes = [], meals = [], skipDays = [], swaps = {}, recipes = [] } = {}) {
    let avail = (packs || []).filter(isFree);
    const used = new Set();
    const rows = [];
    for (const day of mealDays(today)) {
      if (skipDays.includes(day)) {
        rows.push({ day, idea: null, skipped: true });
        continue;
      }
      const skip = [...used, ...(swaps[day] || [])];
      const candidates = [
        ...savedMealIdeas(recipes, avail, day, skip),
        ...tonightIdeas(avail.filter(p => !p.date || p.date >= day), pairs, day, skip, dishes, meals)
      ];
      const idea = candidates[0] || null;
      if (idea) {
        used.add(idea.key);
        const taken = new Set([idea.main, ...idea.sides].map(p => p.id));
        avail = avail.filter(p => !taken.has(p.id));
      }
      rows.push({ day, idea });
    }
    return rows;
  }

  // The week's ideas only: [{ day, idea }] in day order (days with no idea are left out)
  function weekIdeas(packs, pairs, today, opts) {
    return weekPlan(packs, pairs, today, opts).filter(r => r.idea).map(r => ({ day: r.day, idea: r.idea }));
  }

  // The days (of those given, in order) on which every food of an idea is still in date
  function ideaDays(idea, days) {
    const foods = [idea.main, ...(idea.sides || [])].filter(Boolean);
    return (days || []).filter(d => foods.every(p => !p.date || p.date >= d));
  }

  // Swap one sitting (mealTime) between two days: packs and meal plans on from <-> to.
  // Returns only the changed copies; the inputs are not touched.
  function moveDayPlan(packs, mealPlans, from, to, mealTime) {
    const swapDay = day => (day === from ? to : day === to ? from : day);
    const changedPacks = (packs || [])
      .filter(p => (p.plannedFor === from || p.plannedFor === to) && mealTimeOf(p) === mealTime)
      .map(p => ({ ...p, plannedFor: swapDay(p.plannedFor) }));
    const changedPlans = (mealPlans || [])
      .filter(m => (m.day === from || m.day === to) && mealTimeOf(m) === mealTime)
      .map(m => ({ ...m, day: swapDay(m.day) }));
    return { packs: changedPacks, plans: changedPlans };
  }

  // The soonest-dated food of an idea, as a line for its card and a colour state:
  // out (today or past), soon (within 2 days), ok. No dated food: { text: "", state: "" }
  function whyLine(foods, today) {
    const dated = foods.filter(p => p && p.date).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
    if (!dated.length) return { text: "", state: "" };
    const p = dated[0];
    const d = daysLeft(p.date, today);
    const bb = p.dateType === "best_before";
    const name = p.name;
    let text;
    if (d < -1) text = `⚠ ${name} ${bb ? "best before" : "went out"} ${-d} days ago`;
    else if (d === -1) text = `⚠ ${name} ${bb ? "best before" : "went out"} yesterday`;
    else if (d === 0) text = `⚠ ${name} ${bb ? "best before" : "goes out"} today`;
    else if (d === 1) text = `${name} ${bb ? "best before" : "goes out"} tomorrow`;
    else text = `${name} ${bb ? "best before in" : "goes out in"} ${d} days`;
    const state = d <= 0 ? "out" : d <= 2 ? "soon" : "ok";
    return { text, state };
  }

  // One free pack for each name, none of them in used (or taken twice); null when one is missing
  function takePacks(names, free, used) {
    const taken = new Set();
    const out = [];
    for (const name of names) {
      const key = keyOf(name);
      const pack = free
        .filter(p => !used.has(p.id) && !taken.has(p.id) && keyOf(p.name) === key)
        .sort(soonestFirst)[0];
      if (!pack) return null;
      taken.add(pack.id);
      out.push(pack);
    }
    return out;
  }

  // The foods in an idea that are out of date by the day (their date is before it)
  function ideaWarn(idea, dayIso) {
    return [idea.main, ...idea.sides].filter(p => p.date && p.date < dayIso);
  }

  // Meal ideas: food combos eaten at home (2+ foods), most had first, then latest.
  // missing = food names with no free fridge pack (in fridge, not planned)
  function mealIdeas(meals, packs) {
    const groups = new Map();
    for (const m of meals) {
      if (m.takeaway === true || !Array.isArray(m.items) || m.items.length < 2) continue;
      const names = m.items.map(i => String(i.name).toLowerCase()).sort();
      const key = names.join("\u0001");
      if (!groups.has(key)) groups.set(key, { count: 0, day: "", items: [] });
      const g = groups.get(key);
      g.count++;
      if (m.day >= g.day) { // most recent meal of the combo supplies the items
        g.day = m.day;
        g.items = m.items.map(i => ({ name: i.name, slot: i.slot }));
      }
    }

    const slotRank = slot => (slot in SLOT_ORDER ? SLOT_ORDER[slot] : 3);
    const freeNames = new Set(
      packs.filter(p => p.status === "in_fridge" && !p.plannedFor).map(p => p.name.toLowerCase())
    );

    return [...groups.values()]
      .map(g => {
        const items = [...g.items].sort((a, b) => slotRank(a.slot) - slotRank(b.slot));
        // Casing as in the fridge when the food is there; otherwise as the meal had it
        const named = items.map(i => {
          const pack = packs.find(p => p.name.toLowerCase() === String(i.name).toLowerCase());
          return { ...i, name: pack ? pack.name : i.name };
        });
        const missing = named.filter(i => !freeNames.has(i.name.toLowerCase())).map(i => i.name);
        return { name: named.map(i => i.name).join(" + "), items: named, count: g.count, day: g.day, missing };
      })
      .sort((a, b) => b.count - a.count || b.day.localeCompare(a.day))
      .map(({ day, ...rest }) => rest);
  }

  // Shopping list
  // Order: to get (newest first), then crossed out, then deleted today or yesterday
  function byNewest(a, b) {
    return b.added.localeCompare(a.added) || byId(b, a);
  }

  function shopOrder(items, today, now = Date.now()) {
    const toGet = items.filter(i => !i.got && !i.del).sort(byNewest);
    const got = items.filter(i => i.got && !i.del).sort(byNewest);
    const gone = items.filter(i => i.del && (typeof i.del === "number"
      ? now - i.del < SHOP_DEL_MS
      : daysLeft(i.del, today) >= -1)).sort(byNewest);
    return [...toGet, ...got, ...gone];
  }

  // Shop items to get that one of the added foods may have bought: a whole word (3+ letters) in common
  function shopMatches(shopItems, addedNames) {
    const wordsOf = s => String(s).toLowerCase().match(/\p{L}{3,}/gu) || [];
    const added = new Set(addedNames.flatMap(wordsOf));
    return shopItems.filter(i => !i.got && !i.del && wordsOf(i.name).some(w => added.has(w)));
  }

  // Same food typed or added again while it is still to get: one line, counted (Darren 2026-10-15).
  // auto null = the user typed it (replaces the app's reason); otherwise the item keeps its reason.
  function shopMerge(item, auto) {
    return { ...item, count: (item.count || 1) + 1, auto: auto === null ? null : item.auto };
  }

  // "Chicken · 2 used", "Milk · 2", or just the name
  function shopLabel(item) {
    const n = item.count || 1;
    if (n > 1 && item.auto) return `${item.name} · ${n} used`;
    if (n > 1) return `${item.name} · ${n}`;
    return item.name;
  }

  // Old repeated lines: among the items to get, one line per name (lower case).
  // keep = the first of each repeated name, with the summed count; remove = the other ids.
  function foldShopRepeats(items) {
    const groups = new Map();
    for (const item of items) {
      if (item.got || item.del) continue;
      const key = String(item.name).toLowerCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    const keep = [];
    const remove = [];
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const total = group.reduce((sum, i) => sum + (i.count || 1), 0);
      keep.push({ ...group[0], count: total });
      for (const extra of group.slice(1)) remove.push(extra.id);
    }
    return { keep, remove };
  }

  // Search: fridge, cupboard and freezer packs whose name or sub matches (case-insensitive)
  function searchPacks(packs, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return [];
    const out = [];
    for (const pack of packs) {
      const hit = String(pack.name || "").toLowerCase().includes(q) ||
        String(pack.sub || "").toLowerCase().includes(q);
      if (!hit) continue;
      let place = null;
      if (pack.status === "in_fridge") place = pack.kind === "cupboard" ? "Cupboard" : "Fridge";
      else if (pack.status === "frozen") place = "Freezer";
      if (place) out.push({ pack, place });
    }
    return out.sort((a, b) => a.pack.name.localeCompare(b.pack.name) || a.place.localeCompare(b.place));
  }

  // Packs added today that are still in the fridge or freezer: mains, sides, veg, misc, then name
  const ADDED_ORDER = ["main", "side", "veg", "misc"];
  function addedToday(packs, today) {
    const rank = p => (ADDED_ORDER.includes(p.kind) ? ADDED_ORDER.indexOf(p.kind) : 4);
    return packs
      .filter(p => p.added === today && (p.status === "in_fridge" || p.status === "frozen"))
      .sort((a, b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name)));
  }

  // Added today, in the fridge, with no date (mains, sides and other only: veg and cupboard need none)
  function addedNoDate(packs, today) {
    return addedToday(packs, today).filter(p =>
      p.status === "in_fridge" && !p.date && ["main", "side", "misc"].includes(p.kind));
  }

  // Added today, to use within 3 days (out of date counts too)
  function addedLater(packs, today) {
    return addedToday(packs, today).filter(p => p.date && daysLeft(p.date, today) <= 3);
  }

  // UB (use by) or BB (best before) for a dated pack, "" when it has no date
  function dateTag(pack) {
    if (!pack.date) return "";
    return pack.dateType === "best_before" ? "BB" : "UB";
  }

  // A deleted shopping item stays for 1 hour (del is a ms timestamp), then goes for good.
  // Old data (del is a YYYY-MM-DD string) counts as gone straight away.
  const SHOP_DEL_MS = 3600 * 1000;
  function expiredShopDeletes(items, today, now = Date.now()) {
    return items.filter(i => {
      if (!i.del) return false;
      if (typeof i.del === "number") return now - i.del >= SHOP_DEL_MS;
      return true;
    });
  }

  // Whole minutes left before a deleted shopping item goes (at least 1); 0 for old date-style deletes
  function shopGoneIn(item, now = Date.now()) {
    if (typeof item.del !== "number") return 0;
    return Math.max(1, Math.ceil((item.del + SHOP_DEL_MS - now) / 60000));
  }

  // Packs with this name (not deleted, not takeaway), any kind
  function timesBought(packs, name) {
    const key = name.toLowerCase();
    return packs.filter(p => p.status !== "deleted" && p.kind !== "takeaway" &&
      String(p.name).toLowerCase() === key).length;
  }

  // Packs that belong to one tab of "bought before"
  function inShopTab(p, tab) {
    if (p.status === "deleted" || p.kind === "takeaway") return false;
    if (tab === "main") return p.kind === "main";
    if (tab === "side") return p.kind === "side" && !!p.date;
    if (tab === "veg") return isVegPack(p);
    if (tab === "other") return p.kind === "misc";
    return false;
  }

  // Unique names for a tab, most bought first, then alphabetical
  function boughtBefore(packs, tab) {
    const seen = new Map(); // lower name -> { name, count }
    for (const p of packs) {
      if (!inShopTab(p, tab)) continue;
      const key = p.name.toLowerCase();
      if (!seen.has(key)) seen.set(key, { name: p.name, count: 0 });
      seen.get(key).count++;
    }
    return [...seen.values()]
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .map(e => e.name);
  }

  // Ideas for a tab: best rated first, then most bought. Unrated counts as 3; 1-2 stars = low
  function ideas(packs, ratings, tab) {
    const rows = boughtBefore(packs, tab).map(name => {
      const rating = ratings[name] ?? 3;
      return { name, count: timesBought(packs, name), rating, low: rating <= 2 };
    });
    return rows.sort((a, b) => b.rating - a.rating || b.count - a.count);
  }

  // A finished misc pack goes on the list with a reason; other kinds don't
  // Anything used goes on the shopping list; misc also when thrown away
  function autoOnFinish(pack, status) {
    if (pack.kind === "takeaway") return null;
    if (status === "used") return { name: pack.name, auto: "used up" };
    if (status === "thrown_away" && pack.kind === "misc") return { name: pack.name, auto: "thrown away" };
    return null;
  }

  // Misc packs 1 or 2 days out of date, not already on the list (deleted items don't count)
  function autoOutOfDate(packs, items, today) {
    const out = [];
    const seen = new Set();
    for (const p of packs) {
      if (p.status !== "in_fridge" || p.kind !== "misc" || !p.date) continue;
      const days = daysLeft(p.date, today);
      if (days !== -1 && days !== -2) continue;
      const key = p.name.toLowerCase();
      if (seen.has(key)) continue;
      if (items.some(i => i.name.toLowerCase() === key)) continue; // deleted items count too, so a delete sticks
      seen.add(key);
      out.push({ name: p.name, auto: days === -1 ? "1 day out" : "2 days out" });
    }
    return out;
  }

  // Meals v2: rolling days, "had this meal?", part used, takeaway cost
  // Today plus the next 6 days
  function mealDays(today) {
    return [0, 1, 2, 3, 4, 5, 6].map(i => addDays(today, i));
  }

  // A plan still waiting to be marked: a fridge pack, or a takeaway not yet done
  function isWaitingPlan(p) {
    return !!p.plannedFor && (p.status === "in_fridge" || (p.kind === "takeaway" && p.status === "plan"));
  }

  // From this hour, today's waiting plan is asked "Had this meal?" too
  const TONIGHT_HOUR = 17;
  // From this hour today's dinner (midday) is asked "Had this meal?" too
  const DINNER_HOUR = 14;

  // Each sitting that still has a waiting plan and is due to be asked: days 1-3 ago, and today's
  // dinner from DINNER_HOUR and tea from TONIGHT_HOUR. Oldest day first, dinner before tea
  function mealsToAsk(packs, today, hour) {
    const seen = new Map();
    for (const p of packs) {
      if (!isWaitingPlan(p)) continue;
      const left = daysLeft(p.plannedFor, today);
      const mealTime = mealTimeOf(p);
      const past = left >= -3 && left <= -1;
      const tonight = left === 0 && hour != null &&
        (mealTime === "dinner" ? hour >= DINNER_HOUR : hour >= TONIGHT_HOUR);
      if (past || tonight) seen.set(sitKey(p.plannedFor, mealTime), { day: p.plannedFor, mealTime });
    }
    return [...seen.values()].sort((a, b) => {
      if (a.day !== b.day) return a.day < b.day ? -1 : 1;
      return a.mealTime === b.mealTime ? 0 : a.mealTime === "dinner" ? -1 : 1;
    });
  }

  // Whether a day already has a dinner: a dinner food planned, or a dinner meal plan
  function hasDinner(packs, mealPlans, dayIso) {
    return (packs || []).some(p => isWaitingPlan(p) && p.plannedFor === dayIso && mealTimeOf(p) === "dinner") ||
      (mealPlans || []).some(pl => pl.day === dayIso && mealTimeOf(pl) === "dinner");
  }

  // Days 1-3 ago that still have a waiting plan, and today's once it is TONIGHT_HOUR (oldest first)
  function pastToAsk(packs, today, hour) {
    const days = new Set();
    for (const p of packs) {
      if (!isWaitingPlan(p)) continue;
      const left = daysLeft(p.plannedFor, today);
      if (left >= -3 && left <= -1) days.add(p.plannedFor);
      if (left === 0 && hour != null && hour >= TONIGHT_HOUR) days.add(p.plannedFor);
    }
    return [...days].sort();
  }

  // Waiting plans more than 3 days old: these drop off
  function expiredPlans(packs, today) {
    return packs.filter(p => isWaitingPlan(p) && daysLeft(p.plannedFor, today) < -3);
  }

  // Part used: back in the fridge, unplanned, with a 3-day timer (or its own sooner date)
  function partUse(pack, today) {
    const threeDays = addDays(today, 3);
    return {
      ...pack,
      status: "in_fridge",
      partUsed: true,
      plannedFor: null,
      slot: null,
      date: pack.date && pack.date < threeDays ? pack.date : threeDays,
      dateType: pack.dateType || "use_by"
    };
  }

  // What was eaten on a day (for the meals history)
  function mealRecord(day, packs, { takeaway = false, cost = null, mealTime } = {}) {
    const record = {
      day,
      items: packs.map(p => ({ name: p.name, slot: p.slot })),
      takeaway,
      cost: parsePrice(cost)
    };
    if (mealTime === "dinner") record.mealTime = "dinner";
    return record;
  }

  // Takeaways this month: count, and total cost (unknown costs count as 0)
  function takeawaySummary(meals, today) {
    const month = today.slice(0, 7);
    const mine = meals.filter(m => m.takeaway === true && String(m.day).slice(0, 7) === month);
    const total = mine.reduce((sum, m) => sum + (typeof m.cost === "number" ? m.cost : 0), 0);
    return { count: mine.length, total: Math.round(total * 100) / 100 };
  }

  // Printable fridge sheet
  // "0910-1840" from today's ISO date and HH:MM
  function sheetCode(todayIso, hhmm) {
    return todayIso.slice(8, 10) + todayIso.slice(5, 7) + "-" + String(hhmm).replace(":", "");
  }

  const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // "14 Oct" (day and month only)
  function dayMonth(iso) {
    const d = new Date(iso + "T00:00:00Z");
    return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
  }

  function packDateLabel(p) {
    if (!p.date) return `added ${dayMonth(p.added)}`;
    return p.dateType === "best_before" ? `BB ${dayMonth(p.date)}` : `UB ${dayMonth(p.date)}`;
  }

  // Dated packs soonest first (then id), then undated packs oldest added first (then id)
  function sheetOrder(a, b) {
    if (a.date && b.date) return a.date.localeCompare(b.date) || byId(a, b);
    if (a.date) return -1;
    if (b.date) return 1;
    return a.added.localeCompare(b.added) || byId(a, b);
  }

  // Stock check sections: fridge kinds match on kind; the freezer matches on its own status (frozen)
  const STOCK_SECTIONS = [
    { key: "main", label: "Mains", kind: "main" },
    { key: "side", label: "Sides", kind: "side" },
    { key: "veg", label: "Veg", kind: "veg" },
    { key: "misc", label: "Other", kind: "misc" },
    { key: "freezer", label: "Freezer", status: "frozen" },
    { key: "cupboard", label: "Cupboard", kind: "cupboard" }
  ];

  // Section labels for the fridge kinds on the By date list
  const BY_DATE_LABELS = { main: "Mains", side: "Sides", veg: "Veg", misc: "Other" };

  // Packs in each stock check section, soonest first (see sheetOrder)
  function stockSections(packs) {
    return STOCK_SECTIONS.map(def => ({
      key: def.key,
      label: def.label,
      items: (packs || []).filter(p => def.status
        ? p.status === def.status
        : p.status === "in_fridge" && p.kind === def.kind).sort(sheetOrder)
    }));
  }

  // Stock check v2: the same food (name trimmed, any case) is one row. Items come soonest first,
  // so the first pack's name and order are kept. dateLabel lists each date once, e.g. "UB 30 Oct · 1 Nov".
  function stockGroups(items) {
    const groups = new Map();
    for (const p of items || []) {
      const key = p.name.trim().toLowerCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }
    return [...groups.values()].map(packs => {
      const labels = [];
      for (const p of packs) {
        const label = packDateLabel(p);
        if (!labels.includes(label)) labels.push(label);
      }
      const first = labels[0];
      const prefix = first.split(" ")[0];
      const dateLabel = labels
        .map((l, i) => (i === 0 || l.split(" ")[0] !== prefix ? l : l.slice(prefix.length + 1)))
        .join(" · ");
      return { name: packs[0].name.trim(), packs, dateLabel };
    });
  }

  // The packs that go in Stock check: "left" of them stay (the latest ones), the soonest go first
  function stockGone(packs, left) {
    return packs.slice(0, Math.max(0, packs.length - left));
  }

  // Stock check: move a pack to another section (kind), or to the freezer (frozen today).
  // Returns the same pack object when it is already there. Moving out of the freezer keeps the date.
  const STOCK_MOVE_KEYS = ["main", "side", "veg", "misc", "cupboard", "freezer"];
  function stockMove(pack, key, today) {
    if (!STOCK_MOVE_KEYS.includes(key)) throw new Error(`Unknown stock section: ${key}`);
    if (key === "freezer") {
      if (pack.status === "frozen") return pack;
      return { ...pack, status: "frozen", frozen: today };
    }
    if (pack.status === "in_fridge" && pack.kind === key) return pack;
    return { ...pack, kind: key, status: "in_fridge", frozen: null };
  }

  // Stock check: one more of the same food, as a new pack (no id) added today
  function stockCopy(pack, today) {
    return {
      name: pack.name,
      kind: pack.kind,
      date: pack.date ?? null,
      dateType: pack.dateType ?? null,
      status: pack.status,
      added: today,
      left: null,
      frozen: pack.frozen ?? null,
      sub: pack.sub ?? null,
      price: pack.price ?? null
    };
  }

  // Every fridge food (mains, sides, veg, other) in one list, soonest first
  function byDateList(packs) {
    return (packs || [])
      .filter(p => p.status === "in_fridge" && Object.prototype.hasOwnProperty.call(BY_DATE_LABELS, p.kind))
      .sort(sheetOrder)
      .map(pack => ({ pack, section: BY_DATE_LABELS[pack.kind], dateLabel: packDateLabel(pack) }));
  }

  function printSheet(packs, today, { rows = 26 } = {}) {
    const inFridge = (packs || []).filter(p => p.status === "in_fridge" && p.kind !== "takeaway");
    const soonPacks = useSoon(inFridge, today);
    const soonIds = new Set(soonPacks.map(p => p.id));

    const sectionDefs = [
      { key: "soon", title: "⚠️ USE SOON", packs: soonPacks },
      { key: "main", title: "🍖 MAINS", packs: [] },
      { key: "side", title: "🍚 SIDES", packs: [] },
      { key: "veg", title: "🥦 VEG", packs: [] },
      { key: "misc", title: "🧀 MISC", packs: [] }
    ];
    const byKey = Object.fromEntries(sectionDefs.map(s => [s.key, s]));
    for (const p of inFridge) {
      if (soonIds.has(p.id)) continue;
      // The print sheet has no cupboard section, so cupboard packs are left off it
      if (byKey[p.kind]) byKey[p.kind].packs.push(p);
    }
    for (const s of sectionDefs) s.packs.sort(sheetOrder);

    // Fit one column: each header costs 1 slot, the rest go round-robin, then
    // sections with packs left over give back 1 row for their "+N more" line
    function fitColumn(defs) {
      const active = defs.filter(s => s.packs.length > 0);
      const sections = active.map(s => ({ ...s, shown: 0 }));
      let free = rows - sections.length;
      let progress = true;
      while (free > 0 && progress) {
        progress = false;
        for (const s of sections) {
          if (free > 0 && s.shown < s.packs.length) {
            s.shown++;
            free--;
            progress = true;
          }
        }
      }
      return sections.map(s => {
        const partial = s.shown < s.packs.length;
        const count = partial && s.shown > 0 ? s.shown - 1 : s.shown;
        return {
          key: s.key,
          title: s.title,
          rows: s.packs.slice(0, count).map(p => ({ id: p.id, name: p.name, date: packDateLabel(p) })),
          more: s.packs.length - count
        };
      });
    }

    const left = fitColumn([byKey.soon, byKey.main]);
    const right = fitColumn([byKey.side, byKey.veg, byKey.misc]);

    let no = 0;
    for (const sec of [...left, ...right]) {
      sec.rows = sec.rows.map(r => ({ no: String(++no).padStart(2, "0"), ...r }));
    }

    const shown = no;
    const total = inFridge.length;

    // The 7 days after today, like "Mon 12"
    const days = [];
    for (let i = 1; i <= 7; i++) {
      const d = addDays(today, i);
      days.push(formatDate(d).split(" ").slice(0, 2).join(" "));
    }

    return { left, right, days, total, shown };
  }

  // Photo of the printed sheet: which mark wins for one row.
  // U beats P, B beats P, U + B together asks the user to pick.
  function resolveMark(m) {
    if (!m) return null;
    if (m.u && m.b) return "ask";
    if (m.u) return "u";
    if (m.b) return "b";
    if (m.p) return "p";
    return null;
  }

  // Changes found on a sheet photo: every marked row. Food already used / binned / frozen /
  // deleted on a phone since printing comes back as done (nothing to apply).
  function sheetChanges(rows, marks, packs) {
    const byId = new Map((packs || []).map(p => [p.id, p]));
    const out = [];
    for (const row of rows || []) {
      const pack = byId.get(row.id);
      const m = (marks || {})[row.no];
      const mark = resolveMark(m);
      const need = !!(m && m.n);
      if (!mark && !need) continue;
      const gone = !pack || pack.status !== "in_fridge";
      const partAlready = !gone && pack.partUsed && mark === "p" && !need;
      if (gone || partAlready) {
        out.push({ no: row.no, id: row.id, name: row.name, mark, need, done: true, note: "already done" });
        continue;
      }
      let note = "";
      if (mark === "ask") note = "U and B both marked · pick one";
      else if (m.u && m.p && !m.b) note = "U and P both marked → Used";
      out.push({ no: row.no, id: row.id, name: row.name, mark, need, note });
    }
    return out;
  }

  // V2 step 5: sync sign on the Today line
  function syncLabel({ online, waiting }) {
    const sign = online ? "✅ synced" : "📴 offline";
    if (waiting > 0) return online ? `⏳ ${waiting} waiting` : `${sign} · ${waiting} waiting`;
    return sign;
  }

  // V2 step 5: undo is refused when another phone changed (or removed) an item since
  const UNDO_BLOCKED_MSG = "Changed on another phone, can't undo";

  function undoBlocked(ids, current, uid) {
    if (!uid) return false;
    return ids.some(id => {
      const pack = current[id];
      if (!pack) return true;
      return !!pack.updatedBy && pack.updatedBy !== uid;
    });
  }

  // 🔔 What the other people did (step 7c). Only real news: no deletes, edits or plans.
  const SHOP_VERB = "added to the shopping list";
  const MERGE_MS = 10 * 60 * 1000;
  // A backup is kept in the 🔔 list too, so both phones know when the last one was
  const BACKUP_VERB = "backed up";
  const NO_MERGE = ["had", "had a takeaway", BACKUP_VERB];

  // "A", "A and B", "A, B and C"
  function joinNames(names) {
    if (names.length <= 1) return names.join("");
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }

  // What one change means in words ({verb, name}), or null when it is not news
  function activityChange(list, before, after) {
    if (list === "packs") {
      if (!after || after.kind === "takeaway") return null;
      const name = after.name;
      const was = before ? before.status : null;
      const now = after.status;
      if (!before) return now === "in_fridge" || now === "frozen" ? { verb: "added", name } : null;
      if (was === "deleted" || now === "deleted") return null;
      if (!before.partUsed && after.partUsed && now === "in_fridge") return { verb: "used some of", name };
      if (was === now) return null;
      if (now === "used") return { verb: "used", name };
      if (now === "thrown_away") return { verb: "threw away", name };
      if (now === "frozen") return { verb: "froze", name };
      if (was === "frozen" && now === "in_fridge") return { verb: "defrosted", name };
      if ((was === "used" || was === "thrown_away") && now === "in_fridge") return { verb: "put back", name };
      return null;
    }
    if (list === "shop") {
      // Added by hand only: automatic adds (auto set) and ticks are not news
      if (before || !after || after.auto) return null;
      return { verb: SHOP_VERB, name: after.name };
    }
    if (list === "meals") {
      if (before || !after) return null;
      if (after.takeaway === true) return { verb: "had a takeaway", name: "" };
      const names = (after.items || []).map(i => i.name);
      if (names.length === 0) return null;
      return { verb: "had", name: joinNames(names) };
    }
    return null;
  }

  // The 🔔 list: other people's changes, newest first. Same person, same thing,
  // within 10 minutes of each other = one line.
  function activityFeed(entries, me) {
    const sorted = (entries || []).filter(e => e.by !== me).sort((a, b) => b.at - a.at);
    const groups = [];
    let lastAt = 0;
    for (const e of sorted) {
      const last = groups[groups.length - 1];
      if (last && last.by === e.by && last.verb === e.verb && !NO_MERGE.includes(e.verb) && lastAt - e.at <= MERGE_MS) {
        last.names.push(e.name);
      } else {
        groups.push({ by: e.by, verb: e.verb, names: [e.name], at: e.at });
      }
      lastAt = e.at;
    }
    return groups;
  }

  // One line of the 🔔 list, e.g. "Sarah used Leeks and Mince"
  function activityText(group, whoName) {
    const who = whoName || "Someone";
    const list = joinNames(group.names.filter(n => n));
    if (group.verb === SHOP_VERB) return `${who} added ${list} to the shopping list`;
    return [who, group.verb, list].filter(Boolean).join(" ");
  }

  // "just now", "5 min ago", "2 h ago", "yesterday", "3 days ago"
  function timeAgo(at, now) {
    const min = Math.floor((now - at) / 60000);
    if (min < 1) return "just now";
    if (min < 60) return `${min} min ago`;
    const h = Math.floor(min / 60);
    if (h < 24) return `${h} h ago`;
    if (h < 48) return "yesterday";
    return `${Math.floor(h / 24)} days ago`;
  }

  // Lines from other people newer than "seen up to" (ms)
  function unreadCount(entries, me, seenAt) {
    return activityFeed(entries, me).filter(g => g.at > seenAt).length;
  }

  // V2 step 9: backups. The file is plain JSON with every list in it.
  const BACKUP_APP = "food-tracker-v2";
  const BACKUP_LISTS = ["packs", "shop", "meals", "sheets", "ratings", "recipes", "mealPlans", "combos"];
  const NOT_BACKUP = "This isn't a Food Tracker backup file.";
  const BACKUP_EVERY = 5;

  // The backup file: { name, text }
  function backupFile(data, today, madeIso) {
    const body = { app: BACKUP_APP, made: madeIso };
    for (const k of BACKUP_LISTS) body[k] = data[k] || [];
    return { name: `food-backup-${today}.json`, text: JSON.stringify(body, null, 2) };
  }

  // { ok, data } for a good file, or { ok: false, reason } for anything else
  function readBackup(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return { ok: false, reason: NOT_BACKUP };
    }
    if (!data || typeof data !== "object" || data.app !== BACKUP_APP) return { ok: false, reason: NOT_BACKUP };
    const out = { made: data.made };
    for (const k of BACKUP_LISTS) {
      if (data[k] == null) out[k] = [];
      else if (Array.isArray(data[k])) out[k] = data[k];
      else return { ok: false, reason: NOT_BACKUP };
    }
    return { ok: true, data: out };
  }

  // What a restore does to each list: put every saved item back, remove the ones not in the backup
  function restorePlan(current, backup) {
    const plan = {};
    for (const k of BACKUP_LISTS) {
      const put = backup[k] || [];
      // Ratings have no id (they are kept by name), so nothing is removed for them
      if (k === "ratings") {
        plan[k] = { put, remove: [] };
        continue;
      }
      const keep = new Set(put.map(item => item.id));
      const remove = (current[k] || []).filter(item => !keep.has(item.id)).map(item => item.id);
      plan[k] = { put, remove };
    }
    return plan;
  }

  // How many changes (from both phones) happened after the last backup
  function changesSinceBackup(entries, lastBackup) {
    return (entries || []).filter(e => e.verb !== BACKUP_VERB && e.at > (lastBackup || 0)).length;
  }

  // When the last backup was made: the newest "backed up" entry (ms, or null)
  function lastBackupFrom(entries) {
    let last = null;
    for (const e of entries || []) {
      if (e.verb === BACKUP_VERB && (last === null || e.at > last)) last = e.at;
    }
    return last;
  }

  // Ask at 5 changes. After a "No", ask again 5 changes later (until the next backup).
  function backupDue(count, snooze, lastBackup) {
    if (snooze && snooze.lastBackup === lastBackup) return count >= snooze.count + BACKUP_EVERY;
    return count >= BACKUP_EVERY;
  }

  // "Sun 11 Oct" for the local day of a time in ms
  function dayLabel(ms) {
    const d = new Date(ms);
    const pad = n => String(n).padStart(2, "0");
    return formatDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
  }

  // The Settings line
  function lastBackupLabel(ms) {
    if (!ms) return "Never backed up";
    const d = new Date(ms);
    const hhmm = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    return `Last backup: ${dayLabel(ms)}, ${hhmm}`;
  }

  // Meals (V3): a name, fresh foods (checked against the fridge; each can be "some") and other items
  // (cupboard bits, never in the fridge). Saved in the "recipes" list.
  // Tidy what was typed: single spaces, trimmed, capital first letter. "" when blank.
  function tidyName(s) {
    const t = String(s ?? "").replace(/\s+/g, " ").trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
  }

  // Case-insensitive key for a name
  function keyOf(s) {
    return String(s ?? "").trim().toLowerCase();
  }

  // How many packs a fresh food needs: a whole number 1..3 (anything else is 1)
  function clampQty(v) {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? Math.min(3, Math.max(1, n)) : 1;
  }

  // A fresh food as { name, some, qty } (a plain name is an old saved food: not "some", 1 pack)
  function normFresh(f) {
    if (f && typeof f === "object") return { name: String(f.name ?? "").trim(), some: !!f.some, qty: clampQty(f.qty) };
    return { name: String(f ?? "").trim(), some: false, qty: 1 };
  }

  // Any saved meal in the current shape (old ones kept fresh as plain names). null for none.
  function normMeal(r) {
    if (!r) return null;
    return {
      id: r.id,
      name: String(r.name ?? "").trim(),
      fresh: (r.fresh || []).map(normFresh).filter(f => f.name),
      other: (r.other || [])
        .map(o => ({ name: String(o?.name ?? "").trim(), qty: String(o?.qty ?? "").trim() || null }))
        .filter(o => o.name),
      fancy: r.fancy === true
    };
  }

  // Check and tidy a meal being saved: { meal } or { error } for the message to show
  function makeMeal(input, meals) {
    const src = input || {};
    const name = tidyName(src.name);
    if (!name) return { error: "Give the meal a name." };

    const fresh = [];
    const seen = new Set();
    for (const raw of src.fresh || []) {
      const f = normFresh(raw);
      const n = tidyName(f.name);
      if (!n || seen.has(keyOf(n))) continue;
      seen.add(keyOf(n));
      fresh.push({ name: n, some: f.some, qty: f.qty });
    }

    const other = [];
    for (const o of src.other || []) {
      const n = tidyName(o?.name);
      if (!n) continue;
      other.push({ name: n, qty: String(o.qty ?? "").trim() || null });
    }

    if (!fresh.length && !other.length) return { error: "Add at least one food." };

    const hasId = src.id !== undefined && src.id !== null && src.id !== "";
    const dup = (meals || []).find(m =>
      !(hasId && String(m.id) === String(src.id)) && keyOf(tidyName(m.name)) === keyOf(name));
    if (dup) return { error: `You already have ${tidyName(dup.name)}.` };

    const meal = {};
    if (hasId) meal.id = src.id;
    meal.name = name;
    meal.fresh = fresh;
    meal.other = other;
    meal.fancy = src.fancy === true; // the editing form passes the saved star in
    return { meal };
  }

  // Meals starred as "Meals I fancy", A to Z
  function fancyMeals(meals) {
    return (meals || []).filter(m => m.fancy === true)
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }

  // The name to offer as "+ Add new": null when blank or already among the suggestions (any case)
  function newFoodName(typed, suggestions) {
    const t = tidyName(typed);
    if (!t) return null;
    const taken = (suggestions || []).some(s => keyOf(s?.name ?? s) === keyOf(t));
    return taken ? null : t;
  }

  // Shelf slot for a planned pack: its kind when it is a meal slot, else side
  function slotFor(kind) {
    return ["main", "side", "veg", "misc"].includes(kind) ? kind : "side";
  }

  // Free = in the fridge, not planned, not a takeaway
  function isFree(p) {
    return p.status === "in_fridge" && !p.plannedFor && p.kind !== "takeaway";
  }

  // Foods (names, in order) matched to the soonest free pack each, one pack per food.
  // Returns { picks: [{ name, pack }], missing: [names with no free pack] }. Input not changed.
  function pickFoods(names, packs) {
    const used = new Set();
    const picks = [];
    const missing = [];
    for (const name of names) {
      const key = keyOf(name);
      const free = packs
        .filter(p => isFree(p) && !used.has(p.id) && keyOf(p.name) === key)
        .sort((a, b) => {
          if (a.date && b.date) return a.date.localeCompare(b.date) || byId(a, b);
          if (a.date) return -1;
          if (b.date) return 1;
          return byId(a, b);
        });
      if (!free.length) {
        missing.push(name);
        continue;
      }
      used.add(free[0].id);
      picks.push({ name, pack: free[0] });
    }
    return { picks, missing };
  }

  // New planned pack objects for a meal on a day: the soonest free pack per fresh food, not skipped
  function planMeal(meal, packs, dayIso, planId, skip = [], mealTime = "tea") {
    const m = normMeal(meal) || { fresh: [] };
    const skipKeys = new Set((skip || []).map(keyOf));
    const names = [];
    for (const f of m.fresh) {
      if (!skipKeys.has(keyOf(f.name))) for (let i = 0; i < f.qty; i++) names.push(f.name);
    }
    const { picks } = pickFoods(names, packs || []);
    return picks.map(({ pack }) => ({
      ...pack, plannedFor: dayIso, slot: slotFor(pack.kind), mealPlanId: planId, mealTime
    }));
  }

  // Keep a meal plan in step with its meal and the fridge: unplan what is no longer wanted (or
  // doubled), and plan the wanted foods that have a free pack now (e.g. bought since)
  function syncMealPlan(plan, meal, packs, today) {
    const m = normMeal(meal);
    if (!plan || plan.day < today || !m) return { plan: [], unplan: [] };
    const skipKeys = new Set((plan.skip || []).map(keyOf));
    const wanted = m.fresh.filter(f => !skipKeys.has(keyOf(f.name)));
    const qtyByKey = new Map();
    for (const f of wanted) qtyByKey.set(keyOf(f.name), (qtyByKey.get(keyOf(f.name)) || 0) + f.qty);

    // Keep up to qty current packs per food; unplan the extras and the foods no longer wanted
    const current = (packs || []).filter(p => p.mealPlanId === plan.id && p.status === "in_fridge");
    const keptCount = new Map();
    const unplan = [];
    for (const p of current) {
      const key = keyOf(p.name);
      const kept = keptCount.get(key) || 0;
      if (kept < (qtyByKey.get(key) || 0)) keptCount.set(key, kept + 1);
      else unplan.push(unplanPack(p));
    }

    // Plan the packs still short (qty minus those kept) from the free packs
    const missing = [];
    for (const f of wanted) {
      const short = f.qty - (keptCount.get(keyOf(f.name)) || 0);
      for (let i = 0; i < short; i++) missing.push({ name: f.name });
    }
    const planned = planMeal({ fresh: missing }, packs, plan.day, plan.id, [], mealTimeOf(plan));
    return { plan: planned, unplan };
  }

  // What a meal plan's day shows: each fresh food with its pack (or none), skipped and out-of-date
  // flags, the foods still missing, and the other items. null when the meal is gone.
  function mealPlanView(plan, meal, packs) {
    const m = normMeal(meal);
    if (!m) return null;
    const skipKeys = new Set((plan.skip || []).map(keyOf));
    const foods = m.fresh.map(f => {
      const packsHere = (packs || []).filter(p =>
        p.mealPlanId === plan.id && p.status === "in_fridge" && keyOf(p.name) === keyOf(f.name)).slice(0, f.qty);
      const pack = packsHere[0] || null;
      const skipped = skipKeys.has(keyOf(f.name));
      const have = packsHere.length;
      return {
        name: f.name,
        some: f.some,
        qty: f.qty,
        packs: packsHere,
        pack,
        have,
        need: skipped ? 0 : Math.max(0, f.qty - have),
        skipped,
        out: pack ? outByDay(pack, plan.day) : 0
      };
    });
    const missing = [...new Set(foods.filter(f => f.need > 0).map(f => f.name))];
    return {
      id: m.id,
      plan,
      name: m.name,
      foods,
      missing,
      other: m.other,
      warn: missing.length > 0 || foods.some(f => f.out > 0)
    };
  }

  // Names to buy for a meal: missing fresh foods, then other items with their amount
  function mealShopNames(view) {
    return [...view.missing, ...view.other.map(o => o.qty ? o.name + " " + o.qty : o.name)];
  }

  // Meal groups for a day (one per meal plan whose meal exists, in plan order), then single foods
  // that are not part of one of those groups
  function dayGroups(packs, mealPlans, meals, dayIso, mealTime) {
    const day = dayIso;
    const groups = [];
    const planIds = new Set();
    for (const plan of (mealPlans || []).filter(pl => pl.day === day &&
        (mealTime === undefined || mealTimeOf(pl) === mealTime))) {
      const meal = (meals || []).find(m => String(m.id) === String(plan.mealId));
      if (!meal) continue;
      planIds.add(plan.id);
      groups.push({ type: "meal", plan, view: mealPlanView(plan, meal, packs) });
    }
    const singles = dayMeals(packs, day, mealTime)
      .filter(p => !(p.mealPlanId != null && planIds.has(p.mealPlanId)))
      .map(p => ({ type: "pack", pack: p }));
    return [...groups, ...singles];
  }

  // A meal's status on My meals: planned days from today on, else the fresh foods with no free pack
  function mealStatus(meal, mealPlans, packs, today) {
    const planned = [...new Set((mealPlans || [])
      .filter(pl => String(pl.mealId) === String(meal.id) && pl.day >= today)
      .map(pl => pl.day))].sort();
    if (planned.length) return { planned, need: [] };
    const m = normMeal(meal) || { fresh: [] };
    const names = [];
    for (const f of m.fresh) for (let i = 0; i < f.qty; i++) names.push(f.name);
    const { missing } = pickFoods(names, packs || []);
    return { planned: [], need: [...new Set(missing)] };
  }

  // Pack ids of the day's "some" foods (they start as part used on "How much did you use?")
  function partDefaults(packs, mealPlans, meals, dayIso, mealTime) {
    const out = new Set();
    for (const p of packs || []) {
      if (p.plannedFor !== dayIso || p.mealPlanId == null) continue;
      if (mealTime !== undefined && mealTimeOf(p) !== mealTime) continue;
      const plan = (mealPlans || []).find(pl => String(pl.id) === String(p.mealPlanId));
      if (!plan) continue;
      const meal = normMeal((meals || []).find(m => String(m.id) === String(plan.mealId)));
      if (!meal) continue;
      if (meal.fresh.some(f => f.some && keyOf(f.name) === keyOf(p.name))) out.add(p.id);
    }
    return out;
  }

  // Meal plans more than 3 days old: these drop off
  function expiredMealPlans(mealPlans, today) {
    return (mealPlans || []).filter(pl => daysLeft(pl.day, today) < -3);
  }

  // Names (first spelling, no repeats) not already to get on the shopping list
  function recipeShopList(names, shopItems) {
    const onList = new Set((shopItems || [])
      .filter(i => !i.got && !i.del)
      .map(i => String(i.name ?? "").trim().toLowerCase()));
    const seen = new Set();
    const out = [];
    for (const n of names || []) {
      const t = String(n ?? "").trim();
      const key = t.toLowerCase();
      if (!t || seen.has(key) || onList.has(key)) continue;
      seen.add(key);
      out.push(t);
    }
    return out;
  }

  // Ideas & feedback (Settings): one note, cleaned. Blank text = null (nothing to save).
  // Type is "problem" or "idea"; anything else is an idea.
  function makeFeedback(text, type, { by, name, version, at } = {}) {
    const clean = String(text ?? "").trim();
    if (!clean) return null;
    return { text: clean, type: type === "problem" ? "problem" : "idea", by: by ?? null, name: name ?? null, version: version ?? null, at: at ?? null };
  }

  // One plain list to paste into a Claude chat, newest first
  function feedbackText(items, version) {
    if (!items || items.length === 0) return "";
    const sorted = [...items].sort((a, b) => b.at - a.at);
    const count = sorted.length === 1 ? "1 note" : `${sorted.length} notes`;
    const lines = [`Food Tracker ideas & feedback (app ${version}), ${count}:`];
    for (const f of sorted) {
      const kind = f.type === "problem" ? "Problem" : "Idea";
      const when = f.at ? dayLabel(f.at) : "";
      const who = [when, f.name, f.version].filter(Boolean).join(", ");
      const text = String(f.text).replace(/\s*\n\s*/g, " ");
      lines.push(who ? `- ${kind}: ${text} (${who})` : `- ${kind}: ${text}`);
    }
    return lines.join("\n");
  }

  // Meals page, Use soon: the in-fridge foods that go off in 3 days or less (out of date too), soonest first
  function mealsUseSoon(packs, today) {
    return packs
      .filter(p => p.status === "in_fridge" && p.date && daysLeft(p.date, today) <= 3)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
      .map(p => ({ id: p.id, name: p.name, date: p.date, days: daysLeft(p.date, today), plannedFor: p.plannedFor || null }));
  }

  // Export
  const FT = {
    shopMatches,
    shopMerge,
    shopLabel,
    foldShopRepeats,
    searchPacks,
    addedToday,
    addedNoDate,
    addedLater,
    dateTag,
    addDays,
    daysLeft,
    mealsUseSoon,
    formatDate,
    parseDDMM,
    wrongYearFixes,
    parseDays,
    countdown,
    colour,
    ageLabel,
    addedLine,
    isOld,
    makePacks,
    editPack,
    markUsed,
    markThrown,
    freeze,
    defrost,
    markDeleted,
    deletedList,
    expiredDeletes,
    cards,
    fridgeView,
    useSoon,
    freezeAge,
    freezerList,
    usedSummary,
    STARTERS,
    KINDS,
    kindLabel,
    sheetLine,
    usuals,
    rememberedNoDate,
    rememberedKind,
    searchFoods,
    suggestFoods,
    boughtCount,
    quickFillRow,
    parseQuickFill,
    CLAUDE_PROMPT,
    weekDays,
    mealPick,
    planPack,
    unplanPack,
    outByDay,
    makeTakeaway,
    dayMeals,
    dayGroups,
    mealIdeas,
    savedMealIdeas,
    pairKey,
    comboKey,
    comboDishes,
    comboPairs,
    comboFoods,
    aiComboText,
    aiComboPrompt,
    aiComboRequest,
    aiDinnerRequest,
    parseAiDinner,
    foodRole,
    pairRole,
    aiReplyText,
    aiAllowedFoods,
    boughtFoods,
    parseAiCombos,
    stockWhen,
    comboGroups,
    newComboRows,
    tonightIdeas,
    dayIdeas,
    weekPlan,
    weekIdeas,
    ideaDays,
    moveDayPlan,
    ideaWarn,
    slotFor,
    tidyName,
    normMeal,
    makeMeal,
    fancyMeals,
    stockSections,
    stockGroups,
    stockGone,
    stockMove,
    stockCopy,
    byDateList,
    packDateLabel,
    newFoodName,
    planMeal,
    syncMealPlan,
    mealPlanView,
    mealShopNames,
    mealStatus,
    partDefaults,
    expiredMealPlans,
    recipeShopList,
    shopOrder,
    expiredShopDeletes,
    shopGoneIn,
    timesBought,
    boughtBefore,
    ideas,
    autoOnFinish,
    autoOutOfDate,
    mealDays,
    TONIGHT_HOUR,
    DINNER_HOUR,
    mealTimeOf,
    sitKey,
    sitOf,
    hasDinner,
    mealsToAsk,
    pastToAsk,
    expiredPlans,
    partUse,
    mealRecord,
    takeawaySummary,
    sheetCode,
    printSheet,
    resolveMark,
    sheetChanges,
    syncLabel,
    UNDO_BLOCKED_MSG,
    undoBlocked,
    activityChange,
    activityFeed,
    activityText,
    timeAgo,
    unreadCount,
    BACKUP_EVERY,
    backupFile,
    readBackup,
    restorePlan,
    changesSinceBackup,
    lastBackupFrom,
    BACKUP_VERB,
    backupDue,
    dayLabel,
    lastBackupLabel,
    makeFeedback,
    feedbackText
  };

  if (typeof module !== "undefined") {
    module.exports = FT;
  } else {
    window.FT = FT;
  }
})();
