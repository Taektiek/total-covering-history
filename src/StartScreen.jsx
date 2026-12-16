// Home screen — calm, game-first layout:
// Slim utility header → optional contextual strip (Continue or first-time tutorial)
// → Today's Puzzles above the fold → tabbed secondary modes (Classic | Custom | Load).
import { useState, useEffect, useMemo } from "react";
import {
  PRESETS, CATEGORIES, TUTORIAL, TUTORIAL_DONE_KEY, PRESENT,
  yearLabel, searchPeople, fetchPersonDates, fetchPeopleThumbnails,
} from "./lib";
import { useIsMobile } from "./useIsMobile";
import {
  dateKeyOf, recentDateKeys, dailyPuzzles, dailyDef, bestFor, dailyMedal, dailyStreak, fmtMs,
} from "./daily.js";

const WEEKLY_SCHEDULE = [
  ["Mon", "🌉 Modern Bridge"],
  ["Tue", "♀/✍️ Women or Writers"],
  ["Wed", "📅 Pure Era Cover"],
  ["Thu", "🔬/🎨 Scientists or Artists"],
  ["Fri", "🏛️ Historical Leap"],
  ["Sat", "⚔️ Weekend Epic"],
  ["Sun", "🤔/👑 Philosophers or Rulers"],
];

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

function PersonChip({ label, sublabel, image, T, compact = false }) {
  const w = compact ? 32 : 42;
  const h = compact ? 38 : 52;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: compact ? 7 : 9, minWidth: 0 }}>
      {image
        ? <img src={image} alt={label} style={{ width: w, height: h, objectFit: "cover", borderRadius: 6, border: `1.5px solid ${T.border2}`, flexShrink: 0 }} />
        : <div style={{ width: w, height: h, borderRadius: 6, background: T.surface2, display: "flex", alignItems: "center", justifyContent: "center", fontSize: compact ? 14 : 18, flexShrink: 0 }}>👤</div>}
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: compact ? 12 : 13, fontWeight: 700, color: T.text, lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</div>
        {sublabel && <div style={{ fontSize: 10.5, color: T.muted, marginTop: 1 }}>{sublabel}</div>}
      </div>
    </div>
  );
}

// Lightweight How-to-Play + Tutorial modal (opened from ❓ in the top bar)
function HowToPlayModal({ T, mobile, onStartTutorial, onClose }) {
  const steps = [
    ["🎯", "Pick a puzzle", "Play today's two dailies — a Quick Bridge and a rotating Daily Challenge — or any Classic mode."],
    ["🔎", "Add historical lives", "Search any person in history to place their lifespan on the timeline and fill the red gaps."],
    ["🥇", "Hit par with fewer lives", "Every year must be covered. Optimize your chain to match par and share your spoiler-free result."],
  ];
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: T.overlay, zIndex: 1000, display: "flex", alignItems: mobile ? "flex-end" : "center", justifyContent: "center", padding: mobile ? 0 : 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: mobile ? "16px 16px 0 0" : 16, width: "100%", maxWidth: 520, maxHeight: "85dvh", overflow: "auto", boxShadow: "0 24px 64px rgba(0,0,0,0.45)", padding: "20px 22px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: T.text }}>❓ How to play</div>
          <button onClick={onClose} aria-label="Close" style={{ background: "none", border: "none", color: T.muted, fontSize: 20, cursor: "pointer" }}>×</button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
          {steps.map(([icon, title, desc]) => (
            <div key={title} style={{ display: "flex", gap: 10, alignItems: "flex-start", background: T.surface2, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 12px" }}>
              <span style={{ fontSize: 18, lineHeight: 1.2 }}>{icon}</span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: T.text }}>{title}</div>
                <div style={{ fontSize: 12, color: T.muted, lineHeight: 1.45, marginTop: 2 }}>{desc}</div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.6, color: T.muted, textTransform: "uppercase", marginBottom: 6 }}>
          Weekly Daily Challenge rotation
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 18 }}>
          {WEEKLY_SCHEDULE.map(([day, label]) => (
            <span key={day} style={{ fontSize: 11, color: T.text, background: T.surface2, border: `1px solid ${T.border}`, borderRadius: 8, padding: "3px 8px" }}>
              <strong style={{ color: T.accent }}>{day}</strong> {label}
            </span>
          ))}
        </div>

        <button onClick={() => { onClose(); onStartTutorial(); }}
          style={{ width: "100%", padding: "10px 16px", background: T.accent, color: T.bg, border: "none", borderRadius: 10, fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
          👋 Play 1-minute interactive tutorial →
        </button>
      </div>
    </div>
  );
}

