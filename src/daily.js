// Daily puzzles + local leaderboard ("board").
//
// Two puzzles per day (seeded deterministically by YYYY-MM-DD):
//   #1 ⚡ Quick Bridge    — modern household names, open category, ~45–105y gap (par 1–2)
//   #2 🔥 Daily Challenge — day-of-week rotating format:
//        Mon: Modern Bridge (open, longer gap)
//        Tue: Category Spotlight (Women / Writers, alternating weeks)
//        Wed: Pure Era Cover (no preloaded endpoints — pure year window optimization)
//        Thu: Category Spotlight (Scientists / Artists, alternating weeks)
//        Fri: Historical Leap (Medieval / Early Modern bridge, open)
//        Sat: Weekend Epic (170–250y gap, open, par 3–5)
//        Sun: Classic Category (Philosophers / Rulers, alternating weeks)
//
// Pure logic lives here and is unit-tested (tests/daily.test.mjs). Storage is
// injectable everywhere so the localStorage board can later be swapped for a
// server-backed one without touching the UI.

import { WELL_KNOWN } from "./data/wellknown.js";

export function dateKeyOf(d = new Date()) {
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseDateKey(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateKey));
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

// UTC day-of-week (0 = Sun .. 6 = Sat) for a YYYY-MM-DD key so every player
// worldwide gets the exact same daily theme for a given dateKey.
export function dayOfWeekOf(dateKey) {
  const dt = parseDateKey(dateKey);
  return dt ? dt.getUTCDay() : 0;
}

export function weekIndexOf(dateKey) {
  const dt = parseDateKey(dateKey);
  return dt ? Math.floor(dt.getTime() / (7 * 86400 * 1000)) : 0;
}

