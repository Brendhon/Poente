# Page Override — Login (`/login`)

Screen-specific visual rules extending [../MASTER.md](../MASTER.md) for `SignInPage`.

- **Desktop (`lg` and up):** 12-column editorial split (`lg:col-span-7` brand headline in `Lora` +
  decorative `TravelJournalPreview` showcasing Poente's real category tokens through tonal fills
  without nested hard borders; `lg:col-span-5` calm `.poente-glass-surface` auth card with
  `border-subtle`).
- **Mobile (`390x844`):** Hide the decorative `TravelJournalPreview` so the compact header, headline,
  and Google Sign-In CTA remain immediately reachable above the fold with zero horizontal overflow.
- **Google Identity Services button:** Render with `theme: 'filled_black'`, `shape: 'pill'`,
  `size: 'large'`, `locale: 'pt-BR'`, wrapped in `style={{ colorScheme: 'light' }}` to avoid
  Chromium's white iframe halo on dark surfaces.
- **Language selector:** compact `LanguageSelect` (`w-44`) on the right of the header; the
  "Planejador de viagens" tagline beside it is hidden below `sm` so the header fits at `390px`.
- **Deep-link redirect cue:** When `?next=...` resolves to a non-root path, display a subtle tonal
  notice inside the card confirming the user will return to their requested route after sign-in.
