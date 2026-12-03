---
name: Caporales Mi Viejo
description: Tradición que danza, pasión que nos une.
colors:
  ambar-de-fogata: "#d97943"
  ambar-de-fogata-claro: "#ee9a6c"
  noche-de-entrada: "#090807"
  noche-de-entrada-alt: "#0d0c0b"
  carbon-de-tarjeta: "#131110"
  barro-tostado: "#241a14"
  brasa-honda: "#3a1f12"
  tinta-sobre-ambar: "#140c08"
  hueso: "#ffffff"
  hueso-suave: "#ffffffb8"
  linea-tenue: "#ffffff1a"
  verde-en-vivo: "#6fd38a"
  rojo-aviso: "#e5675b"
typography:
  display:
    fontFamily: "'Oswald Variable', Oswald, Impact, sans-serif"
    fontSize: "clamp(3rem, 8vw, 6.5rem)"
    fontWeight: 700
    lineHeight: 0.9
    letterSpacing: "-0.01em"
  display-detail:
    fontFamily: "'Oswald Variable', Oswald, Impact, sans-serif"
    fontSize: "clamp(2.8rem, 7vw, 5.5rem)"
    fontWeight: 700
    lineHeight: 0.92
    letterSpacing: "-0.01em"
  numeral:
    fontFamily: "'Oswald Variable', Oswald, Impact, sans-serif"
    fontSize: "clamp(1.6rem, 9vw, 2.4rem)"
    fontWeight: 700
    lineHeight: 0.9
  headline:
    fontFamily: "'Oswald Variable', Oswald, Impact, sans-serif"
    fontSize: "clamp(2.4rem, 5vw, 4.2rem)"
    fontWeight: 700
    lineHeight: 0.92
    letterSpacing: "-0.01em"
  title-lg:
    fontFamily: "'Oswald Variable', Oswald, Impact, sans-serif"
    fontSize: "clamp(1.8rem, 3vw, 2.5rem)"
    fontWeight: 700
    lineHeight: 1
  title:
    fontFamily: "'Oswald Variable', Oswald, Impact, sans-serif"
    fontSize: "clamp(1.5rem, 2.4vw, 2rem)"
    fontWeight: 700
    lineHeight: 1.05
  title-sm:
    fontFamily: "'Oswald Variable', Oswald, Impact, sans-serif"
    fontSize: "1.6rem"
    fontWeight: 700
    lineHeight: 1
  accent:
    fontFamily: "'Cormorant Garamond Variable', 'Cormorant Garamond', Georgia, serif"
    fontSize: "1.08em"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.01em"
  lead:
    fontFamily: "'Cormorant Garamond Variable', 'Cormorant Garamond', Georgia, serif"
    fontSize: "clamp(1.1rem, 1.6vw, 1.25rem)"
    fontWeight: 400
    lineHeight: 1.6
  lead-lg:
    fontFamily: "'Cormorant Garamond Variable', 'Cormorant Garamond', Georgia, serif"
    fontSize: "clamp(1.35rem, 2.2vw, 1.65rem)"
    fontWeight: 400
    lineHeight: 1.45
  reading:
    fontFamily: "'Cormorant Garamond Variable', 'Cormorant Garamond', Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.75
  body-lg:
    fontFamily: "'Cormorant Garamond Variable', 'Cormorant Garamond', Georgia, serif"
    fontSize: "1.15rem"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "'Cormorant Garamond Variable', 'Cormorant Garamond', Georgia, serif"
    fontSize: "1.05rem"
    fontWeight: 400
    lineHeight: 1.6
  ui:
    fontFamily: "'Montserrat Variable', Montserrat, system-ui, sans-serif"
    fontSize: "0.9rem"
    fontWeight: 650
    lineHeight: 1
    letterSpacing: "0.035em"
  ui-sm:
    fontFamily: "'Montserrat Variable', Montserrat, system-ui, sans-serif"
    fontSize: "0.8rem"
    fontWeight: 650
    lineHeight: 1.3
    letterSpacing: "0.03em"
  label:
    fontFamily: "'Montserrat Variable', Montserrat, system-ui, sans-serif"
    fontSize: "0.72rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0.2em"