// Clean 3-tier Daily Card: Header (theme + par) · Focal Point (pair or era) · Footer (gap + status)
function DailyCard({ puzzle, dateKey, best, T, onPick, busy, thumbs }) {
  const solved = !!best;
  const bridgers = best ? (best.bridgers ?? best.people) : null;
  const medal = best ? dailyMedal(bridgers, puzzle.par) : null;

  return (
    <button onClick={() => !busy && onPick(dailyDef(dateKey, puzzle))} disabled={busy}
      style={{
        display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%",
        textAlign: "left", background: T.surface,
        border: `1.5px solid ${solved ? "#5bb86a88" : T.border2}`, borderRadius: 14, padding: "16px 18px",
        cursor: busy ? "wait" : "pointer", color: T.text, fontFamily: "inherit",
        opacity: busy ? 0.6 : 1, transition: "border-color 0.12s, transform 0.12s, box-shadow 0.12s",
        boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
      }}
      onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.borderColor = solved ? "#5bb86a" : T.accentBorder; }}
      onMouseLeave={e => { e.currentTarget.style.transform = "none"; e.currentTarget.style.borderColor = solved ? "#5bb86a88" : T.border2; }}
    >
      {/* Tier 1: Theme + Par/Category pills */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <span style={{ fontSize: 14.5, fontWeight: 800, color: T.text }}>
          {puzzle.icon} {puzzle.theme}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
          {puzzle.mode && (
            <span style={{ fontSize: 10.5, fontWeight: 700, color: T.accent, background: T.accentBg, border: `1px solid ${T.accentBorder}`, borderRadius: 10, padding: "2px 7px" }}>
              {CATEGORIES[puzzle.mode].label}
            </span>
          )}
          <span style={{ fontSize: 10.5, fontWeight: 700, color: T.muted, background: T.surface2, border: `1px solid ${T.border}`, borderRadius: 10, padding: "2px 7px" }}>
            par {puzzle.par}
          </span>
        </div>
      </div>

      {/* Tier 2: Visual focal point */}
      {puzzle.type === "era" ? (
        <div style={{ background: T.surface2, border: `1px solid ${T.border}`, borderRadius: 10, padding: "12px 14px", marginBottom: 14 }}>
          <div style={{ fontSize: 17, fontWeight: 800, color: T.text, letterSpacing: -0.3 }}>
            {yearLabel(puzzle.startYear)} → {yearLabel(puzzle.endYear)}
          </div>
          <div style={{ fontSize: 11.5, color: T.muted, marginTop: 2 }}>
            Pure era cover — no preloaded endpoints
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 8, marginBottom: 14 }}>
          <PersonChip
            label={puzzle.anchorLabel}
            sublabel={`d. ${yearLabel(puzzle.anchorDeath)}`}
            image={thumbs[puzzle.anchorId]?.image}
            T={T}
          />
          <div style={{ color: T.faint, fontSize: 16, fontWeight: 700 }}>→</div>
          <PersonChip
            label={puzzle.endLabel}
            sublabel={`b. ${yearLabel(puzzle.endBirth)}`}
            image={thumbs[puzzle.endId]?.image}
            T={T}
          />
        </div>
      )}

      {/* Tier 3: Clean footer (gap + status / Play CTA) */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 10, borderTop: `1px solid ${T.border}`, fontSize: 12 }}>
        <span style={{ color: T.muted }}>
          {puzzle.type === "era" ? `${puzzle.gap}y window` : `${puzzle.gap}y gap`}
        </span>
        {solved ? (
          <span style={{ fontWeight: 700, color: "#5bb86a" }}>
            {medal.icon} {bridgers} {bridgers === 1 ? "bridger" : "bridgers"} · {fmtMs(best.ms)}
          </span>
        ) : (
          <span style={{ fontWeight: 800, color: T.accent }}>Play →</span>
        )}
      </div>
    </button>
  );
}

