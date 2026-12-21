#!/usr/bin/env python3
"""Resmî mevzuat PDF'lerinden içe aktarma paketleri üretir.

Kullanım:
    python3 scripts/mevzuat/extract.py <pdf-klasörü> [çıktı-klasörü]

Gereksinimler: poppler-utils (`pdftotext`), Python 3.10+, `pdfplumber` (yalnızca BİG Rehberi).

İlke: metin kaynaktaki haliyle alınır. Yalnızca sayfa sonu, satır kırılması ve tekrar eden
sayfa üst/alt bilgileri temizlenir; hiçbir ifade eklenmez, özetlenmez veya düzeltilmez.
Her kayıt `draft` olarak içe aktarılır ve alan uzmanınca incelenir.
Çıktı: `content/mevzuat/<kod>.json` (içe aktarma paketi) + `content/mevzuat/RAPOR.md`.
"""

from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent


@dataclass
class Article:
    number: str
    title: str
    body: str
    level: int | None = None
    repealed: bool = False


@dataclass
class Result:
    articles: list[Article]
    warnings: list[str] = field(default_factory=list)


# ─── Yardımcılar ───



def fallback_title(number: str) -> str:
    """Kaynakta başlığı olmayan maddeler için kaynaktaki adlandırma: "Ek Madde 1", "Geçici Madde 2"."""
    for prefix in ("Ek", "Geçici"):
        if number.startswith(prefix + " "):
            return f"{prefix} Madde {number[len(prefix) + 1:]}"
    return f"Madde {number}"

def pdftotext(pdf: Path, layout: bool = False) -> str:
    args = ["pdftotext", "-enc", "UTF-8"]
    if layout:
        args.append("-layout")
    out = subprocess.run([*args, str(pdf), "-"], capture_output=True, check=True)
    return out.stdout.decode("utf-8")


def body_text(pdf: Path) -> tuple[str, bool]:
    """Madde metnini çıkarır. Belgede gövdeden küçük yazı (dipnot, dipnot işareti) varsa onları
    pdfplumber ile ayıklar; yoksa `pdftotext` kullanır. İkinci değer: dipnotlar ayıklandı mı."""
    import pdfplumber  # yalnızca gerektiğinde

    with pdfplumber.open(str(pdf)) as doc:
        sizes = Counter(round(ch["size"], 1) for page in doc.pages for ch in page.chars)
        if not sizes:
            return pdftotext(pdf), False
        body = sizes.most_common(1)[0][0]
        small = sum(c for sz, c in sizes.items() if sz < body - 0.6)
        if small < sum(sizes.values()) * 0.005:
            return pdftotext(pdf), False
        pages = []
        for page in doc.pages:
            kept = page.filter(lambda o: o.get("object_type") != "char" or o["size"] >= body - 0.6)
            pages.append(kept.extract_text(x_tolerance=1.5) or "")
        return "\f".join(pages), True


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def clean_pages(text: str) -> list[str]:
    """Sayfalara böler; sayfa numarası satırlarını ve çoğu sayfada tekrar eden üst/alt bilgileri atar."""
    pages = text.split("\f")
    lines_per_page = [[ln.rstrip() for ln in p.splitlines()] for p in pages]
    n = len([p for p in lines_per_page if any(ln.strip() for ln in p)])
    edge = Counter()
    for p in lines_per_page:
        ne = [ln.strip() for ln in p if ln.strip()]
        for ln in set(ne[:3] + ne[-3:]):
            edge[re.sub(r"\d+", "#", ln)] += 1
    # Tek/çift sayfalarda farklı üst bilgi kullanan belgeler için eşik %25.
    repeated = {ln for ln, c in edge.items() if n >= 4 and c >= max(4, n * 0.25)}
    out = []
    for p in lines_per_page:
        kept = []
        for ln in p:
            s = ln.strip()
            if re.sub(r"\d+", "#", s) in repeated or re.fullmatch(r"\d{1,3}", s) or re.fullmatch(r"\d+\s*/\s*\d+", s):
                continue
            kept.append(ln)
        out.append("\n".join(kept))
    return out


