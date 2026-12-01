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
- **Scan-first hierarchy**: Every news row directs the eye cleanly: `Timestamp + Source + AI Score` → `Headline` → `2-sentence Summary` → `Quiet Recommendation Reason` → `Collapsible Multi-source Coverage`.
- **No card-in-card clutter**: Day groups use a single clean container with `1px` dividers rather than stacked rounded boxes inside boxes.
- **Semantic token safety**: All status tones (`real`, `sim`, `good`, `warn`, `accent`) use CSS custom properties with dedicated light & dark backgrounds so contrast passes WCAG AA in both themes.
