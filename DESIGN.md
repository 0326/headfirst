# DESIGN.md — 头号前沿 (headfirst.tech)

Design system contract for **头号前沿 · 具身智能第一站 (First in Embodied AI)**, aligned with Impeccable review principles (precision hierarchy, anti-slop discipline, zero visual clutter).

## Aesthetic Direction
- **Voice**: Frontier Robotics & Scientific Intelligence — crisp, calm, high-signal, engineered.
- **Default Theme**: Precision Cool Light (`#f6f8fb` canvas, `#ffffff` elevated surfaces, `1px` `#e2e8f0` hairlines).
- **Optional Theme**: Geek Obsidian Dark (`#090d16` canvas, `#101624` surfaces, `#1e293b` hairlines), toggleable in the top navigation bar without FOUC.
- **Single Accent Discipline**: Cobalt Blue (`#2563eb` light / `#3b82f6` dark). Never use purple-on-dark clichés, rainbow badge spam, gradient headline text, or decorative background grid meshes.

## Typography
- **Display & Headings**: `Space Grotesk` + `Inter` + `"PingFang SC"` / `"Noto Sans SC"`, tight tracking (`-0.025em`), `600` weight.
- **Body**: `Inter` + system CJK sans, generous line-height (`1.65`) for effortless scanning of Chinese/English news summaries.
- **Data & Numerics (`.tnum`)**: `JetBrains Mono` with `font-variant-numeric: tabular-nums` for timestamps, AI scores, heat values, benchmark scores, and counts.

## Layout & Information Flow Principles
- **Focal-point-first layout**: Never flatten everything to equal visual weight. Homepage leads with an asymmetric 1 Lead + 2 Secondary spotlight; `/hot` elevates `#01` above the ranked stream; secondary directories constrain reading measure (`max-w-3xl` / `max-w-4xl`) where prose dominates.
- **3-layer scan discipline**: Every stream row exposes at most 3 immediate layers (`Quiet Meta` → `Bold Headline` → `2-line Clamped Summary`). Secondary commentary (`AI 点评`) and multi-source coverage timelines stay tucked in progressive `<details>` disclosures so scanning stays effortless.
- **No card-in-card clutter**: Stream pages (`/`, `/hot`, `/digest`, `/papers`, `/glossary`) use unified `rounded-xl` containers with `1px` dividers rather than stacked boxed cards.
- **Tailwind v4 layer hygiene & WCAG AA tokens**: All base element resets (`html, body, h1–h3, a`) live inside `@layer base` so utility color classes never lose specificity; all semantic tones (`real`, `sim`, `good`, `warn`, `accent`) adapt cleanly between Light and Dark modes.

## Visual & Icon Hierarchy (`app/components/visuals.tsx`)
- **Real-time news imagery (`NewsFocalCover`)**: Live news cover images are scraped directly from source RSS/Atom (`media:content`, `enclosure`, `<img>`) and target page `og:image`/`twitter:image` metadata (`news_items.image_url`), displayed strictly at focal anchors (`#01` Lead Story on `/` and `/hot`, plus `/news/$hash` when present) with graceful fallback if a source provides no image.
- **Fixed category & topic photography (`EditorialCover`)**: Curated `.webp` editorial visuals (`public/images/editorial/`) are reserved for fixed site pillars (`/topics` top 3 flagship hubs and `/topics/$slug` headers).
- **Official brand favicons vs. site icons**: External publishers, labs, models, and simulators render their official brand favicon via `EntityMark` (with monogram fallback, zero emoji). Site-owned UI controls (categories, page headers, navigation, topic forms) use `lucide-react` icons exclusively.
- **Data micro-bars (`ScoreBar`)**: Benchmark percentages pair tabular numbers with subtle horizontal progress bars in `/leaderboards`, `/models/$slug`, and the homepage SOTA widget.