def join_lines(lines: list[str]) -> str:
    """Satır kırılmalarını birleştirir; fıkra/bent başlarında yeni satır korunur."""
    paras: list[str] = []
    for raw in lines:
        s = raw.strip()
        if not s:
            continue
        new_para = (
            not paras
            or re.match(r"^\(\d+\)", s)
            or re.match(r"^[a-zçğıöşü]{1,2}\)\s", s)
            or re.match(r"^(\d+(\.\d+)*[.)-])\s", s)
            or re.match(r"^[•▪●\-–]\s", s)
            or paras[-1].endswith((":", ";"))
        )
        if new_para:
            paras.append(s)
        else:
            prev = paras[-1]
            # Satır sonunda tireyle bölünen kelimeler (ör. "yönetim-\nsel") birleştirilir.
            if re.search(r"[a-zçğıöşü]-$", prev) and re.match(r"^[a-zçğıöşü]", s):
                paras[-1] = prev[:-1] + s
            else:
                paras[-1] = prev + " " + s
    return "\n".join(paras)


# ─── "MADDE n –" yapılı belgeler ───

ARTICLE_RE = re.compile(
    r"^(?P<prefix>(?:EK|GEÇİCİ|Ek|Geçici)\s+)?MADDE\s+(?P<num>\d+(?:/[A-ZÇĞİÖŞÜ])?)\s*[-–—−]\s*(?P<rest>.*)$"
)
SECTION_RE = re.compile(
    r"^(BİRİNCİ|İKİNCİ|ÜÇÜNCÜ|DÖRDÜNCÜ|BEŞİNCİ|ALTINCI|YEDİNCİ|SEKİZİNCİ|DOKUZUNCU|ONUNCU|"
    r"ON\s?BİRİNCİ|ON\s?İKİNCİ|ON\s?ÜÇÜNCÜ|ON\s?DÖRDÜNCÜ|ON\s?BEŞİNCİ)\s+(BÖLÜM|KISIM)\b"
)
# mevzuat.gov.tr yönetmelik PDF'lerinin sonundaki değişiklik tablosu
TAIL_RE = re.compile(
    r"^(Yönetmeliğin Yayımlandığı|Tebliğin Yayımlandığı|Yönetmeliğin\s*$|Tebliğin\s*$"
    r"|(\(\w+\)\s*)?SAYILI\s+(LİSTE|CETVEL)|\d+\s+SAYILI\s+KANUNA)"
)


def is_heading(line: str) -> bool:
    s = line.strip()
    return (
        0 < len(s) <= 120
        and not s.endswith((".", ",", ";", ":"))
        and (s[0].isupper() or s[0] == "(")
        and not re.match(r"^\(\d+\)", s)
    )


SPACED_RE = re.compile(
    r"^(?P<prefix>(?:E\s*K|G\s*E\s*Ç\s*İ\s*C\s*İ)\s+)?M\s*A\s*D\s*D\s*E\s*(?P<num>(?:\d\s*)+)(?=[-–—−])"
)


def normalize_article_line(s: str) -> str:
    """Harfleri aralıklı dizilmiş madde başlarını ("M A D D E1 0 -") düzeltir."""
    m = SPACED_RE.match(s)
    if not m or s.startswith("MADDE "):
        return s
    prefix = re.sub(r"\s+", "", m.group("prefix") or "")
    num = re.sub(r"\s+", "", m.group("num"))
    return f"{prefix + ' ' if prefix else ''}MADDE {num}{s[m.end():]}"


