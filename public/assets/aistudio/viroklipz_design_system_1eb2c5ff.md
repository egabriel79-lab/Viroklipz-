---
name: "ViroKlipz Kinetic Stage"
description: "High-contrast dark-stage design system for ViroKlipz, a mobile-first short-form video and live-streaming PWA."
---

## Overview

ViroKlipz is a mobile-first Progressive Web App (PWA) for creating, discovering, and streaming short-form vertical videos and live broadcasts. The visual system pairs a **deep, distraction-free cinema stage** (dark mode primary) with **high-energy electric crimson and aqua accents** so video frames, creator avatars, and live badges command immediate attention.

The target audience is Gen-Z and millennial creators and viewers in Spanish-speaking markets who expect instant gesture-driven feedback, crisp legibility over full-bleed video, and zero visual clutter.

## Colors

The palette uses an electric magenta-pink primary (`#E11D8A` seed) for high-energy creator actions (Follow, Like, Record/Live) and an electric mint-lime secondary (`#00D69F` seed) for live status, community highlights, and active tabs.

- **Primary:** Drives core engagement actions (Follow `+`, Like, Sign Up, Go Live).
- **Secondary:** Highlights live streams, verified creator milestones, and active tabs.
- **Surfaces:** Deep midnight-indigo dark surfaces keep full-bleed 9:16 video at center stage with a youthful, modern club-studio energy.

```yaml
colors:
  brand-crimson: "#FF2E93"
  brand-teal: "#00F0B5"
  light:
    primary: "#AB1C69"
    on-primary: "#FFEFF2"
    primary-container: "#FF6DAF"
    on-primary-container: "#4B002A"
    secondary: "#00694C"
    on-secondary: "#C7FFE4"
    secondary-container: "#4CF8BE"
    on-secondary-container: "#005A41"
    tertiary: "#4B4FB7"
    on-tertiary: "#F4F1FF"
    tertiary-container: "#A6A9FF"
    on-tertiary-container: "#1D1E8A"
    error: "#B41340"
    on-error: "#FFEFEF"
    error-container: "#F74B6D"
    on-error-container: "#510017"
    background: "#F7F5FF"
    on-background: "#2B2E3F"
    surface: "#F7F5FF"
    surface-dim: "#CFD2F4"
    surface-bright: "#F7F5FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F0EFFF"
    surface-container: "#E5E6FF"
    surface-container-high: "#DEE1FF"
    surface-container-highest: "#D8DBFB"
    on-surface: "#2B2E3F"
    surface-variant: "#D8DBFB"
    on-surface-variant: "#585A6E"
    outline: "#73768A"
    outline-variant: "#AAACC2"
    inverse-surface: "#0A0D1D"
    inverse-on-surface: "#999BB1"
    inverse-primary: "#FB5FA8"
  dark:
    primary: "#FF87B9"
    on-primary: "#600037"
    primary-container: "#FF6DAF"
    on-primary-container: "#4B002A"
    secondary: "#4CF8BE"
    on-secondary: "#005A41"
    secondary-container: "#006C4E"
    on-secondary-container: "#E0FFEE"
    tertiary: "#999DFF"
    on-tertiary: "#110F82"
    tertiary-container: "#898EFA"
    on-tertiary-container: "#040069"
    error: "#FF6E84"
    on-error: "#490013"
    error-container: "#A70138"
    on-error-container: "#FFB2B9"
    background: "#0A0D1D"
    on-background: "#E2E4FC"
    surface: "#0A0D1D"
    surface-dim: "#0A0D1D"
    surface-bright: "#262A44"
    surface-container-lowest: "#070916"
    surface-container-low: "#0F1224"
    surface-container: "#15182C"
    surface-container-high: "#1A1E34"
    surface-container-highest: "#20243C"
    on-surface: "#E2E4FC"
    surface-variant: "#20243C"
    on-surface-variant: "#A8AAC0"
    outline: "#727489"
    outline-variant: "#44475A"
    inverse-surface: "#FBF8FF"
    inverse-on-surface: "#515467"
    inverse-primary: "#B0216D"
```

## Typography

**Instrument Sans** brings sharp, contemporary geometric authority to headlines, brand marks, and hero statements. **Plus Jakarta Sans** handles all UI labels, captions, and navigation with open counters for legibility over dark video scrims. **Red Hat Mono** formats follower counts, video durations, and live viewer counters with `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Instrument Sans"
    fontSize: 44px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Instrument Sans"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Instrument Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Instrument Sans"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Instrument Sans"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Red Hat Mono"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

ViroKlipz uses a **Fluid Mobile-First Grid** (`390px` base viewport) built on a strict `4px` / `8px` spacing scale. Video feed screens use full-bleed `9:16` vertical framing with floating overlay controls pinned to safe zones (`16px` horizontal inset, `72px` bottom clearance above the navigation bar). Landing and community screens use `16px`–`24px` page margins with generous vertical breathing room.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 20px
```

## Elevation & Depth

Hierarchy relies on **tonal surface layering** (`surface` → `surface-container-low` → `surface-container` → `surface-container-high`) and **directional gradient scrims** over video media rather than heavy drop shadows. Floating controls over video use translucent dark-surface pills with crisp `outline-variant` hairline borders so icons remain legible over bright video frames.

## Shapes

Pill shapes (`full`) define interactive action buttons, follow badges, and live chips, giving the interface a kinetic, touch-friendly feel. Video cards, modals, and feature panels use generous `lg` (`16px`) and `xl` (`24px`) radii.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is snappy and responsive, matching the tempo of short-form video swipes. Micro-interactions (like heart bursts, follow `+` checkmarks, and tab switches) settle in `120ms`, while sheets and modals decelerate smoothly over `240ms`. Only `transform`, `opacity`, and color are animated.

```yaml
motion:
  state-change:
    duration: 120ms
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

- **Tone of voice:** Direct, energetic, creator-friendly Spanish ("Crea, transmite y hazte viral", "Iniciar sesión", "Crear cuenta"). Avoid stiff corporate phrasing or translated English idioms.
- **Capitalisation:** Sentence case for headings, buttons, and navigation labels (`Para ti`, `En vivo`, `Siguiendo`, `Comunidad`, `Mensajes`, `Perfil`).
- **Numbers:** Compact Spanish notation for engagement counts (`14.2 mil`, `2,000 seguidores`, `1.8 M`) with `tabular-nums` on counters.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Avatar** → `@components/avatar.html` — `avatar-image`, `avatar-editable`
- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
