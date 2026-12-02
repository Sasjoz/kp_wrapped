/* Kermaperseet Wrapped — story player + all the stat crunching.
   Data comes from data/wrapped.js (built by scripts/build-data.mjs from the Wise Old Man API). */
(() => {
  "use strict";

  const D = window.WRAPPED_DATA;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  if (!D) {
    $("#home-inner").innerHTML = `
      <div class="err">
        <p><b>No data yet.</b></p>
        <p>Build the clan data first:</p>
        <p><code>node scripts/build-data.mjs</code></p>
        <p>Then reload this page.</p>
      </div>`;
    return;
  }

  // ---------------------------------------------------------------- formatting
  const NAMES = {
    overall: "Overall", ehp: "EHP", ehb: "EHB",
    tzkal_zuk: "TzKal-Zuk", tztok_jad: "TzTok-Jad", kreearra: "Kree'arra", kril_tsutsaroth: "K'ril Tsutsaroth",
    vetion: "Vet'ion", phosanis_nightmare: "Phosani's Nightmare", the_corrupted_gauntlet: "Corrupted Gauntlet",
    chambers_of_xeric_challenge_mode: "CoX Challenge Mode", theatre_of_blood_hard_mode: "ToB Hard Mode",
    tombs_of_amascut_expert: "ToA Expert", clue_scrolls_all: "Clue scrolls", collections_logged: "Collection log slots",
    colosseum_glory: "Colosseum glory", soul_wars_zeal: "Soul Wars zeal", pvp_arena: "PvP Arena",
    bounty_hunter_hunter: "Bounty Hunter (hunter)", bounty_hunter_rogue: "Bounty Hunter (rogue)",
    thermonuclear_smoke_devil: "Thermonuclear Smoke Devil", the_royal_titans: "Royal Titans",
    league_points: "League points", lunar_chests: "Lunar Chests", barrows_chests: "Barrows",
    clue_scrolls_beginner: "Beginner clues", clue_scrolls_easy: "Easy clues", clue_scrolls_medium: "Medium clues",
    clue_scrolls_hard: "Hard clues", clue_scrolls_elite: "Elite clues", clue_scrolls_master: "Master clues",
  };
  const nice = (m) =>
    NAMES[m] ||
    m.split("_").map((w, i) => (i > 0 && ["of", "the", "and"].includes(w) ? w : w[0].toUpperCase() + w.slice(1))).join(" ");
  const icon = (m) => `assets/metrics/${m}.png`;
  const img = (m, cls = "") => `<img class="px ${cls}" src="${icon(m)}" alt="" loading="eager">`;

  const trim = (x, d) => String(+x.toFixed(d));
  function compact(n) {
    const a = Math.abs(n);
    if (a >= 1e9) return full(n / 1e6) + "M"; // OSRS style: 12,838M rather than 12.8B
    if (a >= 1e6) return trim(n / 1e6, a >= 1e8 ? 0 : 1) + "M";
    if (a >= 1e4) return trim(n / 1e3, a >= 1e5 ? 0 : 1) + "K";
    return Math.round(n).toLocaleString("en");
  }
  const full = (n) => Math.round(n).toLocaleString("en");
  const fmt = (n, f) => (f === "c" ? compact(n) : f === "d1" ? trim(n, 1) : full(n));
  const stk = (n) => (n < 1e5 ? "stk-y" : n < 1e7 ? "stk-w" : "stk-g");
  const cnt = (v, f = "n") => `<span class="count" data-to="${v}" data-fmt="${f}">${fmt(v, f)}</span>`;
  const pct = (x) => (x >= 0.995 ? "99" : x < 0.01 ? trim(x * 100, 1) : String(Math.round(x * 100)));
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const monthName = (key) => MONTHS[+key.slice(5, 7) - 1];
  const plural = (n, one, many) => `${full(n)} ${n === 1 ? one : many || one + "s"}`;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // ---------------------------------------------------------------- data
  const YEAR = D.meta.year;
  const P = D.players;
  const byId = new Map(P.map((p) => [p.id, p]));
  const M = D.metrics;
  const SKILLS = M.skills.filter((s) => s !== "overall");
  const BOSSES = M.bosses;
  // Raids grouped by family (normal + hard mode). Only metrics present in the data are kept, so older data files still load.
  const NEW_RAID = "the_fractured_archive";
  const RAID_FAMILIES = [
    { id: "cox", label: "Chambers of Xeric", short: "CoX", icon: "chambers_of_xeric", ms: ["chambers_of_xeric", "chambers_of_xeric_challenge_mode"] },
    { id: "tob", label: "Theatre of Blood", short: "ToB", icon: "theatre_of_blood", ms: ["theatre_of_blood", "theatre_of_blood_hard_mode"] },
    { id: "toa", label: "Tombs of Amascut", short: "ToA", icon: "tombs_of_amascut", ms: ["tombs_of_amascut", "tombs_of_amascut_expert"] },
    { id: "tfa", label: "The Fractured Archive", short: "Archive", icon: NEW_RAID, ms: [NEW_RAID] },
  ]
    .map((f) => ({ ...f, ms: f.ms.filter((m) => BOSSES.includes(m)) }))
    .filter((f) => f.ms.length);
  const RAIDS = RAID_FAMILIES.flatMap((f) => f.ms);
  const HAS_NEW_RAID = BOSSES.includes(NEW_RAID);
  const WILDY = ["artio", "callisto", "calvarion", "vetion", "spindel", "venenatis", "chaos_elemental", "chaos_fanatic", "crazy_archaeologist", "scorpia", "last_man_standing", "bounty_hunter_hunter", "bounty_hunter_rogue"];
  const MINIGAMES = ["wintertodt", "tempoross", "guardians_of_the_rift", "zalcano"];
  const MAX_XP = 13034431;
  const MAX_TOTAL_XP = MAX_XP * SKILLS.length;

  const g = (p, m) => p.g[m] || 0;
  const sumBy = (arr, f) => arr.reduce((s, x) => s + (f(x) || 0), 0);
  const kills = (p) => sumBy(BOSSES, (b) => g(p, b));
  const raids = (p) => sumBy(RAIDS, (r) => g(p, r));
  const famOf = (p, f) => sumBy(f.ms, (m) => g(p, m));
  const archive = (p) => g(p, NEW_RAID);
  const hours = (p) => g(p, "ehp") + g(p, "ehb");
  const ranked = (f, filter = () => true) => P.filter((p) => f(p) > 0 && filter(p)).sort((a, b) => f(b) - f(a));
  const rankOf = (p, f) => {
    const v = f(p);
    if (v <= 0) return null;
    return 1 + P.filter((q) => f(q) > v).length;
  };
  const yearStart = new Date(D.meta.from);

  const clan = (() => {
    const total = (m) => sumBy(P, (p) => g(p, m));
    const bossTotals = BOSSES.map((m) => ({ m, v: total(m) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
    const skillTotals = SKILLS.map((m) => ({ m, v: total(m) })).sort((a, b) => b.v - a.v);
    const new99s = [];
    let levels = 0;
    for (const p of P) {
      for (const [s, [a, b]] of Object.entries(p.lv)) {
        levels += b - a;
        if (b === 99 && a < 99) new99s.push({ p, s });
      }
    }
    const monthly = D.meta.months.map((_, i) => sumBy(P, (p) => p.monthly[i]));
    return {
      xp: total("overall"),
      ehp: total("ehp"),
      ehb: total("ehb"),
      kills: sumBy(bossTotals, (x) => x.v),
      bossTotals,
      skillTotals,
      new99s,
      levels,
      monthly,
      active: P.filter((p) => g(p, "overall") > 0 || g(p, "ehb") > 0).length,
      clues: total("clue_scrolls_all"),
      clog: total("collections_logged"),
      raids: sumBy(RAIDS, total),
      raidFamilies: RAID_FAMILIES.map((f) => ({ ...f, v: sumBy(f.ms, total) })).sort((a, b) => b.v - a.v),
      archive: total(NEW_RAID),
      archivists: P.filter((p) => g(p, NEW_RAID) > 0).length,
      archiveMonthly: D.meta.months.map((_, i) => sumBy(P, (p) => p.mx?.[NEW_RAID]?.[i] || 0)),
      irons: P.filter((p) => ["ironman", "hardcore", "ultimate"].includes(p.type)),
      zuk: total("tzkal_zuk"),
      zukers: P.filter((p) => g(p, "tzkal_zuk") > 0).length,
      jad: total("tztok_jad"),
      sol: total("sol_heredit"),
      cg: total("the_corrupted_gauntlet"),
      sailing: total("sailing"),
      joined: D.activity.filter((a) => a.type === "joined").length,
      stayed: P.filter((p) => new Date(p.joinedAt) >= new Date(D.meta.from)).length,
      left: D.activity.filter((a) => a.type === "left").length,
    };
  })();

  const dateStr = (s) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

  // ---------------------------------------------------------------- GTA 6 effect
  // Equal windows before and after GTA 6's launch (built by scripts/build-data.mjs). p.gta = [xpB, xpA, ehbB, ehbA, ehpB, ehpA]
  const GTA = D.gta || null;
  const change = (a, b) => (a > 0 ? (b - a) / a : 0);
  const signed = (x) => `${x >= 0 ? "+" : "−"}${Math.round(Math.abs(x) * 100)}%`;
  const gtaVanished = (p) => p.gta && p.gta[0] > 0 && p.gta[1] === 0 && p.gta[3] === 0 && p.gta[5] === 0;
  // GTA-style wanted level: how hard your Gielinor time dropped after launch.
  function wantedLevel(p) {
    if (!p.gta) return 0;
    if (gtaVanished(p)) return 5;
    const before = p.gta[2] + p.gta[4], after = p.gta[3] + p.gta[5];
    const d = change(before, after);
    return d <= -0.75 ? 4 : d <= -0.5 ? 3 : d <= -0.25 ? 2 : d < -0.05 ? 1 : 0;
  }
  const stars = (n) => `<span class="stars" aria-label="Wanted level ${n} of 5">${"★".repeat(n)}<i>${"★".repeat(5 - n)}</i></span>`;

  // The member just above you in XP gained (or, for #1, the one chasing you).
  const xpOrder = ranked((p) => g(p, "overall"));
  function rivalOf(p) {
    const i = xpOrder.indexOf(p);
    if (i < 0 || xpOrder.length < 2) return null;
    const r = xpOrder[i === 0 ? 1 : i - 1];
    return Object.assign(Object.create(r), { rank: (i === 0 ? 1 : i - 1) + 1 });
  }

  // Achievement rarity: how many current members hold it (computed at build time from current hiscores).
  // Ties break on how many members even train/kill that metric: rare among many players beats rare among few.
  const participants = {};
  for (const m of [...M.skills, ...M.bosses, ...M.activities, ...M.computed]) participants[m] = P.filter((p) => (p.c?.[m] || 0) > 0).length || 1;
  const rarest = (list) =>
    list
      .filter((a) => a.holders)
      .slice()
      .sort((x, y) => x.holders - y.holders || x.holders / participants[x.metric] - y.holders / participants[y.metric] || y.threshold - x.threshold);

  // ---------------------------------------------------------------- personas
  function persona(p) {
    const xp = g(p, "overall");
    const h = hours(p);
    const bossShare = h > 0 ? g(p, "ehb") / h : 0;
    const k = kills(p);
    const r = raids(p);
    const wild = sumBy(WILDY, (m) => g(p, m));
    const mini = sumBy(MINIGAMES, (m) => g(p, m));
    const clues = g(p, "clue_scrolls_all");
    if (xp < 300000 && g(p, "ehb") < 1)
      return { key: "bear", title: "The Hibernating Bear", icon: "hitpoints", tags: ["Professional logger-outer", "Bank standing"], text: "You touched grass this year. Gielinor missed you. Next year is your comeback arc." };
    if (r >= 50 && r / Math.max(k, 1) >= 0.35)
      return { key: "raid", title: "The Raid Rat", icon: topOf(p, RAIDS, 1)[0].m, tags: [`${full(r)} raids`, archive(p) ? "Archive regular" : "Purple hunter", "Mains the scale"], text: "Scuffed runs, dry streaks, and that one purple you still talk about. You live in the raid lobby." };
    if (wild >= 250)
      return { key: "wild", title: "The Wildy Menace", icon: "callisto", tags: [`${full(wild)} wildy kills`, "Risks it", "Logs out at 1 HP"], text: "Skull on, brain off. Pkers fear you, or at least know you by name." };
    if (clues >= 150)
      return { key: "clue", title: "The Clue Goblin", icon: "clue_scrolls_all", tags: [`${full(clues)} caskets`, "STASH collector", "Emote expert"], text: "Every casket might be the one. Third-age is coming. Any day now." };
    if (g(p, "sailing") / Math.max(xp, 1) >= 0.25)
      return { key: "sail", title: "The Sea Dog", icon: "sailing", tags: ["Captain", "Knows the tides", "Smells of salt"], text: "When Gielinor got boats, you got a new personality. Arr." };
    if (bossShare >= 0.55)
      return { key: "boss", title: "The Bossing Machine", icon: topOf(p, BOSSES)[0]?.m || "ehb", tags: [`${full(k)} kills`, "Prayer flicker", "Gear-scaped"], text: "Skilling is just what you do while the potions run out. You came here to kill things." };
    if (g(p, "slayer") / Math.max(xp, 1) >= 0.18 && xp > 5e6)
      return { key: "slay", title: "The Slayer Sweat", icon: "slayer", tags: [`${compact(g(p, "slayer"))} Slayer XP`, "Task skipper", "Cannon owner"], text: "Turael who? You spent the year in a cave with a cannon and a task list." };
    if (mini >= 300)
      return { key: "mini", title: "The Minigame Enjoyer", icon: topOf(p, MINIGAMES, 1)[0].m, tags: [`${full(mini)} games`, "Team player", "Points collector"], text: "Why train normally when you can do it with friends and a reward shop?" };
    if (bossShare < 0.12 && xp > 1e6)
      return { key: "monk", title: "The Skilling Monk", icon: topOf(p, SKILLS)[0]?.m || "overall", tags: ["Pacifist", "AFK master", "Tick perfect"], text: "Bosses are a myth. You found inner peace in the XP drops." };
    return { key: "all", title: "The All-Rounder", icon: "overall", tags: ["Jack of all trades", "Balanced build", "Main character"], text: "A bit of everything: skills, bosses, clues. The definition of a well-rounded account." };
  }


  // ---------------------------------------------------------------- Spotify-style extras
  // "Top X% of fans": your rank among members who gained anything in that metric.
  const fansOf = (m) => P.filter((q) => g(q, m) > 0).length;
  const fanTop = (p, m) => {
    const rk = rankOf(p, (q) => g(q, m));
    return rk ? { rk, fans: fansOf(m), share: rk / fansOf(m) } : null;
  };
  const topShare = (x) => (x <= 0.01 ? "1" : x < 0.1 ? String(Math.max(1, Math.round(x * 100))) : String(Math.round(x * 100 / 5) * 5 || 5));

  // Top genres: XP split across skill families.
  const GENRES = [
    { id: "combat", label: "Combat", icon: "attack", ms: ["attack", "strength", "defence", "hitpoints", "ranged", "magic", "prayer"] },
    { id: "gather", label: "Gathering", icon: "mining", ms: ["mining", "fishing", "woodcutting", "hunter", "farming"] },
    { id: "artisan", label: "Artisan", icon: "crafting", ms: ["cooking", "crafting", "smithing", "fletching", "firemaking", "herblore", "runecrafting", "construction"] },
    { id: "support", label: "Support", icon: "agility", ms: ["agility", "thieving", "slayer"] },
    { id: "sail", label: "Sailing", icon: "sailing", ms: ["sailing"] },
  ]
    .map((x) => ({ ...x, ms: x.ms.filter((m) => SKILLS.includes(m)) }))
    .filter((x) => x.ms.length);
  const genresOf = (p) => {
    const rows = GENRES.map((x) => ({ ...x, v: sumBy(x.ms, (m) => g(p, m)) })).filter((x) => x.v > 0);
    const tot = sumBy(rows, (x) => x.v) || 1;
    return rows.map((x) => ({ ...x, share: x.v / tot })).sort((a, b) => b.v - a.v);
  };

  // Gielinor Twin: the member whose year looks most like yours (cosine similarity on log-scaled gains).
  const twinVec = new Map();
  const vecOf = (p) => {
    if (!twinVec.has(p)) {
      const v = [...SKILLS.map((m) => Math.log1p(g(p, m) / 1000)), ...BOSSES.map((m) => 1.5 * Math.log1p(g(p, m))), ...M.activities.map((m) => Math.log1p(g(p, m)))];
      const n = Math.hypot(...v) || 1;
      twinVec.set(p, v.map((x) => x / n));
    }
    return twinVec.get(p);
  };
  function twinOf(p) {
    if (g(p, "overall") <= 0) return null;
    const a = vecOf(p);
    let best = null;
    for (const q of P) {
      if (q === p || g(q, "overall") <= 0) continue;
      const b = vecOf(q);
      let s = 0;
      for (let i = 0; i < a.length; i++) s += a[i] * b[i];
      if (!best || s > best.sim) best = { q, sim: s };
    }
    return best && best.sim > 0.3 ? best : null;
  }

  // Relationship status with Gielinor, from how XP spread across the months.
  function relationship(p) {
    const lastDay = new Date(D.meta.to).getUTCDate();
    // Only count months since Wise Old Man started tracking you, and skip a month that has barely started.
    const first = p.firstSeen ? D.meta.months.indexOf(p.firstSeen.slice(0, 7)) : 0;
    const mons = p.monthly.slice(Math.max(0, first), lastDay < 20 && p.monthly.length > 1 ? -1 : undefined);
    const n = mons.length;
    const tot = sumBy(mons, (v) => v);
    if (tot <= 0) return null;
    if (n < 4) return { label: "Just met", emoji: "👋", text: `Wise Old Man only started tracking you in ${MONTHS[new Date(p.firstSeen).getUTCMonth()]}. Too early to put a label on it.` };
    const active = mons.filter((v) => v > 0).length;
    const peak = Math.max(...mons) / tot;
    const late = sumBy(mons.slice(-3), (v) => v) / tot;
    let gaps = 0;
    for (let i = 1; i < n; i++) if (mons[i - 1] > 0 && mons[i] === 0 && mons.slice(i).some((v) => v > 0)) gaps++;
    if (active >= n - 1 && peak < 0.25) return { label: "Ride or die", emoji: "💍", text: `Active in ${active} of ${n} months. Gielinor never once had to wonder where you were.` };
    if (late >= 0.6 && n >= 6) return { label: "Honeymoon phase", emoji: "🌹", text: `${pct(late)}% of your XP came in the last three months. New relationship energy.` };
    if (peak >= 0.45) return { label: "Situationship", emoji: "🫠", text: `${pct(peak)}% of your year happened in a single month. Intense, then "let's see where it goes".` };
    if (gaps >= 2) return { label: "On and off", emoji: "🔁", text: `You left. You came back. You left again. Gielinor keeps taking you back.` };
    if (active <= n / 3) return { label: "Long distance", emoji: "✈️", text: `Only ${active} active ${active === 1 ? "month" : "months"} this year, but the spark is still there.` };
    return { label: "Steady relationship", emoji: "🏡", text: `Comfortable, consistent, no drama. Active in ${active} of ${n} months.` };
  }

  // Trading card rarity from your clan rank on that boss.
  const rarityOf = (ft) => (ft.rk === 1 ? "Legendary" : ft.rk <= 3 ? "Epic" : ft.share <= 0.1 ? "Rare" : ft.share <= 0.35 ? "Uncommon" : "Common");

  function topOf(p, list, n = 5) {
    return list.map((m) => ({ m, v: g(p, m) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, n);
  }

  // ---------------------------------------------------------------- slide helpers
  let seed = 1;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  function shapes(n = 3) {
    const kinds = ["circle", "ring", "square", "stairs"];
    let out = "";
    for (let i = 0; i < n; i++) {
      const kind = kinds[Math.floor(rand() * kinds.length)];
      const size = 30 + rand() * 50;
      const x = rand() < 0.5 ? -size * 0.4 + rand() * 20 : 100 - size * 0.6 + rand() * 20;
      const y = i * 38 - 10 + rand() * 25;
      out += `<i class="shape ${kind}" style="width:${size}cqw;height:${size}cqw;left:${x}cqw;top:${y}cqh;--r0:${Math.round(rand() * 90)}deg;--r1:${Math.round(rand() * 120 - 30)}deg;--dx:${Math.round(rand() * 10 - 5)}cqw;--dy:${Math.round(rand() * 10 - 5)}cqw;opacity:${0.35 + rand() * 0.4}"></i>`;
    }
    return out;
  }
  const r = (d) => `class="rise" style="--d:${d}"`;
  const listHTML = (rows, { iconFn, valFn, nameFn, noicon, start = 1 } = {}) =>
    `<ol class="list ${noicon ? "noicon" : ""}">${rows
      .map(
        (x, i) => `<li class="rise" style="--d:${i + 2}"><span class="n">${i + start}</span>${noicon ? "" : iconFn(x)}<span class="nm">${esc(nameFn(x))}</span><span class="v">${valFn(x)}</span></li>`
      )
      .join("")}</ol>`;

  const barsHTML = (rows, { d0 = 2, hi, show = full } = {}) => {
    const max = Math.max(...rows.map((x) => x.v), 1);
    return `<div class="sbars">${rows
      .map(
        (x, i) => `<div class="sbar rise ${x.id === hi ? "hi" : ""}" style="--d:${i + d0};--i:${i}">${img(x.icon)}<div class="track"><div class="fill" data-w="${Math.max(x.v ? 8 : 2, (x.v / max) * 100)}"></div><div class="lbl"><span>${esc(x.label)}</span><span>${show(x.v)}</span></div></div></div>`
      )
      .join("")}</div>`;
  };

  function monthsChart(values, highlight) {
    const max = Math.max(...values, 1);
    const cols = values
      .map((v, i) => `<div class="${i === highlight ? "max" : ""}" style="--i:${i}"><b data-h="${(v / max) * 100}"></b></div>`)
      .join("");
    const labels = D.meta.months.map((k) => `<span>${monthName(k)[0]}</span>`).join("");
    return `<div class="rise" style="--d:2"><div class="months">${cols}</div></div><div class="months-l rise" style="--d:2">${labels}</div>`;
  }

  // ---------------------------------------------------------------- clan story
  function clanSlides() {
    const S = [];
    seed = 7;
    const memberCount = P.length;

    S.push({
      theme: "cream",
      html: `
        <p class="k rise" style="--d:0">Wrapped ${YEAR}</p>
        <h1 class="h xl pop-in" style="--d:1;--rot:-3deg">Kerma&shy;perseet</h1>
        <p class="p rise" style="--d:3">${memberCount} members. One year in Gielinor. Let's see what you all did with it.</p>
        <p class="p sm rise" style="--d:4">Tap to continue. Hold to pause.</p>`,
    });

    const maxes = clan.xp / MAX_TOTAL_XP;
    S.push({
      theme: "void",
      drops: "clan",
      html: `
        <p class="k rise" style="--d:0">Together, the clan gained</p>
        <div class="big osrs ${stk(clan.xp)} rise" style="--d:1">${cnt(clan.xp, "c")}<small> XP</small></div>
        <p class="p rise" style="--d:2">That's <span class="hl">${full(clan.xp)}</span> experience points.</p>
        <p class="p rise" style="--d:3">${
          maxes >= 1
            ? `Enough to max <b>${trim(maxes, 1)}</b> accounts from level 1. Every skill. All ${SKILLS.length} of them.`
            : `About <b>${pct(maxes)}%</b> of a completely maxed account.`
        }</p>
        <p class="p sm rise" style="--d:4">${clan.active} of ${memberCount} members gained XP this year.</p>`,
    });

    const totalH = clan.ehp + clan.ehb;
    const days = totalH / 24;
    S.push({
      theme: "rune",
      html: `
        <p class="k rise" style="--d:0">Time well spent?</p>
        <div class="big rise" style="--d:1">${cnt(totalH, "n")}<small>h</small></div>
        <p class="p rise" style="--d:2">efficient hours of skilling and bossing. That's <b>${full(days)} days</b>${
          days > 365 ? `, or <b>${trim(days / 365, 1)} years</b>,` : ""
        } of perfectly efficient play.</p>
        <div class="sgrid rise" style="--d:3">
          <div><b>${cnt(clan.ehp)}</b><span>hours skilling (EHP)</span></div>
          <div><b>${cnt(clan.ehb)}</b><span>hours bossing (EHB)</span></div>
        </div>
        <p class="p sm rise" style="--d:4">Or roughly ${full(totalH / 1.5)} sauna sessions. We checked.</p>`,
    });

    if (clan.bossTotals.length >= 3) {
      const answer = clan.bossTotals[0];
      const pool = clan.bossTotals.slice(1, 8);
      const wrong = [];
      while (wrong.length < 2 && pool.length) wrong.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      const opts = [answer, ...wrong].sort(() => Math.random() - 0.5);
      const killer = ranked((p) => g(p, answer.m))[0];
      S.push({
        theme: "gold",
        interactive: true,
        html: `
          <p class="k rise" style="--d:0">Pop quiz</p>
          <h2 class="h rise" style="--d:1">Which boss did the clan kill the most?</h2>
          <div class="quiz" data-answer="${answer.m}">
            ${opts.map((o, i) => `<button class="rise" style="--d:${i + 2}" data-m="${o.m}">${img(o.m)}<span>${nice(o.m)}</span><span class="v">${full(o.v)}</span></button>`).join("")}
          </div>
          <p class="quiz-msg" data-killer="${esc(killer?.name)}" data-kc="${killer ? g(killer, answer.m) : 0}" data-boss="${esc(nice(answer.m))}"></p>`,
      });
    }

    if (clan.bossTotals.length) {
      const top = clan.bossTotals.slice(0, 5);
      const king = ranked((p) => g(p, top[0].m))[0];
      S.push({
        theme: "dragon",
        html: `
          <p class="k rise" style="--d:0">${full(clan.kills)} boss kills in total</p>
          <h2 class="h rise" style="--d:1">The clan's most wanted</h2>
          ${listHTML(top, { iconFn: (x) => img(x.m), nameFn: (x) => nice(x.m), valFn: (x) => compact(x.v) })}
          ${king ? `<p class="p sm rise" style="--d:8"><b>${esc(king.name)}</b> did ${full(g(king, top[0].m))} of those ${nice(top[0].m)} kills alone.</p>` : ""}`,
      });
    }

    const topSkill = clan.skillTotals.find((x) => x.m !== "hitpoints");
    const worst = clan.skillTotals.filter((x) => x.v > 0).slice(-1)[0];
    if (topSkill && topSkill.v > 0) {
      const leaders = ranked((p) => g(p, topSkill.m)).slice(0, 3);
      S.push({
        theme: "zaros",
        html: `
          <p class="k rise" style="--d:0">Skill of the year</p>
          <div class="row rise" style="--d:1">${img(topSkill.m, "hero-icon sm")}<h2 class="h xl">${nice(topSkill.m)}</h2></div><p class="p sm rise" style="--d:1">Hitpoints didn't count. It always wins.</p>
          <div class="big md osrs ${stk(topSkill.v)} rise" style="--d:2">${cnt(topSkill.v, "c")}<small> XP</small></div>
          ${listHTML(leaders, { noicon: true, nameFn: (p) => p.name, valFn: (p) => compact(g(p, topSkill.m)) })}
          ${worst && worst.m !== topSkill.m ? `<p class="p sm rise" style="--d:6">Least loved: ${img(worst.m)} <b>${nice(worst.m)}</b>, only ${compact(worst.v)} XP. Shocking.</p>` : ""}`,
      });
    }

    if (clan.sailing > 0) {
      const sailors = ranked((p) => g(p, "sailing"));
      const sail99 = clan.new99s.filter((x) => x.s === "sailing").length;
      S.push({
        theme: "rune",
        html: `
          ${img("sailing", "hero-icon sm pop-in")}
          <p class="k rise" style="--d:1">The year Gielinor got boats</p>
          <h2 class="h rise" style="--d:1">${sailors.length} of us set sail</h2>
          <div class="big md rise" style="--d:2">${cnt(clan.sailing, "c")}<small> Sailing XP</small></div>
          <p class="p rise" style="--d:3">Captain of the clan fleet: <span class="hl">${esc(sailors[0].name)}</span> with ${compact(g(sailors[0], "sailing"))} XP.${
            sail99 ? ` ${plural(sail99, "member")} hit 99 Sailing.` : ""
          }</p>`,
      });
    }

    const xpTop = ranked((p) => g(p, "overall")).slice(0, 5);
    S.push({
      theme: "void",
      html: `
        <p class="k rise" style="--d:0">The grinders</p>
        <h2 class="h rise" style="--d:1">Most XP gained</h2>
        ${listHTML(xpTop, { noicon: true, nameFn: (p) => p.name, valFn: (p) => `<span class="osrs ${stk(g(p, "overall"))}">${compact(g(p, "overall"))}</span>` })}
        ${
          xpTop[1]
            ? `<p class="p sm rise" style="--d:8">${esc(xpTop[0].name)} finished ${compact(g(xpTop[0], "overall") - g(xpTop[1], "overall"))} XP ahead of second place. Does ${esc(xpTop[0].name)} sleep?</p>`
            : ""
        }`,
    });

    const ehbTop = ranked((p) => g(p, "ehb")).slice(0, 5);
    if (ehbTop.length) {
      S.push({
        theme: "slayer",
        html: `
          <p class="k rise" style="--d:0">The bossers</p>
          <h2 class="h rise" style="--d:1">Most efficient hours bossing</h2>
          ${listHTML(ehbTop, { iconFn: (p) => img(topOf(p, BOSSES, 1)[0]?.m || "ehb"), nameFn: (p) => p.name, valFn: (p) => `${full(g(p, "ehb"))}h` })}
          <p class="p sm rise" style="--d:8">Icon shows each player's most killed boss.</p>`,
      });
    }

    if (clan.raids > 0) {
      const leader = ranked(raids)[0];
      S.push({
        theme: "zaros",
        html: `
          <p class="k rise" style="--d:0">Raid season</p>
          <h2 class="h rise" style="--d:1">${full(clan.raids)} raids completed</h2>
          ${barsHTML(clan.raidFamilies, { hi: "tfa" })}
          <p class="p sm rise" style="--d:7">Raid leader of the year: <b>${esc(leader.name)}</b> with ${full(raids(leader))} completions. Hard and challenge modes count with their raid.</p>`,
      });
    }

    if (clan.archive > 0) {
      const am = clan.archiveMonthly;
      const hasMonths = am.some((v) => v > 0);
      const peak = am.indexOf(Math.max(...am));
      const first = am.findIndex((v) => v > 0);
      const share = clan.archive / Math.max(clan.raids, 1);
      S.push({
        theme: "void",
        html: `
          ${img(NEW_RAID, "hero-icon sm pop-in")}
          <p class="k rise" style="--d:1">The newest raid</p>
          <h2 class="h rise" style="--d:1">The Fractured Archive</h2>
          <div class="big md rise" style="--d:2">${cnt(clan.archive)}<small> clears</small></div>
          ${hasMonths ? monthsChart(am, peak) : ""}
          <p class="p rise" style="--d:3">${plural(clan.archivists, "member")} went in. That's ${pct(share)}% of every raid the clan did this year${
            hasMonths && first >= 0 ? `, and the first clears landed in ${monthName(D.meta.months[first])}` : ""
          }.</p>`,
      });
      const top = ranked(archive).slice(0, 5);
      S.push({
        theme: "gold",
        html: `
          <p class="k rise" style="--d:0">The Fractured Archive</p>
          <h2 class="h rise" style="--d:1">The clan's archivists</h2>
          ${listHTML(top, { iconFn: () => img(NEW_RAID), nameFn: (p) => p.name, valFn: (p) => full(archive(p)) })}
          <p class="p sm rise" style="--d:8">${esc(top[0].name)} did ${pct(archive(top[0]) / clan.archive)}% of the clan's clears. The books have been sorted.</p>`,
      });
    }

    const mi = clan.monthly.indexOf(Math.max(...clan.monthly));
    S.push({
      theme: "pink",
      html: `
        <p class="k rise" style="--d:0">Peak grind season</p>
        <h2 class="h rise" style="--d:1">${monthName(D.meta.months[mi])} was our biggest month</h2>
        ${monthsChart(clan.monthly, mi)}
        <p class="p rise" style="--d:3"><b>${compact(clan.monthly[mi])} XP</b> gained in ${monthName(D.meta.months[mi])} alone.</p>`,
    });

    const sample99 = clan.new99s.length ? pick(clan.new99s) : null;
    S.push({
      theme: "void",
      html: `
        <p class="k rise" style="--d:0">Level ups</p>
        <div class="sgrid rise" style="--d:1">
          <div><b class="osrs stk-y">${cnt(clan.new99s.length)}</b><span>new level 99s</span></div>
          <div><b>${cnt(clan.levels)}</b><span>levels gained in total</span></div>
          <div><b>${cnt(D.achievements.length)}</b><span>Wise Old Man achievements unlocked</span></div>
          <div><b>${cnt(D.stats.maxedTotal || 0)}</b><span>maxed members in the clan</span></div>
        </div>
        ${
          sample99
            ? `<div class="chatbox pop-in" style="--d:3">${img(sample99.s)}<br><span class="t">Congratulations, ${esc(sample99.p.name)} just advanced a ${nice(sample99.s)} level.</span><br>${nice(sample99.s)} level is now 99.</div>`
            : ""
        }`,
    });

    const rare = rarest(D.achievements);
    if (rare.length) {
      const top = rare[0];
      const seen = new Set([top.name]);
      const more = [];
      for (const a of rare.slice(1)) {
        if (more.length === 3) break;
        if (!seen.has(a.name)) seen.add(a.name), more.push(a);
      }
      S.push({
        theme: "zaros",
        duration: 9000,
        html: `
          <p class="k rise" style="--d:0">Rarest achievement of ${YEAR}</p>
          <div class="row rise" style="--d:1">${img(top.metric, "hero-icon sm")}<h2 class="h md">${esc(top.name)}</h2></div>
          <p class="p rise" style="--d:2">Unlocked by <span class="hl">${esc(byId.get(top.p)?.name)}</span> on ${dateStr(top.at)}. ${
            top.holders === 1 ? "Nobody else in the clan has it." : `Only ${top.holders} of ${memberCount} members have it.`
          }</p>
          ${
            more.length
              ? `<p class="k rise" style="--d:3">Also rare · members who have it</p>
                 <ol class="list plain">${more
                   .map(
                     (a, i) => `<li class="rise" style="--d:${i + 4}"><span class="n">${i + 2}</span>${img(a.metric)}<span class="nm">${esc(a.name)}<small>${esc(byId.get(a.p)?.name)}</small></span><span class="v">${a.holders}</span></li>`
                   )
                   .join("")}</ol>`
              : ""
          }`,
      });
    }

    const flex = [
      clan.zuk && [`tzkal_zuk`, clan.zuk, `Zuk kills by ${plural(clan.zukers, "member")}`],
      clan.sol && ["sol_heredit", clan.sol, "Colosseum wins"],
      clan.archive && [NEW_RAID, clan.archive, "Fractured Archive clears"],
      clan.cg && ["the_corrupted_gauntlet", clan.cg, "Corrupted Gauntlets"],
      clan.raids && ["chambers_of_xeric", clan.raids, "raids completed"],
      clan.clues && ["clue_scrolls_all", clan.clues, "clue scrolls opened"],
      clan.jad && ["tztok_jad", clan.jad, "TzTok-Jad kills"],
    ].filter(Boolean);
    if (flex.length >= 2) {
      S.push({
        theme: "dragon",
        html: `
          <p class="k rise" style="--d:0">Sweat report</p>
          <h2 class="h rise" style="--d:1">The hard stuff</h2>
          <div class="sgrid rise" style="--d:2">${flex
            .slice(0, 6)
            .map(([m, v, l]) => `<div>${img(m)}<b>${cnt(v)}</b><span>${l}</span></div>`)
            .join("")}</div>`,
      });
    }

    if (GTA && GTA.totals.overall_before > 0) {
      const t = GTA.totals;
      const xpCh = change(t.overall_before, t.overall_after);
      const bossCh = change(t.ehb_before, t.ehb_after);
      const skillCh = change(t.ehp_before, t.ehp_after);
      const rel = dateStr(GTA.release);
      S.push({
        theme: "vice",
        html: `
          <p class="k rise" style="--d:0">${rel} ${YEAR}</p>
          <h2 class="h xl gta-logo pop-in" style="--d:1;--rot:-4deg">GTA VI<br>is out.</h2>
          <p class="p rise" style="--d:2">Thirteen years after GTA V. The whole internet called in sick. Surely the clan logged off too?</p>
          <p class="p sm rise" style="--d:3">We compared the ${GTA.days} days before launch with the ${GTA.days} days after.</p>`,
      });
      S.push({
        theme: "vice",
        html: `
          <div class="meme rise" style="--d:0">
            <div class="meme-row"><span class="meme-lbl">Expectation</span><p>Kermaperseet moves to Vice City. Clan chat goes silent. Wintertodt finally gets some peace.</p></div>
            <div class="meme-row real"><span class="meme-lbl">Reality</span><p><b>${signed(xpCh)} XP</b> in the ${GTA.days} days after launch.</p></div>
          </div>
          <div class="sgrid rise" style="--d:2">
            <div><b>${compact(t.overall_before)}</b><span>XP before GTA 6</span></div>
            <div><b>${compact(t.overall_after)}</b><span>XP after GTA 6</span></div>
          </div>
          <p class="p rise" style="--d:3">${
            xpCh >= 0
              ? "Rockstar spent over a decade on it. We spent launch week clicking rocks. Absolute loyalty."
              : "Okay, it got us a little. But Gielinor is still standing."
          }</p>
          <p class="p sm rise" style="--d:4">Based on Wise Old Man updates, so take it with a grain of salt.</p>`,
      });
      S.push({
        theme: "vice",
        html: `
          <p class="k rise" style="--d:0">The plot twist</p>
          <div class="meme nobody rise" style="--d:1">
            <p>Nobody:</p>
            <p>Kermaperseet after GTA 6: <b>AFK skilling with Vice City on the second monitor</b></p>
          </div>
          <div class="sgrid rise" style="--d:2">
            <div><b>${signed(bossCh)}</b><span>bossing hours (${full(t.ehb_before)}h → ${full(t.ehb_after)}h)</span></div>
            <div><b>${signed(skillCh)}</b><span>skilling hours (${full(t.ehp_before)}h → ${full(t.ehp_after)}h)</span></div>
          </div>
          <p class="p rise" style="--d:3">${
            bossCh < 0 && skillCh > 0
              ? "Less prayer flicking, more clicking. You can't dodge Vardorvis while driving a getaway car."
              : "The numbers say GTA didn't change a thing. Respect."
          }</p>`,
      });
      const missing = ranked((p) => (gtaVanished(p) ? p.gta[0] : 0)).slice(0, 4);
      if (missing.length) {
        const count = P.filter(gtaVanished).length;
        S.push({
          theme: "vice",
          html: `
            <div class="wanted pop-in" style="--d:0;--rot:2deg">
              <div class="wanted-h">WANTED</div>
              ${stars(5)}
              <p class="wanted-sub">${plural(count, "member")} played in the ${GTA.days} days before launch and haven't gained a single XP since.</p>
              <ol class="list noicon plain">${missing
                .map((p, i) => `<li><span class="n">${i + 1}</span><span class="nm">${esc(p.name)}<small>${compact(p.gta[0])} XP the ${GTA.days} days before</small></span><span></span></li>`)
                .join("")}</ol>
              <p class="wanted-sub">Last seen: Gielinor. Suspected location: Vice City.</p>
            </div>`,
        });
      }
    }

    const awards = clanAwards();
    for (let i = 0; i < awards.length; i += 3) {
      const chunk = awards.slice(i, i + 3);
      S.push({
        theme: i === 0 ? "gold" : i === 3 ? "pink" : "cream",
        duration: 9000,
        html: `
          <p class="k rise" style="--d:0">The ${YEAR} awards${awards.length > 3 ? ` · ${i / 3 + 1}/${Math.ceil(awards.length / 3)}` : ""}</p>
          <div class="awards">${chunk
            .map(
              (a, j) => `<div class="award rise" style="--d:${j + 1}">${img(a.icon)}<div><div class="at">${a.title}</div><div class="an">${esc(a.p.name)}</div><div class="ad">${a.text}</div></div></div>`
            )
            .join("")}</div>`,
      });
    }

    const comps = D.competitions.filter((c) => c.top.length);
    if (comps.length) {
      S.push({
        theme: "zaros",
        html: `
          <p class="k rise" style="--d:0">Clan competitions</p>
          <h2 class="h rise" style="--d:1">${comps.length === 1 ? "The champion" : "The champions"}</h2>
          <div class="awards">${comps
            .slice(0, 3)
            .map(
              (c, j) => `<div class="award rise" style="--d:${j + 2}">${img(c.metric)}<div><div class="at">${esc(c.title)}</div><div class="an">${esc(c.top[0].name)}</div><div class="ad">${compact(c.top[0].gained)} gained${
                c.top[1] ? `, ahead of ${esc(c.top[1].name)}` : ""
              }</div></div></div>`
            )
            .join("")}</div>`,
      });
    }

    if (clan.irons.length >= 3) {
      const by = (t) => clan.irons.filter((p) => p.type === t).length;
      const isIron = (p) => clan.irons.includes(p);
      const topIron = ranked((p) => g(p, "overall"), isIron)[0];
      const topIronBoss = ranked((p) => g(p, "ehb"), isIron)[0];
      S.push({
        theme: "slayer",
        html: `
          ${img("defence", "hero-icon sm pop-in")}
          <p class="k rise" style="--d:1">Iron squad</p>
          <h2 class="h rise" style="--d:1">${clan.irons.length} of us play without the Grand Exchange</h2>
          <div class="sgrid rise" style="--d:2">
            <div><b>${cnt(by("ironman"))}</b><span>Ironmen</span></div>
            <div><b>${cnt(by("hardcore"))}</b><span>Hardcore Ironmen</span></div>
            <div><b>${cnt(by("ultimate"))}</b><span>Ultimate Ironmen</span></div>
            <div><b>${pct(sumBy(clan.irons, (p) => g(p, "overall")) / Math.max(clan.xp, 1))}%</b><span>of the clan's XP</span></div>
          </div>
          ${
            topIron
              ? `<p class="p rise" style="--d:3">Top iron grinder: <span class="hl">${esc(topIron.name)}</span> with ${compact(g(topIron, "overall"))} XP${
                  topIronBoss && topIronBoss !== topIron ? `. Top iron bosser: <b>${esc(topIronBoss.name)}</b>, ${full(g(topIronBoss, "ehb"))} EHB` : ""
                }. Every drop self-made.</p>`
              : ""
          }`,
      });
    }

    const ncs = D.nameChanges;
    S.push({
      theme: "rune",
      html: `
        <p class="k rise" style="--d:0">The clan grew</p>
        <div class="big rise" style="--d:1">+${cnt(clan.stayed)}</div>
        <p class="p rise" style="--d:2">of today's ${P.length} members joined (or rejoined) Kermaperseet this year. Tervetuloa!</p>
        ${clan.joined > clan.stayed ? `<p class="p sm rise" style="--d:2">${full(clan.joined)} joins and ${full(clan.left)} leaves along the way. The door spins.</p>` : ""}
        ${
          ncs.length
            ? `<p class="p rise" style="--d:3">We also survived <b>${plural(ncs.length, "name change")}</b>. Never forget:</p>
               <ol class="list noicon plain">${ncs
                 .slice(0, 3)
                 .map((n, i) => `<li class="rise" style="--d:${i + 4}"><span class="n">${i + 1}</span><span class="nm">${esc(n.from)} → ${esc(n.to)}</span><span></span></li>`)
                 .join("")}</ol>`
            : ""
        }`,
    });

    S.push({
      theme: "cream",
      interactive: true,
      html: `
        <p class="k rise" style="--d:0">That's a wrap</p>
        <h2 class="h xl pop-in" style="--d:1;--rot:-2deg">Kiitos ${YEAR}!</h2>
        <p class="p rise" style="--d:2">Now the important part: how did <b>you</b> do?</p>
        <div class="end-actions rise" style="--d:3">
          <button class="primary" data-act="find">Find my Wrapped</button>
          <button data-act="random">Surprise me</button>
          <button data-act="replay">Replay</button>
        </div>`,
    });
    return S;
  }

  function clanAwards() {
    const out = [];
    const add = (title, icon, f, text, filter) => {
      const w = ranked(f, filter)[0];
      if (w) out.push({ title, icon: typeof icon === "function" ? icon(w) : icon, p: w, text: text(w) });
    };
    add("Grinder of the Year", "ehp", (p) => g(p, "ehp"), (p) => `${full(g(p, "ehp"))} efficient hours of skilling.`);
    add("Boss of Bosses", "ehb", (p) => g(p, "ehb"), (p) => `${full(g(p, "ehb"))} efficient hours of bossing. Bosses fear this name.`);
    const loyalty = (p) => {
      const k = kills(p);
      return k >= 500 ? topOf(p, BOSSES, 1)[0].v / k : 0;
    };
    add(
      "Loyal to One Boss",
      (p) => topOf(p, BOSSES, 1)[0].m,
      loyalty,
      (p) => {
        const t = topOf(p, BOSSES, 1)[0];
        return `${pct(loyalty(p))}% of their ${full(kills(p))} kills were ${nice(t.m)}. Get a room.`;
      }
    );
    add("Clue Goblin", "clue_scrolls_all", (p) => g(p, "clue_scrolls_all"), (p) => `${full(g(p, "clue_scrolls_all"))} caskets opened. Still no third-age, probably.`);
    add("Slayer Sweat", "slayer", (p) => g(p, "slayer"), (p) => `${compact(g(p, "slayer"))} Slayer XP. Their slayer master has them on speed dial.`);
    add("Raid Leader", "chambers_of_xeric", raids, (p) => `${full(raids(p))} raids completed. Lives in the lobby.`);
    add("The Archivist", NEW_RAID, archive, (p) => `${full(archive(p))} Fractured Archive clears. Knows every shelf by heart.`);
    add("Feels Like Home", "wintertodt", (p) => g(p, "wintertodt"), (p) => `${full(g(p, "wintertodt"))} Wintertodt kills. A Finnish winter is warmer than this.`);
    add("Collection Logger", "collections_logged", (p) => g(p, "collections_logged"), (p) => `${full(g(p, "collections_logged"))} new collection log slots. Gotta catch 'em all.`);
    add("Runecrafting Masochist", "runecrafting", (p) => g(p, "runecrafting"), (p) => `${compact(g(p, "runecrafting"))} Runecrafting XP. On purpose.`);
    add("The Pacifist", "prayer", (p) => (kills(p) === 0 ? g(p, "overall") : 0), (p) => `${compact(g(p, "overall"))} XP and not a single boss kill. Peace and love.`);
    add(
      "Fresh Meat",
      "overall",
      (p) => (new Date(p.registeredAt) >= yearStart ? g(p, "overall") : 0),
      (p) => `New on Wise Old Man this year and already ${compact(g(p, "overall"))} XP gained. The best newcomer.`
    );
    add("Agility Enjoyer", "agility", (p) => g(p, "agility"), (p) => `${compact(g(p, "agility"))} Agility XP. Ran so far they lapped us all.`);
    return out.slice(0, 12);
  }

  // ---------------------------------------------------------------- personal story
  function playerSlides(p) {
    const S = [];
    seed = p.id % 9973;
    const xp = g(p, "overall");
    const h = hours(p);
    const k = kills(p);
    const N = P.length;
    const xpRank = rankOf(p, (q) => g(q, "overall"));
    const skills = topOf(p, SKILLS, 5);
    const bosses = topOf(p, BOSSES, 5);
    const per = persona(p);
    const joined = new Date(p.joinedAt);
    const typeLabel = { ironman: "Ironman", hardcore: "Hardcore Ironman", ultimate: "Ultimate Ironman", regular: "Main", fresh_start: "Fresh Start" }[p.type] || "Main";
    const achievements = D.achievements.filter((a) => a.p === p.id);

    S.push({
      theme: "cream",
      html: `
        <p class="k rise" style="--d:0">Your ${YEAR} Wrapped</p>
        <h1 class="h xl pop-in" style="--d:1;--rot:-2deg;overflow-wrap:anywhere">${esc(p.name)}</h1>
        <p class="p rise" style="--d:2">${typeLabel}${p.build && p.build !== "main" ? ` · ${p.build.toUpperCase()}` : ""} · Kermaperseet ${esc(p.role.replace(/_/g, " "))}${
          joined.getUTCFullYear() < 2000 ? "" : ` since ${MONTHS[joined.getUTCMonth()]} ${joined.getUTCFullYear()}`
        }</p>
        <p class="p sm rise" style="--d:3">Let's look at what you got up to.</p>`,
    });

    if (xp > 0) {
      const ahead = (N - xpRank) / N;
      const n99 = xp / MAX_XP;
      S.push({
        theme: "void",
        drops: p,
        html: `
          <p class="k rise" style="--d:0">This year you gained</p>
          <div class="big osrs ${stk(xp)} rise" style="--d:1">${cnt(xp, "c")}<small> XP</small></div>
          <p class="p rise" style="--d:2">That puts you at <span class="hl">#${xpRank}</span> in the clan, ahead of ${pct(ahead)}% of Kermaperseet.</p>
          <p class="p sm rise" style="--d:3">${
            n99 >= 1 ? `That's the same as ${trim(n99, 1)} level 99s from scratch.` : `${pct(n99)}% of the way to a 99, if you'd put it all in one skill.`
          }</p>`,
      });
    } else {
      S.push({
        theme: "void",
        html: `
          ${img("hitpoints", "hero-icon sm pop-in")}
          <p class="k rise" style="--d:1">This year you gained</p>
          <div class="big rise" style="--d:2">0 XP</div>
          <p class="p rise" style="--d:3">Either you were on a well-deserved break, or Wise Old Man hasn't seen you log in. Hit update on wiseoldman.net and come back.</p>`,
      });
    }

    const rival = rivalOf(p);
    if (rival) {
      const above = rival.rank < xpRank;
      const diff = Math.abs(g(rival, "overall") - xp);
      const close = diff < Math.max(xp, g(rival, "overall")) * 0.05;
      S.push({
        theme: "pink",
        html: `
          <p class="k rise" style="--d:0">Your rival</p>
          <div class="vs pop-in" style="--d:1;--rot:-1deg">
            <div class="vs-side"><span class="vs-tag">You · #${xpRank}</span><b>${esc(p.name)}</b><span>${compact(xp)} XP</span></div>
            <div class="vs-mid">VS</div>
            <div class="vs-side them"><span class="vs-tag">#${rival.rank}</span><b>${esc(rival.name)}</b><span>${compact(g(rival, "overall"))} XP</span></div>
          </div>
          <p class="p rise" style="--d:2">${
            above
              ? `You finished <span class="hl">${compact(diff)} XP</span> behind ${esc(rival.name)}. ${close ? "So close you can smell their cape." : "Next year, maybe?"}`
              : `${esc(rival.name)} is <span class="hl">${compact(diff)} XP</span> behind you, and they want that number one spot.`
          }</p>
          <div class="end-actions rise" style="--d:3">
            <button class="primary" data-act="battle" data-a="${p.id}" data-b="${rival.id}">Battle ${esc(rival.name)}</button>
          </div>`,
      });
    }

    if (h > 0.5) {
      S.push({
        theme: "rune",
        html: `
          <p class="k rise" style="--d:0">Efficient hours played</p>
          <div class="big rise" style="--d:1">${cnt(h, "n")}<small>h</small></div>
          <p class="p rise" style="--d:2">${h >= 48 ? `That's <b>${trim(h / 24, 1)} full days</b> of perfectly efficient play.` : "Every hour counts."} Real playtime? We don't talk about that.</p>
          <div class="sgrid rise" style="--d:3">
            <div><b>${cnt(g(p, "ehp"), "d1")}</b><span>hours skilling · #${rankOf(p, (q) => g(q, "ehp")) || "–"} in clan</span></div>
            <div><b>${cnt(g(p, "ehb"), "d1")}</b><span>hours bossing · #${rankOf(p, (q) => g(q, "ehb")) || "–"} in clan</span></div>
          </div>
          <p class="p sm rise" style="--d:4">About ${full(Math.max(1, h / 1.5))} sauna sessions' worth.</p>`,
      });
    }

    // Hitpoints trains itself, so it never counts as a favourite.
    const favSkill = skills.find((s) => s.m !== "hitpoints");
    const genres = genresOf(p);
    if (genres.length >= 2) {
      const lead = genres[0];
      const vibe = h > 800 ? "Hardcore" : h > 250 ? "Dedicated" : h > 50 ? "Weekend" : "Casual";
      S.push({
        theme: "pink",
        html: `
          <p class="k rise" style="--d:0">Your top genres</p>
          <h2 class="h rise" style="--d:1">You were mostly into ${lead.label}</h2>
          ${barsHTML(genres.map((x) => ({ id: x.id, icon: x.icon, label: `${x.label} · ${pct(x.share)}%`, v: x.v })), { show: compact })}
          <p class="p rise" style="--d:8">Your niche genre: <span class="hl">${vibe} ${nice(favSkill?.m || lead.ms[0])}-core</span></p>`,
      });
    }

    if (favSkill) {
      const fav = favSkill;
      const ft = fanTop(p, fav.m);
      S.push({
        theme: "gold",
        html: `
          <p class="k rise" style="--d:0">Your favourite skill</p>
          ${img(fav.m, "hero-icon pop-in")}
          <h2 class="h xl rise" style="--d:1">${nice(fav.m)}</h2>
          <div class="big md osrs ${stk(fav.v)} rise" style="--d:2">${cnt(fav.v, "c")}<small> XP</small></div>
          <p class="p rise" style="--d:3">${
            ft ? `You were in the <span class="hl">top ${topShare(ft.share)}%</span> of the clan's ${ft.fans} ${nice(fav.m)} trainers. #${ft.rk} overall.` : ""
          }</p>`,
      });
    }

    if (skills.length > 1) {
      const max = skills[0].v;
      S.push({
        theme: "cream",
        html: `
          <p class="k rise" style="--d:0">Your top skills</p>
          <h2 class="h rise" style="--d:1">On repeat all year</h2>
          <div class="sbars">${skills
            .map(
              (s, i) => `<div class="sbar rise" style="--d:${i + 2};--i:${i}">${img(s.m)}<div class="track"><div class="fill" data-w="${Math.max(8, (s.v / max) * 100)}"></div><div class="lbl"><span>${nice(s.m)}</span><span>${compact(s.v)}</span></div></div></div>`
            )
            .join("")}</div>
          <p class="p sm rise" style="--d:8">#${rankOf(p, (q) => g(q, skills[0].m))} in the clan for ${nice(skills[0].m)} XP gained.</p>`,
      });
    }

    const lv = Object.entries(p.lv).map(([s, [a, b]]) => ({ s, a, b }));
    const my99s = lv.filter((x) => x.b === 99 && x.a < 99);
    const lvGained = sumBy(lv, (x) => x.b - x.a);
    if (lvGained > 0) {
      const show = my99s.length ? my99s.slice(0, 2) : lv.sort((x, y) => y.b - y.a - (x.b - x.a)).slice(0, 1);
      S.push({
        theme: "zaros",
        html: `
          <p class="k rise" style="--d:0">Level ups</p>
          <div class="big rise" style="--d:1">+${cnt(lvGained)}</div>
          <p class="p rise" style="--d:2">levels gained${my99s.length ? `, including <span class="hl">${plural(my99s.length, "new 99")}</span>` : ""}.</p>
          ${show
            .map(
              (x, i) => `<div class="chatbox pop-in" style="--d:${i + 3}">${img(x.s)}<br><span class="t">Congratulations, you just advanced a ${nice(x.s)} level.</span><br>Your ${nice(x.s)} level is now ${x.b}.</div>`
            )
            .join("")}`,
      });
    }

    if (bosses.length) {
      const b = bosses[0];
      const bRank = rankOf(p, (q) => g(q, b.m));
      S.push({
        theme: "dragon",
        html: `
          <p class="k rise" style="--d:0">Your favourite boss</p>
          <div class="row rise" style="--d:1">${img(b.m, "hero-icon sm")}<h2 class="h md">${nice(b.m)}</h2></div>
          <div class="big md rise" style="--d:2">${cnt(b.v)}<small> kills</small></div>
          <p class="p sm rise" style="--d:3">${pct(b.v / k)}% of all your ${full(k)} boss kills. Top ${topShare(bRank / fansOf(b.m))}% of the clan's ${fansOf(b.m)} ${nice(b.m)} fans.</p>
          ${bosses.length > 1 ? listHTML(bosses.slice(1), { iconFn: (x) => img(x.m), nameFn: (x) => nice(x.m), valFn: (x) => full(x.v), start: 2 }) : ""}`,
      });
      const ft = fanTop(p, b.m);
      const rarity = rarityOf(ft);
      const allTime = p.c?.[b.m] || 0;
      S.push({
        theme: "void",
        duration: 8000,
        html: `
          <p class="k rise" style="--d:0">Your boss trading card</p>
          <div class="tcard r-${rarity.toLowerCase()} pop-in" style="--d:1;--rot:-3deg">
            <div class="tc-top"><span>${rarity}</span><span>#${ft.rk}/${ft.fans}</span></div>
            <div class="tc-art">${img(b.m)}</div>
            <div class="tc-name">${nice(b.m)}</div>
            <div class="tc-owner">Collected by ${esc(p.name)}</div>
            <dl class="tc-stats">
              <div><dt>Kills ${YEAR}</dt><dd>${full(b.v)}</dd></div>
              ${allTime ? `<div><dt>All-time KC</dt><dd>${full(allTime)}</dd></div>` : ""}
              <div><dt>Clan rank</dt><dd>#${ft.rk}</dd></div>
              <div><dt>Fan level</dt><dd>Top ${topShare(ft.share)}%</dd></div>
            </dl>
            <div class="tc-foot"><img src="assets/kermaperseet-logo.svg" alt="">Kermaperseet Wrapped ${YEAR}</div>
          </div>`,
      });
    } else if (xp > 0) {
      S.push({
        theme: "dragon",
        html: `
          ${img("prayer", "hero-icon sm pop-in")}
          <p class="k rise" style="--d:1">Boss kills this year</p>
          <div class="big rise" style="--d:2">0</div>
          <p class="p rise" style="--d:3">Not a single one. A true pacifist. The bosses of Gielinor thank you for your mercy.</p>`,
      });
    }

    const myRaids = raids(p);
    if (myRaids > 0) {
      const fams = RAID_FAMILIES.map((f) => ({ ...f, v: famOf(p, f) })).sort((a, b) => b.v - a.v);
      const a = archive(p);
      S.push({
        theme: "zaros",
        html: `
          <p class="k rise" style="--d:0">Your raids</p>
          <h2 class="h rise" style="--d:1">${plural(myRaids, "raid")} completed</h2>
          ${barsHTML(fams, { hi: "tfa" })}
          <p class="p sm rise" style="--d:7">${
            a > 0
              ? `<b>${full(a)}</b> Fractured Archive ${a === 1 ? "clear" : "clears"}, #${rankOf(p, archive)} in the clan and ${pct(a / Math.max(clan.archive, 1))}% of all the clan's clears.`
              : HAS_NEW_RAID
                ? "You haven't set foot in the Fractured Archive yet. The books are waiting."
                : `#${rankOf(p, raids)} in the clan for raids.`
          }</p>`,
      });
    }

    if (p.monthly.some((v) => v > 0)) {
      const mi = p.monthly.indexOf(Math.max(...p.monthly));
      const active = p.monthly.filter((v) => v > 0).length;
      S.push({
        theme: "pink",
        html: `
          <p class="k rise" style="--d:0">Your year, month by month</p>
          <h2 class="h rise" style="--d:1">${monthName(D.meta.months[mi])} was your peak</h2>
          ${monthsChart(p.monthly, mi)}
          <p class="p rise" style="--d:3"><b>${compact(p.monthly[mi])} XP</b> in ${monthName(D.meta.months[mi])}. You were active in ${active} of ${p.monthly.length} months.</p>`,
      });
    }

    const rel = relationship(p);
    if (rel) {
      S.push({
        theme: "cream",
        html: `
          <p class="k rise" style="--d:0">Your relationship status with Gielinor</p>
          <div class="status pop-in" style="--d:1;--rot:-2deg"><span class="emo" aria-hidden="true">${rel.emoji}</span>${rel.label}</div>
          <p class="p rise" style="--d:2">${rel.text}</p>`,
      });
    }

    const twin = twinOf(p);
    if (twin) {
      const q = twin.q;
      const both = (list) => topOf(p, list, 5).map((x) => x.m).filter((m) => topOf(q, list, 5).some((y) => y.m === m));
      const shared = [...both(BOSSES), ...both(SKILLS)].filter((m) => m !== "hitpoints").slice(0, 4);
      S.push({
        theme: "zaros",
        interactive: true,
        html: `
          <p class="k rise" style="--d:0">Your Gielinor Twin</p>
          <div class="twin pop-in" style="--d:1">
            <div><b class="${p.name.length > 9 ? "long" : ""}">${esc(p.name)}</b><span>${compact(xp)} XP</span></div>
            <div class="twin-mid">${Math.round(twin.sim * 100)}%<small>match</small></div>
            <div><b class="${q.name.length > 9 ? "long" : ""}">${esc(q.name)}</b><span>${compact(g(q, "overall"))} XP</span></div>
          </div>
          <p class="p rise" style="--d:2">Out of ${P.length} members, <span class="hl">${esc(q.name)}</span> had the year most like yours.</p>
          ${shared.length ? `<p class="p sm rise" style="--d:3">You both had ${shared.map((m) => `${img(m)} ${nice(m)}`).join(", ")} on repeat.</p>` : ""}
          <div class="end-actions rise" style="--d:4"><button class="primary" data-act="battle" data-a="${p.id}" data-b="${q.id}">Battle your twin</button></div>`,
      });
    }

    if (GTA && p.gta) {
      const lvl = wantedLevel(p);
      const xpCh = change(p.gta[0], p.gta[1]);
      const hB = p.gta[2] + p.gta[4], hA = p.gta[3] + p.gta[5];
      const verdict = gtaVanished(p)
        ? ["Wanted", "You played right up to launch, then gained 0 XP. Last seen in Gielinor. Suspected in Vice City."]
        : lvl >= 3
          ? ["Vice City tourist", `Your hours dropped ${signed(change(hB, hA))} after launch. We know where you've been.`]
          : lvl >= 1
            ? ["Part-time criminal", `A bit less Gielinor after launch (${signed(change(hB, hA))} hours). Split-screen life.`]
            : p.gta[0] === 0
              ? ["Fresh arrival", "Zero XP the two weeks before, then you showed up. Did GTA 6 bring you back?"]
              : ["GTA who?", `${signed(xpCh)} XP after GTA 6 dropped. Rockstar is crying somewhere.`];
      S.push({
        theme: "vice",
        html: `
          <p class="k rise" style="--d:0">The GTA 6 test · ${GTA.days} days before vs after ${dateStr(GTA.release)}</p>
          <div class="wanted pop-in" style="--d:1;--rot:-2deg">
            <div class="wanted-h">${verdict[0]}</div>
            ${stars(lvl)}
            <p class="wanted-sub">${verdict[1]}</p>
          </div>
          <div class="sgrid rise" style="--d:2">
            <div><b>${compact(p.gta[0])}</b><span>XP before launch</span></div>
            <div><b>${compact(p.gta[1])}</b><span>XP after launch</span></div>
          </div>`,
      });
    }

    const extras = [
      ["clue_scrolls_all", g(p, "clue_scrolls_all"), "clue scrolls opened"],
      ["collections_logged", g(p, "collections_logged"), "collection log slots"],
      ["chambers_of_xeric", raids(p), "raids completed"],
      [NEW_RAID, archive(p), "Archive clears"],
      ["overall", achievements.length, "WOM achievements"],
      ["tztok_jad", g(p, "tztok_jad"), "Jad kills"],
      ["tzkal_zuk", g(p, "tzkal_zuk"), "Zuk kills"],
      ["sailing", g(p, "sailing"), "Sailing XP"],
      ["guardians_of_the_rift", g(p, "guardians_of_the_rift"), "Rifts closed"],
    ].filter((x) => x[1] > 0);
    if (extras.length >= 2) {
      S.push({
        theme: "slayer",
        html: `
          <p class="k rise" style="--d:0">Side quests</p>
          <h2 class="h rise" style="--d:1">The other stuff</h2>
          <div class="sgrid rise" style="--d:2">${extras
            .slice(0, 6)
            .map(([m, v, l]) => `<div>${img(m)}<b>${cnt(v, v >= 1e5 ? "c" : "n")}</b><span>${l}</span></div>`)
            .join("")}</div>`,
      });
    }

    const myRare = rarest(achievements)[0];
    if (myRare) {
      S.push({
        theme: "gold",
        html: `
          <p class="k rise" style="--d:0">Your rarest unlock of ${YEAR}</p>
          ${img(myRare.metric, "hero-icon sm pop-in")}
          <h2 class="h rise" style="--d:1">${esc(myRare.name)}</h2>
          <p class="p rise" style="--d:2">${
            myRare.holders === 1
              ? "You're the only member of Kermaperseet who has this. Flex accordingly."
              : `Only <span class="hl">${myRare.holders} of ${N}</span> members have this. That's the top ${pct(myRare.holders / N)}% of the clan.`
          }</p>
          <p class="p sm rise" style="--d:3">Unlocked ${dateStr(myRare.at)}. You unlocked ${plural(achievements.length, "achievement")} this year.</p>`,
      });
    }

    S.push({
      theme: "cream",
      duration: 9000,
      html: `
        <p class="k rise" style="--d:0">Your OSRS personality is</p>
        <div class="persona-card pop-in" style="--d:1">
          ${img(per.icon, "hero-icon sm")}
          <h2 class="h">${per.title}</h2>
          <p class="p">${per.text}</p>
          <div class="tags">${per.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>
        </div>`,
    });

    const rankRows = [
      ["XP gained", (q) => g(q, "overall")],
      ["Hours played", hours],
      ["Boss kills", kills],
      ["Clue scrolls", (q) => g(q, "clue_scrolls_all")],
      ["Slayer XP", (q) => g(q, "slayer")],
      ["Collection log", (q) => g(q, "collections_logged")],
    ]
      .map(([l, f]) => ({ l, rk: rankOf(p, f) }))
      .filter((x) => x.rk);
    if (rankRows.length) {
      S.push({
        theme: "gold",
        html: `
          <p class="k rise" style="--d:0">Where you rank among ${N} members</p>
          <h2 class="h rise" style="--d:1">Your clan leaderboard spots</h2>
          <div class="ranks">${rankRows
            .map((x, i) => `<div class="rise" style="--d:${i + 2}"><b>#${x.rk}</b><span>${x.l}</span><em>top ${pct(x.rk / N)}%</em></div>`)
            .join("")}</div>`,
      });
    }

    if (p.exp > 0 && xp > 0) {
      const since = new Date(p.registeredAt);
      const share = Math.min(1, xp / p.exp);
      const newbie = since >= yearStart;
      S.push({
        theme: "rune",
        html: `
          <p class="k rise" style="--d:0">Time Machine</p>
          <h2 class="h rise" style="--d:1">${newbie ? `Wise Old Man met you in ${MONTHS[since.getUTCMonth()]}` : `Tracked since ${MONTHS[since.getUTCMonth()]} ${since.getUTCFullYear()}`}</h2>
          <div class="sgrid rise" style="--d:2">
            <div><b>${compact(p.exp)}</b><span>lifetime XP</span></div>
            <div><b>${pct(share)}%</b><span>of it earned in ${YEAR}</span></div>
          </div>
          <p class="p rise" style="--d:3">${
            newbie && share < 0.9
              ? `You're new to Wise Old Man, but not to Gielinor: ${pct(1 - share)}% of your XP was earned before ${YEAR}.`
              : share >= 0.9
                ? "Pretty much your whole account was built this year. Welcome to the timeline."
                : share >= 0.5
                ? "More than half your account was built this year. Who even are you?"
                : share < 0.05
                  ? "A drop in the ocean of your account. But every drop counts."
                  : `${YEAR} added ${pct(share)}% to everything you've ever earned. A solid chapter.`
          }</p>`,
      });
    }

    const favBoss = bosses[0];
    const receiptRows = [
      ["XP gained", xp > 0 ? compact(xp) : 0],
      ["Efficient hours", h > 0 ? full(h) : 0],
      ["Boss kills", k > 0 ? full(k) : 0],
      ["Levels gained", lvGained > 0 ? full(lvGained) : 0],
      ["Raids", myRaids > 0 ? full(myRaids) : 0],
      ["Clue scrolls", g(p, "clue_scrolls_all") > 0 ? full(g(p, "clue_scrolls_all")) : 0],
      ["Collection log slots", g(p, "collections_logged") > 0 ? full(g(p, "collections_logged")) : 0],
      ["Favourite skill", favSkill ? nice(favSkill.m) : 0],
      ["Favourite boss", favBoss ? nice(favBoss.m) : 0],
    ].filter((r) => r[1]);
    if (receiptRows.length >= 3) {
      S.push({
        theme: "pink",
        html: `
          <div class="receipt pop-in" style="--d:0;--rot:1.5deg">
            <div class="rc-head"><b>Grand Exchange</b><span>Kermaperseet branch · World ${D.meta.homeworld || 359}</span><span>${dateLong(D.meta.from)} – ${dateLong(updated)}</span></div>
            <div class="rc-rule"></div>
            <div class="rc-who">Customer: ${esc(p.name)}</div>
            ${receiptRows.map(([l, v]) => `<div class="rc-row"><span>${l}</span><i></i><span>${esc(v)}</span></div>`).join("")}
            <div class="rc-rule"></div>
            <div class="rc-row rc-total"><span>TOTAL</span><i></i><span>1 year</span></div>
            <div class="rc-row"><span>Paid with</span><i></i><span>sleep</span></div>
            <div class="rc-foot">Thanks for playing. No refunds.<br>Kermaperseet Wrapped ${YEAR}</div>
            <div class="rc-bar" aria-hidden="true"></div>
          </div>`,
      });
    }

    S.push({
      theme: "void",
      interactive: true,
      duration: 15000,
      html: `
        <div class="summary pop-in" style="--d:0;--rot:-1deg">
          <div class="top"><span><img src="assets/kermaperseet-logo.svg" alt="">Kermaperseet Wrapped ${YEAR}</span><span>${typeLabel}</span></div>
          <div class="nm">${esc(p.name)}</div>
          <div class="cols">
            <div><h4>Top skills</h4><ol>${skills.slice(0, 3).map((s, i) => `<li>${i + 1}. ${nice(s.m)}</li>`).join("") || "<li>–</li>"}</ol></div>
            <div><h4>Top bosses</h4><ol>${bosses.slice(0, 3).map((s, i) => `<li>${i + 1}. ${nice(s.m)}</li>`).join("") || "<li>None. Pacifist.</li>"}</ol></div>
          </div>
          <div class="kpis">
            <div><b>${compact(xp)}</b><span>XP gained</span></div>
            <div><b>${full(h)}h</b><span>efficient hours</span></div>
            <div><b>${full(k)}</b><span>boss kills</span></div>
            <div><b>${xpRank ? "#" + xpRank : "–"}</b><span>clan XP rank</span></div>
          </div>
          <div class="top"><span>${per.title}</span><span>kermaperseet.com</span></div>
        </div>
        <div class="end-actions rise" style="--d:2">
          <button class="primary" data-act="save" data-id="${p.id}">Save image</button>
          <button data-act="copy" data-id="${p.id}">Copy text</button>
          <button data-act="find">Another member</button>
          <button data-act="clan">Clan story</button>
        </div>`,
    });
    return S;
  }

  // ---------------------------------------------------------------- head-to-head battle
  const levelsGained = (p) => sumBy(Object.values(p.lv), ([a, b]) => b - a);
  function battleSlides(a, b) {
    const S = [];
    seed = (a.id * 31 + b.id) % 9973;
    const rounds = [
      ["XP gained", "overall", (p) => g(p, "overall"), (v) => `${compact(v)} XP`],
      ["Efficient hours played", "ehp", hours, (v) => `${full(v)}h`],
      ["Boss kills", "combat", kills, full],
      ["Levels gained", "hitpoints", levelsGained, full],
      ["Clue scrolls", "clue_scrolls_all", (p) => g(p, "clue_scrolls_all"), full],
      ["Collection log slots", "collections_logged", (p) => g(p, "collections_logged"), full],
      ["Slayer XP", "slayer", (p) => g(p, "slayer"), (v) => `${compact(v)} XP`],
      ["Raids completed", "chambers_of_xeric", raids, full],
      ...(HAS_NEW_RAID ? [["Fractured Archive clears", NEW_RAID, archive, full]] : []),
      ["Account size, all time", "overall", (p) => p.exp, (v) => `${compact(v)} XP`],
    ].filter(([, , f]) => f(a) > 0 || f(b) > 0);
    const themes = ["dragon", "rune", "gold", "pink", "slayer", "zaros", "cream", "void"];
    const score = [0, 0];
    const lines = [];

    S.push({
      theme: "void",
      html: `
        <p class="k rise" style="--d:0">Head-to-head · ${YEAR}</p>
        <div class="vs big-vs pop-in" style="--d:1;--rot:-2deg">
          <div class="vs-side"><b>${esc(a.name)}</b></div>
          <div class="vs-mid">VS</div>
          <div class="vs-side them"><b>${esc(b.name)}</b></div>
        </div>
        <p class="p rise" style="--d:2">${rounds.length} rounds. Gains from ${YEAR}, unless the round says otherwise. No refunds.</p>`,
    });

    rounds.forEach(([label, icon, f, show], i) => {
      const va = f(a), vb = f(b);
      const w = va === vb ? -1 : va > vb ? 0 : 1;
      if (w >= 0) score[w]++;
      const max = Math.max(va, vb, 1);
      const hi = Math.max(va, vb), lo = Math.min(va, vb);
      const winner = w === 0 ? a : b;
      const verdict =
        w < 0
          ? "Dead even. Suspicious."
          : lo === 0
            ? `${esc(winner.name)} wins by default. The other one didn't show up.`
            : hi / lo >= 4
              ? `Not even close. ${esc(winner.name)} has ${trim(hi / lo, 1)}× more.`
              : hi / lo >= 1.4
                ? `Clear win for ${esc(winner.name)}.`
                : `Close one! ${esc(winner.name)} edges it.`;
      lines.push(`${label}: ${a.name} ${show(va)} vs ${b.name} ${show(vb)}`);
      const row = (p, v, isWin) =>
        `<div class="duel-row ${isWin ? "win" : ""}"><span class="dn">${esc(p.name)}</span><div class="dtrack"><div class="dfill" data-w="${Math.max(2, (v / max) * 100)}"></div></div><b>${show(v)}</b></div>`;
      S.push({
        theme: themes[i % themes.length],
        duration: 5500,
        html: `
          <p class="k rise" style="--d:0">Round ${i + 1} of ${rounds.length}</p>
          <div class="row rise" style="--d:1">${img(icon, "hero-icon sm")}<h2 class="h md">${label}</h2></div>
          <div class="duel rise" style="--d:2">${row(a, va, w === 0)}${row(b, vb, w === 1)}</div>
          <p class="p rise" style="--d:3">${verdict}</p>
          <p class="k rise" style="--d:4">Score: ${esc(a.name)} ${score[0]} – ${score[1]} ${esc(b.name)}</p>`,
      });
    });

    // A boss they both put real time into, for a non-scored "common ground" slide.
    const shared = BOSSES.map((m) => ({ m, v: Math.min(g(a, m), g(b, m)) })).filter((x) => x.v > 0).sort((x, y) => y.v - x.v)[0];
    if (shared) {
      S.push({
        theme: "cream",
        html: `
          <p class="k rise" style="--d:0">Common ground</p>
          ${img(shared.m, "hero-icon pop-in")}
          <h2 class="h rise" style="--d:1">You both spent the year at ${nice(shared.m)}</h2>
          <p class="p rise" style="--d:2">${esc(a.name)}: <b>${full(g(a, shared.m))}</b> kills. ${esc(b.name)}: <b>${full(g(b, shared.m))}</b> kills. Maybe duo it next year?</p>`,
      });
    }

    const champ = score[0] === score[1] ? null : score[0] > score[1] ? a : b;
    const result = champ ? `${champ.name} wins ${Math.max(...score)}–${Math.min(...score)}` : `It's a ${score[0]}–${score[1]} draw`;
    story.battleText = [`${a.name} vs ${b.name} · Kermaperseet Wrapped ${YEAR}`, result, ...lines].join("\n");
    S.push({
      theme: "gold",
      interactive: true,
      html: `
        <p class="k rise" style="--d:0">Final score</p>
        <div class="big md pop-in" style="--d:1">${score[0]}–${score[1]}</div>
        <h2 class="h xl rise" style="--d:2;overflow-wrap:anywhere">${champ ? esc(champ.name) : "Draw"}</h2>
        <p class="p rise" style="--d:3">${champ ? `wins the battle. ${esc((champ === a ? b : a).name)}, there's always next year.` : "Perfectly balanced, as all things should be."}</p>
        <div class="end-actions rise" style="--d:4">
          <button class="primary" data-act="copybattle">Copy result</button>
          <button data-act="battle" data-a="${b.id}" data-b="${a.id}">Rematch</button>
          <button data-act="newbattle">New battle</button>
        </div>`,
    });
    return S;
  }

  // ---------------------------------------------------------------- story player
  const story = {
    slides: [],
    i: 0,
    elapsed: 0,
    last: 0,
    paused: false,
    raf: 0,
    dropTimer: 0,
    label: "",
  };
  const host = $("#slide-host");
  const bars = $("#bars");
  const frame = $("#frame");

  function openStory(slides, label, hash) {
    story.slides = slides;
    story.label = label;
    $("#story-who").textContent = label;
    bars.innerHTML = slides.map(() => "<i><b></b></i>").join("");
    $("#story").hidden = false;
    document.body.style.overflow = "hidden";
    if (hash != null) history.replaceState(null, "", hash ? "#" + hash : location.pathname);
    go(0);
    cancelAnimationFrame(story.raf);
    story.last = performance.now();
    story.raf = requestAnimationFrame(tick);
  }

  function closeStory() {
    $("#story").hidden = true;
    document.body.style.overflow = "";
    cancelAnimationFrame(story.raf);
    clearInterval(story.dropTimer);
    host.innerHTML = "";
    history.replaceState(null, "", $("#hof").hidden ? location.pathname : "#hall-of-fame");
  }

  function go(i) {
    if (i < 0) i = 0;
    if (i >= story.slides.length) return; // stay on last
    story.i = i;
    story.elapsed = 0;
    setPaused(false);
    const s = story.slides[i];
    host.innerHTML = `<section class="slide t-${s.theme}">${shapes(3)}${s.drops ? '<div class="drops"></div>' : ""}${s.html}</section>`;
    const el = host.firstElementChild;
    const cs = getComputedStyle(el);
    frame.style.setProperty("--ink", cs.getPropertyValue("--ink"));
    $("#backdrop").style.setProperty("--bg", cs.getPropertyValue("--bg"));
    [...bars.children].forEach((b, j) => (b.firstElementChild.style.width = j < i ? "100%" : "0"));
    requestAnimationFrame(() => {
      el.classList.add("in");
      animateCounts(el);
      el.querySelectorAll("[data-h]").forEach((b) => (b.style.height = b.dataset.h + "%"));
      el.querySelectorAll("[data-w]").forEach((b) => (b.style.width = b.dataset.w + "%"));
    });
    setTimeout(() => el.classList.add("settled"), 2600);
    clearInterval(story.dropTimer);
    if (s.drops && !matchMedia("(prefers-reduced-motion: reduce)").matches) startDrops(el.querySelector(".drops"), s.drops);
    wireSlide(el, s);
  }

  function tick(now) {
    const dt = now - story.last;
    story.last = now;
    const s = story.slides[story.i];
    if (s && !story.paused && !(s.interactive && !s.answered)) {
      story.elapsed += dt;
      const dur = s.duration || 7000;
      const fill = bars.children[story.i]?.firstElementChild;
      if (fill) fill.style.width = Math.min(100, (story.elapsed / dur) * 100) + "%";
      if (story.elapsed >= dur && story.i < story.slides.length - 1) go(story.i + 1);
    }
    story.raf = requestAnimationFrame(tick);
  }

  function setPaused(v) {
    story.paused = v;
    $("#pause-btn").innerHTML = v
      ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>';
    $("#pause-btn").setAttribute("aria-label", v ? "Play" : "Pause");
  }

  function animateCounts(el) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.querySelectorAll(".count").forEach((c) => {
      const to = +c.dataset.to;
      const f = c.dataset.fmt;
      const t0 = performance.now();
      const dur = 1500;
      const step = (now) => {
        const t = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(2, -10 * t);
        c.textContent = fmt(t >= 1 ? to : to * e, f);
        if (t < 1 && c.isConnected) requestAnimationFrame(step);
      };
      c.textContent = fmt(0, f);
      setTimeout(() => requestAnimationFrame(step), 250);
    });
  }

  function startDrops(box, src) {
    const pool =
      src === "clan"
        ? clan.skillTotals.filter((x) => x.v > 0).slice(0, 12).map((x) => ({ m: x.m, v: x.v / Math.max(1, clan.active) / 40 }))
        : topOf(src, SKILLS, 10).map((x) => ({ m: x.m, v: x.v / 60 }));
    if (!pool.length) return;
    const spawn = () => {
      if (!box.isConnected) return clearInterval(story.dropTimer);
      const x = pick(pool);
      const d = document.createElement("div");
      d.className = "drop";
      d.style.left = (Math.random() < 0.5 ? 2 + Math.random() * 16 : 58 + Math.random() * 18) + "%";
      d.innerHTML = `${img(x.m)}${full(Math.max(1, x.v * (0.4 + Math.random())))}`;
      box.appendChild(d);
      setTimeout(() => d.remove(), 3700);
    };
    spawn();
    story.dropTimer = setInterval(spawn, 450);
  }

  function wireSlide(el, s) {
    const quiz = el.querySelector(".quiz");
    if (quiz) {
      s.answered = false;
      quiz.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b || quiz.classList.contains("done")) return;
        const right = b.dataset.m === quiz.dataset.answer;
        quiz.classList.add("done");
        quiz.querySelectorAll("button").forEach((x) => {
          x.disabled = true;
          if (x.dataset.m === quiz.dataset.answer) x.classList.add("right");
          else if (x === b) x.classList.add("wrong");
        });
        const msg = el.querySelector(".quiz-msg");
        msg.textContent =
          (right ? "Correct! " : "Nope! ") +
          (msg.dataset.killer ? `${msg.dataset.killer} alone did ${full(+msg.dataset.kc)} ${msg.dataset.boss} kills.` : "");
        s.answered = true;
        story.elapsed = (s.duration || 7000) - 4000;
      });
    }
    el.querySelectorAll("[data-act]").forEach((b) =>
      b.addEventListener("click", () => {
        const act = b.dataset.act;
        if (act === "find" || act === "newbattle") {
          closeStory();
          showView("home");
          const box = act === "find" ? homeSearch : battleSearchA;
          box.clear();
          box.input.scrollIntoView({ block: "center" });
          box.input.focus();
        } else if (act === "random") openPlayer(pick(P.filter((p) => g(p, "overall") > 0)));
        else if (act === "replay") go(0);
        else if (act === "clan") openClan();
        else if (act === "save") saveCard(byId.get(+b.dataset.id));
        else if (act === "copy") copySummary(byId.get(+b.dataset.id));
        else if (act === "battle") openBattle(byId.get(+b.dataset.a), byId.get(+b.dataset.b));
        else if (act === "copybattle") copyText(story.battleText, "Copied. Paste it in the clan chat.");
      })
    );
  }

  // tap/hold navigation on the frame
  let downAt = 0;
  let downX = 0;
  frame.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button, a, input")) return;
    downAt = performance.now();
    downX = e.clientX;
    story.holding = true;
    story.wasPaused = story.paused;
    story.paused = true;
  });
  const release = (e) => {
    if (!story.holding) return;
    story.holding = false;
    const held = performance.now() - downAt;
    story.paused = story.wasPaused;
    if (held < 280 && e.type === "pointerup") {
      const rect = frame.getBoundingClientRect();
      if (downX - rect.left < rect.width * 0.3) go(story.i - 1);
      else go(story.i + 1);
    }
  };
  frame.addEventListener("pointerup", release);
  frame.addEventListener("pointercancel", release);
  frame.addEventListener("pointerleave", release);
  $("#close-btn").addEventListener("click", closeStory);
  $("#pause-btn").addEventListener("click", () => setPaused(!story.paused));
  $("#desk-prev").addEventListener("click", () => go(story.i - 1));
  $("#desk-next").addEventListener("click", () => go(story.i + 1));
  document.addEventListener("keydown", (e) => {
    if ($("#story").hidden) return;
    if (e.key === "ArrowRight") go(story.i + 1);
    else if (e.key === "ArrowLeft") go(story.i - 1);
    else if (e.key === "Escape") closeStory();
    else if (e.key === " " && !e.target.closest("button")) {
      e.preventDefault();
      setPaused(!story.paused);
    }
  });

  const openClan = () => openStory(clanSlides(), `${D.meta.name} · ${YEAR}`, "");
  const openPlayer = (p) => p && openStory(playerSlides(p), `${p.name} · ${YEAR}`, `player-${p.id}`);
  const openBattle = (a, b) => a && b && a !== b && openStory(battleSlides(a, b), `${a.name} vs ${b.name}`, `battle-${a.id}-${b.id}`);

  // ---------------------------------------------------------------- share card
  function toast(msg) {
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  function summaryText(p) {
    const skills = topOf(p, SKILLS, 3).map((s) => nice(s.m)).join(", ") || "none";
    const bosses = topOf(p, BOSSES, 3).map((s) => `${nice(s.m)} (${full(s.v)})`).join(", ") || "none, pacifist";
    return [
      `${p.name} · Kermaperseet Wrapped ${YEAR}`,
      `${compact(g(p, "overall"))} XP gained (#${rankOf(p, (q) => g(q, "overall")) || "–"} in clan)`,
      `${full(hours(p))} efficient hours · ${full(kills(p))} boss kills`,
      `Top skills: ${skills}`,
      `Top bosses: ${bosses}`,
      ...(raids(p) ? [`Raids: ${full(raids(p))}${archive(p) ? ` (${full(archive(p))} in the Fractured Archive)` : ""}`] : []),
      `Personality: ${persona(p).title}`,
      ...(relationship(p) ? [`Relationship status with Gielinor: ${relationship(p).label}`] : []),
      ...(twinOf(p) ? [`Gielinor Twin: ${twinOf(p).q.name} (${Math.round(twinOf(p).sim * 100)}% match)`] : []),
    ].join("\n");
  }

  async function copyText(text, ok) {
    try {
      await navigator.clipboard.writeText(text);
      toast(ok);
    } catch {
      toast("Couldn't copy. Your browser blocked clipboard access.");
    }
  }
  const copySummary = (p) => copyText(summaryText(p), "Copied. Paste it in the clan chat.");

  const loadImg = (src) =>
    new Promise((res) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });

  async function drawCard(p, withIcons) {
    const W = 1080, H = 1920;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const x = c.getContext("2d");
    await Promise.all([
      document.fonts.load('700 120px "Poppins"'),
      document.fonts.load('600 60px "Poppins"'),
      document.fonts.load('500 40px "Poppins"'),
    ]).catch(() => {});
    x.imageSmoothingEnabled = false;
    const per = persona(p);
    const skills = topOf(p, SKILLS, 3);
    const bosses = topOf(p, BOSSES, 3);
    const xp = g(p, "overall");

    // Colors and emblem follow kermaperseet.com
    x.fillStyle = "#0b0b0f";
    x.fillRect(0, 0, W, H);
    const glow = (cx, cy, r, rgb, a) => {
      const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      gr.addColorStop(0, `rgba(${rgb},${a})`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      x.fillStyle = gr;
      x.fillRect(0, 0, W, H);
    };
    glow(980, 120, 760, "216,174,73", 0.22);
    glow(60, 1820, 700, "110,231,160", 0.08);
    const logo = await loadImg("assets/kermaperseet-logo.svg");
    if (logo) {
      x.globalAlpha = 0.06;
      x.drawImage(logo, 380, 240, 900, 900);
      x.globalAlpha = 1;
      x.drawImage(logo, 80, 86, 96, 96);
    }

    x.fillStyle = "#d8ae49";
    x.font = '600 40px "Poppins", sans-serif';
    x.fillText(`Kermaperseet Wrapped ${YEAR}`, logo ? 196 : 80, 150);

    x.fillStyle = "#f4ecdf";
    let size = 136;
    x.font = `700 ${size}px "Poppins", sans-serif`;
    while (x.measureText(p.name).width > W - 160 && size > 56) {
      size -= 6;
      x.font = `700 ${size}px "Poppins", sans-serif`;
    }
    x.fillText(p.name, 80, 330);

    // persona tag
    x.save();
    x.translate(80, 400);
    x.rotate(-0.03);
    x.font = '700 48px "Poppins", sans-serif';
    const tw = x.measureText(per.title).width;
    x.fillStyle = "#d8ae49";
    x.beginPath();
    x.roundRect(0, 0, tw + 72, 96, 48);
    x.fill();
    x.fillStyle = "#18181e";
    x.fillText(per.title, 36, 64);
    x.restore();

    // big XP
    x.font = '600 44px "Poppins", sans-serif';
    x.fillStyle = "#b0a691";
    x.fillText("XP gained", 80, 640);
    x.font = '700 200px "Poppins", sans-serif';
    x.fillStyle = "#000";
    x.fillText(compact(xp), 92, 832);
    x.fillStyle = xp < 1e5 ? "#ffff00" : xp < 1e7 ? "#ffffff" : "#00ff80";
    x.fillText(compact(xp), 80, 820);

    const kpi = [
      [`${full(hours(p))}h`, "efficient hours"],
      [full(kills(p)), "boss kills"],
      [`#${rankOf(p, (q) => g(q, "overall")) || "–"}`, `of ${P.length} in clan`],
    ];
    kpi.forEach(([v, l], i) => {
      const cx = 80 + i * 320;
      x.fillStyle = "rgba(255,255,255,0.16)";
      x.fillRect(cx, 900, 290, 3);
      x.fillStyle = "#d8ae49";
      x.font = '700 72px "Poppins", sans-serif';
      x.fillText(v, cx, 1000);
      x.font = '500 32px "Poppins", sans-serif';
      x.fillStyle = "#b0a691";
      x.fillText(l, cx, 1050);
    });

    const col = async (title, rows, cx) => {
      x.font = '600 36px "Poppins", sans-serif';
      x.fillStyle = "#d8ae49";
      x.fillText(title, cx, 1190);
      for (const [i, row] of rows.entries()) {
        const y = 1270 + i * 160;
        if (withIcons) {
          const im = await loadImg(icon(row.m));
          if (im) x.drawImage(im, cx, y - 10, 96, 96 * (im.height / im.width));
        }
        x.fillStyle = "#f4ecdf";
        x.font = '600 44px "Poppins", sans-serif';
        let label = nice(row.m);
        while (x.measureText(label).width > 330 && label.length > 4) label = label.slice(0, -2) + "…";
        x.fillText(label, cx + 120, y + 40);
        x.font = '500 32px "Poppins", sans-serif';
        x.fillStyle = "#b0a691";
        x.fillText(title === "Top skills" ? `${compact(row.v)} xp` : `${full(row.v)} kc`, cx + 120, y + 86);
      }
    };
    await col("Top skills", skills, 80);
    await col("Top bosses", bosses.length ? bosses : [], 570);
    if (!bosses.length) {
      x.fillStyle = "#f4ecdf";
      x.font = '600 40px "Poppins", sans-serif';
      x.fillText("None. Pacifist.", 570, 1310);
    }

    x.fillStyle = "#958b7b";
    x.font = '500 32px "Poppins", sans-serif';
    x.fillText("kermaperseet.com · Data: wiseoldman.net", 80, 1820);
    return c;
  }

  async function saveCard(p) {
    let c = await drawCard(p, true);
    let blob = await new Promise((res) => {
      try {
        c.toBlob(res, "image/png");
      } catch {
        res(null);
      }
    });
    if (!blob) {
      // icons from file:// taint the canvas; redraw without them
      c = await drawCard(p, false);
      blob = await new Promise((res) => c.toBlob(res, "image/png"));
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kermaperseet-wrapped-${YEAR}-${p.name.replace(/\W+/g, "_")}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast("Image saved.");
  }

  // ---------------------------------------------------------------- home
  const updated = new Date(D.meta.generatedAt);
  const dateLong = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const searchBox = (id, placeholder) => `
    <div class="search-wrap">
      ${img("overall")}
      <input class="search" id="${id}" type="search" placeholder="${placeholder}" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="${id}-results">
    </div>
    <ul class="results" id="${id}-results" role="listbox"></ul>`;

  $("#home").insertAdjacentHTML("afterbegin", `<img class="home-watermark" src="assets/kermaperseet-logo.svg" alt="" aria-hidden="true">`);
  $("#home-inner").innerHTML = `
    <div class="brand">
      <img class="brand-logo" src="assets/kermaperseet-logo.svg" alt="Kermaperseet emblem">
      <h1 class="wordmark"><span>Kerma</span><span>perseet</span></h1>
    </div>
    <p class="wrapped-line">Wrapped ${YEAR}</p>
    <p class="lede">The clan's year in XP drops, boss kills and questionable life choices. <strong>Watch the clan story</strong>, then find your own.</p>
    <div class="teasers">
      <div class="teaser"><b class="${stk(clan.xp)}">${compact(clan.xp)}</b><span>XP gained</span></div>
      <div class="teaser"><b class="stk-w">${compact(clan.kills)}</b><span>boss kills</span></div>
      <div class="teaser"><b class="stk-y">${clan.new99s.length}</b><span>new 99s</span></div>
    </div>
    <button class="cta" id="play-clan"><span>Play the clan's ${YEAR}</span><span class="play" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l14 8-14 8z"/></svg></span></button>
    <div class="finder">
      <label for="q">Find your Wrapped</label>
      ${searchBox("q", "Type your RSN")}
    </div>
    <section class="panel" aria-labelledby="bp-title">
      <div class="panel-head">
        <h2 id="bp-title">Head-to-head</h2>
        <p>Pick two members. Up to ten rounds. One winner.</p>
      </div>
      <div class="bp-row">
        <div class="finder"><label for="ba">Fighter 1</label>${searchBox("ba", "First RSN")}</div>
        <span class="bp-vs" aria-hidden="true">VS</span>
        <div class="finder"><label for="bb">Fighter 2</label>${searchBox("bb", "Second RSN")}</div>
      </div>
      <button class="fight" id="fight" disabled>Pick two fighters</button>
    </section>
    <button class="cta alt" id="open-hof">
      <span><span class="cta-t">Hall of Fame</span><span class="cta-s">Full clan leaderboards for every skill, boss and activity</span></span>
      <span class="play" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 5l7 7-7 7"/></svg></span>
    </button>
    <p class="foot">
      <span>${P.length} members · Home world ${D.meta.homeworld || 359}</span>
      <span>${dateLong(D.meta.from)} – ${dateLong(updated)}</span>
      <span>Data from <a href="https://wiseoldman.net/groups/${D.meta.groupId}" target="_blank" rel="noopener">Wise Old Man</a></span>
    </p>`;

  // Member search with keyboard support. Used for "Find your Wrapped" and both battle slots.
  function attachSearch(input, onPick) {
    const list = $(`#${input.id}-results`);
    let active = 0;
    const close = () => {
      list.innerHTML = "";
      input.setAttribute("aria-expanded", "false");
    };
    const render = () => {
      const t = input.value.trim().toLowerCase();
      if (!t) return close();
      const hits = P.filter((p) => p.name.toLowerCase().includes(t))
        .sort((a, b) => b.name.toLowerCase().startsWith(t) - a.name.toLowerCase().startsWith(t) || g(b, "overall") - g(a, "overall"))
        .slice(0, 8);
      active = 0;
      input.setAttribute("aria-expanded", "true");
      list.innerHTML = hits.length
        ? hits
            .map(
              (p, i) => `<li role="option"><button data-id="${p.id}" class="${i === 0 ? "active" : ""}">${img(topOf(p, SKILLS, 1)[0]?.m || "overall", "badge")}<span class="nm">${esc(p.name)}</span><span class="xp ${stk(g(p, "overall"))}">${compact(g(p, "overall"))}</span></button></li>`
            )
            .join("")
        : `<li class="none">No member called "${esc(input.value)}". Check the spelling, or the name might have changed.</li>`;
    };
    const choose = (p) => {
      close();
      onPick(p);
    };
    input.addEventListener("input", render);
    input.addEventListener("keydown", (e) => {
      const btns = [...list.querySelectorAll("button")];
      if (e.key === "Escape") return close();
      if (!btns.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        btns[active]?.classList.remove("active");
        active = (active + (e.key === "ArrowDown" ? 1 : -1) + btns.length) % btns.length;
        btns[active].classList.add("active");
        btns[active].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();
        choose(byId.get(+btns[active].dataset.id));
      }
    });
    list.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-id]");
      if (b) choose(byId.get(+b.dataset.id));
    });
    return { input, clear: () => ((input.value = ""), close()) };
  }

  $("#play-clan").addEventListener("click", openClan);
  const homeSearch = attachSearch($("#q"), openPlayer);

  const fighters = [null, null];
  const fightBtn = $("#fight");
  const updateFight = () => {
    const [a, b] = fighters;
    fightBtn.disabled = !(a && b && a !== b);
    fightBtn.textContent = a && b ? (a === b ? "Pick two different members" : `${a.name} vs ${b.name}: fight!`) : "Pick two fighters";
  };
  const fighterSlot = (i, input) => {
    input.addEventListener("input", () => {
      fighters[i] = null;
      updateFight();
    });
    return attachSearch(input, (p) => {
      fighters[i] = p;
      input.value = p.name;
      updateFight();
      if (i === 0 && !fighters[1]) $("#bb").focus();
    });
  };
  const battleSearchA = fighterSlot(0, $("#ba"));
  fighterSlot(1, $("#bb"));
  fightBtn.addEventListener("click", () => openBattle(fighters[0], fighters[1]));

  // ---------------------------------------------------------------- hall of fame
  const XP_TABLE = (() => {
    const t = [0, 0];
    let pts = 0;
    for (let l = 1; l < 99; l++) {
      pts += Math.floor(l + 300 * Math.pow(2, l / 7));
      t.push(Math.floor(pts / 4));
    }
    return t;
  })();
  const levelFor = (xp) => {
    let l = 1;
    while (l < 99 && XP_TABLE[l + 1] <= xp) l++;
    return l;
  };
  const c = (p, m) => p.c?.[m] || 0;
  const hasAllTime = P.some((p) => p.c && Object.keys(p.c).length);
  const unitFor = (m) => (M.skills.includes(m) ? (v) => `${compact(v)} xp` : M.computed.includes(m) ? (v) => `${full(v)}h` : full);

  // Highlight boards. "all" is null where Wise Old Man has no all-time number.
  const HIGHLIGHTS = [
    { id: "overall", label: "XP", allLabel: "Total XP", icon: "overall", year: (p) => g(p, "overall"), all: (p) => c(p, "overall"), show: (v) => `${compact(v)} xp` },
    { id: "hours", label: "Hours played", icon: "ehp", year: hours, all: (p) => c(p, "ehp") + c(p, "ehb"), show: (v) => `${full(v)}h` },
    { id: "ehp", label: "Skilling hours", icon: "ehp", year: (p) => g(p, "ehp"), all: (p) => c(p, "ehp"), show: (v) => `${full(v)}h` },
    { id: "ehb", label: "Bossing hours", icon: "ehb", year: (p) => g(p, "ehb"), all: (p) => c(p, "ehb"), show: (v) => `${full(v)}h` },
    { id: "kills", label: "Boss kills", icon: "combat", year: kills, all: (p) => sumBy(BOSSES, (m) => c(p, m)), show: full },
    { id: "levels", label: "Levels gained", allLabel: "Total level", icon: "hitpoints", year: levelsGained, all: (p) => (c(p, "overall") ? sumBy(SKILLS, (s) => levelFor(c(p, s))) : 0), show: full },
    { id: "raids", label: "Raids", icon: "chambers_of_xeric", year: raids, all: (p) => sumBy(RAIDS, (m) => c(p, m)), show: full },
    ...(HAS_NEW_RAID ? [{ id: NEW_RAID, label: "Fractured Archive", icon: NEW_RAID, year: archive, all: (p) => c(p, NEW_RAID), show: full }] : []),
    { id: "clues", label: "Clues", icon: "clue_scrolls_all", year: (p) => g(p, "clue_scrolls_all"), all: (p) => c(p, "clue_scrolls_all"), show: full },
    { id: "clog", label: "Collection log", icon: "collections_logged", year: (p) => g(p, "collections_logged"), all: (p) => c(p, "collections_logged"), show: full },
    { id: "ach", label: "Achievements", icon: "tt200m", year: (p) => D.achievements.filter((a) => a.p === p.id).length, all: null, show: full },
  ];
  const boardFor = (id) =>
    HIGHLIGHTS.find((b) => b.id === id) || {
      id,
      label: nice(id),
      icon: id,
      year: (p) => g(p, id),
      all: (p) => c(p, id),
      show: unitFor(id),
    };

  const hof = { board: "overall", mode: "year", filter: "" };
  const optionList = (list) => list.map((m) => `<option value="${m}">${nice(m)}</option>`).join("");
  $("#hof").innerHTML = `
    <div class="hof-inner">
      <button class="back" id="hof-back"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 5l-7 7 7 7"/></svg>Back</button>
      <header class="hof-head">
        <h1>Hall of <span>Fame</span></h1>
        <p class="lede">Every leaderboard in the clan. Tap a name to watch their Wrapped.</p>
      </header>
      <div class="hof-controls">
        <div class="seg" role="group" aria-label="Time range">
          <button data-mode="year" aria-pressed="true">Gained in ${YEAR}</button>
          <button data-mode="all" aria-pressed="false" ${hasAllTime ? "" : "disabled"}>All time</button>
        </div>
        <div class="chips" role="group" aria-label="Leaderboard">${HIGHLIGHTS.map((b) => `<button data-board="${b.id}">${img(b.icon)}<span>${b.label}</span></button>`).join("")}</div>
        <div class="selects">
          <label><span>Skill</span><select id="sel-skill"><option value="">Pick a skill</option>${optionList(SKILLS)}</select></label>
          <label><span>Boss</span><select id="sel-boss"><option value="">Pick a boss</option>${optionList(BOSSES)}</select></label>
          <label><span>Activity</span><select id="sel-act"><option value="">Pick an activity</option>${optionList(M.activities)}</select></label>
        </div>
        <div class="search-wrap">${img("overall")}<input class="search" id="hof-q" type="search" placeholder="Find a member on this board" autocomplete="off" spellcheck="false"></div>
      </div>
      <div class="board" id="board" aria-live="polite"></div>
    </div>`;

  function renderBoard() {
    const b = boardFor(hof.board);
    const mode = hof.mode === "all" && b.all ? "all" : "year";
    const f = mode === "all" ? b.all : b.year;
    const rows = P.map((p) => ({ p, v: f(p) }))
      .filter((r) => r.v > 0)
      .sort((x, y) => y.v - x.v || y.p.exp - x.p.exp);
    rows.forEach((r, i) => (r.rank = i > 0 && rows[i - 1].v === r.v ? rows[i - 1].rank : i + 1));
    const max = rows[0]?.v || 1;
    const total = sumBy(rows, (r) => r.v);
    const t = hof.filter.trim().toLowerCase();
    const shown = t ? rows.filter((r) => r.p.name.toLowerCase().includes(t)) : rows;
    const typeTag = { ironman: "IM", hardcore: "HCIM", ultimate: "UIM", fresh_start: "FS" };

    document.querySelectorAll("#hof .seg button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.mode === mode)));
    document.querySelectorAll("#hof .chips button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.board === hof.board)));
    for (const [sel, list] of [["#sel-skill", SKILLS], ["#sel-boss", BOSSES], ["#sel-act", M.activities]]) $(sel).value = list.includes(hof.board) ? hof.board : "";

    $("#board").innerHTML = `
      <div class="board-head">
        ${img(b.icon, "board-icon")}
        <div>
          <h2>${mode === "all" ? b.allLabel || b.label : b.label}</h2>
          <p>${mode === "all" ? `All time, as of ${dateLong(updated)}` : `Gained ${dateLong(D.meta.from)} – ${dateLong(updated)}`}${
            b.all ? "" : " · no all-time data for this board"
          }</p>
        </div>
        <dl>
          <div><dt>On the board</dt><dd>${rows.length}</dd></div>
          ${b.id === "levels" && mode === "all" ? "" : `<div><dt>Clan total</dt><dd>${b.show(total)}</dd></div>`}
        </dl>
      </div>
      ${
        shown.length
          ? `<ol class="hof-list">${shown
              .map(
                (r) => `<li class="${r.rank <= 3 ? `top top${r.rank}` : ""}" style="--w:${((r.v / max) * 100).toFixed(1)}%">
                  <span class="hr">${r.rank}</span>
                  <button class="hn" data-id="${r.p.id}"><span>${esc(r.p.name)}</span>${typeTag[r.p.type] ? `<small>${typeTag[r.p.type]}</small>` : ""}</button>
                  <span class="hv">${b.show(r.v)}</span>
                </li>`
              )
              .join("")}</ol>`
          : `<p class="empty">${rows.length ? `Nobody called "${esc(hof.filter)}" on this board.` : "Nobody in the clan has this one yet. Be the first."}</p>`
      }`;
  }

  $("#hof").addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.id === "hof-back") return showView("home");
    if (t.dataset.mode) hof.mode = t.dataset.mode;
    else if (t.dataset.board) hof.board = t.dataset.board;
    else if (t.dataset.id) return openPlayer(byId.get(+t.dataset.id));
    else return;
    renderBoard();
  });
  for (const sel of ["#sel-skill", "#sel-boss", "#sel-act"])
    $(sel).addEventListener("change", (e) => {
      if (!e.target.value) return;
      hof.board = e.target.value;
      renderBoard();
    });
  $("#hof-q").addEventListener("input", (e) => {
    hof.filter = e.target.value;
    renderBoard();
  });

  function showView(v) {
    const toHof = v === "hof";
    if (toHof !== !$("#hof").hidden) window.scrollTo(0, 0);
    $("#hof").hidden = !toHof;
    $("#home").hidden = toHof;
    if (toHof) renderBoard();
    history.replaceState(null, "", toHof ? "#hall-of-fame" : location.pathname);
  }
  $("#open-hof").addEventListener("click", () => showView("hof"));

  // ambient background: slow falling XP orbs
  (function homeBg() {
    const c = $("#home-bg");
    const x = c.getContext("2d");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const colors = ["#d8ae49", "#d8ae49", "#6ee7a0", "#f4ecdf"];
    let dots = [];
    const resize = () => {
      c.width = c.offsetWidth * devicePixelRatio;
      c.height = c.offsetHeight * devicePixelRatio;
      dots = Array.from({ length: 26 }, (_, i) => ({
        x: Math.random() * c.width,
        y: Math.random() * c.height,
        s: (8 + Math.random() * 26) * devicePixelRatio,
        v: (0.15 + Math.random() * 0.4) * devicePixelRatio,
        c: colors[i % colors.length],
      }));
    };
    const draw = () => {
      x.clearRect(0, 0, c.width, c.height);
      for (const d of dots) {
        x.globalAlpha = 0.12;
        x.fillStyle = d.c;
        x.fillRect(Math.round(d.x), Math.round(d.y), d.s, d.s);
        if (!reduce) {
          d.y += d.v;
          if (d.y > c.height) d.y = -d.s;
        }
      }
      if (!reduce && $("#story").hidden) requestAnimationFrame(draw);
      else if (!reduce) setTimeout(() => requestAnimationFrame(draw), 500);
    };
    addEventListener("resize", resize);
    resize();
    draw();
  })();

  // deep links: #player-<id>, #battle-<id>-<id>, #hall-of-fame
  const h = location.hash;
  const m = h.match(/^#player-(\d+)$/);
  const bm = h.match(/^#battle-(\d+)-(\d+)$/);
  if (m && byId.has(+m[1])) openPlayer(byId.get(+m[1]));
  else if (bm) openBattle(byId.get(+bm[1]), byId.get(+bm[2]));
  else if (h === "#hall-of-fame") showView("hof");
})();
