// Home screen, designed around one question: "what do I do now?"
// Hero states the goal and offers the two obvious next actions (play today's
// daily puzzles / quick tutorial), a 3-step how-to removes the rules upfront,
// then progressive disclosure: daily pair + archive → classic challenges →
// custom builder (collapsed) → load a save.
import { useState, useEffect, useMemo } from "react";
import {
  PRESETS, CATEGORIES, TUTORIAL, TUTORIAL_DONE_KEY, PRESENT,
  yearLabel, searchPeople, fetchPersonDates, fetchPeopleThumbnails,
} from "./lib";
import { useIsMobile } from "./useIsMobile";
import {
  dateKeyOf, recentDateKeys, dailyPuzzles, dailyDef, bestFor, dailyMedal, dailyStreak, fmtMs,
} from "./daily.js";

// Loads display dates for a PresetCard anchor/end (thumbnails come from the
// batched StartScreen map so we don't fire 45 HTTP calls on mount).
function usePresetDates(qid) {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    if (!qid) return;
    let cancelled = false;
    fetchPersonDates(qid, false).then(dates => {
      if (!cancelled) setInfo(dates ? { qid, label: dates.label, birth: dates.birth, death: dates.death } : { qid, label: qid, birth: null, death: null });
    });
    return () => { cancelled = true; };
  }, [qid]);
  return info;
}

function PersonChip({ label, sublabel, image, T }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 118 }}>
      {image
        ? <img src={image} alt={label} style={{ width: 42, height: 52, objectFit: "cover", borderRadius: 6, border: `2px solid ${T.border2}`, flexShrink: 0 }} />
        : <div style={{ width: 42, height: 52, borderRadius: 6, background: T.surface2, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, flexShrink: 0 }}>👤</div>}
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: T.text, lineHeight: 1.2 }}>{label}</div>
        {sublabel && <div style={{ fontSize: 10, color: T.muted, marginTop: 1 }}>{sublabel}</div>}
      </div>
    </div>
  );
}

function PresetCard({ preset, T, onPick, busy, records, thumbs }) {
  const anchor = usePresetDates(preset.anchorId);
  const end = usePresetDates(preset.endId || null);
  return (
    <div
      onClick={() => !busy && onPick({ ...preset, custom: false })}
      style={{
        background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, padding: "14px 16px",
        cursor: busy ? "wait" : "pointer", display: "flex", flexDirection: "column", gap: 10,
        transition: "transform 0.1s, border-color 0.1s", opacity: busy ? 0.6 : 1,
      }}
      onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.borderColor = T.accentBorder; }}
      onMouseLeave={e => { e.currentTarget.style.transform = "none"; e.currentTarget.style.borderColor = T.border; }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800, color: T.text }}>{preset.name}</div>
          {records?.[preset.key] !== undefined && (
            <div style={{ fontSize: 10, color: "#d4a843", marginTop: 2 }}>🏅 your best: {records[preset.key]} people</div>
          )}
          {preset.mode && (
            <div style={{ display: "inline-block", marginTop: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700,
              background: T.accentBg, color: T.accent, border: `1px solid ${T.accentBorder}`, borderRadius: 12 }}>
              {CATEGORIES[preset.mode].label}
            </div>
          )}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <PersonChip
          label={anchor?.label || "Loading…"}
          sublabel={anchor?.birth != null ? `b. ${yearLabel(anchor.birth)}` : ""}
          image={thumbs[preset.anchorId]?.image}
          T={T}
        />
        {preset.endId && <div style={{ color: T.faint, fontSize: 18 }}>→</div>}
        {preset.endId
          ? <PersonChip
              label={end?.label || "Loading…"}
              sublabel={end?.death != null ? `d. ${yearLabel(end.death)}` : ""}
              image={thumbs[preset.endId]?.image}
              T={T}
            />
          : <div style={{ fontSize: 11, color: T.faint, alignSelf: "center" }}>→ present</div>}
      </div>
      <div style={{ fontSize: 11.5, color: T.muted, lineHeight: 1.5 }}>{preset.desc}</div>
    </div>
  );
}

