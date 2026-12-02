// Kermaperseet Wrapped — data builder
// Pulls a full year of clan data from the Wise Old Man API and writes data/wrapped.js(on).
//
// Usage:  node scripts/build-data.mjs [--year 2026] [--group 12566] [--fresh]
//         node scripts/build-data.mjs --only gta   (adds just the GTA 6 comparison to the existing data)
// WOM allows 20 req/min without an API key. Set WOM_API_KEY to go faster (100 req/min).
// Responses are cached in .cache/ so an interrupted run resumes where it left off.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};

const GROUP_ID = Number(arg("group", 12566));
const YEAR = Number(arg("year", new Date().getUTCFullYear()));
const FRESH = args.includes("--fresh");
const API = "https://api.wiseoldman.net/v2";
const API_KEY = process.env.WOM_API_KEY;
const MIN_GAP_MS = API_KEY ? 650 : 3200;

const START = new Date(Date.UTC(YEAR, 0, 1));
const NOW = new Date();
const END = NOW < new Date(Date.UTC(YEAR + 1, 0, 1)) ? NOW : new Date(Date.UTC(YEAR + 1, 0, 1));

const CACHE_DIR = path.join(ROOT, ".cache");
fs.mkdirSync(CACHE_DIR, { recursive: true });
fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });

let lastRequest = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let requestCount = 0;

async function get(endpoint, { cache = true, tag = "" } = {}) {
  const url = `${API}${endpoint}`;
  const key = crypto.createHash("sha1").update(url + tag).digest("hex");
  const file = path.join(CACHE_DIR, `${key}.json`);
  if (cache && !FRESH && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));

  for (let attempt = 1; attempt <= 6; attempt++) {
    const wait = lastRequest + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    requestCount++;
    const res = await fetch(url, {
      headers: { "User-Agent": "kermaperseet-wrapped", ...(API_KEY ? { "x-api-key": API_KEY } : {}) },
    });
    if (res.status === 429) {
      const reset = Number(res.headers.get("ratelimit-reset") || 30);
      console.log(`  rate limited, waiting ${reset + 2}s…`);
      await sleep((reset + 2) * 1000);
      continue;
    }
    if (!res.ok) {
      if (res.status >= 500 && attempt < 6) {
        await sleep(5000 * attempt);
        continue;
      }
      throw new Error(`${res.status} ${res.statusText} for ${url}`);
    }
    const json = await res.json();
    if (cache) fs.writeFileSync(file, JSON.stringify(json));
    return json;
  }
  throw new Error(`Gave up on ${url}`);
}

// ---------- helpers ----------
const XP_TABLE = (() => {
  const t = [0, 0];
  let points = 0;
  for (let lvl = 1; lvl < 126; lvl++) {
    points += Math.floor(lvl + 300 * Math.pow(2, lvl / 7));
    t.push(Math.floor(points / 4));
  }
  return t;
})();
const levelFor = (xp) => {
  if (xp == null || xp < 0) return 1;
  let lvl = 1;
  while (lvl < 99 && XP_TABLE[lvl + 1] <= xp) lvl++;
  return lvl;
};
const iso = (d) => d.toISOString();
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

// Feeds like achievements are newest-first, so new entries shift every page. Cache pages per day only,
// otherwise a rerun mixes fresh page 1 with stale later pages and drops or duplicates entries.
async function paginate(endpoint, stopWhen) {
  const out = [];
  const tag = iso(NOW).slice(0, 10);
  for (let offset = 0; ; offset += 50) {
    const sep = endpoint.includes("?") ? "&" : "?";
    const page = await get(`${endpoint}${sep}limit=50&offset=${offset}`, { cache: offset > 0, tag });
    out.push(...page);
    if (page.length < 50) break;
    if (stopWhen && stopWhen(page[page.length - 1])) break;
  }
  // Entries that share a timestamp can come back on two pages, so drop exact repeats.
  const seen = new Set();
  return out.filter((x) => {
    const key = JSON.stringify(x);
    return seen.has(key) ? false : (seen.add(key), true);
  });
}

