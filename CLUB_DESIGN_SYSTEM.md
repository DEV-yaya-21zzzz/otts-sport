# OTTS Iron Gym — Club Design System (`CLUB_DESIGN_SYSTEM.md`)

> **Purpose:** Ready-to-upload design system specification for **Google AI Stitch** (and designers/developers) to generate consistent **membership cards (`85.6 × 54 mm`)**, receipts, and gym UI screens.  
> **Brand Family:** OTTS Groupe · **Sport Edition** (strictly athletic colors — **zero forest green**)  
> **Languages:** Arabic (`ar`, `dir="rtl"` primary) + English (`en`, `dir="ltr"`)  
> **Themes:** Dark (`#141416` Obsidian) & Light (`#FAFAFA` Chalk White)  
> **Version:** `1.0.0`

---

## 1. Brand Essence & Visual Direction

**Tone:** Strong, sharp, disciplined, modern iron-gym identity — clean Swiss athletic geometry, high contrast, zero clutter, zero neon gradients, zero AI slop.

| Principle | Rule |
|---|---|
| **Clarity on Minute One** | Member name, tier badge, and barcode are readable from arm's length. |
| **Sport Energy, Not Corporate Green** | Obsidian iron + burnt athletic orange + chalk white. Forest/cold green is forbidden in brand chrome. |
| **Scan-First Engineering** | Every membership card reserves a pure white high-contrast bottom zone for the Code128 barcode so USB HID scanners beep instantly. |
| **Dual Polarity** | Every card and screen works identically in **Dark Obsidian** (premium/VIP) and **Light Chalk** (classic/regular). |

---

## 2. Color System (Club Sport Palette)

### Core Brand Tokens

| Token | Name | HEX | RGB | Usage |
|---|---|---|---|---|
| `--club-obsidian` | Obsidian Iron | `#141416` | `20, 20, 22` | Dark card canvas, primary dark anchor |
| `--club-surface-dark` | Matte Charcoal | `#18181B` | `24, 24, 27` | App icon background, dark UI dock, dark pills |
| `--club-chalk` | Chalk White | `#FAFAFA` | `250, 250, 250` | Light card canvas, primary text on dark |
| `--club-stone` | Warm Stone | `#F1F0EE` | `241, 240, 238` | App workspace background (light mode) |
| `--club-orange` | Athletic Orange | `#EA580C` | `234, 88, 12` | Speed slash accent, VIP badge, active highlights |
| `--club-orange-aa` | Burnt Orange (AA) | `#C2410C` | `194, 65, 12` | **Primary buttons & small text on white** (`5.18:1` contrast) |
| `--club-orange-glow` | Ember Light | `#FB923C` | `251, 146, 60` | Dark-mode highlights & gauge arc |
| `--club-orange-tint` | Warm Peach | `#FED7AA` | `254, 215, 170` | Light tonal KPI card & soft badge bg |
| `--club-amber-tint` | Athletic Amber | `#FEF3C7` | `254, 243, 199` | Warning banner & revenue KPI card |
| `--club-zinc-muted` | Steel Muted | `#52525B` | `82, 82, 91` | Secondary text on light (`7.1:1`+) |
| `--club-zinc-border` | Hairline Steel | `#D4D4D8` | `212, 212, 216` | Light card border & dividers |
| `--club-dark-border` | Dark Steel | `#27272A` | `39, 39, 42` | Dark card border & dividers |

### Membership Tier Badge Colors

| Tier (Arabic) | Background HEX | Text HEX | Preferred Card Theme |
|---|---|---|---|
| **زبون VIP** | `#EA580C` | `#FFFFFF` | Dark (`#141416`) |
| **الفئة العليا** | `#D97706` | `#18181B` | Dark (`#141416`) |
| **زبون متوسط** | `#3F3F46` | `#FAFAFA` | Light (`#FAFAFA`) |
| **زبون عادي** | `#71717A` | `#FFFFFF` | Light (`#FAFAFA`) |

