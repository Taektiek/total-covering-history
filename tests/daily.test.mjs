// Unit tests for the daily puzzles + leaderboard (src/daily.js). Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES } from "../src/lib.js";
import { WELL_KNOWN } from "../src/data/wellknown.js";
import {
  dateKeyOf, dayOfWeekOf, recentDateKeys, dailyPuzzles, dailyDef, nextDaily,
  challengeSpecFor, dailyMedal, formatDailyShare, dailyStreak,
  eraOf, wellKnownPool, minBridgers,
  loadBoard, submitResult, boardFor, bestFor, getPlayerName, setPlayerName, fmtMs,
} from "../src/daily.js";

function memStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
}

const PRESENT = 2026;
const byId = new Map(WELL_KNOWN.map(p => [p.id, p]));

// ------------------------------------------------------------ generation

test("dailyPuzzles is deterministic per date", () => {
  assert.deepEqual(dailyPuzzles("2026-12-16", PRESENT), dailyPuzzles("2026-12-16", PRESENT));
});

test("WELL_KNOWN has clean dates and no impossible lifespans", () => {
  for (const p of WELL_KNOWN) {
    if (p.death != null) {
      assert.ok(p.death >= p.birth, `${p.label} (${p.id}) has negative lifespan ${p.birth}..${p.death}`);
      assert.ok(p.death - p.birth <= 125, `${p.label} (${p.id}) has lifespan >125y: ${p.birth}..${p.death}`);
    } else {
      assert.ok(p.birth >= PRESENT - 120, `${p.label} (${p.id}) marked alive with birth ${p.birth}`);
    }
  }
});

test("dailyPuzzles varies across dates", () => {
  const seen = new Set();
  for (let d = 1; d <= 28; d++) {
    const key = `2026-03-${String(d).padStart(2, "0")}`;
    seen.add(JSON.stringify(dailyPuzzles(key, PRESENT).map(p => [p.anchorId, p.endId, p.startYear, p.endYear])));
  }
  assert.ok(seen.size >= 20, `expected diverse puzzles across 28 dates, got ${seen.size}`);
});

test("two puzzles per day: Quick Bridge + Day-of-Week Challenge across a full month", () => {
  const pool = wellKnownPool(PRESENT);
  const seenThemes = new Set();
  for (let d = 1; d <= 28; d++) {
    const key = `2026-05-${String(d).padStart(2, "0")}`;
    const puzzles = dailyPuzzles(key, PRESENT);
    assert.equal(puzzles.length, 2);
    assert.deepEqual(puzzles.map(p => p.n), [1, 2]);
    assert.equal(puzzles[0].kind, "quick");
    assert.equal(puzzles[0].mode, null);
    assert.equal(puzzles[1].kind, "challenge");
    seenThemes.add(puzzles[1].theme);

    for (const p of puzzles) {
      assert.ok(p.par >= 1 && Number.isFinite(p.par), `${key} #${p.n}: invalid par ${p.par}`);
      assert.ok(p.gap > 0, `${key} #${p.n}: gap must be positive`);
      if (p.type === "pair") {
        const anchor = byId.get(p.anchorId), end = byId.get(p.endId);
        assert.ok(anchor && end, `unknown endpoint ${p.anchorId}/${p.endId}`);
        assert.ok(anchor.death != null, `${anchor.label} must be dead`);
        assert.equal(p.startYear, anchor.birth);
        assert.equal(p.endYear, end.death ?? PRESENT);
        assert.equal(p.gap, end.birth - anchor.death);
        const need = minBridgers(anchor.death, end.birth, pool, p.mode);
        assert.equal(need, p.par, `${key} #${p.n}: par mismatch`);
        if (p.mode) {
          assert.ok(CATEGORIES[p.mode], `unknown category ${p.mode}`);
          assert.ok(anchor.cats?.includes(p.mode), `${anchor.label} not ${p.mode}`);
          assert.ok(end.cats?.includes(p.mode), `${end.label} not ${p.mode}`);
        }
      } else {
        assert.equal(p.type, "era");
        assert.equal(p.anchorId, null);
        assert.equal(p.endId, null);
        assert.equal(p.gap, p.endYear - p.startYear);
        const need = minBridgers(p.startYear, p.endYear, pool, p.mode);
        assert.equal(need, p.par, `${key} #${p.n}: era par mismatch`);
      }
    }
    // Puzzle #1 and #2 never reuse the same endpoints
    if (puzzles[1].type === "pair") {
      assert.notEqual(puzzles[0].anchorId, puzzles[1].anchorId);
      assert.notEqual(puzzles[0].endId, puzzles[1].endId);
    }
  }
  assert.ok(seenThemes.size >= 7, `expected rotating weekly themes, got ${[...seenThemes].join(", ")}`);
});

