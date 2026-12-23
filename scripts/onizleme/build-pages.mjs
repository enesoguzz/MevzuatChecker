#!/usr/bin/env node
/**
 * GitHub Pages için statik, tıklanabilir önizleme üretir (uygulama kodundan ayrı, CI dışında).
 *
 * Çalışan bir uygulamaya (demo veritabanıyla `pnpm build && pnpm start`) yönetici olarak girer;
 * kontrol sihirbazını, config taramalarını, kontrol geçmişini, /admin altını ve kataloğu dolaşıp sunucunun ürettiği
 * HTML'i kaydeder. Sihirbazın parametre formlarındaki tüm seçenek kombinasyonları için sonuç
 * sayfaları önceden üretilir; küçük bir betik formu ilgili sonuç sayfasına yönlendirir.
 * Uygulamanın JavaScript'i çıkarılır; giriş ve kaydetme kapalıdır. Her sayfaya önizleme uyarısı
 * eklenir. Parola veya gizli anahtar çıktıya yazılmaz.
 *
 * Kullanım:
 *   node scripts/onizleme/build-pages.mjs --out /tmp/pages --base /MevzuatChecker \
 *     --app http://localhost:3000 --next-static apps/web/.next/static \
 *     [--test-catalog http://localhost:3100]
 * Ortam: PREVIEW_EMAIL, PREVIEW_PASSWORD (çalışan uygulamanın yönetici hesabı).
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const { values: a } = parseArgs({
  options: {
    out: { type: "string" },
    base: { type: "string", default: "" },
    app: { type: "string", default: "http://localhost:3000" },
    "next-static": { type: "string" },
    "test-catalog": { type: "string" },
    "max-pages": { type: "string", default: "3000" },
    "max-combos": { type: "string", default: "400" },
  },
});
if (!a.out || !a["next-static"]) throw new Error("--out ve --next-static gerekli");
const BASE = a.base.replace(/\/$/, "");
const email = process.env.PREVIEW_EMAIL;
const password = process.env.PREVIEW_PASSWORD;
if (!email || !password) throw new Error("PREVIEW_EMAIL ve PREVIEW_PASSWORD gerekli");

async function signIn(app) {
  const r = await fetch(`${app}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: app },
    body: JSON.stringify({ email, password }),
  });
  if (!r.ok) throw new Error(`Giriş başarısız: ${r.status} ${await r.text()}`);
  return r.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

/** Uygulama yolu → çıktı dosyası (dizin + index.html). */
const fileFor = (p) => path.join(a.out, p === "/" ? "" : p, "index.html");
const SKIP = /^\/(api|_next)\b|^\/en(\/|$)|^\/giris\b/;

const link = (href, text) =>
  `<a style="color:#fff;text-decoration:underline" href="${BASE}${href}">${text}</a>`;
const BANNER = (extra) => `
<div style="position:sticky;top:0;z-index:1000;background:#1e3a8a;color:#fff;font:14px/1.45 system-ui,sans-serif;padding:8px 16px">
  <strong>Statik önizleme</strong> — örnek bir banka kurumu (BİG Rehberi + BDDK yönetmeliği) ile.
  Sihirbazda seçim yapıp "Uyumu kontrol et"e basabilirsiniz; sonuçlar önceden hesaplandı. Dosya yükleme, kaydetme, kanıt ekleme ve filtre önizlemede kapalı.
  <strong>Kurallar, Yap/Yapma listeleri ve kontrol–madde eşlemeleri uzman onayı bekleyen ÖRNEKLERDİR.</strong><br>
  ${link("/kontrol/", "Yeni kontrol")} ·
  ${link("/kontrol/SWITCH/SW_PORT_ENABLE/", "Örnek: switch port açma")} ·
  ${link("/taramalar/", "Örnek config taramaları ve PDF rapor")} ·
  ${link("/kontroller/", "Kontrol geçmişi")} ·
  ${link("/admin/", "Yönetim paneli")}
  ${extra ?? ""}
</div>
<script>
document.addEventListener("submit", function (e) {
  var f = e.target;
  e.preventDefault();
  if (!f.hasAttribute("data-check-form")) { alert(f.querySelector("input[type=file]") ? "Önizlemede dosya yükleme kapalı. Örnek sonuçlar için üstteki 'Örnek config taramaları' bağlantısına bakın." : "Önizlemede kaydetme, kanıt ekleme ve filtre kapalı."); return; }
  var names = Array.from(new Set(Array.from(f.elements).map(function (x) { return x.name; }).filter(function (n) { return n && n.indexOf("p_") === 0; }))).sort();
  var slug = names.map(function (n) {
    var v = Array.from(f.elements).filter(function (x) { return x.name === n && (x.checked || (x.type !== "radio" && x.type !== "checkbox")) && x.value; }).map(function (x) { return x.value; }).sort();
    return v.length ? v.join("+") : "0";
  }).join("-");
  var act = f.getAttribute("action"); if (act.slice(-1) === "/") act = act.slice(0, -1);
  location.href = act + "/" + (slug || "bos") + "/";
}, true);
</script>`;