// Last `count` YYYY-MM-DD keys ending at `todayKey` (most recent first).
export function recentDateKeys(todayKey, count = 14) {
  const dt = parseDateKey(todayKey);
  if (!dt) return [todayKey];
  const out = [];
  const p = n => String(n).padStart(2, "0");
  for (let i = 0; i < count; i++) {
    const d = new Date(dt.getTime() - i * 86400 * 1000);
    out.push(`${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`);
  }
  return out;
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CATEGORY_DIFFICULTY = ["writers", "artists", "women", "scientists", "philosophers", "rulers"];

export function eraOf(birth) {
  if (birth < 500) return "ancient";
  if (birth < 1500) return "medieval";
  if (birth < 1800) return "earlyModern";
  if (birth < 1950) return "modern";
  return "contemporary";
}

export const MAX_HUMAN_LIFESPAN = 120;

// Cached per-presentYear normalized pool & category indices for fast (<2ms) generation.
const indexCache = new Map();

export function wellKnownPool(presentYear) {
  return getPoolIndex(presentYear).pool;
}

function getPoolIndex(presentYear) {
  if (indexCache.has(presentYear)) return indexCache.get(presentYear);
  const pool = [];
  const byId = new Map();
  for (const raw of WELL_KNOWN) {
    const isAlive = raw.death == null;
    if (isAlive && raw.birth < presentYear - 115) continue;
    const death = isAlive ? presentYear : raw.death;
    const life = death - raw.birth;
    if (life < 0 || life > MAX_HUMAN_LIFESPAN) continue;
    const p = { ...raw, death, alive: isAlive, cats: raw.cats || [] };
    pool.push(p);
    byId.set(p.id, p);
  }
  const deadPool = pool.filter(p => !p.alive);
  const candsByMode = new Map();
  const candsFor = (mode) => {
    if (!candsByMode.has(mode)) {
      candsByMode.set(
        mode,
        pool.filter(p => !mode || p.cats.includes(mode)).sort((a, b) => a.birth - b.birth)
      );
    }
    return candsByMode.get(mode);
  };
  const idx = { pool, deadPool, byId, candsFor };
  if (indexCache.size > 4) indexCache.clear();
  indexCache.set(presentYear, idx);
  return idx;
}

// Fast lookup of a person in WELL_KNOWN (used for local category fast-path & pinning).
const rawByIdGlobal = new Map(WELL_KNOWN.map(p => [p.id, p]));
export function wellKnownById(qid) {
  return rawByIdGlobal.get(qid) ?? null;
}

// Minimum number of people needed to cover [s, e] from `sortedCands` (already
// category-filtered, sorted by birth) — greedy interval cover, provably optimal.
// Optionally excludes one QID (used for redundancy / bottleneck checks).
function minBridgersSorted(s, e, sortedCands, skipId = null) {
  if (e <= s) return 0;
  let point = s, used = 0, i = 0, reach = s;
  while (point < e) {
    while (i < sortedCands.length && sortedCands[i].birth <= point) {
      const c = sortedCands[i++];
      if (skipId && c.id === skipId) continue;
      if (c.death > reach) reach = c.death;
    }
    if (reach <= point) return Infinity;
    point = reach;
    used++;
    if (used > 100) return Infinity;
  }
  return used;
}

// Greedy optimal cover returning the chosen people (for redundancy check).
function greedyCoverIds(s, e, sortedCands) {
  if (e <= s) return [];
  const chosen = [];
  let point = s, i = 0, best = null;
  while (point < e) {
    while (i < sortedCands.length && sortedCands[i].birth <= point) {
      const c = sortedCands[i++];
      if (!best || c.death > best.death) best = c;
    }
    if (!best || best.death <= point) return null;
    chosen.push(best.id);
    point = best.death;
    if (chosen.length > 100) return null;
  }
  return chosen;
}

export function minBridgers(s, e, pool, mode = null) {
  const cands = pool
    .filter(p => (!mode || p.cats.includes(mode)) && p.birth < e && p.death > s)
    .sort((a, b) => a.birth - b.birth);
  return minBridgersSorted(s, e, cands);
}

// Count distinct candidates overlapping (s, e) — measures human solvability margin.
function countOverlapping(s, e, sortedCands, excludeIds) {
  let count = 0;
  for (const c of sortedCands) {
    if (c.birth >= e) break;
    if (c.death > s && (!excludeIds || !excludeIds.has(c.id))) count++;
  }
  return count;
}

// Check that the gap isn't dependent on a single irreplaceable bottleneck person.
function hasRedundancy(s, e, sortedCands) {
  const cover = greedyCoverIds(s, e, sortedCands);
  if (!cover || cover.length === 0) return false;
  // Removing the first chosen bridger should still leave the gap bridgeable
  return minBridgersSorted(s, e, sortedCands, cover[0]) < Infinity;
}

function shuffled(rng, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function inBand(p, band) {
  return p.birth >= (band.minBirth ?? -Infinity) && p.birth < (band.maxBirth ?? Infinity);
}

// --------------------------------------------------------- day-of-week specs
// Puzzle #2 follows a weekly rhythm so every day feels distinct.
export function challengeSpecFor(dateKey) {
  const dow = dayOfWeekOf(dateKey);
  const week = weekIndexOf(dateKey);
  switch (dow) {
    case 1: // Monday
      return {
        dayName: "Monday", theme: "Modern Bridge", icon: "🌉", type: "pair", mode: null,
        band: { minBirth: 1750, maxBirth: 1950 },
        attempts: [
          { minGap: 115, maxGap: 170, minPar: 2, maxPar: 3, minSl: 70, minMargin: 8, requireRedundancy: true },
          { minGap: 80, maxGap: 185, minPar: 2, maxPar: 4, minSl: 40, minMargin: 4, requireRedundancy: false },
          { minGap: 25, maxGap: 200, minPar: 1, maxPar: 6, minSl: 0, minMargin: 1, requireRedundancy: false },
        ],
      };
    case 2: { // Tuesday
      const mode = week % 2 === 0 ? "women" : "writers";
      return {
        dayName: "Tuesday",
        theme: mode === "women" ? "Women of History" : "Writers' Chain",
        icon: mode === "women" ? "♀" : "✍️",
        type: "pair", mode,
        band: { minBirth: 1500, maxBirth: 1930 },
        attempts: [
          { minGap: 70, maxGap: 135, minPar: 2, maxPar: 3, minSl: 50, minMargin: 5, requireRedundancy: true },
          { minGap: 45, maxGap: 165, minPar: 1, maxPar: 4, minSl: 25, minMargin: 3, requireRedundancy: false },
          { minGap: 15, maxGap: 200, minPar: 1, maxPar: 8, minSl: 0, minMargin: 1, requireRedundancy: false },
        ],
      };
    }
    case 3: // Wednesday
      return {
        dayName: "Wednesday", theme: "Era Cover", icon: "📅", type: "era", mode: null,
        eraRanges: { minStart: 1500, maxStart: 1870, step: 10, widths: [120, 130, 140, 150, 160] },
        minPar: 2, maxPar: 4, minMargin: 10,
      };
    case 4: { // Thursday
      const mode = week % 2 === 0 ? "scientists" : "artists";
      return {
        dayName: "Thursday",
        theme: mode === "scientists" ? "Scientists' Chain" : "Artists' Chain",
        icon: mode === "scientists" ? "🔬" : "🎨",
        type: "pair", mode,
        band: { minBirth: 1500, maxBirth: 1930 },
        attempts: [
          { minGap: 70, maxGap: 135, minPar: 2, maxPar: 3, minSl: 50, minMargin: 5, requireRedundancy: true },
          { minGap: 45, maxGap: 165, minPar: 1, maxPar: 4, minSl: 25, minMargin: 3, requireRedundancy: false },
          { minGap: 15, maxGap: 200, minPar: 1, maxPar: 8, minSl: 0, minMargin: 1, requireRedundancy: false },
        ],
      };
    }
    case 5: // Friday
      return {
        dayName: "Friday", theme: "Historical Leap", icon: "🏛️", type: "pair", mode: null,
        band: { minBirth: 1000, maxBirth: 1680 },
        attempts: [
          { minGap: 95, maxGap: 165, minPar: 2, maxPar: 4, minSl: 50, minMargin: 6, requireRedundancy: true },
          { minGap: 55, maxGap: 185, minPar: 1, maxPar: 5, minSl: 25, minMargin: 3, requireRedundancy: false },
          { minGap: 15, maxGap: 220, minPar: 1, maxPar: 8, minSl: 0, minMargin: 1, requireRedundancy: false },
        ],
      };
    case 6: // Saturday
      return {
        dayName: "Saturday", theme: "Weekend Epic", icon: "⚔️", type: "pair", mode: null,
        band: { minBirth: 1450, maxBirth: 1900 },
        attempts: [
          { minGap: 165, maxGap: 250, minPar: 3, maxPar: 5, minSl: 65, minMargin: 10, requireRedundancy: true },
          { minGap: 120, maxGap: 260, minPar: 2, maxPar: 6, minSl: 35, minMargin: 5, requireRedundancy: false },
          { minGap: 40, maxGap: 260, minPar: 1, maxPar: 8, minSl: 0, minMargin: 1, requireRedundancy: false },
        ],
      };
    default: { // Sunday (dow === 0)
      const mode = week % 2 === 0 ? "philosophers" : "rulers";
      return {
        dayName: "Sunday",
        theme: mode === "philosophers" ? "Philosophers' Chain" : "Rulers' Chain",
        icon: mode === "philosophers" ? "🤔" : "👑",
        type: "pair", mode,
        band: { minBirth: -500, maxBirth: 1650 },
        attempts: [
          { minGap: 65, maxGap: 150, minPar: 2, maxPar: 4, minSl: 35, minMargin: 4, requireRedundancy: true },
          { minGap: 40, maxGap: 180, minPar: 1, maxPar: 5, minSl: 15, minMargin: 2, requireRedundancy: false },
          { minGap: 15, maxGap: 220, minPar: 1, maxPar: 8, minSl: 0, minMargin: 1, requireRedundancy: false },
        ],
      };
    }
  }
}

const QUICK_SPEC = {
  theme: "Quick Bridge", icon: "⚡", type: "pair", mode: null,
  band: { minBirth: 1600, maxBirth: 1920 },
  attempts: [
    // Household names from ~1600+, dead endpoints, ~85–135y gap, par 2–3, rich solvability
    { minGap: 85, maxGap: 135, minPar: 2, maxPar: 3, minSl: 65, minMargin: 10, requireRedundancy: true, allowAliveEnd: false },
    { minGap: 65, maxGap: 150, minPar: 2, maxPar: 3, minSl: 40, minMargin: 6, requireRedundancy: false, allowAliveEnd: false },
    { minGap: 40, maxGap: 165, minPar: 1, maxPar: 4, minSl: 20, minMargin: 2, requireRedundancy: false, allowAliveEnd: true },
    { minGap: 15, maxGap: 185, minPar: 1, maxPar: 6, minSl: 0, minMargin: 1, requireRedundancy: false, allowAliveEnd: true },
  ],
};

function pickPair(rng, idx, band, mode, opts, excludeIds) {
  const {
    minGap, maxGap, minPar = 1, maxPar = 6,
    minSl = 0, minMargin = 1, requireRedundancy = false,
    allowAliveEnd = false,
    maxAnchors = 60, maxEndsPerAnchor = 25,
  } = opts;
  const cands = idx.candsFor(mode);
  const anchors = idx.deadPool.filter(p =>
    inBand(p, band) &&
    (p.sl ?? 0) >= minSl &&
    (!mode || p.cats.includes(mode)) &&
    (!excludeIds || !excludeIds.has(p.id))
  );
  if (!anchors.length) return null;

  const endSource = allowAliveEnd ? idx.pool : idx.deadPool;
  const eligibleEnds = endSource.filter(p =>
    (p.sl ?? 0) >= minSl &&
    (!mode || p.cats.includes(mode)) &&
    (!excludeIds || !excludeIds.has(p.id))
  );

  for (const anchor of shuffled(rng, anchors).slice(0, maxAnchors)) {
    const aDeath = anchor.death;
    const ends = eligibleEnds.filter(p => {
      if (p.id === anchor.id) return false;
      const gap = p.birth - aDeath;
      return gap >= minGap && gap <= maxGap && p.death > p.birth;
    });
    if (!ends.length) continue;
    for (const end of shuffled(rng, ends).slice(0, maxEndsPerAnchor)) {
      const gapStart = aDeath;
      const gapEnd = end.birth;
      const par = minBridgersSorted(gapStart, gapEnd, cands);
      if (par < minPar || par > maxPar) continue;
      if (minMargin > 1) {
        const margin = countOverlapping(gapStart, gapEnd, cands, new Set([anchor.id, end.id]));
        if (margin < minMargin) continue;
      }
      if (requireRedundancy && !hasRedundancy(gapStart, gapEnd, cands)) continue;
      return { anchor, end, par };
    }
  }
  return null;
}

function pickEraWindow(rng, idx, spec) {
  const cands = idx.candsFor(spec.mode);
  const { minStart, maxStart, step, widths } = spec.eraRanges;
  const windows = [];
  for (let s = minStart; s <= maxStart; s += step) {
    for (const w of widths) {
      const e = s + w;
      if (e > 2015) continue;
      windows.push([s, e]);
    }
  }
  for (const [s, e] of shuffled(rng, windows)) {
    const par = minBridgersSorted(s, e, cands);
    if (par < spec.minPar || par > spec.maxPar) continue;
    if (countOverlapping(s, e, cands) < spec.minMargin) continue;
    if (!hasRedundancy(s, e, cands)) continue;
    return { startYear: s, endYear: e, par };
  }
  // Relaxed fallback: any bridgeable 120y window in [1750, 2000]
  for (const [s, e] of shuffled(rng, windows)) {
    const par = minBridgersSorted(s, e, cands);
    if (par >= 1 && par <= 8) return { startYear: s, endYear: e, par };
  }
  return null;
}

function pairToPuzzle(n, kind, spec, picked) {
  const { anchor, end, par } = picked;
  const gapStart = anchor.death;
  const gapEnd = end.birth;
  return {
    n,
    kind,
    type: "pair",
    theme: spec.theme,
    icon: spec.icon,
    mode: spec.mode ?? null,
    anchorId: anchor.id,
    endId: end.id,
    anchorLabel: anchor.label,
    endLabel: end.label,
    anchorBirth: anchor.birth,
    anchorDeath: anchor.death,
    endBirth: end.birth,
    endDeath: end.death,
    startYear: anchor.birth,
    endYear: end.death,
    gapStart,
    gapEnd,
    gap: gapEnd - gapStart,
    span: end.death - anchor.birth,
    par,
  };
}

function lastResortPair(idx, band, mode, excludeIds) {
  const cands = idx.candsFor(mode);
  const anchors = idx.deadPool
    .filter(a => inBand(a, band) && (!mode || a.cats.includes(mode)) && !excludeIds?.has(a.id))
    .slice(0, 120);
  const ends = idx.pool
    .filter(e => (!mode || e.cats.includes(mode)) && !excludeIds?.has(e.id));
  let best = null;
  for (const anchor of anchors) {
    let checked = 0;
    for (const end of ends) {
      if (end.id === anchor.id) continue;
      const gap = end.birth - anchor.death;
      if (gap <= 0 || gap > 220) continue;
      if (++checked > 30) break;
      const par = minBridgersSorted(anchor.death, end.birth, cands);
      if (par <= 12 && (!best || gap > best.gap)) {
        best = { anchor, end, par, gap };
      }
    }
  }
  return best;
}

const puzzleCache = new Map();

export function dailyPuzzles(dateKey, presentYear = new Date().getFullYear()) {
  const ck = `${dateKey}|${presentYear}`;
  if (puzzleCache.has(ck)) return puzzleCache.get(ck);
  const out = buildDailyPuzzles(dateKey, presentYear);
  if (puzzleCache.size > 90) puzzleCache.clear();
  puzzleCache.set(ck, out);
  return out;
}

function buildDailyPuzzles(dateKey, presentYear) {
  const rng = mulberry32(hashStr(`v2|${dateKey}`));
  const idx = getPoolIndex(presentYear);
  const usedIds = new Set();

  // #1 ⚡ Quick Bridge
  let quickPicked = null;
  for (const opts of QUICK_SPEC.attempts) {
    quickPicked = pickPair(rng, idx, QUICK_SPEC.band, QUICK_SPEC.mode, opts, usedIds);
    if (quickPicked) break;
  }
  if (!quickPicked) quickPicked = lastResortPair(idx, QUICK_SPEC.band, null, usedIds);
  if (!quickPicked) throw new Error(`well-known table too small to build daily Quick Bridge (${dateKey})`);
  usedIds.add(quickPicked.anchor.id);
  usedIds.add(quickPicked.end.id);
  const p1 = pairToPuzzle(1, "quick", QUICK_SPEC, quickPicked);

  // #2 🔥 Daily Challenge (day-of-week rotating theme)
  const spec = challengeSpecFor(dateKey);
  let p2 = null;
  if (spec.type === "era") {
    const win = pickEraWindow(rng, idx, spec);
    if (win) {
      p2 = {
        n: 2,
        kind: "challenge",
        type: "era",
        theme: spec.theme,
        icon: spec.icon,
        mode: spec.mode ?? null,
        anchorId: null,
        endId: null,
        anchorLabel: null,
        endLabel: null,
        anchorBirth: null,
        anchorDeath: null,
        endBirth: null,
        endDeath: null,
        startYear: win.startYear,
        endYear: win.endYear,
        gapStart: win.startYear,
        gapEnd: win.endYear,
        gap: win.endYear - win.startYear,
        span: win.endYear - win.startYear,
        par: win.par,
      };
    }
  }
  if (!p2) {
    let chalPicked = null;
    for (const opts of (spec.attempts || QUICK_SPEC.attempts)) {
      chalPicked = pickPair(rng, idx, spec.band || { minBirth: 1400, maxBirth: 1950 }, spec.mode, opts, usedIds);
      if (chalPicked) break;
    }
    let effectiveSpec = spec;
    if (!chalPicked) {
      chalPicked = lastResortPair(idx, spec.band || { minBirth: -500, maxBirth: 1950 }, spec.mode, usedIds);
      if (!chalPicked && spec.mode) {
        chalPicked = lastResortPair(idx, { minBirth: -500, maxBirth: 1950 }, null, usedIds);
        effectiveSpec = { ...spec, mode: null };
      }
    }
    if (!chalPicked) throw new Error(`well-known table too small to build daily Challenge (${dateKey})`);
    p2 = pairToPuzzle(2, "challenge", effectiveSpec, chalPicked);
  }

  return [p1, p2];
}

// Challenge def for starting one daily puzzle.
export function dailyDef(dateKey, p) {
  return {
    custom: true,
    key: `daily-${dateKey}-${p.n}`,
    name: `${p.icon} ${p.theme}`,
    mode: p.mode ?? null,
    anchorId: p.anchorId ?? null,
    endId: p.endId ?? null,
    startYear: p.startYear,
    endYear: p.endYear,
    par: p.par ?? null,
    daily: {
      dateKey,
      n: p.n,
      kind: p.kind,
      type: p.type,
      theme: p.theme,
      icon: p.icon,
      par: p.par ?? null,
      gap: p.gap ?? null,
      anchorLabel: p.anchorLabel ?? null,
      endLabel: p.endLabel ?? null,
      anchorBirth: p.anchorBirth ?? null,
      anchorDeath: p.anchorDeath ?? null,
      endBirth: p.endBirth ?? null,
      endDeath: p.endDeath ?? null,
    },
  };
}

// The next puzzle in today's pair (null after #2).
export function nextDaily(puzzles, n) {
  return puzzles.find(p => p.n === n + 1) ?? null;
}

// Medal comparing player's bridgers added against the puzzle's par.
export function dailyMedal(bridgers, par) {
  if (par == null || par <= 0) return { icon: "🏅", label: "Solved" };
  if (bridgers < par) return { icon: "🌟", label: "Beat par!" };
  if (bridgers === par) return { icon: "🥇", label: "Par!" };
  if (bridgers === par + 1) return { icon: "🥈", label: "Par +1" };
  return { icon: "🥉", label: `Par +${bridgers - par}` };
}

// Spoiler-free Wordle-style share text for a completed daily puzzle.
export function formatDailyShare(dateKey, puzzle, { bridgers, ms }) {
  const medal = dailyMedal(bridgers, puzzle.par);
  const title = puzzle.type === "era"
    ? `${puzzle.icon} ${puzzle.theme} (${puzzle.startYear}–${puzzle.endYear})`
    : `${puzzle.icon} ${puzzle.theme} · ${puzzle.anchorLabel} → ${puzzle.endLabel}`;
  const parStr = puzzle.par != null ? ` (par ${puzzle.par})` : "";
  const unit = bridgers === 1 ? "bridger" : "bridgers";
  const timeStr = ms != null ? ` · ${fmtMs(ms)}` : "";
  return `🕰️ Timeline Total Cover — ${dateKey}\n${title}\n${medal.icon} ${bridgers} ${unit}${parStr}${timeStr}`;
}

// ------------------------------------------------------------- leaderboard
// Best-only board (v2): one entry per (dateKey, n) — fewest bridgers added
// wins, ties broken by solve time.

const BOARD_KEY = "ttc-daily-board-v2";
const NAME_KEY = "ttc-player-name";

function defaultStorage() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}

export function loadBoard(storage) {
  const s = storage ?? defaultStorage();
  if (!s) return { entries: [] };
  try {
    const b = JSON.parse(s.getItem(BOARD_KEY) || "{}");
    return { entries: Array.isArray(b.entries) ? b.entries : [] };
  } catch { return { entries: [] }; }
}

function scoreOf(entry) {
  return entry.bridgers ?? entry.people ?? Infinity;
}

// Submit one finished run. Returns { board, improved } — improved=true when
// this run beat the stored best (or there was none).
export function submitResult(board, entry, storage) {
  const bridgers = entry.bridgers ?? entry.people;
  const e = {
    id: `r${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
    at: Date.now(),
    name: "Player",
    ...entry,
    bridgers,
  };
  const idx = board.entries.findIndex(x => x.dateKey === e.dateKey && x.n === e.n);
  let entries, improved;
  if (idx >= 0) {
    const old = board.entries[idx];
    const newScore = scoreOf(e), oldScore = scoreOf(old);
    improved = newScore < oldScore || (newScore === oldScore && e.ms < old.ms);
    entries = improved ? board.entries.map((x, i) => (i === idx ? e : x)) : board.entries;
  } else {
    entries = [...board.entries, e];
    improved = true;
  }
  const next = { entries };
  const s = storage ?? defaultStorage();
  if (s) { try { s.setItem(BOARD_KEY, JSON.stringify(next)); } catch { /* private mode */ } }
  return { board: next, improved };
}

export function boardFor(board, dateKey, n) {
  const es = board.entries.filter(e => e.dateKey === dateKey && e.n === n);
  if (!es.length) return [];
  const best = es.reduce((a, b) => {
    const sa = scoreOf(a), sb = scoreOf(b);
    return (sb < sa || (sb === sa && b.ms < a.ms)) ? b : a;
  });
  return [best];
}

export function bestFor(board, dateKey, n) {
  return boardFor(board, dateKey, n)[0] ?? null;
}

// Consecutive days solved (at least 1 daily puzzle solved per day) ending at
// todayKey, or ending at yesterday if today hasn't been played yet.
export function dailyStreak(board, todayKey) {
  const solvedDays = new Set(board.entries.map(e => e.dateKey));
  const dt = parseDateKey(todayKey);
  if (!dt) return 0;
  const p = n => String(n).padStart(2, "0");
  const keyAt = (offsetDays) => {
    const d = new Date(dt.getTime() - offsetDays * 86400 * 1000);
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
  };
  let offset = solvedDays.has(keyAt(0)) ? 0 : 1;
  let streak = 0;
  while (solvedDays.has(keyAt(offset))) {
    streak++;
    offset++;
  }
  return streak;
}

// Player display name (non-blocking — editable inline in Leaderboard).
export function getPlayerName(storage) {
  const s = storage ?? defaultStorage();
  if (!s) return "Player";
  try { return s.getItem(NAME_KEY) || "Player"; } catch { return "Player"; }
}

export function setPlayerName(name, storage) {
  const clean = String(name || "").trim().slice(0, 32) || "Player";
  const s = storage ?? defaultStorage();
  if (s) { try { s.setItem(NAME_KEY, clean); } catch { /* ignore */ } }
  return clean;
}

// Backward-compatible alias (non-blocking).
export function playerName(storage) {
  return getPlayerName(storage);
}

export function fmtMs(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}