def pop_heading(prev: list[str]) -> str:
    """Önceki maddenin sonundaki madde başlığını (1–3 satır) ve bölüm/kısım başlıklarını çıkarır.
    İlk satır (MADDE satırının devamı) asla başlık sayılmaz."""
    while len(prev) > 1 and not prev[-1].strip():
        prev.pop()
    k = 0
    section_above = False
    while k < 6 and len(prev) - k > 1 and is_heading_part(prev[-1 - k]):
        if SECTION_RE.match(prev[-1 - k].strip()):
            section_above = True
            break
        k += 1
    if section_above:
        # Bölüm adı birden çok satır olabilir; madde başlığı, büyük harfle başlayan son satırdan başlar.
        k = next((j for j in range(1, k + 1) if prev[-j].strip()[:1].isupper()), 0)
        if k == 0 or len(prev) - k <= 1:
            k = 0
    else:
        k = min(k, 3)
        # Başlığın ilk satırı büyük harfle başlamalı; ondan önceki satır cümle sonu ya da maddenin
        # ilk satırı olmalı.
        while k > 0:
            first = prev[-k].strip()
            before = prev[-1 - k].strip()
            ok_before = len(prev) - k == 1 or before.endswith((".", ":", ";", ")"))
            if is_heading(first) and ok_before:
                break
            k -= 1
    title = " ".join(ln.strip() for ln in prev[len(prev) - k :]) if k else ""
    if k:
        del prev[len(prev) - k :]
    # Bölüm/kısım başlığı (+ adı) madde metnine ait değildir.
    # Bölüm/kısım başlığı ve (çok satırlı olabilen) adı madde metnine ait değildir.
    for _ in range(3):  # iç içe KISIM/BÖLÜM
        idx = next(
            (i for i in range(len(prev) - 1, max(0, len(prev) - 6), -1) if SECTION_RE.match(prev[i].strip())),
            None,
        )
        if idx is None or idx == 0 or not all(is_heading_part(x) for x in prev[idx:]):
            break
        del prev[idx:]
    return title


FOOTNOTE_RE = re.compile(r"^\d{1,2}/\d{1,2}/\d{4} tarihli ve \d+ sayılı .*(maddesiyle|ile)\b")


def is_heading_part(line: str) -> bool:
    s = line.strip()
    return 0 < len(s) <= 120 and not s.endswith((".", ",", ";", ":")) and not re.match(r"^\(\d+\)", s)


def parse_articles(text: str) -> Result:
    lines = "\n".join(clean_pages(text)).splitlines()
    arts: list[tuple[str, str, list[str]]] = []  # (number, title, lines)
    warnings: list[str] = []
    first_heading = ""
    for raw in lines:
        s = normalize_article_line(raw.strip())
        if arts and TAIL_RE.match(s):
            break
        m = ARTICLE_RE.match(s)
        if m:
            prefix = {"EK": "Ek", "GEÇİCİ": "Geçici"}.get(
                (m.group("prefix") or "").strip().upper(), (m.group("prefix") or "").strip()
            )
            number = f"{prefix} {m.group('num')}".strip()
            title = ""
            if arts:
                prev = arts[-1][2]
                title = pop_heading(prev)
            else:
                title = first_heading
            arts.append((number, title, [m.group("rest")]))
            continue
        if not arts:
            if s:
                first_heading = s if is_heading(s) else ""
            continue
        if s:  # boş satırlar anlam taşımaz (paragraflar join_lines ile kurulur)
            arts[-1][2].append(raw)
    out: list[Article] = []
    seen: set[str] = set()
    for number, title, body_lines in arts:
        body = join_lines(body_lines)
        if number in seen:
            warnings.append(f"Tekrarlanan madde numarası: {number}")
            continue
        seen.add(number)
        if title == "Yürütme":
            # Kanun sonundaki ek cetveller/listeler madde metnine ait değildir.
            m_end = re.search(r"yürütür\.", body)
            if m_end and len(body) > m_end.end() + 5:
                body = body[: m_end.end()]
                warnings.append(
                    "Son maddeden sonraki ek bilgiler (RG değişiklik tablosu, ek bağlantıları, "
                    "cetveller) alınmadı."
                )
        repealed = "(Mülga" in body[:120] and len(body) < 300
        for para in body.split("\n"):
            if FOOTNOTE_RE.match(para):
                warnings.append(f"Madde {number}: dipnot olabilecek paragraf: \"{para[:90]}…\"")
        if not body:
            warnings.append(f"Madde {number}: boş metin")
        label = fallback_title(number)
        out.append(
            Article(
                number=number,
                title=title or label,
                body=body or "(metin çıkarılamadı)",
                repealed=repealed,
            )
        )
        if not title:
            warnings.append(f"Madde {number}: başlık bulunamadı (\"{label}\" kullanıldı)")
    warnings += sequence_gaps([a.number for a in out])
    return Result(out, warnings)