/** Tarama indirmeleri (PDF rapor, maskeli kopya) → önizlemedeki statik dosya. */
const downloadFile = (p) => {
  const m = /^\/?api\/tarama\/([^/?]+)(\/rapor)?$/.exec(p);
  return m && `dosyalar/${m[1]}/${m[2] ? "tarama-raporu.pdf" : "maskeli-config.txt"}`;
};

function transform(html, extraBanner) {
  return (
    html
      // Next.js çalışma zamanı ve hidrasyon verisi: statik önizlemede gerekmez.
      .replace(/<script\b[\s\S]*?<\/script>/g, "")
      .replace(/<link[^>]+rel="(?:preload|modulepreload)"[^>]+as="script"[^>]*\/?>/g, "")
      .replace(/<link[^>]+as="script"[^>]+rel="preload"[^>]*\/?>/g, "")
      // Site içi bağlantılar ve varlıklar Pages alt yoluna.
      .replace(/(href|src|action)="\/(?!\/)([^"]*)"/g, (_m, attr, rest) => {
        const [p, q] = rest.split("?");
        if (attr === "action")
          return /^kontrol\/[^/]+\/[^/]+\/sonuc$/.test(p)
            ? `${attr}="${BASE}/${p}/"`
            : `${attr}="#"`;
        const file = downloadFile(p);
        if (file) return `${attr}="${BASE}/${file}"`;
        if (p.startsWith("_next/")) return `${attr}="${BASE}/${rest}"`;
        const clean = p.replace(/\/$/, "");
        // Sorgu dizgili sayfalar (ör. kural deneme ?op=) önizlemede tek bir örnekle temsil edilir.
        if (q && clean === "admin/kural-deneme")
          return `${attr}="${BASE}/admin/kural-deneme/ornek-sonuc/"`;
        return `${attr}="${BASE}/${clean}${clean ? "/" : ""}"`;
      })
      .replace(/<body([^>]*)>/, (m) => m + BANNER(extraBanner))
  );
}

async function get(app, cookie, p) {
  const r = await fetch(app + p, { headers: { cookie }, redirect: "manual" });
  if (r.status !== 200) return null;
  return r.text();
}

function save(p, html) {
  const f = fileFor(p);
  mkdirSync(path.dirname(f), { recursive: true });
  writeFileSync(f, html);
}