rounded:
  sm: "0.4rem"
  tile: "0.9rem"
  md: "1rem"
  lg: "1.25rem"
  card: "1.5rem"
  xl: "2rem"
  pill: "999px"
spacing:
  gutter: "1.25rem"
  grid-gap: "clamp(1rem, 2vw, 1.5rem)"
  card-pad: "clamp(1.25rem, 2.5vw, 1.75rem)"
  card-pad-lg: "clamp(1.5rem, 4vw, 3rem)"
  section: "clamp(3.5rem, 6vw, 5.5rem)"
  container: "72rem"
components:
  button-primary:
    backgroundColor: "{colors.ambar-de-fogata}"
    textColor: "{colors.tinta-sobre-ambar}"
    typography: "{typography.ui}"
    rounded: "{rounded.pill}"
    padding: "0.75rem 1.6rem"
    height: "3.1rem"
  button-primary-hover:
    backgroundColor: "{colors.ambar-de-fogata-claro}"
    textColor: "{colors.tinta-sobre-ambar}"
  button-ghost:
    backgroundColor: "#0a080766"
    textColor: "{colors.hueso}"
    typography: "{typography.ui}"
    rounded: "{rounded.pill}"
    padding: "0.75rem 1.6rem"
    height: "3.1rem"
  button-ghost-hover:
    textColor: "{colors.ambar-de-fogata-claro}"
  card:
    backgroundColor: "{colors.carbon-de-tarjeta}"
    textColor: "{colors.hueso}"
    rounded: "{rounded.card}"
    padding: "{spacing.card-pad}"
  input:
    backgroundColor: "{colors.noche-de-entrada}"
    textColor: "{colors.hueso}"
    rounded: "{rounded.md}"
    padding: "0.8rem 1rem"
    height: "3.1rem"
  chip:
    backgroundColor: "#0a080799"
    textColor: "{colors.hueso}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0.4rem 0.85rem"
  nav-link-active:
    backgroundColor: "{colors.ambar-de-fogata}"
    textColor: "{colors.tinta-sobre-ambar}"
    rounded: "{rounded.pill}"
    padding: "0.6rem 1rem"
  round-button:
    backgroundColor: "#0a0807aa"
    textColor: "{colors.hueso}"
    rounded: "{rounded.pill}"
    size: "3rem"
---

# Design System: Caporales Mi Viejo

## Overview

**Creative North Star: "Bronce y Cascabel"**

The system takes its cue from the caporal's costume at night: dark cloth, and on it the polished metal of the boots and bells catching the light. The page is a near-black stage (Noche de Entrada) with a single warm metal, Ámbar de Fogata, standing in for the bronze. Copper never fills the page. It shows up where the eye should land: the next action, the active nav link, the kicker line, the date on a ticket, the highlighted word in a heading.

Typography sounds like the dance: Oswald in heavy uppercase for the beat of the steps, and Cormorant Garamond italic in copper for the one word that sings ("Carnaval de *Oruro*", "Únete a *la familia*"). Montserrat handles the small, tightly tracked labels, like the stitching on a costume. Real photography of the group carries the emotion, behind dark gradients that keep the text readable.

The direction the owner set is **sober and elegant**: let the photography and the type do the work. Motion is limited to one-time entrances (hero copy, reveals on scroll, the count-up of the figures) and direct feedback to the visitor. Nothing loops forever except the muted hero video, which sits behind a still poster and is skipped with reduced motion or data saving. Anything that advances on its own, like the news carousel, has a visible pause button, pauses under the cursor or focus, and stops for good once someone touches it.