def sequence_gaps(numbers: list[str]) -> list[str]:
    warnings = []
    groups: dict[str, list[int]] = {}
    for n in numbers:
        m = re.fullmatch(r"(?:(Ek|Geçici) )?(\d+)(?:/[A-ZÇĞİÖŞÜ])?", n)
        if m:
            groups.setdefault(m.group(1) or "", []).append(int(m.group(2)))
    for g, ns in groups.items():
        uniq = sorted(set(ns))
        missing = sorted(set(range(1, uniq[-1] + 1)) - set(uniq))
        label = f"{g} madde" if g else "Madde"
        if missing:
            warnings.append(f"{label} numaralarında boşluk: {', '.join(map(str, missing))}")
        if ns != sorted(ns):
            warnings.append(f"{label} numaraları kaynakta sırasız")
    return warnings


# ─── BİG Rehberi: tedbir tabloları ───

MEASURE_ID = re.compile(r"^\d+(\.\d+){3,4}$")


def _column_edges(page, bbox) -> list[float]:
    x0, top, x1, bottom = bbox
    # Sütun çizgileri: ince dikey çizgi/dikdörtgenler (hücre dolguları değil).
    xs = sorted(
        e["x0"]
        for e in [*page.lines, *page.rects]
        if abs(e["x1"] - e["x0"]) < 2
        and x0 + 5 < e["x0"] < x1 - 5
        and e["top"] < bottom
        and e["bottom"] > top
    )
    edges: list[float] = []
    for x in xs:
        if not edges or x - edges[-1] > 3:
            edges.append(x)
    return [x0, *edges, x1]


def parse_big(pdf: Path) -> Result:
    """Tedbir tablolarını ("Tedbir No. | Tedbir Seviyesi | Tedbir Adı | Tedbir Tanımı") satır satır okur.
    Denetim tabloları (Denetim Yöntem Önerileri) alınmaz. Sayfa sonunda bölünen satırlar birleştirilir."""
    import pdfplumber

    measures: list[Article] = []
    warnings: list[str] = []
    with pdfplumber.open(str(pdf)) as doc:
        for page in doc.pages:
            for tb in page.find_tables():
                head = page.crop((tb.bbox[0], tb.bbox[1], tb.bbox[2], min(tb.bbox[3], tb.bbox[1] + 40)))
                head_text = head.extract_text() or ""
                if "Seviyesi" not in head_text or "Tanımı" not in head_text:
                    continue
                cols = _column_edges(page, tb.bbox)
                if len(cols) != 5:
                    warnings.append(f"Sayfa {page.page_number}: tablo sütunları okunamadı ({len(cols) - 1} sütun)")
                    continue
                tops = sorted({round(r.bbox[1], 1) for r in tb.rows} | {round(tb.bbox[3], 1)})
                for top, bottom in zip(tops, tops[1:]):
                    cells = []
                    for c0, c1 in zip(cols, cols[1:]):
                        t = page.crop((c0, top, c1, bottom)).extract_text(x_tolerance=1.5) or ""
                        cells.append(t)
                    no, lvl, name, definition = (c.strip() for c in cells)
                    if no and not re.search(r"\d", no):
                        continue  # başlık satırı ("Tedbir No.", bazen dikey yazılmış)
                    if not no:
                        if measures and definition:
                            # Önceki sayfadan devam eden satır
                            prev = measures[-1]
                            prev.body = join_lines([*prev.body.split("\n"), *definition.splitlines()])
                            if name:
                                prev.title = f"{prev.title} {' '.join(name.split())}"
                        continue
                    if not MEASURE_ID.match(no):
                        warnings.append(f"Sayfa {page.page_number}: tanınmayan tedbir no \"{no[:30]}\"")
                        continue
                    level = int(lvl) if lvl.isdigit() else None
                    if level is None:
                        warnings.append(f"Tedbir {no}: seviye okunamadı (\"{lvl[:20]}\")")
                    measures.append(
                        Article(
                            number=no,
                            title=" ".join(name.split()) or f"Tedbir {no}",
                            body=join_lines(definition.splitlines()) or "(metin çıkarılamadı)",
                            level=level,
                        )
                    )
    seen: dict[str, int] = {}
    out: list[Article] = []
    for m in measures:
        if m.number in seen:
            warnings.append(f"Tedbir {m.number} birden fazla kez geçiyor; ilki alındı")
            continue
        seen[m.number] = 1
        if m.body.startswith("Bk.") and len(m.body) < 60:
            warnings.append(f"Tedbir {m.number}: yalnızca atıf içeriyor ({m.body})")
        out.append(m)
    return Result(out, warnings)