async function main() {
  mkdirSync(a.out, { recursive: true });
  const cookie = await signIn(a.app);

  // /admin ve / altında gezinme (aynı köken, sorgusuz yollar).
  const seen = new Set();
  const queue = ["/", "/kontrol", "/taramalar", "/kontroller", "/admin", "/islemler"];
  const paramPages = [];
  const max = Number(a["max-pages"]);
  while (queue.length && seen.size < max) {
    const p = queue.shift();
    if (seen.has(p)) continue;
    seen.add(p);
    const html = await get(a.app, cookie, p);
    if (!html) continue;
    for (const m of html.matchAll(/href="(\/[^"#?]*)"/g)) {
      const link = m[1].replace(/\/$/, "") || "/";
      if (!SKIP.test(link) && !seen.has(link)) queue.push(link);
    }
    for (const m of html.matchAll(/href="(\/api\/tarama\/[^"]+)"/g)) {
      const url = m[1].replaceAll("&amp;", "&");
      const file = path.join(a.out, downloadFile(url.split("?")[0]));
      const r = await fetch(a.app + url, { headers: { cookie } });
      if (!r.ok) throw new Error(`İndirilemedi: ${url} (${r.status})`);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    }
    if (html.includes("data-check-form")) paramPages.push([p, html]);
    save(p, transform(html));
    if (seen.size % 100 === 0) console.log(`${seen.size} sayfa…`);
  }
  console.log(`${seen.size} sayfa kaydedildi`);

  // Sihirbaz sonuçları: her parametre formunun tüm seçenek kombinasyonları (önizleme betiğiyle aynı adlandırma).
  let results = 0;
  for (const [p, html] of paramPages) {
    const form = /<form[^>]*data-check-form[^>]*>([\s\S]*?)<\/form>/.exec(html)?.[1] ?? "";
    const fields = new Map();
    for (const m of form.matchAll(/<input([^>]*)>/g)) {
      const attr = (k) => new RegExp(`${k}="([^"]*)"`).exec(m[1])?.[1];
      const name = attr("name");
      const type = attr("type");
      if (!name?.startsWith("p_") || (type !== "radio" && type !== "checkbox")) continue;
      const f = fields.get(name) ?? { type, values: [] };
      f.values.push(attr("value") ?? "");
      fields.set(name, f);
    }
    const names = [...fields.keys()].sort();
    const choices = names.map((n) => {
      const f = fields.get(n);
      if (f.type === "radio") return f.values.map((v) => (v ? [v] : []));
      return f.values.reduce((acc, v) => acc.concat(acc.map((s) => [...s, v])), [[]]);
    });
    let combos = [[]];
    for (const c of choices) combos = combos.flatMap((prev) => c.map((x) => [...prev, x]));
    if (combos.length > Number(a["max-combos"])) {
      console.log(`${p}: ${combos.length} kombinasyon, ilk ${a["max-combos"]} üretildi`);
      combos = combos.slice(0, Number(a["max-combos"]));
    }
    for (const combo of combos) {
      const q = new URLSearchParams();
      combo.forEach((vals, i) => vals.forEach((v) => q.append(names[i], v)));
      const slug =
        combo.map((vals) => (vals.length ? [...vals].sort().join("+") : "0")).join("-") || "bos";
      const out = await get(a.app, cookie, `${p}/sonuc?${q}`);
      if (out) {
        save(`${p}/sonuc/${slug}`, transform(out));
        results++;
      }
    }
  }
  console.log(`${results} sihirbaz sonucu kaydedildi`);

  // Örnek kural deneme sonucu (taslaklar dahil, BİG'e tabi kurum).
  const trial = await get(a.app, cookie, "/admin/kural-deneme");
  const opMatch = trial && /<option value="([^"]+)">FW_POLICY_ADD/.exec(trial);
  if (opMatch) {
    const q = new URLSearchParams({
      op: opMatch[1],
      run: "1",
      p_source_zone: "wan",
      p_destination_zone: "internal",
      p_service_any: "true",
      p_logging: "disabled",
      reg: "BIG",
    });
    const html = await get(a.app, cookie, `/admin/kural-deneme?${q}`);
    if (html) save("/admin/kural-deneme/ornek-sonuc", transform(html));
  }

  // Katalog: test verisiyle dolu hali (ayrı bir test veritabanından).
  if (a["test-catalog"]) {
    const html = await get(a["test-catalog"], "", "/islemler");
    if (html) {
      save(
        "/islemler-test-verisi",
        transform(
          html,
          `<div style="margin-top:4px;background:#fde68a;color:#111;padding:4px 8px;border-radius:4px"><strong>TEST VERİSİ:</strong> bu katalog yalnızca görünümü göstermek için otomatik testlerin oluşturduğu içerikle doldu; gerçek içerik değildir.</div>`,
        ),
      );
    }
  }

  // Next statik varlıkları (CSS, yazı tipleri); CSS içindeki mutlak yollar alt yola çevrilir.
  const dest = path.join(a.out, "_next/static");
  cpSync(a["next-static"], dest, { recursive: true });
  const walk = (d) =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)],
    );
  for (const f of walk(dest).filter((f) => f.endsWith(".css"))) {
    writeFileSync(f, readFileSync(f, "utf8").replaceAll("url(/_next/", `url(${BASE}/_next/`));
  }
  writeFileSync(path.join(a.out, ".nojekyll"), "");
  if (!existsSync(fileFor("/"))) throw new Error("Ana sayfa kaydedilemedi");
}

await main();
