#!/usr/bin/env node
/**
 * fill-holes-wiki.mjs — fast backfill for sparse 25-year slices in
 * scripts/cache-wellknown/windows.jsonl using Wikipedia's incoming-links-sorted
 * `<YEAR> births` search + Wikidata wbgetentities (no slow WDQS scans).
 *
 * After running this, run:
 *   SKIP_SCAN=1 node scripts/fetch-wellknown.mjs
 * to rebuild src/data/wellknown.js with uniform temporal coverage.
 */
import { createReadStream } from "node:fs";
import { appendFile } from "node:fs/promises";
import readline from "node:readline";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(HERE, "cache-wellknown");
const WINDOWS_FILE = path.join(CACHE_DIR, "windows.jsonl");
const ENTITIES_FILE = path.join(CACHE_DIR, "entities.jsonl");

const WP_API = "https://en.wikipedia.org/w/api.php";
const WD_API = "https://www.wikidata.org/w/api.php";
const UA = "total-covering-history-fill-holes/1.0 (https://github.com/Taektiek/total-covering-history)";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function* readJsonl(file) {
  let rl;
  try {
    const stream = createReadStream(file, { encoding: "utf8" });
    await new Promise((res, rej) => { stream.once("open", res); stream.once("error", rej); });
    rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  } catch { return; }
  for await (const line of rl) {
    if (!line.trim()) continue;
    try { yield JSON.parse(line); } catch { /* skip */ }
  }
}

function apiYear(claims, prop) {
  const list = (claims?.[prop] || []).filter(v => v.rank !== "deprecated");
  const ordered = [
    ...list.filter(v => v.rank === "preferred"),
    ...list.filter(v => v.rank !== "preferred"),
  ];
  for (const v of ordered) {
    const val = v.mainsnak?.datavalue?.value;
    const tv = val?.time;
    const prec = val?.precision ?? 9;
    if (!tv || prec < 9) continue;
    const m = /^[+-]?(\d+)-/.exec(tv);
    if (m) {
      let y = parseInt(m[1], 10);
      if (tv.startsWith("-")) y = -y;
      return y;
    }
  }
  return null;
}

function yearOf(dt) {
  const m = /^([+-]?\d{4,})/.exec(dt || "");
  return m ? parseInt(m[1], 10) : null;
}

async function fetchJson(url) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA } });
      if (r.status === 429) { await sleep(2000 * 2 ** attempt); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (attempt === 3) throw e;
      await sleep(1000 * 2 ** attempt);
    }
  }
}

async function main() {
  // 1. Count existing cached people per 25-year slice in 1400..2025
  const existingQids = new Set();
  const sliceCounts = new Map();
  for await (const rec of readJsonl(WINDOWS_FILE)) {
    for (const r of rec.rows || []) {
      const qid = r.item?.value?.split("/").pop();
      const b = yearOf(r.birth?.value);
      if (!qid || b === null) continue;
      if (existingQids.has(qid)) continue;
      existingQids.add(qid);
      const s = Math.floor(b / 25) * 25;
      sliceCounts.set(s, (sliceCounts.get(s) || 0) + 1);
    }
  }

  const sparseSlices = [];
  for (let y = 1400; y < 2000; y += 25) {
    const c = sliceCounts.get(y) || 0;
    if (c < 50) sparseSlices.push([y, c]);
  }
  log(`found ${sparseSlices.length} sparse 25-year slices (<50 people) in 1400..2000:`, sparseSlices.map(([y, c]) => `${y}(${c})`).join(", "));
  if (!sparseSlices.length) return;

  // 2. For each sparse slice, sample 6 evenly-spaced years via Wikipedia top-linked births
  const newQids = new Set();
  for (const [sliceStart] of sparseSlices) {
    const sampleYears = [1, 5, 9, 13, 17, 21].map(o => sliceStart + o);
    for (const yr of sampleYears) {
      const params = new URLSearchParams({
        action: "query",
        generator: "search",
        gsrsearch: `incategory:"${yr}_births"`,
        gsrsort: "incoming_links_desc",
        gsrlimit: "15",
        prop: "pageprops",
        ppprop: "wikibase_item",
        format: "json",
      });
      try {
        const d = await fetchJson(`${WP_API}?${params}`);
        for (const page of Object.values(d.query?.pages || {})) {
          const qid = page.pageprops?.wikibase_item;
          if (qid && /^Q\d+$/.test(qid) && !existingQids.has(qid)) newQids.add(qid);
        }
      } catch (e) {
        log(`  ! year ${yr} failed: ${e.message}`);
      }
      await sleep(120);
    }
    log(`  slice ${sliceStart}..${sliceStart + 24}: total new QIDs queued = ${newQids.size}`);
  }

  // 3. Fetch Wikidata entities (labels|claims|sitelinks) in batches of 50
  const qidList = [...newQids];
  log(`fetching ${qidList.length} Wikidata entities in ${Math.ceil(qidList.length / 50)} batches...`);
  const rowsBySlice = new Map();
  let kept = 0;
  for (let i = 0; i < qidList.length; i += 50) {
    const batch = qidList.slice(i, i + 50);
    const key = batch.join("|");
    const params = new URLSearchParams({
      action: "wbgetentities",
      ids: key,
      props: "labels|claims|sitelinks",
      languages: "en",
      format: "json",
    });
    const d = await fetchJson(`${WD_API}?${params}`);
    const entities = d.entities || {};
    // Cache stripped entities (labels + claims, matching fetch-wellknown.mjs)
    const stripped = {};
    for (const [qid, ent] of Object.entries(entities)) {
      if (!ent || ent.missing !== undefined) continue;
      const isHuman = (ent.claims?.P31 || []).some(v => v.mainsnak?.datavalue?.value?.id === "Q5");
      if (!isHuman) continue;
      const b = apiYear(ent.claims, "P569");
      const de = apiYear(ent.claims, "P570");
      if (b === null) continue;
      const sl = Object.keys(ent.sitelinks || {}).length;
      if (sl < 15) continue;
      stripped[qid] = { id: qid, labels: ent.labels, claims: ent.claims };
      const row = {
        item: { value: `http://www.wikidata.org/entity/${qid}` },
        birth: { value: `${b < 0 ? "-" + String(-b).padStart(4, "0") : String(b).padStart(4, "0")}-01-01T00:00:00Z` },
        sl: { value: String(sl) },
        ...(de !== null ? { death: { value: `${de < 0 ? "-" + String(-de).padStart(4, "0") : String(de).padStart(4, "0")}-01-01T00:00:00Z` } } : {}),
      };
      const s = Math.floor(b / 25) * 25;
      if (!rowsBySlice.has(s)) rowsBySlice.set(s, []);
      rowsBySlice.get(s).push(row);
      kept++;
    }
    if (Object.keys(stripped).length) {
      await appendFile(ENTITIES_FILE, JSON.stringify({ ids: key, entities: stripped }) + "\n", "utf8");
    }
    await sleep(250);
  }

  for (const [s, rows] of [...rowsBySlice.entries()].sort((a, b) => a[0] - b[0])) {
    await appendFile(WINDOWS_FILE, JSON.stringify({ w: [s, s + 25], sl: 15, source: "wiki-backfill", rows }) + "\n", "utf8");
  }
  log(`DONE: appended ${kept} notable people across ${rowsBySlice.size} slices to windows.jsonl & entities.jsonl`);
}

main().catch(err => { console.error("FAILED:", err); process.exit(1); });