// One daily puzzle card: renders immediately from static puzzle metadata
// (pair bridge or Wednesday pure era cover); thumbnails fill in lazily.
function DailyCard({ puzzle, dateKey, best, T, onPick, busy, isNext, thumbs }) {
  const solved = !!best;
  const bridgers = best ? (best.bridgers ?? best.people) : null;
  const medal = best ? dailyMedal(bridgers, puzzle.par) : null;
  const tierTag = puzzle.kind === "quick" ? "Quick · Open" : "Daily Challenge";

  return (
    <button onClick={() => !busy && onPick(dailyDef(dateKey, puzzle))} disabled={busy}
      style={{
        display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%",
        textAlign: "left", background: solved ? T.surface : T.surface2,
        border: `2px solid ${isNext ? T.accentBorder : T.border2}`, borderRadius: 12, padding: "14px 16px",
        cursor: busy ? "wait" : "pointer", color: T.text, fontFamily: "inherit",
        opacity: busy ? 0.6 : 1, transition: "border-color 0.1s, transform 0.1s",
      }}
      onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; }}
      onMouseLeave={e => { e.currentTarget.style.transform = "none"; }}
    >
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 10 }}>
          <span style={{ fontSize: 14, fontWeight: 800 }}>
            {puzzle.icon} {puzzle.theme}
            {solved && <span style={{ color: "#5bb86a", marginLeft: 6, fontSize: 12 }}>✓</span>}
            {isNext && !solved && <span style={{ color: T.accent, marginLeft: 6, fontSize: 11 }}>▶ next</span>}
          </span>
          <span style={{ fontSize: 10, fontWeight: 700, color: T.accent, background: T.accentBg, border: `1px solid ${T.accentBorder}`, borderRadius: 10, padding: "2px 7px", whiteSpace: "nowrap" }}>
            par {puzzle.par}
          </span>
        </div>

        {puzzle.type === "era" ? (
          <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", marginBottom: 8 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: T.text }}>
              {yearLabel(puzzle.startYear)} → {yearLabel(puzzle.endYear)}
            </div>
            <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>
              Pure {puzzle.gap}-year era cover — no preloaded endpoints!
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            <PersonChip
              label={puzzle.anchorLabel}
              sublabel={`d. ${yearLabel(puzzle.anchorDeath)}`}
              image={thumbs[puzzle.anchorId]?.image}
              T={T}
            />
            <div style={{ color: T.faint, fontSize: 16 }}>→</div>
            <PersonChip
              label={puzzle.endLabel}
              sublabel={`b. ${yearLabel(puzzle.endBirth)}`}
              image={thumbs[puzzle.endId]?.image}
              T={T}
            />
          </div>
        )}
      </div>

      <div>
        <div style={{ fontSize: 11, color: T.muted, marginTop: 4 }}>
          {puzzle.type === "era"
            ? `${tierTag} · ${puzzle.gap}y window`
            : `${tierTag} · ${puzzle.gap}y gap (${yearLabel(puzzle.gapStart)}–${yearLabel(puzzle.gapEnd)})`}
          {puzzle.mode && <> · <span style={{ color: T.accent, fontWeight: 700 }}>{CATEGORIES[puzzle.mode].label}</span> only</>}
        </div>
        <div style={{ fontSize: 11.5, color: best ? "#d4a843" : T.faint, marginTop: 4, fontWeight: best ? 700 : 400 }}>
          {best
            ? `${medal.icon} best: ${bridgers} ${bridgers === 1 ? "bridger" : "bridgers"} · ${fmtMs(best.ms)}`
            : puzzle.type === "era" ? "unsolved — cover every year!" : "unsolved — bridge their lives!"}
        </div>
      </div>
    </button>
  );
}