### Semantic Status Colors (Check-in & Invoices Only)
- **Allowed / Paid:** `#166534` text on `#DCFCE7` bg (Dark: `#86EFAC` on `rgba(34,197,94,0.15)`)
- **Warning (≤ 2 sessions) / Credit (كريدي):** `#92400E` text on `#FEF3C7` bg (Dark: `#FDE68A` on `rgba(245,158,11,0.16)`)
- **Denied / Void / Low Stock:** `#991B1B` text on `#FEE2E2` bg (Dark: `#FCA5A5` on `rgba(239,68,68,0.16)`)

> **Forbidden Colors:** Do NOT use Forest Deep (`#0F2A1D`), Canopy Green (`#1F5A3A`), Growth Lime (`#B6E04A`), purple gradients, or neon cyan/pink.

---

## 3. Typography (Offline-Bundled)

| Script | Font Family | Weights | Line-Height | Tracking |
|---|---|---|---|---|
| **Arabic (Primary RTL)** | `Rubik` | `400, 500, 600, 700, 800` | Body `1.65–1.75` · Titles `1.20–1.30` | **`0` (mandatory)** |
| **Latin & Numbers (LTR)** | `Archivo` | `500, 600, 700, 800` | Body `1.45–1.55` · Titles `1.05–1.15` | `-0.02em` |
| **Barcode / Codes** | Monospace (`ui-monospace`) | `600–700` | `1.2` | `0.02em` |

**Mandatory Bidi Rules:**
1. Never apply positive or negative `letter-spacing` to Arabic text.
2. Wrap phone numbers (`0662 88 14 22`), card codes (`OTTS-7K9P2M4X`), dates (`2027-01-04`), and English brand labels in `dir="ltr"` with `font-variant-numeric: tabular-nums`.
3. Currency is whole Algerian Dinars (**`دج`** / `DZD`), e.g., `1,200 دج`, `1,500 دج`, `2,000 دج`.

---

## 4. Club Logo Mark (Hexagonal Iron Emblem SVG)

> **Rule:** Use the **Club's own logo mark** (below) on all membership cards and app headers — **NOT** the corporate OTTS Groupe mark. Never mirror, flip, rotate, or add drop shadows/glows.

```xml
<svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Club Logo">
  <!-- Outer left hexagonal iron bracket -->
  <path d="M 68 30 H 158 L 96 138 H 62 L 116 44 H 76 L 44 100 L 58 124 L 46 144 L 22 100 Z" fill="currentColor" />
  <!-- Outer right hexagonal iron bracket -->
  <path d="M 132 170 H 42 L 104 62 H 138 L 84 156 H 124 L 156 100 L 142 76 L 154 56 L 178 100 Z" fill="currentColor" />
  <!-- Sharp athletic orange diagonal speed slash -->
  <polygon points="168,28 118,116 102,116 124,78" fill="#EA580C" />
  <polygon points="32,172 82,84 98,84 76,122" fill="#EA580C" />
</svg>
```

### Watermark Opacity on Cards
- **Dark Card (`#141416`):** Brackets `rgba(255, 255, 255, 0.065)` · Orange slash `rgba(234, 88, 12, 0.42)`
- **Light Card (`#FAFAFA`):** Brackets `rgba(24, 24, 27, 0.06)` · Orange slash `rgba(234, 88, 12, 0.30)`

---

## 5. Membership Card Specification (`ISO/IEC 7810 ID-1`)

- **Physical Size:** `85.6 mm × 54 mm` (aspect ratio `1.585 : 1`)
- **Print Padding:** `3.6 mm` top · `4.6 mm` inline · `3.2 mm` bottom
- **Direction:** `dir="rtl"` (Arabic primary)

### Anatomy & Zones (Top → Bottom)

1. **Left Background Layer (Watermark):**
   - Large **Club Logo SVG** (`48 mm × 48 mm`), positioned at `left: -5mm; top: 44%; transform: translateY(-50%)`.
   - Subtle angled orange speed-slash polygon anchored to the left edge (`width: 34mm`, `points="0,0 56,0 18,200 0,200"`).
