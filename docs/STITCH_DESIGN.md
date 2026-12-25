---
name: "Boundary"
description: "A confident, high-contrast sports design system for live cricket scoring, tournament administration, and public match centres."
---

## Overview

Boundary is built for a modern cricket tournament and live-scoring platform serving public spectators, players, tournament admins, and match scorers. The interface balances broadcast-grade score legibility with calm, structured operational clarity. Rather than generic SaaS dashboards or decorative glassmorphism, Boundary relies on a deep stadium-navy foundation, crisp neutral card surfaces, and high-contrast tabular numerals so live scores, overs, and run rates command immediate attention without visual noise.

## Colors

The palette pairs a deep stadium-navy primary (`#001028` / `#0F2544`) with a pitch-emerald secondary (`#076C50`) for positive match states and a high-visibility crimson (`#BE123C`) reserved strictly for live match indicators and urgent scoring actions. Neutral surfaces step cleanly from `#FFFFFF` cards over `#FBF9FC` canvas grounds to `#EFEDF0` container wells. Status communication never relies on color alone; every semantic token pairs with an icon and explicit text label.

```yaml
colors:
  live: "#BE123C"
  on-live: "#FFFFFF"
  live-container: "#FFE4E6"
  on-live-container: "#881337"
  success: "#0F7656"
  on-success: "#FFFFFF"
  success-container: "#D1FAE5"
  on-success-container: "#064E3B"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  info: "#1D4ED8"
  on-info: "#FFFFFF"
  info-container: "#DBEAFE"
  on-info-container: "#1E3A8A"
  chart-1: "#0F2544"
  chart-2: "#076C50"
  chart-3: "#BE123C"
  chart-4: "#B45309"
  chart-5: "#1D4ED8"
  light:
    primary: "#001028"
    on-primary: "#FFFFFF"
    primary-container: "#0F2544"
    on-primary-container: "#D6E3FF"
    secondary: "#076C50"
    on-secondary: "#FFFFFF"
    secondary-container: "#9CF1CD"
    on-secondary-container: "#003828"
    tertiary: "#2A0006"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#520012"
    on-tertiary-container: "#FFDADA"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FBF9FC"
    on-background: "#1B1B1E"
    surface: "#FBF9FC"
    surface-dim: "#DBD9DC"
    surface-bright: "#FBF9FC"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F5F3F6"
    surface-container: "#EFEDF0"
    surface-container-high: "#E9E7EB"
    surface-container-highest: "#E3E2E5"
    on-surface: "#1B1B1E"
    surface-variant: "#E1E2EB"
    on-surface-variant: "#44474E"
    outline: "#74777E"
    outline-variant: "#C4C6CF"
    inverse-surface: "#303033"
    inverse-on-surface: "#F2F0F3"
    inverse-primary: "#B3C7EE"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#B3C7EE"
    on-primary: "#1C3150"
    primary-container: "#0F2544"
    on-primary-container: "#D6E3FF"
    secondary: "#83D7B5"
    on-secondary: "#003828"
    secondary-container: "#01694D"
    on-secondary-container: "#92E5C2"
    tertiary: "#FFB3B6"
    on-tertiary: "#68001A"
    tertiary-container: "#520012"
    on-tertiary-container: "#FFDADA"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#121316"
    on-background: "#E3E2E5"
    surface: "#121316"
    surface-dim: "#121316"
    surface-bright: "#39393C"
    surface-container-lowest: "#0D0E10"
    surface-container-low: "#1B1B1E"
    surface-container: "#1F1F22"
    surface-container-high: "#292A2C"
    surface-container-highest: "#343537"
    on-surface: "#E3E2E5"
    surface-variant: "#44474E"
    on-surface-variant: "#C4C6CF"
    outline: "#8E9098"
    outline-variant: "#44474E"
    inverse-surface: "#E3E2E5"
    inverse-on-surface: "#303033"
    inverse-primary: "#4B5F81"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

Boundary uses **Alata** for geometric, authoritative display and section headings, **Instrument Sans** for crisp UI copy and tabular-numeral scoreboards, and **Red Hat Mono** for ball-by-ball codes, match IDs, and audit timestamps. All numeric runs, wickets, overs, strike rates, and net run rates must apply `tabular-nums` so live updates never cause horizontal jitter.

```yaml
typography:
  display-xl:
    fontFamily: "Instrument Sans"
    fontSize: 56px
    fontWeight: 700
    lineHeight: 60px
    letterSpacing: -1.2px
    fontFeature: '"tnum"'
  display-xl-mobile:
    fontFamily: "Instrument Sans"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.6px
    fontFeature: '"tnum"'
  display-lg:
    fontFamily: "Alata"
    fontSize: 40px
    fontWeight: 400
    lineHeight: 46px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Alata"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Alata"
    fontSize: 32px
    fontWeight: 400
    lineHeight: 38px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Alata"
    fontSize: 24px
    fontWeight: 400
    lineHeight: 30px
    letterSpacing: 0px
  headline-sm:
    fontFamily: "Alata"
    fontSize: 20px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Instrument Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Red Hat Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop layouts use a 12-column grid capped at `1440px` (`24px` gutters and `32px` page margins), collapsing to 4 columns (`16px` gutters and `16px` page margins) on mobile viewports. All spacing derives from a strict `4px` base unit (`8px` primary rhythm) so scorecards, delivery strips, and data tables align cleanly across dense statistical views.

```yaml
spacing:
  gutter-2xs: 4px
  gutter-xs: 8px
  gutter-sm: 12px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 32px
```

## Elevation & Depth

Boundary uses tonal surface layering combined with crisp `1px` low-contrast `outline-variant` borders rather than heavy drop shadows, neon glows, or frosted-glass blurs. Primary score strips sit on `surface-container-lowest` (`#FFFFFF`) framed by `outline-variant`, while secondary tables and delivery wells rest on `surface-container-low` (`#F5F3F6`). Focus rings use a clear `2px` solid `primary` outline with a `2px` offset for keyboard accessibility.

## Shapes

Corners are crisp and athletic, avoiding overly pill-shaped cards while keeping interactive controls approachable. Cards and data tables use `8px` (`DEFAULT`) or `12px` (`md`), buttons and inputs use `8px` (`DEFAULT`), and status badges or ball-by-ball delivery pills use `9999px` (`full`) or `6px`.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp and immediate so live-scoring controls never lag behind fast ball-by-ball input. Button and badge state changes complete in `100ms`, while drawers and modals enter in `200ms` with a decelerating curve. Decorative looping animations are prohibited; live status indicators rely on clear iconography and text rather than distracting pulsing blobs.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Copy is direct, factual, and rooted in standard cricket terminology (`Overs`, `Wickets`, `Req RR`, `Striker`, `Non-striker`, `Innings break`, `Playing XI`). Headings and labels use sentence case. Action buttons start with clear verbs (`Record Wicket`, `Assign Scorer`, `Sync Offline Events`). Empty, loading, and permission-denied states explain what is missing and offer the next concrete action. Numbers always use `tabular-nums`, with overs formatted as `16.2 ov` and scores as `148/4`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** â†’ `@components/badge.html` â€” `badge-numeric`, `badge-dot`
- **Button** â†’ `@components/button.html` â€” `button-primary`, `button-icon`, `button-with-icon`
- **Card** â†’ `@components/card.html` â€” `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** â†’ `@components/input-field.html` â€” `input-field-text`, `input-field-icon`
- **Table** â†’ `@components/table.html` â€” `table-standard`, `table-interactive`, `table-selectable`