// Compact Classic preset card (~55% shorter than the previous wall of cards)
function CompactPresetCard({ preset, T, onPick, busy, records, thumbs }) {
  const anchor = usePresetDates(preset.anchorId);
  const end = usePresetDates(preset.endId || null);
  return (
    <button
      onClick={() => !busy && onPick({ ...preset, custom: false })}
      disabled={busy}
      style={{
        display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left",
        background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, padding: "11px 14px",
        cursor: busy ? "wait" : "pointer", color: T.text, fontFamily: "inherit",
        transition: "transform 0.1s, border-color 0.1s", opacity: busy ? 0.6 : 1,
      }}
      onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.borderColor = T.accentBorder; }}
      onMouseLeave={e => { e.currentTarget.style.transform = "none"; e.currentTarget.style.borderColor = T.border; }}
    >
      {thumbs[preset.anchorId]?.image
        ? <img src={thumbs[preset.anchorId].image} alt={preset.name} style={{ width: 38, height: 46, objectFit: "cover", borderRadius: 6, border: `1.5px solid ${T.border2}`, flexShrink: 0 }} />
        : <div style={{ width: 38, height: 46, borderRadius: 6, background: T.surface2, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, flexShrink: 0 }}>🏛️</div>}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span style={{ fontSize: 14, fontWeight: 800, color: T.text }}>{preset.name}</span>
          {preset.mode && (
            <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 6px", background: T.accentBg, color: T.accent, border: `1px solid ${T.accentBorder}`, borderRadius: 8 }}>
              {CATEGORIES[preset.mode].label}
            </span>
          )}
          {records?.[preset.key] !== undefined && (
            <span style={{ fontSize: 10.5, fontWeight: 700, color: "#d4a843", marginLeft: "auto" }}>
              🏅 {records[preset.key]}
            </span>
          )}
        </div>
        <div style={{ fontSize: 11.5, color: T.muted, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {anchor?.label || "…"} → {preset.endId ? (end?.label || "…") : "present"}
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
        style={{ width: "100%", boxSizing: "border-box", padding: "7px 10px", fontSize: 13,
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
    padding: "4px 10px", fontSize: 11.5, fontWeight: active ? 700 : 500, cursor: "pointer",
    background: active ? T.accent : T.surface2, color: active ? T.bg : T.accent,
    border: `1px solid ${T.accentBorder}`, borderRadius: 6,
  });

  return (
    <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, padding: "16px 18px" }}>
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
            style={{ width: "100%", boxSizing: "border-box", padding: "7px 10px", fontSize: 13,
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

export default function StartScreen({ T, dark, setDark, onStart, onContinue, continueGame, onLoadFile, onOpenBoard, loadError, busy, records, board, mobile: mobileProp }) {
  const detectedMobile = useIsMobile();
  const mobile = mobileProp ?? detectedMobile;
  const todayKey = dateKeyOf();
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [modeTab, setModeTab] = useState("classic"); // "classic" | "custom" | "load"
  const [showHelp, setShowHelp] = useState(false);
  const [tutorialDismissed, setTutorialDismissed] = useState(false);
  const archiveDates = useMemo(() => recentDateKeys(todayKey, 14), [todayKey]);

  const puzzles = useMemo(() => dailyPuzzles(selectedDate, PRESENT), [selectedDate]);
  const solvedCount = puzzles.filter(p => bestFor(board, selectedDate, p.n)).length;
  const streak = useMemo(() => dailyStreak(board, todayKey), [board, todayKey]);

  const [tutorialDone, setTutorialDone] = useState(() => {
    try { return !!localStorage.getItem(TUTORIAL_DONE_KEY); } catch { return false; }
  });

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

  const startTutorial = () => {
    if (busy) return;
    setTutorialDone(true);
    onStart({ ...TUTORIAL, custom: false });
  };

  const iconBtn = {
    padding: "6px 10px", background: T.surface, border: `1px solid ${T.border2}`,
    borderRadius: 8, cursor: "pointer", fontSize: 13, color: T.text, fontWeight: 700,
    display: "inline-flex", alignItems: "center", gap: 5,
  };

  const tabBtn = (active) => ({
    padding: "7px 14px", fontSize: 13, fontWeight: active ? 800 : 600, cursor: "pointer",
    background: active ? T.accentBg : "transparent",
    color: active ? T.accent : T.muted,
    border: `1px solid ${active ? T.accentBorder : "transparent"}`,
    borderRadius: 8, transition: "background 0.1s, color 0.1s",
  });

  const isFirstTime = !tutorialDone && !tutorialDismissed && (board?.entries?.length || 0) === 0;

  return (
    <div style={{ minHeight: "100dvh", background: T.bg, color: T.text, fontFamily: "system-ui,sans-serif", touchAction: "manipulation" }}>
      <div style={{ maxWidth: 820, margin: "0 auto", padding: mobile ? "16px 14px 40px" : "28px 20px 56px" }}>

        {/* Slim utility header */}
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: mobile ? 18 : 24 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: mobile ? 18 : 21, fontWeight: 900, letterSpacing: -0.5, lineHeight: 1.15 }}>
              🕰️ Timeline Total Cover
            </div>
            {!mobile && (
              <div style={{ fontSize: 12, color: T.muted, marginTop: 2 }}>
                Cover history in as few lives as possible
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0, alignItems: "center" }}>
            {onOpenBoard && (
              <button onClick={() => onOpenBoard(selectedDate)} style={iconBtn} title="Daily board & streak" aria-label="Daily board">
                {streak > 0 && <span style={{ color: "#e07b54", fontSize: 12 }}>🔥 {streak}</span>}
                <span>🏆</span>
              </button>
            )}
            <button onClick={() => setShowHelp(true)} style={iconBtn} title="How to play & tutorial" aria-label="How to play">
              ❓
            </button>
            <button onClick={() => setDark(d => !d)} style={iconBtn} title="Toggle light/dark" aria-label="Toggle theme">
              {dark ? "☀️" : "🌙"}
            </button>
          </div>
        </header>

        {loadError && (
          <div style={{ color: "#e07b54", fontSize: 13, marginBottom: 14, padding: "8px 12px", background: T.surface, border: "1px solid #e07b5455", borderRadius: 8 }}>
            {loadError}
          </div>
        )}

        {/* Contextual strip: Continue autosave OR first-time tutorial invite (at most one) */}
        {continueGame?.challenge ? (
          <button onClick={() => !busy && onContinue()} disabled={busy}
            style={{
              display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, width: "100%",
              textAlign: "left", background: T.accentBg, border: `1.5px solid ${T.accentBorder}`, borderRadius: 12,
              padding: "11px 16px", marginBottom: 20, cursor: busy ? "wait" : "pointer", color: T.text,
              fontFamily: "inherit", opacity: busy ? 0.6 : 1,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <span style={{ fontSize: 13.5, fontWeight: 800, color: T.accent }}>▶ Continue</span>
              <span style={{ fontSize: 13, fontWeight: 600, marginLeft: 8 }}>{continueGame.challenge.name}</span>
              {continueGame.progress && (
                <span style={{ fontSize: 12, color: T.muted, marginLeft: 8 }}>
                  · {continueGame.progress.people} added · {continueGame.progress.coverPct}%
                </span>
              )}
            </div>
            <span style={{ fontSize: 14, fontWeight: 800, color: T.accent, flexShrink: 0 }}>→</span>
          </button>
        ) : isFirstTime ? (
          <div style={{
            display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10,
            background: T.surface, border: `1px solid ${T.accentBorder}`, borderRadius: 12,
            padding: "10px 14px", marginBottom: 20, fontSize: 13,
          }}>
            <span style={{ color: T.muted }}>
              👋 <strong style={{ color: T.text }}>New here?</strong> Learn in 60 seconds with the quick tutorial.
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <button onClick={startTutorial} disabled={busy}
                style={{ padding: "5px 12px", background: T.accent, color: T.bg, border: "none", borderRadius: 7, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                Start →
              </button>
              <button onClick={() => setTutorialDismissed(true)} aria-label="Dismiss"
                style={{ background: "none", border: "none", color: T.faint, fontSize: 16, cursor: "pointer", padding: "0 2px" }}>
                ×
              </button>
            </div>
          </div>
        ) : null}

        {/* Centerpiece: Today's Puzzles (immediately above the fold) */}
        <section style={{ marginBottom: 28 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h2 style={{ fontSize: 15, fontWeight: 800, margin: 0, letterSpacing: -0.2 }}>
                {selectedDate === todayKey ? "Today's Puzzles" : `Archive · ${selectedDate}`}
              </h2>
              <span style={{
                fontSize: 11, fontWeight: 700, borderRadius: 10, padding: "2px 8px",
                color: solvedCount === 2 ? "#5bb86a" : T.accent,
                background: solvedCount === 2 ? "#5bb86a18" : T.accentBg,
                border: `1px solid ${solvedCount === 2 ? "#5bb86a55" : T.accentBorder}`,
              }}>
                {solvedCount}/2
              </span>
            </div>
            <select
              aria-label="Daily puzzle date"
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              style={{ padding: "4px 8px", fontSize: 12, background: T.surface, color: T.text, border: `1px solid ${T.border2}`, borderRadius: 7, cursor: "pointer" }}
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
          </div>

          <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "repeat(2, 1fr)", gap: 14 }}>
            {puzzles.map(p => (
              <DailyCard
                key={`${selectedDate}-${p.n}`}
                puzzle={p} dateKey={selectedDate} T={T} busy={busy}
                best={bestFor(board, selectedDate, p.n)}
                onPick={onStart}
                thumbs={thumbs}
              />
            ))}
          </div>
        </section>

        {/* Secondary modes: segmented switcher (Classic | Custom | Load save) */}
        <section>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12, borderBottom: `1px solid ${T.border}`, paddingBottom: 8 }}>
            <button onClick={() => setModeTab("classic")} style={tabBtn(modeTab === "classic")}>
              🏛️ Classic ({PRESETS.length})
            </button>
            <button onClick={() => setModeTab("custom")} style={tabBtn(modeTab === "custom")}>
              ⚙️ Custom
            </button>
            <button onClick={() => setModeTab("load")} style={tabBtn(modeTab === "load")}>
              📂 Load save
            </button>
          </div>

          {modeTab === "classic" && (
            <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "repeat(2, 1fr)", gap: 10 }}>
              {PRESETS.map(p => (
                <CompactPresetCard key={p.key} preset={p} T={T} onPick={onStart} busy={busy} records={records} thumbs={thumbs} />
              ))}
            </div>
          )}

          {modeTab === "custom" && (
            <CustomForm T={T} onStart={onStart} busy={busy} mobile={mobile} />
          )}

          {modeTab === "load" && (
            <div style={{ background: T.surface, border: `1px dashed ${T.border2}`, borderRadius: 12, padding: "24px 18px", textAlign: "center" }}>
              <div style={{ fontSize: 13, color: T.muted, marginBottom: 12 }}>
                Resume a game exported as a <code>.json</code> file.
              </div>
              <label style={{
                display: "inline-block", padding: "8px 18px", background: T.accentBg,
                border: `1px solid ${T.accentBorder}`, borderRadius: 8, color: T.accent,
                fontSize: 13, fontWeight: 700, cursor: busy ? "wait" : "pointer",
              }}>
                📂 Choose save file…
                <input type="file" accept=".json" style={{ display: "none" }}
                  onChange={e => { const f = e.target.files?.[0]; if (f) { e.target.value = ""; onLoadFile(f); } }} />
              </label>
            </div>
          )}
        </section>

        {/* Minimal footer */}
        <footer style={{ marginTop: 32, fontSize: 11, color: T.faint, textAlign: "center" }}>
          Data from <a href="https://www.wikidata.org" target="_blank" rel="noreferrer" style={{ color: T.faint }}>Wikidata</a> & <a href="https://en.wikipedia.org" target="_blank" rel="noreferrer" style={{ color: T.faint }}>Wikipedia</a>
          {" · "}
          <a href="https://0rwx.com/" target="_blank" rel="noreferrer" title="0rwx AI usage label: AI made — I curate" style={{ color: T.faint }}>AI:X</a>
          {" · Autosaves locally"}
        </footer>
      </div>

      {showHelp && (
        <HowToPlayModal T={T} mobile={mobile} onStartTutorial={startTutorial} onClose={() => setShowHelp(false)} />
      )}
    </div>
  );
}