# ─── Bölüm bazlı rehberler (KVKK Kişisel Veri Güvenliği Rehberi) ───

TOC_RE = re.compile(r"^(?P<num>(?:\d+\.)+|[IVX]+\.)\s*(?P<title>.*?)\s*\.{3,}\s*\d+$")


def parse_sectioned_guide(pdf: Path) -> Result:
    """İçindekiler tablosundaki numaralı bölümleri (1.1, 2.3, 5. …) ayrı kayıt olarak alır.
    Bölüm başlıkları içindekilerden, metinler gövdeden gelir. ÖZET/ABSTRACT alınmaz."""
    pages = clean_pages(pdftotext(pdf))
    lines = "\n".join(pages).splitlines()
    warnings: list[str] = []
    # 1) İçindekiler: çok satırlı girdiler birleştirilir.
    toc: list[tuple[str, str]] = []
    buf = ""
    toc_end = 0
    in_toc = False
    for i, raw in enumerate(lines):
        s = raw.strip()
        if s == "İÇİNDEKİLER":
            in_toc = True
            continue
        if not in_toc or not s:
            continue
        buf = f"{buf} {s}".strip() if buf else s
        m = TOC_RE.match(buf)
        if m:
            toc.append((m.group("num").rstrip("."), " ".join(m.group("title").split())))
            buf = ""
            toc_end = i
        elif len(buf) > 300 or (not re.match(r"^((\d+\.)+|[IVX]+\.|ÖZET|ABSTRACT)", buf)):
            if toc:
                break
            buf = ""
    sections = [(n, t) for n, t in toc if re.fullmatch(r"\d+(\.\d+)*", n)]
    # Alt bölümü olan üst bölümler ayrı kayıt olmaz (metinleri alt bölümlerdedir).
    parents = {n.rsplit(".", 1)[0] for n, _ in sections if "." in n}
    # 2) Gövdede her bölümün başlangıcı
    starts: list[tuple[int, str, str]] = []
    pos = toc_end + 1
    for num, title in sections:
        pat = re.compile(rf"^{re.escape(num)}\.?(?![\d.])\s*\S")
        for j in range(pos, len(lines)):
            if pat.match(lines[j].strip()):
                starts.append((j, num, title))
                pos = j + 1
                break
        else:
            if "KAYNAK" in title.upper():
                warnings.append(f"Bölüm {num} ({title}) kaynakça olduğu için alınmadı")
            else:
                warnings.append(f"Bölüm {num} gövdede bulunamadı")
    out: list[Article] = []
    for k, (j, num, title) in enumerate(starts):
        end = starts[k + 1][0] if k + 1 < len(starts) else len(lines)
        # Gövdede romen rakamlı üst başlık (ör. "IV. REHBER HAZIRLANIRKEN …") bölümü bitirir.
        for x in range(j + 1, end):
            if re.match(r"^[IVX]+\.\s+[A-ZÇĞİÖŞÜ]{3,}", lines[x].strip()):
                end = x
                break
        block = [ln for ln in lines[j:end]]
        # Başlık satır(lar)ını at: başlık kelimeleri tükenene kadar
        head = re.sub(r"[\s.]", "", f"{num}{title}").casefold()
        got = ""
        while block:
            nxt = got + re.sub(r"[\s.]", "", block[0]).casefold()
            if not head.startswith(nxt[: len(head)]) or len(got) >= len(head):
                break
            got = nxt
            block.pop(0)
        if num in parents:
            if any(ln.strip() for ln in block):
                warnings.append(f"Bölüm {num}: alt bölümlerden önceki giriş metni ayrı kayıt olarak alındı")
            else:
                continue
        body = join_lines(block)
        if not body:
            warnings.append(f"Bölüm {num}: boş metin")
            continue
        if num.startswith("4."):
            warnings.append(f"Bölüm {num}: tablo içeriği düz metne çevrildi; düzeni kontrol edilmeli")
        out.append(Article(number=num, title=title, body=body))
    return Result(out, warnings)


