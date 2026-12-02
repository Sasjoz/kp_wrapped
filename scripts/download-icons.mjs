// Downloads Wise Old Man's pixel-art metric icons (skills, bosses, activities) into assets/metrics/.
// Source: https://github.com/wise-old-man/wise-old-man (app/public/img/metrics)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "assets", "metrics");
fs.mkdirSync(OUT, { recursive: true });

const list = await fetch("https://api.github.com/repos/wise-old-man/wise-old-man/contents/app/public/img/metrics", {
  headers: { "User-Agent": "kermaperseet-wrapped" },
}).then((r) => r.json());

let n = 0;
for (const f of list) {
  if (!f.name.endsWith(".png")) continue;
  const dest = path.join(OUT, f.name);
  if (fs.existsSync(dest)) continue;
  const buf = Buffer.from(await fetch(f.download_url).then((r) => r.arrayBuffer()));
  fs.writeFileSync(dest, buf);
  n++;
}
console.log(`Downloaded ${n} icons (${list.length} listed) to assets/metrics/`);
