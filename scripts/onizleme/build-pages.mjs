#!/usr/bin/env node
/**
 * GitHub Pages için statik, tıklanabilir önizleme üretir (uygulama kodundan ayrı, CI dışında).
 *
 * Çalışan bir uygulamaya (`pnpm build && pnpm start`) yönetici olarak girer, /admin altından
 * erişilebilen sayfaları ve son kullanıcı kataloğunu dolaşıp sunucunun ürettiği HTML'i kaydeder.
 * JavaScript çıkarılır; giriş ve kaydetme kapalıdır (formlar gönderilmez). Her sayfaya önizleme
 * uyarısı eklenir. Parola veya gizli anahtar çıktıya yazılmaz.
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

const BANNER = (extra) => `
<div style="position:sticky;top:0;z-index:1000;background:#1e3a8a;color:#fff;font:14px/1.45 system-ui,sans-serif;padding:8px 16px">
  <strong>Statik önizleme</strong> — giriş ve kaydetme kapalı, düğmeler bir şey yapmaz.
  İçerik PR #3 dalındaki deneme durumudur: resmî mevzuat metinleri taslak, BİG Rehberi akışı göstermek için yayımlanmış.
  <a style="color:#fff;text-decoration:underline" href="${BASE}/admin/">Yönetim paneli</a> ·
  <a style="color:#fff;text-decoration:underline" href="${BASE}/admin/kural-deneme/ornek-sonuc/">Örnek kural deneme sonucu</a> ·
  <a style="color:#fff;text-decoration:underline" href="${BASE}/islemler/">Katalog</a> ·
  <a style="color:#fff;text-decoration:underline" href="${BASE}/islemler-test-verisi/">Katalog (test verisiyle)</a>
  ${extra ?? ""}
</div>
<script>
document.addEventListener("submit", function (e) { e.preventDefault(); alert("Önizlemede kaydetme ve giriş kapalı."); }, true);
</script>`;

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
        if (attr === "action") return `${attr}="#"`;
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
  const queue = ["/", "/admin", "/islemler"];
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
    save(p, transform(html));
    if (seen.size % 100 === 0) console.log(`${seen.size} sayfa…`);
  }
  console.log(`${seen.size} sayfa kaydedildi`);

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
      drafts: "on",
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