# ─── Genelgeler (taranmış görüntü → OCR) ───


def ocr_text(pdf: Path) -> str:
    """Taranmış PDF'i 300 dpi'da `tesseract -l tur` ile okur (tesseract-ocr, tesseract-ocr-tur gerekir)."""
    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["pdftoppm", "-r", "300", "-gray", str(pdf), f"{tmp}/p"], check=True)
        pages = []
        for img in sorted(Path(tmp).glob("p-*.pgm")):
            out = subprocess.run(
                ["tesseract", str(img), "-", "-l", "tur", "--psm", "4"], capture_output=True, check=True
            )
            pages.append(out.stdout.decode("utf-8"))
    return "\f".join(pages)


CORRECTIONS_FILE = HERE / "ocr-corrections.json"


def parse_circular(pdf: Path, code: str) -> Result:
    """Genelgeyi giriş, numaralı bentler ve kapanış olarak böler. Metin OCR ile okunur; görüntüyle
    karşılaştırılarak doğrulanmış düzeltmeler `ocr-corrections.json`'dan uygulanır."""
    text = ocr_text(pdf)
    warnings = ["Metin taranmış görüntüden OCR ile okundu; kaynak görüntüyle karşılaştırılmalı."]
    corrections = json.loads(CORRECTIONS_FILE.read_text("utf-8")).get(code, [])
    for c in corrections:
        if c["from"] not in text:
            warnings.append(f"OCR düzeltmesi uygulanamadı: {c['from']!r}")
            continue
        text = text.replace(c["from"], c["to"])
        warnings.append(f"OCR düzeltmesi (görüntüyle doğrulandı): {c['from']!r} → {c['to']!r}")
    lines = [ln.strip() for ln in text.splitlines()]
    # Başlık bloğu: "GENELGE / yyyy/nn" satırından sonra gövde başlar; imza bloğu tarihle başlar.
    start = next(i for i, ln in enumerate(lines) if re.fullmatch(r"\d{4}/\d{1,2}", ln)) + 1
    end = max(i for i, ln in enumerate(lines) if re.fullmatch(r"\d{1,2} \w+ \d{4}", ln))
    body = lines[start:end]
    parts: list[tuple[str, list[str]]] = [("Giriş", [])]
    prev_blank = False
    for ln in body:
        m = re.match(r"^(\d{1,2})\.\s+(.*)$", ln)
        expected = str(len([p for p in parts if p[0].isdigit()]) + 1)
        last = next((x for x in reversed(parts[-1][1]) if x), "")
        if m and m.group(1) == expected:
            parts.append((m.group(1), [m.group(2)]))
        elif (
            parts[-1][0].isdigit()
            and prev_blank
            and ln[:1].isupper()
            and last.endswith(".")
        ):
            # Numaralı bentlerden sonra büyük harfle başlayan yeni paragraf: kapanış hükümleri
            parts.append(("Kapanış", [ln]))
        else:
            parts[-1][1].append(ln)
        prev_blank = not ln
    if len(parts) == 1:
        parts = [("Metin", parts[0][1])]
    out = []
    for num, ls in parts:
        b = join_paragraphs(ls)
        if not b:
            continue
        title = {"Giriş": "Giriş", "Kapanış": "Kapanış hükümleri", "Metin": "Genelge metni"}.get(
            num, f"Bent {num}"
        )
        out.append(Article(number=num, title=title, body=b))
    return Result(out, warnings)


def join_paragraphs(lines: list[str]) -> str:
    """Boş satırla ayrılmış paragrafları korur, paragraf içi satır kırılmalarını birleştirir."""
    paras, cur = [], []
    for ln in lines:
        if not ln:
            if cur:
                paras.append(" ".join(cur))
                cur = []
            continue
        cur.append(ln)
    if cur:
        paras.append(" ".join(cur))
    return "\n".join(paras)


# ─── Ana akış ───

def parse_article_pdf(pdf: Path) -> Result:
    text, stripped = body_text(pdf)
    res = parse_articles(text)
    if re.search(r"(Ek|Ekler)(i|leri) için tıklayınız|eklerini görmek için tıklayınız", text):
        res.warnings.insert(0, "Belgenin ekleri PDF'te yok (kaynakta ayrı bağlantı); ekler alınmadı.")
    if stripped:
        res.warnings.insert(
            0,
            "Dipnotlar (değişiklik geçmişi açıklamaları) ve dipnot işaretleri metne alınmadı; "
            "madde metinleri konsolide haliyle alındı.",
        )
    return res