// Search box used inside the custom-challenge form.
function PersonPicker({ placeholder, value, onChange, T }) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const onInput = (val) => {
    setQuery(val);
    if (val.length < 2) { setSuggestions([]); return; }
    setLoading(true);
    searchPeople(val).then(res => { setSuggestions(res); setLoading(false); });
  };

  const pick = (item) => {
    onChange({ id: item.id, label: item.label, desc: item.desc });
    setQuery(item.label);
    setOpen(false); setSuggestions([]);
  };

  return (
    <div style={{ position: "relative" }}>
      <input value={query} onChange={e => { onInput(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        style={{ width: "100%", boxSizing: "border-box", padding: "6px 10px", fontSize: 13,
          background: T.surface2, border: `1px solid ${T.border2}`, borderRadius: 8, color: T.text, outline: "none" }} />
      {loading && <span style={{ position: "absolute", right: 10, top: 8, fontSize: 10, color: T.muted }}>…</span>}
      {value && query !== value.label && <div style={{ fontSize: 10, color: "#5bb86a", marginTop: 2 }}>Selected: {value.label}</div>}
      {open && suggestions.length > 0 && (
        <div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 100, marginTop: 2,
          background: T.surface2, border: `1px solid ${T.border2}`, borderRadius: 8, boxShadow: "0 8px 24px rgba(0,0,0,0.3)", overflow: "hidden" }}>
          {suggestions.map(s => (
            <div key={s.id} onMouseDown={e => { e.preventDefault(); pick(s); }}
              style={{ padding: "6px 10px", cursor: "pointer", fontSize: 12, color: T.text }}>
              <strong>{s.label}</strong>{s.desc && <span style={{ color: T.muted }}> — {s.desc.slice(0, 60)}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CustomForm({ T, onStart, busy, mobile }) {
  const [anchor, setAnchor] = useState(null);
  const [end, setEnd] = useState(null);
  const [endYear, setEndYear] = useState("");
  const [mode, setMode] = useState(null);
  const [error, setError] = useState("");

  const start = async () => {
    setError("");
    if (!anchor) { setError("Pick a starting person — their birth year opens the timeline."); return; }
    if (end && endYear.trim()) { setError("Choose either an ending person or an end year, not both."); return; }
    const y = parseInt(endYear, 10);
    if (endYear.trim() && (isNaN(y) || y <= 0)) { setError("End year must be a positive number (AD), e.g. 180."); return; }
    onStart({ custom: true, key: "custom", name: "Custom Challenge", mode, anchorId: anchor.id, endId: end?.id ?? null, endYear: endYear.trim() ? y : null });
  };

  const chipStyle = (active) => ({
    padding: "3px 10px", fontSize: 11.5, fontWeight: active ? 700 : 500, cursor: "pointer",
    background: active ? T.accent : T.surface2, color: active ? T.bg : T.accent,
    border: `1px solid ${T.accentBorder}`, borderRadius: 6,
  });

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr 120px", gap: 12, marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 11, color: T.muted, marginBottom: 4 }}>Start (anchor) person *</div>
          <PersonPicker placeholder="e.g. Socrates…" value={anchor} onChange={setAnchor} T={T} />
        </div>
        <div>
          <div style={{ fontSize: 11, color: T.muted, marginBottom: 4 }}>Ending person (optional)</div>
          <PersonPicker placeholder="e.g. Marcus Aurelius…" value={end} onChange={setEnd} T={T} />
        </div>
        <div>
          <div style={{ fontSize: 11, color: T.muted, marginBottom: 4 }}>…or end year (AD)</div>
          <input value={endYear} onChange={e => setEndYear(e.target.value)} placeholder="e.g. 180"
            style={{ width: "100%", boxSizing: "border-box", padding: "6px 10px", fontSize: 13,
              background: T.surface2, border: `1px solid ${T.border2}`, borderRadius: 8, color: T.text, outline: "none" }} />
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        <button onClick={() => setMode(null)} style={chipStyle(!mode)}>Open</button>
        {Object.entries(CATEGORIES).map(([key, c]) => (
          <button key={key} onClick={() => setMode(mode === key ? null : key)} title={c.description} style={chipStyle(mode === key)}>{c.label}</button>
        ))}
      </div>
      {error && <div style={{ color: "#e07b54", fontSize: 12, marginBottom: 8 }}>{error}</div>}
      <button onClick={start} disabled={busy}
        style={{ padding: "8px 20px", background: T.accent, border: "none", borderRadius: 8, color: T.bg, fontWeight: 700, fontSize: 13, cursor: busy ? "wait" : "pointer", opacity: busy ? 0.6 : 1 }}>
        {busy ? "Loading…" : "Start challenge →"}
      </button>
    </div>
  );
}

const STEPS = [
  ["🎯", "Two daily puzzles", "A fast ⚡ Quick Bridge plus a rotating 🔥 Daily Challenge (new theme each day of the week)."],
  ["🔎", "Search & add people", "Type any name from history and click to add their lifespan to the timeline."],
  ["🥇", "Hit par with fewer lives", "Cover every red gap. Optimize your chain to match par and share your spoiler-free result!"],
];

export default function StartScreen({ T, dark, setDark, onStart, onContinue, continueGame, onLoadFile, onOpenBoard, loadError, busy, records, board, mobile: mobileProp }) {
  const detectedMobile = useIsMobile();
  const mobile = mobileProp ?? detectedMobile;
  const todayKey = dateKeyOf();
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const archiveDates = useMemo(() => recentDateKeys(todayKey, 14), [todayKey]);

  const puzzles = useMemo(() => dailyPuzzles(selectedDate, PRESENT), [selectedDate]);
  const todayPuzzles = useMemo(() => dailyPuzzles(todayKey, PRESENT), [todayKey]);
  const solvedCount = puzzles.filter(p => bestFor(board, selectedDate, p.n)).length;
  const todaySolvedCount = todayPuzzles.filter(p => bestFor(board, todayKey, p.n)).length;
  const firstUnsolvedToday = todayPuzzles.find(p => !bestFor(board, todayKey, p.n)) ?? todayPuzzles[0];
  const firstUnsolvedSelected = puzzles.find(p => !bestFor(board, selectedDate, p.n)) ?? puzzles[0];
  const streak = useMemo(() => dailyStreak(board, todayKey), [board, todayKey]);

  // Batch-load thumbnails for visible daily + preset people in 2 HTTP calls total
  const [thumbs, setThumbs] = useState({});
  const thumbIdsKey = useMemo(() => {
    const ids = [];
    for (const p of puzzles) {
      if (p.anchorId) ids.push(p.anchorId);
      if (p.endId) ids.push(p.endId);
    }
    for (const pr of PRESETS) {
      if (pr.anchorId) ids.push(pr.anchorId);
      if (pr.endId) ids.push(pr.endId);
    }
    return [...new Set(ids)].join("|");
  }, [puzzles]);

  useEffect(() => {
    let cancelled = false;
    const ids = thumbIdsKey ? thumbIdsKey.split("|") : [];
    if (!ids.length) return;
    fetchPeopleThumbnails(ids).then(res => {
      if (!cancelled) setThumbs(prev => ({ ...prev, ...res }));
    });
    return () => { cancelled = true; };
  }, [thumbIdsKey]);

  const [tutorialDone, setTutorialDone] = useState(() => {
    try { return !!localStorage.getItem(TUTORIAL_DONE_KEY); } catch { return false; }
  });

  const primaryBtn = {
    padding: mobile ? "12px 18px" : "13px 26px", background: T.accent, color: T.bg, border: "none",
    borderRadius: 10, fontWeight: 800, fontSize: mobile ? 14 : 15, cursor: busy ? "wait" : "pointer",
    opacity: busy ? 0.6 : 1, boxShadow: "0 4px 14px rgba(0,0,0,0.18)",
  };
  const secondaryBtn = {
    padding: mobile ? "12px 18px" : "13px 22px", background: T.accentBg, color: T.accent,
    border: `1px solid ${T.accentBorder}`, borderRadius: 10, fontWeight: 700, fontSize: mobile ? 14 : 15,
    cursor: busy ? "wait" : "pointer", whiteSpace: "nowrap",
  };

  return (
    <div style={{ minHeight: "100dvh", background: T.bg, color: T.text, fontFamily: "system-ui,sans-serif", touchAction: "manipulation" }}>
      <div style={{ maxWidth: 880, margin: "0 auto", padding: mobile ? "16px 14px 40px" : "32px 20px 60px" }}>
        {/* header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: mobile ? 16 : 24 }}>
          <div style={{ fontSize: mobile ? 18 : 21, fontWeight: 900, letterSpacing: -0.5 }}>🕰️ Timeline Total Cover</div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            <label style={{ padding: "6px 12px", background: T.accentBg, border: `1px solid ${T.accentBorder}`, borderRadius: 6, color: T.accent, fontSize: 12, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}>
              📂 {mobile ? "Load" : "Load saved game"}
              <input type="file" accept=".json" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) { e.target.value = ""; onLoadFile(f); } }} />
            </label>
            <button onClick={() => setDark(d => !d)} style={{ padding: "6px 10px", background: T.accentBg, border: `1px solid ${T.accentBorder}`, borderRadius: 6, cursor: "pointer", fontSize: 13 }}>{dark ? "☀️" : "🌙"}</button>
          </div>
        </div>
        {loadError && <div style={{ color: "#e07b54", fontSize: 13, marginBottom: 12 }}>{loadError}</div>}

        {/* continue autosaved game */}
        {continueGame?.challenge && (
          <button onClick={() => !busy && onContinue()} disabled={busy}
            style={{ display: "block", width: "100%", textAlign: "left", background: T.accentBg, border: `2px solid ${T.accentBorder}`, borderRadius: 14, padding: mobile ? "14px 16px" : "16px 20px", marginBottom: 14, cursor: busy ? "wait" : "pointer", color: T.text, fontFamily: "inherit", opacity: busy ? 0.6 : 1 }}
            onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-1px)"; }}
            onMouseLeave={e => { e.currentTarget.style.transform = "none"; }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div style={{ fontSize: mobile ? 15 : 17, fontWeight: 800, color: T.accent }}>▶ Continue where you left off</div>
              <div style={{ fontSize: 12, color: T.muted }}>
                {continueGame.progress
                  ? `${continueGame.progress.people} ${continueGame.progress.people === 1 ? "person" : "people"} added · ${continueGame.progress.coverPct}% covered`
                  : "saved game"}
              </div>
            </div>
            <div style={{ fontSize: 13, color: T.text, marginTop: 4, fontWeight: 600 }}>
              🕰️ {continueGame.challenge.name}
              {continueGame.challenge.daily && <> · 📅 {continueGame.challenge.daily.dateKey} #{continueGame.challenge.daily.n}/2</>}
            </div>
          </button>
        )}

        {/* hero */}
        <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 16, padding: mobile ? "18px 16px" : "28px 30px", marginBottom: 14 }}>
          <h1 style={{ fontSize: mobile ? 24 : 32, fontWeight: 900, letterSpacing: -0.8, margin: "0 0 10px", lineHeight: 1.15 }}>
            Cover all of history with as few lives as possible.
          </h1>
          <p style={{ fontSize: mobile ? 13.5 : 15, color: T.muted, lineHeight: 1.55, margin: "0 0 18px", maxWidth: 640 }}>
            Every year on the timeline must be covered by someone who was alive. Play today's
            two daily puzzles — a fast Quick Bridge and a rotating Daily Challenge — and aim for par!
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 20 }}>
            <button onClick={() => !busy && onStart(dailyDef(todayKey, firstUnsolvedToday))} disabled={busy} style={primaryBtn}>
              ▶ Play today's puzzles {todaySolvedCount > 0 && `(${todaySolvedCount}/2 done)`}
            </button>
            <button onClick={() => { if (!busy) { setTutorialDone(true); onStart({ ...TUTORIAL, custom: false }); } }} disabled={busy} style={secondaryBtn}
              title={TUTORIAL.desc}>
              👋 Quick tutorial {tutorialDone ? "✓" : "(1 min)"}
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: T.faint, margin: "-8px 0 16px" }}>
            💾 Your game autosaves in this browser — close the tab and reopen anytime to continue where you left off.
          </div>
          {/* how it works */}
          <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "repeat(3, 1fr)", gap: 10 }}>
            {STEPS.map(([icon, title, desc]) => (
              <div key={title} style={{ background: T.surface2, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 12px" }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: T.text, marginBottom: 3 }}>{icon} {title}</div>
                <div style={{ fontSize: 11.5, color: T.muted, lineHeight: 1.45 }}>{desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* daily pair + archive */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", margin: "22px 0 10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ fontSize: 16, fontWeight: 800 }}>
              📅 {selectedDate === todayKey ? "Today's puzzles" : `Daily Archive · ${selectedDate}`}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: solvedCount === 2 ? "#5bb86a" : T.accent, background: T.accentBg, border: `1px solid ${T.accentBorder}`, borderRadius: 12, padding: "2px 10px" }}>
              {solvedCount}/2 solved
            </div>
            {streak > 0 && (
              <div style={{ fontSize: 11, fontWeight: 700, color: "#e07b54", background: T.surface, border: `1px solid ${T.border2}`, borderRadius: 12, padding: "2px 9px" }}>
                🔥 {streak}-day streak
              </div>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <select
              aria-label="Daily puzzle date"
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              style={{ padding: "4px 8px", fontSize: 12, background: T.surface2, color: T.text, border: `1px solid ${T.border2}`, borderRadius: 6, cursor: "pointer" }}
            >
              {archiveDates.map(dk => {
                const cnt = (bestFor(board, dk, 1) ? 1 : 0) + (bestFor(board, dk, 2) ? 1 : 0);
                return (
                  <option key={dk} value={dk}>
                    {dk === todayKey ? `Today (${dk})` : dk}{cnt > 0 ? ` · ${cnt}/2 ✓` : ""}
                  </option>
                );
              })}
            </select>
            {onOpenBoard && (
              <button onClick={() => onOpenBoard(selectedDate)}
                style={{ padding: "4px 10px", fontSize: 12, fontWeight: 700, background: T.accentBg, color: T.accent, border: `1px solid ${T.accentBorder}`, borderRadius: 6, cursor: "pointer" }}>
                🏆 Board
              </button>
            )}
          </div>
        </div>
        <div style={{ fontSize: 11.5, color: T.muted, marginBottom: 12 }}>
          Two puzzles each day: an open ⚡ Quick Bridge and a rotating 🔥 Daily Challenge (Mon Modern · Tue Women/Writers · Wed Era Cover · Thu Scientists/Artists · Fri Historical Leap · Sat Weekend Epic · Sun Philosophers/Rulers).
        </div>
        <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "repeat(2, 1fr)", gap: 12, marginBottom: 8 }}>
          {puzzles.map(p => (
            <DailyCard
              key={`${selectedDate}-${p.n}`}
              puzzle={p} dateKey={selectedDate} T={T} busy={busy}
              best={bestFor(board, selectedDate, p.n)}
              isNext={p.n === firstUnsolvedSelected.n}
              onPick={onStart}
              thumbs={thumbs}
            />
          ))}
        </div>

        {/* classic challenges */}
        <div style={{ fontSize: 16, fontWeight: 800, margin: "26px 0 10px" }}>🏛️ Classic challenges</div>
        <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "repeat(auto-fill, minmax(380px, 1fr))", gap: 14 }}>
          {PRESETS.map(p => <PresetCard key={p.key} preset={p} T={T} onPick={onStart} busy={busy} records={records} thumbs={thumbs} />)}
        </div>

        {/* custom builder — progressive disclosure */}
        <details style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, padding: "12px 18px", marginTop: 22 }}>
          <summary style={{ cursor: "pointer", fontSize: 15, fontWeight: 800, color: T.text }}>
            ⚙️ Build a custom challenge
          </summary>
          <div style={{ fontSize: 11.5, color: T.muted, margin: "6px 0 14px" }}>
            Pick the starting person (their birth opens the timeline), optionally an ending person (their death
            closes it) or a fixed end year, and who is allowed to join.
          </div>
          <CustomForm T={T} onStart={onStart} busy={busy} mobile={mobile} />
        </details>

        <div style={{ marginTop: 28, fontSize: 10, color: T.faint2 }}>
          Data from <a href="https://www.wikidata.org" target="_blank" rel="noreferrer" style={{ color: T.faint }}>Wikidata</a> & <a href="https://en.wikipedia.org" target="_blank" rel="noreferrer" style={{ color: T.faint }}>Wikipedia</a>
          {" · "}
          <a href="https://0rwx.com/" target="_blank" rel="noreferrer" title="0rwx AI usage label: AI made — I curate" style={{ color: T.faint }}>AI:X</a>
        </div>
      </div>
    </div>
  );
}
