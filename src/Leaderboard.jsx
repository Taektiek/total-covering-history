// Daily board modal: shows both puzzles for the selected date (with par medals
// & spoiler-free share copy), inline player name editor, streak, and recent
// daily history. Store stays isolated in src/daily.js for a future shared backend.
import { useState } from "react";
import {
  dateKeyOf, dailyPuzzles, bestFor, dailyMedal, dailyStreak, formatDailyShare, fmtMs,
} from "./daily.js";
import { PRESENT } from "./lib.js";

export default function Leaderboard({ T, mobile, dateKey, board, playerName, onUpdateName, onClose }) {
  const [nameInput, setNameInput] = useState(playerName || "Player");
  const [copiedKey, setCopiedKey] = useState(null);
  const todayKey = dateKeyOf();
  const streak = dailyStreak(board, todayKey);
  const puzzles = dailyPuzzles(dateKey, PRESENT);

  // Recent solved dates (excluding current dateKey, up to 10)
  const historyMap = new Map();
  for (const e of board.entries || []) {
    if (!historyMap.has(e.dateKey)) historyMap.set(e.dateKey, {});
    historyMap.get(e.dateKey)[e.n] = e;
  }
  const pastDates = [...historyMap.keys()]
    .filter(dk => dk !== dateKey)
    .sort((a, b) => (a < b ? 1 : -1))
    .slice(0, 10);

  const copyShare = (p, best) => {
    const text = formatDailyShare(dateKey, p, { bridgers: best.bridgers ?? best.people, ms: best.ms });
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedKey(p.n);
        setTimeout(() => setCopiedKey(k => (k === p.n ? null : k)), 1800);
      });
    }
  };

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: T.overlay, zIndex: 1000, display: "flex", alignItems: mobile ? "flex-end" : "center", justifyContent: "center", padding: mobile ? 0 : 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: mobile ? "16px 16px 0 0" : 16, width: "100%", maxWidth: 560, maxHeight: mobile ? "85dvh" : "85vh", overflow: "auto", boxShadow: "0 24px 64px rgba(0,0,0,0.5)", padding: "18px 22px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: T.text }}>🏆 Daily Board · {dateKey}</div>
            {streak > 0 && (
              <span style={{ fontSize: 11, fontWeight: 700, color: "#e07b54", background: T.surface2, border: `1px solid ${T.border2}`, borderRadius: 10, padding: "2px 8px" }}>
                🔥 {streak}-day streak
              </span>
            )}
          </div>
          <button onClick={onClose} aria-label="Close" style={{ background: "none", border: "none", color: T.muted, fontSize: 20, cursor: "pointer" }}>×</button>
        </div>

        {/* Inline player name editor (non-blocking) */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, fontSize: 12, color: T.muted }}>
          <span>Player:</span>
          <input
            value={nameInput}
            onChange={e => setNameInput(e.target.value)}
            onBlur={() => onUpdateName?.(nameInput)}
            onKeyDown={e => { if (e.key === "Enter") { onUpdateName?.(nameInput); e.currentTarget.blur(); } }}
            maxLength={32}
            style={{ padding: "3px 8px", fontSize: 12, background: T.surface2, border: `1px solid ${T.border2}`, borderRadius: 6, color: T.text, width: 150, outline: "none" }}
          />
          <span style={{ fontSize: 11, color: T.faint }}>stored locally · fewest bridgers wins</span>
        </div>

        {/* Selected date's two puzzles */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
          {puzzles.map(p => {
            const best = bestFor(board, dateKey, p.n);
            const bridgers = best ? (best.bridgers ?? best.people) : null;
            const medal = best ? dailyMedal(bridgers, p.par) : null;
            return (
              <div key={p.n} style={{ background: T.surface2, border: `1px solid ${best ? T.accentBorder : T.border}`, borderRadius: 10, padding: "10px 12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: T.text }}>
                      #{p.n} {p.icon} {p.theme}
                    </div>
                    <div style={{ fontSize: 11, color: T.muted, marginTop: 2 }}>
                      {p.type === "era"
                        ? `${p.startYear}–${p.endYear} (${p.gap}y) · par ${p.par}`
                        : `${p.anchorLabel} → ${p.endLabel} (${p.gap}y gap) · par ${p.par}`}
                    </div>
                  </div>
                  {best ? (
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 800, color: T.text }}>
                        {medal.icon} {bridgers} {bridgers === 1 ? "bridger" : "bridgers"}
                      </div>
                      <div style={{ fontSize: 11, color: T.muted }}>
                        {fmtMs(best.ms)} ·{" "}
                        <button onClick={() => copyShare(p, best)}
                          style={{ background: "none", border: "none", color: T.accent, cursor: "pointer", fontSize: 11, fontWeight: 700, padding: 0 }}>
                          {copiedKey === p.n ? "✓ copied" : "📋 share"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: 11, color: T.faint, fontStyle: "italic" }}>unsolved</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Past daily history */}
        {pastDates.length > 0 && (
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.8, color: T.muted, textTransform: "uppercase", marginBottom: 6 }}>
              Recent history
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {pastDates.map(dk => {
                const row = historyMap.get(dk);
                const r1 = row[1], r2 = row[2];
                return (
                  <div key={dk} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "5px 8px", borderRadius: 6, background: T.surface, border: `1px solid ${T.border}`, fontSize: 12 }}>
                    <span style={{ fontWeight: 700, color: T.text }}>{dk}</span>
                    <div style={{ display: "flex", gap: 12, color: T.muted }}>
                      <span>
                        ⚡ {r1 ? `${dailyMedal(r1.bridgers ?? r1.people, r1.par).icon} ${r1.bridgers ?? r1.people}` : "—"}
                      </span>
                      <span>
                        🔥 {r2 ? `${dailyMedal(r2.bridgers ?? r2.people, r2.par).icon} ${r2.bridgers ?? r2.people}` : "—"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