// ---------- GTA 6 effect ----------
// GTA 6 came out on 19 November 2026. Compare the clan's play in equal windows before and after,
// Only full UTC days are counted. (Daily series are too spiky: most members get updated on the same days.)
const GTA_RELEASE = new Date(Date.UTC(2026, 10, 19));
async function gtaEffect(players) {
  if (GTA_RELEASE < START || GTA_RELEASE >= END) return null;
  const DAY = 86400000;
  const today = new Date(Math.floor(END.getTime() / DAY) * DAY);
  const n = Math.min(14, Math.round((today - GTA_RELEASE) / DAY)); // full days since launch, max two weeks
  if (n < 3) return null;
  const before = [new Date(GTA_RELEASE - n * DAY), GTA_RELEASE];
  const after = [GTA_RELEASE, new Date(GTA_RELEASE.getTime() + n * DAY)];
  console.log(`GTA 6 effect: ${n} days before vs ${n} days after ${iso(GTA_RELEASE).slice(0, 10)}…`);

  // Per player: [xpBefore, xpAfter, ehbBefore, ehbAfter, ehpBefore, ehpAfter]
  const per = new Map([...players.keys()].map((id) => [id, [0, 0, 0, 0, 0, 0]]));
  const totals = {};
  for (const [mi, metric] of ["overall", "ehb", "ehp"].entries()) {
    for (const [wi, [s, e]] of [before, after].entries()) {
      const rows = await get(`/groups/${GROUP_ID}/gained?metric=${metric}&startDate=${iso(s)}&endDate=${iso(e)}&limit=500`, {
        tag: [...players.keys()].length + "",
      });
      let sum = 0, active = 0;
      for (const row of rows) {
        const v = per.get(row.player.id);
        if (!v || !(row.data.gained > 0)) continue;
        v[mi * 2 + wi] = metric === "overall" ? row.data.gained : round(row.data.gained, 1);
        sum += row.data.gained;
        active++;
      }
      totals[`${metric}_${wi ? "after" : "before"}`] = round(sum, 1);
      if (metric === "overall") totals[`active_${wi ? "after" : "before"}`] = active;
    }
  }

  for (const [id, v] of per) if (v.some((x) => x > 0)) players.get(id).gta = v;
  return { release: iso(GTA_RELEASE).slice(0, 10), days: n, totals };
}

function writeOut(out) {
  const json = JSON.stringify(out);
  fs.writeFileSync(path.join(ROOT, "data", "wrapped.json"), json);
  fs.writeFileSync(path.join(ROOT, "data", "wrapped.js"), `window.WRAPPED_DATA = ${json};\n`);
  // Bust browser caches so returning visitors get the fresh data.
  const indexPath = path.join(ROOT, "index.html");
  const stamp = NOW.getTime().toString(36);
  fs.writeFileSync(indexPath, fs.readFileSync(indexPath, "utf8").replace(/src="data\/wrapped\.js(\?v=[^"]*)?"/, `src="data/wrapped.js?v=${stamp}"`));
  return json;
}

