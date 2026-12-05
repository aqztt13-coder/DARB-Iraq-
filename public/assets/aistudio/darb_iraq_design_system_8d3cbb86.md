---
name: "DARB Iraq – دَرْب"
description: "High-contrast Arabic RTL mobile navigation and maps design system tailored for Iraqi roads, featuring day and night driving modes."
---

## Overview

**DARB Iraq – دَرْب** is a modern, distraction-free mobile navigation and mapping system built exclusively for Iraqi drivers across Baghdad, Basra, and major Iraqi highways. The interface prioritizes instant glanceability at driving speed: high-contrast surfaces, bold numeric readouts for speed, distance, and ETA, and unmistakable semantic alerts for checkpoints (سيطرات), traffic congestion, roadwork, and hazards.

All screens enforce **right-to-left (`dir="rtl"`)** layout directionality, pairing **Cairo** for bold geometric headings, navigation banners, and numeric telemetry with **Tajawal** for crisp Arabic street labels, search inputs, and compact bottom-sheet lists.

## Colors

The palette anchors on **Teal Emerald** (`#0D9488`) for active route polylines, turn-by-turn navigation banners, and primary CTAs, paired with **Deep Navy** (`#0F172A`) for night-driving surfaces and high-contrast headers. **Amber** (`#F59E0B`) and **Crimson** (`#EF4444`) are reserved strictly for road alerts, checkpoints, and critical actions such as ending navigation.

```yaml
colors:
  teal-emerald: "#0D9488"
  deep-navy: "#0F172A"
  amber-alert: "#F59E0B"
  crimson-alert: "#EF4444"
  gps-blue: "#2563EB"
  map-land: "#F1F5F9"
  map-park: "#DCFCE7"
  map-water: "#BAE6FD"
  map-road: "#FFFFFF"
  map-highway: "#FDE68A"
  map-night-land: "#0B1326"
  map-night-water: "#082F49"
  map-night-road: "#1E293B"
  map-night-highway: "#334155"
  light:
    primary: "#00685F"
    on-primary: "#FFFFFF"
    primary-container: "#008378"
    on-primary-container: "#F4FFFC"
    secondary: "#3F6560"
    on-secondary: "#FFFFFF"
    secondary-container: "#C2EBE3"
    on-secondary-container: "#456B66"
    error: "#B91A24"
    on-error: "#FFFFFF"
    error-container: "#FFDAD7"
    on-error-container: "#930013"
    warning: "#855300"
    on-warning: "#FFFFFF"
    warning-container: "#FFDDB8"
    on-warning-container: "#2A1700"
    background: "#FAF8FF"
    on-background: "#131B2E"
    surface: "#FFFFFF"
    surface-dim: "#E2E8F0"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F8FAFC"
    surface-container: "#F1F5F9"
    surface-container-high: "#E2E8F0"
    surface-container-highest: "#CBD5E1"
    on-surface: "#0F172A"
    on-surface-variant: "#475569"
    outline: "#64748B"
    outline-variant: "#CBD5E1"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#6BD8CB"
    on-primary: "#003732"
    primary-container: "#29A195"
    on-primary-container: "#00211D"
    secondary: "#A6CFC8"
    on-secondary: "#0E3632"
    secondary-container: "#274D48"
    on-secondary-container: "#95BDB6"
    error: "#FFB3AD"
    on-error: "#68000A"
    error-container: "#930013"
    on-error-container: "#FFDAD7"
    warning: "#FFB95F"
    on-warning: "#472A00"
    warning-container: "#653E00"
    on-warning-container: "#FFDDB8"
    background: "#0B1326"
    on-background: "#F1F5F9"
    surface: "#0F172A"
    surface-dim: "#0B1326"
    surface-container-lowest: "#060E20"
    surface-container-low: "#131B2E"
    surface-container: "#1E293B"
    surface-container-high: "#283548"
    surface-container-highest: "#334155"
    on-surface: "#F8FAFC"
    on-surface-variant: "#94A3B8"
    outline: "#64748B"
    outline-variant: "#334155"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

**Cairo** handles display telemetry (speedometer, distance, ETA) and bold navigation instructions due to its strong geometric Arabic letterforms and clear tabular numerals. **Tajawal** handles body copy, street names, search placeholders, and filter chips for effortless scanning on mobile screens.

```yaml
typography:
  display-lg:
    fontFamily: "Cairo"
    fontSize: 40px
    fontWeight: 800
    lineHeight: 44px
    letterSpacing: 0px
  display-lg-mobile:
    fontFamily: "Cairo"
    fontSize: 32px
    fontWeight: 800
    lineHeight: 36px
    letterSpacing: 0px
  headline-lg:
    fontFamily: "Cairo"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Cairo"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Cairo"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Tajawal"
    fontSize: 16px
    fontWeight: 500
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Tajawal"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Cairo"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Tajawal"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Mobile-first full-bleed map canvas (`390px` viewport) with floating HUD controls anchored safely away from system bars. Interactive touch targets maintain a minimum `44px` hit area for safe in-car operation, spaced on a strict `4px` / `8px` grid.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 24px
  page-margin: 16px
```

## Elevation & Depth

Map-overlaid controls use crisp surface contrast paired with soft, diffused ambient shadows (`0 8px 24px rgba(15, 23, 42, 0.14)`) so floating search bars, action buttons, and bottom sheets separate cleanly from detailed street vectors without heavy borders. In Night Driving Mode, elevation relies on stepped Deep Navy tonal layers (`#0B1326` map -> `#0F172A` bar -> `#1E293B` floating badge).

## Shapes

Rounded pill geometry (`9999px`) for search bars, quick-filter chips, and floating map action buttons softens the technical map canvas, while bottom sheets and alert cards use generous `24px` and `16px` corner radii for an approachable, tactile mobile feel.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 16px
  lg: 24px
  xl: 28px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are immediate and decisive for driving safety. Button presses and chip selections respond within `100ms`, while bottom sheets and alert modals slide up smoothly with a decelerating curve.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone**: Direct, reassuring, and locally authentic to Iraqi roads—using familiar Iraqi Arabic navigation terms (سيطرة، شارع، تقاطع، جسر، كورنيش).
- **Numbers & Units**: Use Western/Arabic-Indic numerals consistently (`14.2 كم`, `24 دقيقة`, `65 كم/س`, `4:20 م`) with `tabular-nums` for instant readability.
- **Action Labels**: Clear verb phrases (`بدء الملاحة`, `إبلاغ`, `إنهاء`, `تأكيد البلاغ`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