**Key Characteristics:**
- A dark, warm stage. Never pure black (#000) as a surface, and never light sections.
- One metal: Ámbar de Fogata is the only accent hue. Green and red appear only as status.
- Heavy uppercase Oswald headings with a copper Cormorant italic word.
- Generously rounded shapes: pill buttons and chips, 1.5rem cards.
- Real group photography with dark gradient overlays and a slow zoom on hover.
- Ticket-style event cards (perforation and notches on the card, a flat copper stub on the featured event) as the signature component.

## Colors

A warm near-black stage lit by one copper metal, with bone-white text at different opacities.

### Primary
- **Ámbar de Fogata** (#d97943): the system's only metal. Primary buttons, the active nav link, kickers and their line, focus outline, ticket dates and stubs, the highlighted italic word in headings, the countdown labels, text selection.
- **Ámbar de Fogata claro** (#ee9a6c): the hover state of anything copper (buttons, text links, card titles on hover) and the labels in fact lists.

### Neutral
- **Noche de Entrada** (#090807): the page background and default sections, input backgrounds, the color photo overlays fade into.
- **Noche de Entrada alt** (#0d0c0b): alternating sections (`section-alt`) and the join call to action. The step from the base background is deliberately tiny.
- **Carbón de Tarjeta** (#131110): the surface of cards and event cards.
- **Barro Tostado** (#241a14): the placeholder behind images while they load.
- **Brasa Honda** (#3a1f12): the dark end of copper. Accent-card gradients and the warm radial background of the figures band.
- **Tinta sobre Ámbar** (#140c08): text and icons placed on copper.
- **Hueso** (#ffffff) with its opacities: headings at full strength. Body text uses Hueso suave (#ffffffb8, about 72%). Secondary text sits between about 60% and 85%.
- **Línea Tenue** (#ffffff1a): dividers, section borders, separators inside cards. Card borders go up to about #ffffff1f and ghost buttons to #ffffff40.

### Status
- **Verde en Vivo** (#6fd38a): only for live or open status (status dot, live chip, "inscripción abierta").
- **Rojo Aviso** (#e5675b): only for errors on fields and forms.

### Named Rules
**The One Metal Rule.** Ámbar de Fogata is the only accent hue. Any new color that isn't a status color is a mistake. Copper takes up a small share of each screen; it marks, it doesn't fill.

**The Warm Darkness Rule.** Every dark surface carries a hint of brown (#090807, #0d0c0b, #131110). Cool grays and pure black as a background are not allowed.

## Typography

**Display Font:** Oswald Variable (fallback Impact, sans-serif)
**Accent and Reading Font:** Cormorant Garamond Variable, italic included (fallback Georgia, serif)
**Label/UI Font:** Montserrat Variable (fallback system-ui, sans-serif)

**Character:** the stamp of the steps against the lyricism of the tradition. Oswald is upright and percussive; Cormorant brings the warm voice; Montserrat lays them out precisely.

### Hierarchy
Every size in the code is one of these steps. A new size means a new role here first.

- **Display** (Oswald 700, clamp(3rem, 8vw, 6.5rem), line-height 0.85–0.9, uppercase): the h1 in the home hero, the internal page heroes and the /noticias masthead.
- **Display detail** (Oswald 700, clamp(2.8rem, 7vw, 5.5rem), line-height 0.92, uppercase): the h1 on event detail pages and on the 404 and thank-you messages.
- **Headline** (Oswald 700, clamp(2.4rem, 5vw, 4.2rem), line-height 0.92–0.95, uppercase): section titles, the countdown title, the join call to action, the form aside, the featured event, the selected row in /nosotros, and the lead story and article h1 in /noticias. The middle value may be lowered (4vw) where the column is narrow; the two endpoints stay.
- **Title large** (Oswald 700, clamp(1.8rem, 3vw, 2.5rem), line-height 1, uppercase): titles in padded cards and the news carousel.
- **Title** (Oswald 700, clamp(1.5rem, 2.4vw, 2rem), line-height 1.05, uppercase): card titles, timeline titles, guide names, and the story grid in /noticias.
- **Title small** (Oswald 700, 1.6rem, line-height 1, uppercase): event card titles and empty-state headings.
- **List title** (Oswald 500, 1.15rem, line-height 1.2, uppercase, +0.01em): headline lists in /noticias ("Lo más reciente", the related-news column). Oswald at reading size; never Cormorant for a headline.
- **Numeral** (Oswald 700, tabular figures): countdown digits at clamp(2.4rem, min(7vw, 9vh), 4.8rem), falling to clamp(1.6rem, 9vw, 2.4rem) on phones. Figures and the ticket day use the same face.
- **Accent** (Cormorant 500 italic, 1.08em of its heading, copper, no uppercase): the one highlighted word inside an h1 or h2.
- **Lead large** (Cormorant 400, clamp(1.35rem, 2.2vw, 1.65rem), line-height 1.45): the intro next to a large section heading.
- **Lead** (Cormorant 400, clamp(1.1rem, 1.6vw, 1.25rem), line-height 1.6, Hueso suave): introductions under headings, at most about 34–38rem wide. The home hero uses it too.
- **Reading** (Cormorant 400, 1.25rem, line-height 1.75, 42rem measure): the body of a news article. It drops to 1.15rem on phones.
- **Body large** (Cormorant 400, 1.15rem, line-height 1.55–1.65): empty states, the selected row, section intros.
- **Body** (Cormorant 400, 1.05rem, line-height 1.5–1.6): descriptions in cards, the timeline and details. The interface itself (forms, nav, buttons) uses Montserrat.
- **UI** (Montserrat 650, 0.9rem, letter-spacing 0.035em): buttons, mobile nav, text links, form labels.
- **UI small** (Montserrat 600–700, 0.8rem): desktop nav, the header button, row tabs, and news metadata (byline, breadcrumbs, dates).
- **Label** (Montserrat 700–900, 0.72rem, letter-spacing 0.06–0.2em, uppercase): kickers, chips, badges, fact labels, countdown units, ticket labels, news categories. **0.72rem (about 11.5px) is the floor.** No text on the site goes below it. Where a label does not fit at that size, abbreviate it (the countdown shows "min" and "seg" below 480px and keeps the full word for screen readers) instead of shrinking it.

### Named Rules
**The Single Song Rule.** Each h1 or h2 gets at most one fragment in Cormorant italic. It is the word that matters, never decoration across the whole heading.

**The Serif Reads Rule.** Continuous text (leads, descriptions, news) goes in Cormorant. Montserrat is reserved for the interface and labels; it is not used for paragraphs.

**The One Masthead Rule.** No page gets its own type system. /noticias reads as a newspaper through its layout (rules, columns, categories, the drop cap), not through a different headline face: its headlines are Oswald like the rest of the site, and Cormorant stays for the dek and the body.

## Layout

- **Container:** centered, `min(100% - 2.5rem, 72rem)`. Below 600px the side margin drops to 1rem.
- **Sections:** full width, separated by a 1px Línea Tenue top border, alternating Noche de Entrada and its alt shade. Vertical padding is clamp(3.5rem, 6vw, 5.5rem).
- **Section head:** kicker plus a large title on the left and the intro (lead plus a link) on the right, aligned to the baseline. It wraps on narrow screens.
- **Page hero:** each internal page carries its own kicker saying what the page holds ("Agenda y corsos", "Línea de tiempo"), never the group's name again. With no photo it is typographic and short; on phones (600px and below) it takes at most 50svh.
- **Plain lists:** content that is not a link (the filiales) is a ruled list in Oswald, with no cards, icons, numbering or hover. Hover is reserved for what can be clicked.
- **Closing call:** every content page (all except the form, the thank-you page and /noticias) ends with the join call to action.
- **Grids:** 2, 3 and 4 columns with a fluid gap of clamp(1rem, 2vw, 1.5rem). At 960px four columns become two; at 700px two and three columns become one.
- **Heroes:** the home hero fills 100svh with centered content. Internal heroes are clamp(26rem, 62vh, 36rem) tall, with the content aligned to the bottom left over the photo.
- **Detail pages:** an image up to 34rem tall, then the body pulled up by -6rem over it, at most 52rem wide.
- **Header:** fixed. It starts as a gradient over the hero and becomes solid with blur on scroll. Below 1180px the pill nav gives way to the menu button; below 480px the header button is hidden.
- **Rhythm:** wide gaps between sections, tight gaps inside components (0.5–1.1rem). Card padding is clamp(1.25rem, 2.5vw, 1.75rem).

## Elevation & Depth

Depth comes from three sources: deep, soft black shadows that pull a card off the background without a visible edge; translucent layers with `backdrop-filter` for things floating over photos (header, nav, chips, badges); and copper glows reserved for the element that is active or about to be pressed.

### Shadow Vocabulary
- **Card shadow** (`box-shadow: 0 2rem 3.5rem -2.5rem #000`): the default for cards.
- **Event card hover** (`box-shadow: 0 2rem 3rem -1.5rem #d979433d`): event card hover, together with translateY(-6px).
- **Primary button glow** (`box-shadow: 0 .5rem 1.25rem #d9794340`, hover `0 .7rem 1.6rem #d9794359`): primary buttons only.
- **Floating menu** (`box-shadow: 0 1.5rem 3rem #000a`): the "more" dropdown in the nav.
- **Solid header** (`box-shadow: 0 1px 0 #ffffff14, 0 1rem 2rem -1.5rem #000`): the header once it turns solid on scroll.
- **Focus ring** (`outline: 2px solid #d97943; outline-offset: 3px`, inputs `box-shadow: 0 0 0 4px #d9794326`).

### Named Rules
**The Glow Is Earned Rule.** A copper glow marks only the main action, the active state or the focus. Under the sober and elegant direction, no glows, shimmers or infinite animations are added. Nothing on the page loops forever except the muted hero video; motion is a one-time entrance or a direct answer to the visitor.

## Shapes

Generous, soft curves, like stitched trim. Interactive controls (buttons, chips, nav, menu button, arrows) are pills or circles (999px / 50%). Containers step through the scale: cards and the map at 1.5rem, the countdown at 2rem, event cards and count units at 1.25rem, inputs at 1rem, icon tiles at 0.9rem, and small tags over images at 0.4rem. Borders are always 1px Hueso at low opacity (#ffffff1a–#ffffff40). The signature cuts are the ticket ones: a dashed perforation with circular notches cut out in the section's background color (`--notch`), and the flat copper stub of the featured event.

## Components

### Buttons
Confident pills with a small lift when you approach them.
- **Shape:** full pill (999px), minimum height 3.1rem.
- **Primary:** Ámbar de Fogata background, Tinta sobre Ámbar text, Montserrat 650 at 0.9rem, padding 0.75rem 1.6rem, a soft copper glow.
- **Hover / Focus:** translateY(-2px), background moves to Ámbar claro, the arrow icon slides 3px. Transitions take 0.2s. Focus uses the 2px copper outline.
- **Ghost:** a 25% Hueso border over a translucent dark background; on hover the border turns copper and the text Ámbar claro.
- **Compact:** the header and event-card buttons drop to 2.4–2.6rem and 0.78–0.8rem.
- **Disabled / sending:** opacity 0.6 and a `wait` cursor, with no lift.

### Text links
Copper, Montserrat 750 at 0.9rem, with a trailing arrow. On hover the gap grows from 0.5rem to 0.8rem and the color lightens.

### Chips and badges
- **Style:** pills with a #ffffff26–2e border over a translucent dark background with 8px blur, Montserrat 800 at 0.72rem, uppercase, tracking 0.12–0.14em.
- **Live variant:** a green border and text with a glowing status dot, for open sign-ups.

### Cards / Containers
- **Corner Style:** 1.5rem.
- **Background:** Carbón de Tarjeta. The accent variant uses a gradient from Brasa Honda to #1a110c.
- **Shadow Strategy:** the card shadow (see Elevation).
- **Border:** 1px #ffffff1f, which turns copper at 40% on hover.
- **Media:** 4:3 (or 1:1) with a Barro Tostado placeholder. The photo zooms slowly to 1.05 on hover (0.9s, standard ease).
- **Internal Padding:** clamp(1.25rem, 2.5vw, 1.75rem). Large cards use clamp(1.5rem, 4vw, 3rem).
- **Foot:** a separator line and an uppercase label at about 55% opacity.

### Inputs / Fields
- **Style:** Noche de Entrada background, a 1px #ffffff26 border, 1rem radius, minimum height 3.1rem, labels above in Montserrat 650 at 0.9rem.
- **Focus:** the border turns copper plus a 4px copper ring at 15%, with no outline.
- **Error:** the border turns Rojo Aviso (`:user-invalid`). The error message is a box with a red border and background at low opacity and text in #ffc9c2.
- **Checkbox:** `accent-color` copper.

### Navigation
- **Desktop:** a pill floating in the center of the header, with a translucent background and 18px blur. Links in Montserrat 650 at 0.8rem and 80% Hueso. Hover uses a white background at 8%; the active link is a solid copper pill with dark text. "Más" opens a dropdown panel with a 1.1rem radius.
- **Mobile (<1180px):** a pill "Menú" button whose copper two-line icon becomes an X. The panel drops in two columns of outlined pills; the active one has a copper border and text. The sign-up button takes the full width at the end.
- **Footer:** three columns of links under copper kickers, the logo with the name in Oswald and the tagline in Cormorant italic.

### Event ticket (signature component)
The billboard for events, styled after a box-office ticket.
- **Featured:** a large card with chips, the title in Oswald, the description, a fact list (date and place) and the actions. With a photo, the poster sits beside the text, upright. When the date is confirmed, a flat **copper stub** on the right shows the day in large Oswald and the month and weekday; below 860px it becomes a strip under the content. No barcode, notches, perforation, ribbon or blurred backdrop.
- **Card:** a 16:11 photo with a category tag and a copper date block, a perforation with side notches, then the body with icon-led facts and a foot with status and button.
- **No date:** "Fecha por confirmar" is said once, in the fact list. The featured card drops its stub and the card drops its date block; nothing shows a placeholder date.

### Countdown to Carnaval
A card with a 2rem radius over the hero video, with a still 1px copper border. The units are rounded boxes with large solid white Oswald numbers and copper labels, plus a copper progress bar labeled "Camino al Carnaval". It is the single most decorated piece in the system.

### Typographic fallback (no photo)
Every component treats `image` as optional and has a typographic version that holds up without photos:
- **Internal heroes** become shorter (`page-hero-plain`) on Noche de Entrada, with a faint Brasa Honda warmth in the top corner.
- **The ticket** keeps the flat copper stub when the date is confirmed. The card header becomes a row with the category chip and the date block.
- **The timeline** is a ruled chronicle: each milestone is a row with a top rule, the year in large Oswald copper on the left and the title and Cormorant text on the right (stacked on phones). It does not depend on scroll; a photo, when there is one, shows in full color under the text.
- **The news carousel** becomes shorter and text-only.
- **/nosotros**:
  - **Founder:** a name plate with a 2px copper top rule.
  - **Guides:** columns separated by a hairline, not cards.
  - **Rows:** accessible pill tabs with a centred panel.

When there is no photo, the type carries the page; nothing stands in for the missing image.

## Do's and Don'ts

### Do:
- **Do** keep Ámbar de Fogata (#d97943) as the only accent, and use it to mark the action or the key data point.
- **Do** write headings in uppercase Oswald 700, with at most one word in copper Cormorant italic.
- **Do** put continuous text in Cormorant with Hueso suave (#ffffffb8), and labels in uppercase, tracked Montserrat.
- **Do** use only verified photos of the group, under dark gradient overlays that fade into Noche de Entrada. With no photo, use the typographic version, never a placeholder.
- **Do** keep interactive controls as pills (999px) and containers on the radius scale (1–2rem).
- **Do** reuse the existing tokens (`--brand`, `--ink`, `--card-bg`, `--line`, `--radius`, `--ease`) instead of new hex values.
- **Do** keep honoring `prefers-reduced-motion`; the global stylesheet already turns off animations and reveals.
- **Do** prefer restraint: one clear hover (border, a short lift or the photo's zoom), not several stacked effects.

### Don't:
- **Don't** add new accent hues. Green and red are only for status.
- **Don't** use pure black (#000) or cool grays as surfaces, and don't create light sections.
- **Don't** add glows, animated gradients, shimmers, gradient text or infinite loops, and don't make anything advance on its own without a visible pause.
- **Don't** write paragraphs in Montserrat or in uppercase.
- **Don't** use generic folklore photography or illustrations where a real photo of the group should go.
- **Don't** use sharp corners on buttons or chips, or radii outside the scale.