// ---------- main ----------
async function main() {
  if (arg("only") === "gta") {
    const out = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "wrapped.json"), "utf8"));
    const players = new Map(out.players.map((p) => [p.id, p]));
    for (const p of players.values()) delete p.gta;
    out.gta = await gtaEffect(players);
    writeOut(out);
    console.log(`Done. Added the GTA 6 comparison (${requestCount} API requests).`);
    return;
  }

  console.log(`Building Wrapped ${YEAR} for group ${GROUP_ID} (${iso(START)} → ${iso(END)})`);

  const group = await get(`/groups/${GROUP_ID}`, { cache: false });
  console.log(`Group: ${group.name}, ${group.memberCount} members`);

  const players = new Map();
  for (const m of group.memberships) {
    const p = m.player;
    players.set(p.id, {
      id: p.id,
      name: p.displayName,
      type: p.type,
      build: p.build,
      country: p.country,
      role: m.role,
      joinedAt: m.createdAt,
      registeredAt: p.registeredAt,
      updatedAt: p.updatedAt,
      exp: p.exp,
      ehp: round(p.ehp),
      ehb: round(p.ehb),
      ttm: round(p.ttm),
      g: {},
      c: {},
      lv: {},
      monthly: [],
      monthlyEhb: [],
      mx: {},
    });
  }

  // Discover metric list from one player's gains.
  const sample = await get(`/players/${encodeURIComponent(group.memberships[0].player.username)}/gained?period=week`);
  const metrics = {
    skills: Object.keys(sample.data.skills),
    bosses: Object.keys(sample.data.bosses),
    activities: Object.keys(sample.data.activities),
    computed: Object.keys(sample.data.computed),
  };
  const allMetrics = [...metrics.skills, ...metrics.computed, ...metrics.bosses, ...metrics.activities];
  const range = `startDate=${iso(START)}&endDate=${iso(END)}`;

  console.log(`Fetching yearly gains for ${allMetrics.length} metrics…`);
  let i = 0;
  for (const metric of allMetrics) {
    i++;
    process.stdout.write(`  [${i}/${allMetrics.length}] ${metric}            \r`);
    const rows = await get(`/groups/${GROUP_ID}/gained?metric=${metric}&${range}&limit=500`);
    const isSkill = metrics.skills.includes(metric);
    for (const row of rows) {
      const p = players.get(row.player.id);
      if (!p) continue;
      const gained = row.data.gained;
      if (gained > 0) p.g[metric] = metrics.computed.includes(metric) ? round(gained) : gained;
      if (isSkill && metric !== "overall" && gained > 0) {
        const a = levelFor(row.data.start);
        const b = levelFor(row.data.end);
        if (b > a) p.lv[metric] = [row.data.start <= 0 ? 1 : a, b];
      }
      if (metric === "overall") p.firstSeen = row.startDate;
    }
  }
  console.log("");

  // Current all-time values: Hall of Fame "all time" boards and achievement rarity.
  console.log(`Fetching current hiscores for ${allMetrics.length} metrics…`);
  const today = iso(NOW).slice(0, 10);
  i = 0;
  for (const metric of allMetrics) {
    i++;
    process.stdout.write(`  [${i}/${allMetrics.length}] ${metric}            \r`);
    const rows = await get(`/groups/${GROUP_ID}/hiscores?metric=${metric}&limit=500`, { tag: today });
    for (const row of rows) {
      const p = players.get(row.player.id);
      if (!p) continue;
      const d = row.data;
      const v = d.experience ?? d.kills ?? d.score ?? d.value ?? 0;
      if (v > 0) p.c[metric] = metrics.computed.includes(metric) ? round(v) : v;
    }
  }
  console.log("");

  // Monthly breakdown for overall XP + EHB.
  const months = [];
  for (let m = 0; m < 12; m++) {
    const s = new Date(Date.UTC(YEAR, m, 1));
    if (s >= END) break;
    const e = new Date(Math.min(Date.UTC(YEAR, m + 1, 1), END.getTime()));
    months.push([s, e]);
  }
  // Extra monthly series for the newest raid, so the page can show when the clan got into it.
  // Group gains only list current members, so a cached month goes stale when the roster changes.
  const rosterTag = crypto.createHash("sha1").update([...players.keys()].sort().join(",")).digest("hex");
  const MONTHLY_EXTRA = ["the_fractured_archive"].filter((m) => allMetrics.includes(m));
  console.log(`Fetching monthly breakdown (${months.length} months)…`);
  for (const [mi, [s, e]] of months.entries()) {
    const current = e.getTime() === END.getTime(); // don't cache an unfinished month
    for (const metric of MONTHLY_EXTRA) {
      const rows = await get(`/groups/${GROUP_ID}/gained?metric=${metric}&startDate=${iso(s)}&endDate=${iso(e)}&limit=500`, {
        cache: !current,
        tag: rosterTag,
      });
      for (const row of rows) {
        const p = players.get(row.player.id);
        if (!p || !(row.data.gained > 0)) continue;
        (p.mx[metric] ??= Array(months.length).fill(0))[mi] = row.data.gained;
      }
    }
    for (const metric of ["overall", "ehb"]) {
      const rows = await get(`/groups/${GROUP_ID}/gained?metric=${metric}&startDate=${iso(s)}&endDate=${iso(e)}&limit=500`, {
        cache: !current,
        tag: rosterTag,
      });
      for (const row of rows) {
        const p = players.get(row.player.id);
        if (!p) continue;
        const arr = metric === "overall" ? p.monthly : p.monthlyEhb;
        arr[mi] = metric === "ehb" ? round(row.data.gained, 1) : row.data.gained;
      }
    }
  }
  for (const p of players.values()) {
    for (let mi = 0; mi < months.length; mi++) {
      p.monthly[mi] ??= 0;
      p.monthlyEhb[mi] ??= 0;
    }
  }

  console.log("Fetching achievements…");
  const achievementsRaw = await paginate(`/groups/${GROUP_ID}/achievements`, (last) => new Date(last.createdAt) < START);
  const achievements = achievementsRaw
    .filter((a) => new Date(a.createdAt) >= START && new Date(a.createdAt) <= END && players.has(a.playerId))
    .map((a) => ({ p: a.playerId, name: a.name, metric: a.metric, threshold: a.threshold, measure: a.measure, at: a.createdAt }));

  // How many current members hold each achievement (from current hiscores), for "rarest achievement".
  const baseSkills = metrics.skills.filter((s) => s !== "overall");
  const holds = (p, a) =>
    a.metric === "overall" && a.measure === "levels"
      ? baseSkills.every((s) => (p.c[s] || 0) >= a.threshold / baseSkills.length) // "Base 90 Stats", "Maxed Overall"
      : (p.c[a.metric] || 0) >= a.threshold;
  const holderCount = new Map();
  for (const a of achievements) {
    const key = `${a.metric}|${a.measure}|${a.threshold}`;
    if (!holderCount.has(key)) holderCount.set(key, [...players.values()].filter((p) => holds(p, a)).length);
    a.holders = Math.max(1, holderCount.get(key));
  }

  console.log("Fetching name changes…");
  const ncRaw = await paginate(`/groups/${GROUP_ID}/name-changes`, (last) => new Date(last.createdAt) < START);
  const nameChanges = ncRaw
    .filter((n) => n.status === "approved" && new Date(n.resolvedAt || n.createdAt) >= START && players.has(n.playerId))
    .map((n) => ({ p: n.playerId, from: n.oldName, to: n.newName, at: n.resolvedAt || n.createdAt }));

  console.log("Fetching group activity…");
  const actRaw = await paginate(`/groups/${GROUP_ID}/activity`, (last) => new Date(last.createdAt) < START);
  const activity = actRaw
    .filter((a) => new Date(a.createdAt) >= START)
    .map((a) => ({ p: a.playerId, name: a.player?.displayName, type: a.type, role: a.role, at: a.createdAt }));

  console.log("Fetching competitions…");
  const compList = await get(`/groups/${GROUP_ID}/competitions?limit=50`, { cache: false });
  const competitions = [];
  for (const c of compList) {
    if (new Date(c.endsAt) < START || new Date(c.startsAt) > END) continue;
    const finished = new Date(c.endsAt) < NOW;
    const detail = await get(`/competitions/${c.id}`, { cache: finished });
    const standings = (detail.participations || [])
      .filter((x) => x.progress?.gained > 0)
      .sort((a, b) => b.progress.gained - a.progress.gained);
    competitions.push({
      id: c.id,
      title: c.title,
      metric: c.metric,
      type: c.type,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      participants: c.participantCount,
      top: standings.slice(0, 5).map((x) => ({ p: x.player.id, name: x.player.displayName, gained: x.progress.gained })),
    });
  }

  const gta = await gtaEffect(players);

  console.log("Fetching group statistics…");
  const stats = await get(`/groups/${GROUP_ID}/statistics`, { cache: false });
  const avgOverall = stats.averageStats?.data?.skills?.overall;

  const out = {
    meta: {
      groupId: group.id,
      name: group.name,
      clanChat: group.clanChat,
      description: group.description,
      homeworld: group.homeworld,
      memberCount: group.memberCount,
      createdAt: group.createdAt,
      year: YEAR,
      from: iso(START),
      to: iso(END),
      generatedAt: iso(NOW),
      months: months.map(([s]) => s.toISOString().slice(0, 7)),
    },
    metrics,
    stats: {
      maxedCombat: stats.maxedCombatCount,
      maxedTotal: stats.maxedTotalCount,
      maxed200ms: stats.maxed200msCount,
      avgTotalLevel: avgOverall?.level,
      avgExp: avgOverall?.experience,
      avgEhp: avgOverall?.ehp,
    },
    players: [...players.values()],
    achievements,
    nameChanges,
    activity,
    competitions,
    gta,
  };

  const json = writeOut(out);
  console.log(
    `Done. ${out.players.length} players, ${achievements.length} achievements, ${competitions.length} competitions. ` +
      `${requestCount} API requests. Wrote data/wrapped.js (${(json.length / 1024).toFixed(0)} KB)`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