test("Wednesday Daily Challenge is an Era Cover (pure year window)", () => {
  // 2026-12-16 is a Wednesday
  assert.equal(dayOfWeekOf("2026-12-16"), 3);
  const spec = challengeSpecFor("2026-12-16");
  assert.equal(spec.type, "era");
  const [, p2] = dailyPuzzles("2026-12-16", PRESENT);
  assert.equal(p2.type, "era");
  assert.equal(p2.anchorId, null);
  assert.equal(p2.endId, null);
  assert.ok(p2.gap >= 100 && p2.gap <= 180, `unexpected era gap ${p2.gap}`);
});

test("dailyDef builds challenge defs for both pair and era puzzles", () => {
  const [p1, p2] = dailyPuzzles("2026-12-16", PRESENT);
  const d1 = dailyDef("2026-12-16", p1);
  assert.equal(d1.anchorId, p1.anchorId);
  assert.equal(d1.endId, p1.endId);
  assert.equal(d1.par, p1.par);
  assert.equal(d1.daily.n, 1);
  assert.equal(d1.key, "daily-2026-12-16-1");

  const d2 = dailyDef("2026-12-16", p2);
  assert.equal(d2.anchorId, null);
  assert.equal(d2.endId, null);
  assert.equal(d2.startYear, p2.startYear);
  assert.equal(d2.endYear, p2.endYear);
  assert.equal(d2.daily.type, "era");
});

test("nextDaily walks #1 -> #2 -> null", () => {
  const puzzles = dailyPuzzles("2026-12-16", PRESENT);
  assert.equal(nextDaily(puzzles, 1)?.n, 2);
  assert.equal(nextDaily(puzzles, 2), null);
});

test("dateKeyOf and recentDateKeys", () => {
  assert.equal(dateKeyOf(new Date(2026, 10, 3)), "2026-11-03");
  assert.equal(dateKeyOf(new Date(2026, 0, 5)), "2026-01-05");
  assert.deepEqual(recentDateKeys("2026-03-02", 4), ["2026-03-02", "2026-03-01", "2026-02-28", "2026-02-27"]);
});

// ------------------------------------------------------------ medals & share

test("dailyMedal tiers", () => {
  assert.equal(dailyMedal(1, 2).icon, "🌟");
  assert.equal(dailyMedal(2, 2).icon, "🥇");
  assert.equal(dailyMedal(3, 2).icon, "🥈");
  assert.equal(dailyMedal(4, 2).icon, "🥉");
});

test("formatDailyShare is spoiler-free and includes par + time", () => {
  const [p1, p2] = dailyPuzzles("2026-12-16", PRESENT);
  const s1 = formatDailyShare("2026-12-16", p1, { bridgers: p1.par, ms: 34000 });
  assert.ok(s1.includes("2026-12-16"));
  assert.ok(s1.includes(p1.anchorLabel));
  assert.ok(s1.includes("🥇"));
  assert.ok(s1.includes("34s"));

  const s2 = formatDailyShare("2026-12-16", p2, { bridgers: p2.par + 1, ms: 75000 });
  assert.ok(s2.includes(`${p2.startYear}–${p2.endYear}`));
  assert.ok(s2.includes("🥈"));
  assert.ok(s2.includes("1m 15s"));
});

// ------------------------------------------------------------ helpers

test("eraOf buckets", () => {
  assert.equal(eraOf(-470), "ancient");
  assert.equal(eraOf(1200), "medieval");
  assert.equal(eraOf(1650), "earlyModern");
  assert.equal(eraOf(1900), "modern");
  assert.equal(eraOf(1990), "contemporary");
});

