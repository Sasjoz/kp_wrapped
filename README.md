# Kermaperseet Wrapped

A Spotify Wrapped-style year in review for the Kermaperseet OSRS clan, built on the [Wise Old Man API](https://docs.wiseoldman.net/).

- **Clan story**: total XP, hours played, a "which boss did we kill most?" quiz, top bosses and skills, the year of Sailing, top grinders and bossers, raid season (CoX, ToB, ToA and the Fractured Archive), the Fractured Archive's own slides (clears, month by month, top archivists), busiest month, 99s, the sweat report (Zuk, Colosseum, Archive, CG, raids), the iron squad, fun awards, competition champions and name changes.
- **GTA 6 effect**: meme slides comparing the clan's play in the days before and after GTA 6 came out (19 November 2026): an expectation-vs-reality panel, bossing vs skilling hours, and a wanted poster for members who vanished. Each personal story gets a GTA-style wanted level. The data build adds this automatically; `node scripts/build-data.mjs --only gta` refreshes just this part.
- **Personal Wrapped** for every member: XP and clan rank, efficient hours, top skills, level-ups as OSRS chatbox messages, top bosses, your raids (with Fractured Archive clears and clan rank), monthly chart, side quests, an "OSRS personality", clan leaderboard spots, and a shareable summary card (Save image / Copy text).
- **Spotify Wrapped-style extras** in every personal story: favourite skill and favourite boss (with "top X% of the clan's fans"), top genres (Combat, Gathering, Artisan, Support, Sailing) and a niche genre, a collectible boss trading card with a rarity, a relationship status with Gielinor, your Gielinor Twin (the member whose year looks most like yours, with a battle button), a Time Machine of your account, and a Grand Exchange receipt of your year.
- **Your rival**: each personal story names the clanmate just above you in XP gained, with a button to battle them.
- **Rarest achievement**: a clan slide and a personal slide for the least common Wise Old Man achievement unlocked this year. "Least common" means the fewest current members hold it, worked out from current hiscores.
- **Head-to-head**: pick two members for up to ten rounds (XP, hours, kills, levels, clues, collection log, Slayer, raids, Fractured Archive clears, account size), a "common ground" boss, and a final score you can copy.
- **Hall of Fame**: full clan leaderboards for every skill, boss and activity, plus highlight boards (including Raids and the Fractured Archive). Switch between "Gained this year" and "All time".
- Deep links: `#player-<womPlayerId>`, `#battle-<id>-<id>` and `#hall-of-fame`.

## Refresh the data

```bash
node scripts/build-data.mjs
```

This takes about 10 minutes, because the WOM API allows 20 requests per minute without a key. Responses are cached in `.cache/`, so a rerun only re-fetches what changed. Use `--fresh` to ignore the cache, `--year 2025` for another year, and `WOM_API_KEY=...` to go faster. Updating member stats on wiseoldman.net (Update all on the group page) before building gives the freshest numbers.

The output is `data/wrapped.js`, which the page loads, plus `data/wrapped.json`.

## Run it

It's a static site with no build step. Serve the folder with any static server:

```bash
python -m http.server 5173
```

Then open http://localhost:5173. Opening `index.html` directly also works, but "Save image" leaves out the icons that way.

To share it with the clan, upload the folder to GitHub Pages, Netlify or Cloudflare Pages.

## Link previews (Discord)

Once the site is hosted, run this with its address so Discord can find the preview image:

```bash
node scripts/build-og.mjs --url https://<you>.github.io/kermaperseet-wrapped/
```

It renders `og.html` to `assets/og-image.png` with your installed Chrome or Edge, and updates the preview tags in `index.html` with this year's numbers. Rerun it after each data refresh, then redeploy. Discord caches previews, so a link posted before the change may keep its old card for a while.

New Wise Old Man metrics (like a new boss or raid) are picked up automatically by the data build. Run `node scripts/download-icons.mjs` to fetch their icons.

Metric icons are from the open-source [wise-old-man](https://github.com/wise-old-man/wise-old-man) repo (`node scripts/download-icons.mjs`).