2. **Header Row (Top):**
   - **Right (Start in RTL):**
     - Small brand line (`6.4pt`, uppercase `Archivo`, `dir="ltr"`): `OTTS IRON GYM` + **`PRO`** in `#EA580C`
     - **Member Full Name** (`13.5pt`, `Rubik` `800`, single-line ellipsis)
     - **Phone Number** (`8.5pt`, `Rubik` `600`, `dir="ltr"`, right-aligned, tabular numerals)
   - **Left (End in RTL):**
     - **Tier Badge Pill** (`7.4pt`, `800`, `border-radius: 1.4mm`, colored strictly by Section 2 tier table)
3. **Bottom Zone (Barcode Strip):**
   - Full-width pure white rounded container (`#FFFFFF`, `border-radius: 1.8mm`, padding `1.6mm 2.6mm 1.1mm`).
   - Centered **Code128** SVG barcode (`height: 14.5mm`, black bars on pure white background) with human-readable unpredictable code below (`OTTS-XXXXXXXX`).
   - Maintain a clean white quiet zone on left and right edges for instant USB HID barcode scanning.

---

## 6. Ready-to-Use Prompts for Google AI Stitch

Copy and paste any prompt below into **Google AI Stitch** alongside this `CLUB_DESIGN_SYSTEM.md` file:

### Prompt A — Dark VIP Card (`زبون VIP`)
> Design a print-ready PVC gym membership card (ISO 85.6×54mm, aspect ratio 1.585:1, Arabic RTL) following `CLUB_DESIGN_SYSTEM.md`. Use a matte obsidian background (`#141416`). Place the large **Club Logo SVG** (hexagonal iron emblem with orange diagonal slash, NOT corporate OTTS mark) as a subtle watermark on the left side (`rgba(255,255,255,0.065)` with soft orange slash). Add a sleek angled orange tint strip along the far left edge. Top-right: small LTR label `OTTS IRON GYM PRO`, bold Arabic member name `ياسين قاسم` in `Rubik` 800 white, and phone `0662 88 14 22` (`dir="ltr"`) below it. Top-left: sharp orange tier badge `زبون VIP` (`#EA580C` bg, white text). Bottom: full-width pure white rounded barcode strip containing a crisp black Code128 barcode with code `OTTS-7K9P2M4X`. No gradients, no neon, no green, no drop shadows.

### Prompt B — Dark Upper Tier Card (`الفئة العليا`)
> Same layout and geometry as the Dark VIP card in `CLUB_DESIGN_SYSTEM.md` (`85.6×54mm`, `#141416` obsidian, large left-side Club SVG logo watermark, Code128 barcode strip at bottom). Change the top-left tier badge to amber gold **`الفئة العليا`** (`#D97706` bg, `#18181B` text). Clean, flat athletic precision.

### Prompt C — Light Medium / Regular Card (`زبون متوسط` / `زبون عادي`)
> Design a print-ready PVC gym membership card (`85.6×54mm`, Arabic RTL) following `CLUB_DESIGN_SYSTEM.md`. Use a crisp chalk white background (`#FAFAFA`) with subtle steel border (`#D4D4D8`). Large **Club Logo SVG** watermark on the left side (`rgba(24,24,27,0.06)` + soft orange slash). Top-right: `OTTS IRON GYM PRO`, member name `أمين بن علي` in `Rubik` 800 obsidian (`#141416`), phone `0551 23 45 67` (`dir="ltr"`). Top-left: charcoal tier badge **`زبون متوسط`** (`#3F3F46` bg, white text). For regular members, use **`زبون عادي`** (`#71717A` bg, white text). Bottom: pure white framed Code128 barcode strip (`OTTS-3B8N6Q2W`). Flat modern sports design, zero green.

---

## 7. Print & Scanner Quality Checklist
- [ ] Aspect ratio locked to `85.6 × 54 mm` (`300 DPI` = `1011 × 638 px`).
- [ ] Club Logo SVG watermark on the left side, never mirrored or stretched.
- [ ] Arabic text uses `Rubik` with `letter-spacing: 0`.
- [ ] Phone numbers and card codes use `dir="ltr"` and `tabular-nums`.
- [ ] Barcode sits on pure `#FFFFFF` with ≥ `2.6 mm` horizontal quiet zone.
- [ ] Tier badge contrast ratio ≥ `4.5:1`.
- [ ] Zero forest green, zero gradients, zero 3D bevels.