PARSERS = {
    "articles": parse_article_pdf,
    "big": parse_big,
    "kvkk_guide": parse_sectioned_guide,
}


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    src_dir = Path(sys.argv[1])
    out_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "content" / "mevzuat"
    only = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None
    out_dir.mkdir(parents=True, exist_ok=True)
    sources = json.loads((HERE / "sources.json").read_text("utf-8"))
    report = []
    for src in sources:
        if only and src["code"] not in only:
            continue
        reg = {
            k: src.get(k)
            for k in ("code", "name", "kind", "issuer", "version", "gazetteDate", "sourceUrl", "license", "notes")
            if src.get(k) is not None
        }
        if src.get("license") == "CC BY 4.0":
            reg["attribution"] = f"{src['name']}, {src['issuer']}, CC BY 4.0. Kaynak: {src['sourceUrl']}"
        articles: list[Article] = []
        warnings: list[str] = []
        if src["parser"] != "link_only":
            pdf = src_dir / src["file"]
            reg["sourceSha256"] = sha256(pdf)
            parser = PARSERS.get(src["parser"])
            if src["parser"] == "circular":
                parser = lambda pdf, code=src["code"]: parse_circular(pdf, code)  # noqa: E731
            if parser is None:
                print(f"atlandı (ayrıştırıcı yok): {src['code']}")
                continue
            res = parser(pdf)
            articles, warnings = res.articles, res.warnings
            if src.get("textPolicy") == "titles_only":
                # Telif koruması: yalnızca yapı (bölüm no + başlık) aktarılır.
                for a in articles:
                    a.body = "PLACEHOLDER: Metin telif koruması nedeniyle aktarılmadı; kaynak bağlantısına bakın."
                warnings.insert(0, "Yalnızca bölüm başlıkları aktarıldı (telif koruması); metinler PLACEHOLDER.")
        bundle = {
            "regulations": [reg],
            "articles": [
                {
                    "regulationCode": src["code"],
                    "number": a.number,
                    "sortOrder": i + 1,
                    "level": a.level,
                    "repealed": a.repealed,
                    "title": a.title,
                    "body": a.body,
                }
                for i, a in enumerate(articles)
            ],
        }
        (out_dir / f"{src['code']}.json").write_text(
            json.dumps(bundle, ensure_ascii=False, indent=2) + "\n", "utf-8"
        )
        report.append((src, len(articles), sum(a.repealed for a in articles), warnings))
        print(f"{src['code']}: {len(articles)} kayıt, {len(warnings)} uyarı")
    if only is None:  # rapor yalnızca tam çalıştırmada yazılır
        write_report(out_dir, report)
    return 0


def write_report(out_dir: Path, report) -> None:
    lines = [
        "# Mevzuat aktarım raporu",
        "",
        "`scripts/mevzuat/extract.py` tarafından üretilir; elle düzenlemeyin.",
        "Tüm kayıtlar taslak (`draft`) olarak içe aktarılır ve alan uzmanınca incelenmelidir.",
        "",
        "| Kod | Tür | Kayıt | Mülga | Uyarı |",
        "|---|---|---:|---:|---:|",
    ]
    for src, n, rep, warns in report:
        lines.append(f"| {src['code']} | {src['kind']} | {n} | {rep} | {len(warns)} |")
    lines += ["", "## Uyarılar", ""]
    for src, _n, _r, warns in report:
        if src.get("notes"):
            warns = [f"Not: {src['notes']}", *warns]
        if src["issuer"].startswith("PLACEHOLDER"):
            warns = ["Yayımlayan kurum doğrulanmalı (PLACEHOLDER).", *warns]
        if not warns:
            continue
        lines.append(f"### {src['code']}")
        lines += [f"- {w}" for w in warns]
        lines.append("")
    (out_dir / "RAPOR.md").write_text("\n".join(lines).rstrip() + "\n", "utf-8")


if __name__ == "__main__":
    sys.exit(main())