test("minBridgers: greedy cover is optimal, respects category, Infinity when stuck", () => {
  const pool = wellKnownPool(PRESENT);
  assert.equal(minBridgers(100, 100, pool), 0);
  assert.equal(minBridgers(50, 150, [{ id: "x", label: "X", birth: 0, death: 200, cats: [] }]), 1);
  const two = [
    { id: "a", label: "A", birth: 0, death: 60, cats: ["writers"] },
    { id: "b", label: "B", birth: 55, death: 200, cats: ["writers"] },
  ];
  assert.equal(minBridgers(50, 150, two), 2);
  assert.equal(minBridgers(50, 150, [...two, { id: "c", label: "C", birth: 40, death: 120, cats: [] }]), 2);
  assert.equal(minBridgers(50, 150, [{ id: "d", label: "D", birth: 200, death: 300, cats: [] }]), Infinity);
  assert.equal(minBridgers(50, 150, two, "writers"), 2);
  assert.equal(minBridgers(50, 150, [{ ...two[0], cats: [] }], "writers"), Infinity);
});

// ------------------------------------------------------------ leaderboard & streak

test("board: best-only upsert by bridgers then time", () => {
  const s = memStorage();
  let board = loadBoard(s);
  assert.deepEqual(board, { entries: [] });

  let r = submitResult(board, { dateKey: "2026-12-16", n: 1, name: "Ada", bridgers: 4, par: 2, ms: 60000 }, s);
  assert.equal(r.improved, true);
  board = r.board;

  // worse (more bridgers) -> ignored
  r = submitResult(board, { dateKey: "2026-12-16", n: 1, name: "Ada", bridgers: 5, par: 2, ms: 10000 }, s);
  assert.equal(r.improved, false);
  assert.equal(boardFor(r.board, "2026-12-16", 1).length, 1);

  // better (fewer bridgers) -> replaces
  r = submitResult(board, { dateKey: "2026-12-16", n: 1, name: "Ada", bridgers: 2, par: 2, ms: 90000 }, s);
  assert.equal(r.improved, true);
  board = r.board;
  assert.equal(bestFor(board, "2026-12-16", 1).bridgers, 2);

  // equal bridgers, faster -> replaces
  r = submitResult(board, { dateKey: "2026-12-16", n: 1, name: "Ada", bridgers: 2, par: 2, ms: 45000 }, s);
  assert.equal(r.improved, true);
  assert.equal(bestFor(r.board, "2026-12-16", 1).ms, 45000);

  // equal bridgers, slower -> ignored
  r = submitResult(r.board, { dateKey: "2026-12-16", n: 1, name: "Ada", bridgers: 2, par: 2, ms: 99999 }, s);
  assert.equal(r.improved, false);
  assert.equal(bestFor(r.board, "2026-12-16", 1).ms, 45000);

  // other puzzle / other day are separate entries
  r = submitResult(r.board, { dateKey: "2026-12-16", n: 2, name: "Ada", bridgers: 3, par: 3, ms: 1000 }, s);
  r = submitResult(r.board, { dateKey: "2026-12-15", n: 1, name: "Ada", bridgers: 2, par: 2, ms: 1000 }, s);
  board = r.board;
  assert.equal(board.entries.length, 3);
  assert.equal(dailyStreak(board, "2026-12-16"), 2);
  assert.equal(dailyStreak(board, "2026-12-17"), 2); // still active if today not yet played
  assert.equal(dailyStreak(board, "2026-12-18"), 0); // broken after missing a day

  assert.equal(loadBoard(s).entries.length, 3);
});

test("player name get/set without blocking prompt", () => {
  const s = memStorage();
  assert.equal(getPlayerName(s), "Player");
  assert.equal(setPlayerName("  Ada Lovelace  ", s), "Ada Lovelace");
  assert.equal(getPlayerName(s), "Ada Lovelace");
});

test("loadBoard survives corrupt storage", () => {
  const s = memStorage();
  s.setItem("ttc-daily-board-v2", "{nope");
  assert.deepEqual(loadBoard(s), { entries: [] });
});

test("fmtMs", () => {
  assert.equal(fmtMs(0), "0s");
  assert.equal(fmtMs(45000), "45s");
  assert.equal(fmtMs(125000), "2m 5s");
});
