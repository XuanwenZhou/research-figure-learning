#!/usr/bin/env python3
"""
Sync Obsidian scientific figure library (汇总.md + 图片 + 网络资源) into docs/ for the online gallery.
Usage:
    python scripts/sync_gallery.py
"""

import colorsys
import json
import re
from collections import Counter
from pathlib import Path
from PIL import Image

OBSIDIAN_BASE = Path(r"C:\Users\Administrator\Documents\Obsidian Vault\科研绘图学习\科研绘图素材积累")
SUMMARY_MD = OBSIDIAN_BASE / "绘图案例" / "所有图汇总" / "汇总.md"
IMG_SRC_DIR = OBSIDIAN_BASE / "绘图案例" / "所有图汇总" / "图片"
RESOURCES_MD = OBSIDIAN_BASE / "网络资源" / "一些搜集到的网站.md"

REPO_ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = REPO_ROOT / "docs"
THUMBS_DIR = DOCS_DIR / "assets" / "thumbs"
FULL_DIR = DOCS_DIR / "assets" / "full"
DATA_DIR = DOCS_DIR / "data"

THUMB_MAX_W = 880
THUMB_MAX_H = 1100
THUMB_QUALITY = 86
FULL_QUALITY = 92


def flatten_rgb(im: Image.Image) -> Image.Image:
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        bg = Image.new("RGB", im.size, (255, 255, 255))
        rgba = im.convert("RGBA")
        bg.paste(rgba, mask=rgba.split()[3])
        return bg
    return im.convert("RGB")


def hex_to_hue_family(hex_color: str) -> str:
    h_str = hex_color.lstrip("#")
    if len(h_str) != 6:
        return "neutral"
    r = int(h_str[0:2], 16) / 255.0
    g = int(h_str[2:4], 16) / 255.0
    b = int(h_str[4:6], 16) / 255.0
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    if s < 0.14 or v < 0.15:
        return "neutral"
    deg = h * 360.0
    if deg < 18 or deg >= 335:
        return "red"
    if deg < 46:
        return "orange"
    if deg < 72:
        return "yellow"
    if deg < 162:
        return "green"
    if deg < 205:
        return "cyan"
    if deg < 258:
        return "blue"
    return "purple"


def extract_auto_colors(im: Image.Image, max_colors: int = 4) -> list[str]:
    small = flatten_rgb(im)
    small.thumbnail((160, 160))
    pal = small.quantize(colors=24, method=Image.Quantize.MEDIANCUT)
    palette = pal.getpalette()
    counts = pal.getcolors()
    if not counts or not palette:
        return []
    counts.sort(reverse=True)
    picked = []
    for _, idx in counts:
        r, g, b = palette[idx * 3 : idx * 3 + 3]
        _, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
        if s < 0.22 or v < 0.18 or (v > 0.94 and s < 0.28):
            continue
        if any(abs(r - pr) + abs(g - pg) + abs(b - pb) < 70 for pr, pg, pb in picked):
            continue
        picked.append((r, g, b))
        if len(picked) >= max_colors:
            break
    return [f"#{r:02X}{g:02X}{b:02X}" for r, g, b in picked]


