# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The site serves four audiences, all confirmed:

- **Public and fans**: people who follow Caporales Mi Viejo at the Carnaval de Oruro and folk corsos. They come to watch videos, look at photos and follow the news.
- **Possible new dancers**: people thinking about joining. They need to feel what the group is like and sign up through `/unete`. No dance experience is required.
- **Current members and families**: they check upcoming events, news and the countdown to the Carnaval.
- **Organizers and sponsors**: they judge how serious, how large and how long-standing the group is (figures, history, filiales, rows).

The audience is mostly Bolivian, and the site is in Spanish (`es`, locale `es_BO`).

## Product Purpose

The site is the public home of Caporales Mi Viejo, a Bolivian folk-dance group that dances caporales. It exists to show the group's identity and tradition, keep the agenda and news up to date, and turn interest into sign-ups. Success means people sign up through the form and the public and organizers see the group as a serious, living one.

## Positioning

It belongs to one specific group: its founder, its block guides, its rows (Juchuy, Machos, Machas, Chinas, Cholitas, Juveniles), its costumes, its filiales and its history since 2018. The countdown to the Carnaval de Oruro ties the site to the main date in the group's year. The tagline is "Tradición que danza, pasión que nos une."

## Operating Context

- The Carnaval de Oruro is the center of the group's year. The Entrada Saturday is worked out from the Easter date, and the home page shows a countdown and a "Camino al Carnaval" progress bar.
- Events and corsos (for example the Corso de Corsos in Cochabamba) can be published without a date, which then shows as "Fecha por confirmar". The nearest upcoming event is featured.
- Sign-ups for a specific event go through Web3Forms.
- Videos are on YouTube (embedded with `youtube-nocookie`).

## Capabilities and Constraints

- Angular 22 with standalone components, Signals and no Zone.js. Each route is lazy-loaded. GSAP powers the guides fan and the rows roulette.
- Routes: home, nosotros, historia, galería, multimedia, eventos (+ detail), filiales, indumentaria, noticias (+ detail), únete (`/contacto` redirects there), gracias, and a 404 page.
- All content lives in `public/content/contenido.json`: figures, events, news, history, gallery, videos, filiales, guides, rows, silhouettes and costumes. The owner (the developer) maintains it by editing the JSON or the code. A Decap CMS setup exists in `/admin`, but it is not how the site is maintained today.
- The CSP is strict (`index.html`). Any new external origin (fonts, images, scripts, iframes) must be added to it explicitly.
- `WEB3FORMS_KEY` is still empty in `src/app/core/config.ts`, so the form is not live yet.
- Deployment: Netlify or Vercel, from `dist/browser`, with every route redirected to `index.html`.
- Terminology: *filial*, *fila*, *guía de bloque*, *macho*, *cholita*/*china*, *corso*, *entrada*, *Carnaval de Oruro*.

## Brand Commitments

- Name: **Caporales Mi Viejo** ("Mi Viejo" for short).
- Tagline: "Tradición que danza, pasión que nos une."
- Existing logo: `public/assets/images/Logo.jpg` and `logo-transparent.png`.
- Voice: warm and proud. It addresses the reader as *tú* and speaks of the group as a family ("Sé parte de esta gran familia").
- The Carnaval de Oruro is recognized as a UNESCO Masterpiece of the Oral and Intangible Heritage of Humanity, and the site says so.

## Evidence on Hand

- **Imagery (2026-12-03):** every photo, silhouette and video of doubtful origin was removed at the owner's request. The removed material included a screenshot of another website, images that looked AI-generated, YouTube thumbnails of third-party broadcasts, and a video by another group (Caporales San Simón). The removed files remain in git history (commit ddcaffc).
- What remains: the logo (`Logo.jpg`, `logo-transparent.png`) and the cover video in `public/assets/video/` (original in `media-original/`, not published), which is assumed to be the group's own. `og-default.jpg` comes from that video.
- The site is typographic until the owner supplies their own photos. `image` is optional throughout `contenido.json`. The gallery and videos are empty and show a notice.
- The owner says the text in `contenido.json` is real: guide names, history, news and figures. The figures still need correcting so they agree with each other ("18+ años" against a history that starts in 2018, "4 filiales" against 9 cities listed). They are to be fixed in the content, never filled in with guesses.
- Contact channels: the owner asked to work with sample data for now. Any WhatsApp number or social handle must be clearly marked as sample data (TODO) and must not be published as real.
- There are no testimonials, sponsors or press mentions. Do not invent them.

## Product Principles

1. **The real group comes first.** Real photos, names and dates beat generic folklore imagery.
2. **From pride to sign-up.** Every page should lead naturally to joining or to attending the next event.
3. **Readable by everyone.** Fans, families, new dancers and organizers should find what they need without knowing the site.
4. **Content is data.** Everything that changes lives in `contenido.json`. The design must hold up with empty, missing or long content (events with no date, a single news item, long names).

## Accessibility & Inclusion

- Spanish throughout (`lang="es"`). The existing ARIA labels on the menu, countdown and progress bar must be kept.
- Many visitors are on phones with data plans in Bolivia. The site already serves a lighter video on mobile (480p), and keeping it light is a requirement.