def parse_source(src_raw: str) -> dict:
    segs = [s.strip() for s in src_raw.split("｜")]
    first = segs[0] if segs else src_raw
    authors = date_str = paper_title = fig_cn = ""
    year = month = 0

    m_ad = re.match(r"^(.+?)（(\d{4})(?:\.(\d{1,2}))?）", first)
    if m_ad:
        authors = m_ad.group(1).strip()
        year = int(m_ad.group(2))
        month = int(m_ad.group(3)) if m_ad.group(3) else 0
        date_str = f"{year}.{month}" if month else str(year)

    m_span = re.search(r"<span[^>]*>(.*?)</span>", first, re.S)
    if m_span:
        paper_title = re.sub(r"<[^>]+>", "", m_span.group(1)).strip()

    m_fig = re.search(r"，\s*(图\s*[^｜]+)$", first)
    if m_fig:
        fig_cn = m_fig.group(1).strip()

    venue_raw = venue = venue_honor = institution = paper_url = paper_url_label = ""
    for seg in segs[1:]:
        m_link = re.search(r"\[([^\]]+)\]\((https?://[^)]+)\)", seg)
        if m_link:
            paper_url_label = m_link.group(1).strip()
            paper_url = m_link.group(2).strip()
        elif not venue_raw:
            venue_raw = seg
            m_hon = re.search(r"（([^）]+)）", seg)
            if m_hon:
                venue_honor = m_hon.group(1).strip()
            venue = re.sub(r"（[^）]+）", "", seg).strip()
        elif not institution:
            institution = seg

    if venue.startswith("CGF"):
        venue = "CGF (HPG)"

    return {
        "authors": authors,
        "date": date_str,
        "year": year,
        "month": month,
        "paperTitle": paper_title,
        "figCn": fig_cn,
        "venue": venue,
        "venueHonor": venue_honor,
        "institution": institution,
        "paperUrl": paper_url,
        "paperUrlLabel": paper_url_label,
    }


def parse_resources() -> list[dict]:
    if not RESOURCES_MD.exists():
        return []
    items = []
    for line in RESOURCES_MD.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^\d+\.\s+(.+)$", line.strip())
        if not m:
            continue
        text = m.group(1).strip()
        m_url = re.search(r"(https?://\S+)", text)
        url = m_url.group(1) if m_url else ""
        label = text.replace(url, "").strip(" -：:") if url else text
        items.append({"label": label or url, "url": url})
    return items


def main():
    THUMBS_DIR.mkdir(parents=True, exist_ok=True)
    FULL_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    txt = SUMMARY_MD.read_text(encoding="utf-8")
    parts = re.split(r"^---\s*$", txt, maxsplit=1, flags=re.M)
    body = parts[1] if len(parts) > 1 else txt

    blocks = [b.strip() for b in re.split(r"(?=^## \d+\s+)", body.strip(), flags=re.M) if b.strip().startswith("## ")]

    figures = []
    cat_counter = Counter()
    venue_counter = Counter()
    year_counter = Counter()
    keep_stems = set()

    for b in blocks:
        lines = b.splitlines()
        m_head = re.match(r"^## (\d+)\s+(.+)$", lines[0])
        if not m_head:
            continue
        num_str, full_title = m_head.groups()
        num = int(num_str)

        m_tf = re.match(r"^(.+?)\s*\((Fig\.[^)]+)\)\s*$", full_title)
        short_name = m_tf.group(1).strip() if m_tf else full_title.strip()
        fig_label = m_tf.group(2).strip() if m_tf else ""

        cat_m = re.search(r"\*\*分类\*\*：(.+)", b)
        categories = []
        if cat_m:
            for c in re.split(r"\s*[&＆、/]\s*", cat_m.group(1).strip()):
                c_clean = c.strip()
                if c_clean:
                    categories.append(c_clean)
                    cat_counter[c_clean] += 1

        src_m = re.search(r"\*\*来源\*\*：(.+)", b)
        src_info = parse_source(src_m.group(1).strip()) if src_m else {}
        if src_info.get("venue"):
            venue_counter[src_info["venue"]] += 1
        if src_info.get("year"):
            year_counter[src_info["year"]] += 1

        curated_colors = [c.upper() for c in re.findall(r"`(#[0-9A-Fa-f]{6})`", b)]
        img_m = re.search(r"!\[\[.+?/([^/\]]+\.png)\]\]", b)
        if not img_m:
            raise ValueError(f"Missing image in entry {num_str}")
        filename = img_m.group(1)
        src_img = IMG_SRC_DIR / filename
        if not src_img.exists():
            raise FileNotFoundError(f"Source image not found: {src_img}")

        desc_m = re.search(r"\*\*说明\*\*：(.+)", b)
        description = desc_m.group(1).strip() if desc_m else ""

        stem = src_img.stem
        keep_stems.add(stem)
        webp_name = f"{stem}.webp"
        thumb_path = THUMBS_DIR / webp_name
        full_path = FULL_DIR / webp_name

        with Image.open(src_img) as im:
            w, h = im.size
            auto_colors = [] if curated_colors else extract_auto_colors(im, 4)

            if not full_path.exists() or full_path.stat().st_mtime < src_img.stat().st_mtime:
                rgb_full = flatten_rgb(im)
                rgb_full.save(full_path, "WEBP", quality=FULL_QUALITY, method=4)

            if not thumb_path.exists() or thumb_path.stat().st_mtime < src_img.stat().st_mtime:
                rgb_thumb = flatten_rgb(im)
                rgb_thumb.thumbnail((THUMB_MAX_W, THUMB_MAX_H), Image.Resampling.LANCZOS)
                rgb_thumb.save(thumb_path, "WEBP", quality=THUMB_QUALITY, method=4)

        palette_for_hue = curated_colors if curated_colors else auto_colors
        hue_families = []
        for hx in palette_for_hue:
            hf = hex_to_hue_family(hx)
            if hf != "neutral" and hf not in hue_families:
                hue_families.append(hf)
        if not hue_families:
            hue_families = ["neutral"]

        ar = round(w / h, 3) if h else 1.0
        aspect_group = "portrait" if ar < 1.15 else ("landscape" if ar <= 2.45 else "wide")

        figures.append(
            {
                "id": num_str,
                "num": num,
                "title": full_title,
                "shortName": short_name,
                "figLabel": fig_label,
                "categories": categories,
                "authors": src_info.get("authors", ""),
                "date": src_info.get("date", ""),
                "year": src_info.get("year", 0),
                "month": src_info.get("month", 0),
                "paperTitle": src_info.get("paperTitle", ""),
                "venue": src_info.get("venue", ""),
                "venueHonor": src_info.get("venueHonor", ""),
                "institution": src_info.get("institution", ""),
                "paperUrl": src_info.get("paperUrl", ""),
                "paperUrlLabel": src_info.get("paperUrlLabel", ""),
                "colors": curated_colors,
                "autoColors": auto_colors,
                "hueFamilies": hue_families,
                "description": description,
                "thumb": f"assets/thumbs/{webp_name}",
                "full": f"assets/full/{webp_name}",
                "width": w,
                "height": h,
                "aspectRatio": ar,
                "aspectGroup": aspect_group,
            }
        )

    # Clean stale images removed from Obsidian
    for folder in (THUMBS_DIR, FULL_DIR):
        for p in folder.glob("*.webp"):
            if p.stem not in keep_stems:
                p.unlink()

    preferred = ["总览图", "框架图", "流程图", "机制图", "动机图", "结果图", "消融图", "Case Study图"]
    ordered_cats = [{"name": c, "count": cat_counter[c]} for c in preferred if cat_counter[c] > 0]
    for c, cnt in cat_counter.items():
        if c not in preferred:
            ordered_cats.append({"name": c, "count": cnt})

    meta = {
        "totalFigures": len(figures),
        "totalPapers": len({f["paperTitle"] for f in figures if f["paperTitle"]}),
        "categories": ordered_cats,
        "venues": [{"name": k, "count": v} for k, v in venue_counter.most_common()],
        "years": [{"year": k, "count": v} for k, v in sorted(year_counter.items(), reverse=True)],
        "resources": parse_resources(),
    }

    payload = {"meta": meta, "figures": figures}
    json_str = json.dumps(payload, ensure_ascii=False, indent=2)
    (DATA_DIR / "figures.json").write_text(json_str, encoding="utf-8")
    (DATA_DIR / "figures.js").write_text(f"window.FIGURE_ATLAS = {json_str};\n", encoding="utf-8")

    t_mb = sum(p.stat().st_size for p in THUMBS_DIR.glob("*.webp")) / (1024 * 1024)
    f_mb = sum(p.stat().st_size for p in FULL_DIR.glob("*.webp")) / (1024 * 1024)
    print(f"Synced {len(figures)} figures across {meta['totalPapers']} papers.")
    print(f"WebP thumbs: {t_mb:.2f} MB | WebP full-res: {f_mb:.2f} MB | Total: {t_mb + f_mb:.2f} MB")


if __name__ == "__main__":
    main()
