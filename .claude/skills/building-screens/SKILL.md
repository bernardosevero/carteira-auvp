---
name: building-screens
description: >
  Build or change a screen in carteira-auvp: thin page in src/app/(app)/<pt-BR route>, feature
  code in src/features/<area>/ (queries, zod schema, server actions, client components), shadcn/ui,
  mobile-first layout, pt-BR copy, and both light and dark themes. Use when adding a page, a form,
  a dialog, a list, a chip/badge, or any UI change under src/app, src/features or src/components.
---

# Building screens

Next 16 differs from older versions: check `node_modules/next/dist/docs/` before using a routing, caching or form API you have not used here yet.

## Layout of a feature

```
src/app/(app)/<rota-pt-br>/page.tsx      server component: await params/searchParams, call queries, render
src/features/<area>/queries.ts           server reads (Drizzle or loadPortfolio)
src/features/<area>/schema.ts            zod form schema + labels; ActionResult type
src/features/<area>/actions.ts           "use server": requireUser → safeParse → write → revalidatePath
src/features/<area>/<thing>.tsx          components ("use client" only when they need state)
src/components/                          shared pieces (asset chips, theme, app-nav); ui/ is shadcn (contract)
```

## Forms and actions

- Form state is **raw text** (`z.input`): numbers typed as strings, parsed with `parseDecimal` (accepts `1.234,5` and `13.41`). Empty string = `null` for optional fields.
- Client: `react-hook-form` + `zodResolver(schema)`; on submit send `form.getValues()` (raw) — the action re-parses with the same schema, so validation lives in one place.
- Action: `await requireUser()`, `schema.safeParse`, return `{ ok: false, error: issues[0].message }` for user errors, catch unique violations (`23505`) with a friendly pt-BR message, `revalidatePath("/", "layout")`, return `{ ok: true }`.
- Feedback with `toast.success` / `toast.error` (sonner). Error messages are pt-BR and tested in the schema test.
- Schema tests (`schema.test.ts`) cover normalization and each error message.

## UI rules

- **Mobile first.** The e2e suite runs on a Pixel 7 viewport. Lay out for the phone; widen with `md:`. Bottom nav covers ~80px: pages already get `pb-24`.
- **Theme tokens only** for app colors (`bg-background`, `text-muted-foreground`, `border`, `bg-muted`); status colors pair a light and a `dark:` variant. User colors (class `color`) are inline `style`, with text kept in the foreground color for contrast; new palette colors need ≥ 3:1 against both white and `#0a0a0a`.
- Theme: `next-themes` (`ThemeProvider` in `src/app/layout.tsx`, `<html suppressHydrationWarning>`), toggle in the app header.
- Lists: `<ul>` of `<li aria-label={ticker or name}>` — the e2e tests address rows by that name. Never nest an `<a>` inside another `<a>`: put secondary links (e.g. the AUVP icon) as siblings of the row link.
- Icon-only buttons/links need an `aria-label` that does **not** contain the row's name (Playwright matches names by substring, so "Abrir ITSA4…" would collide with the "ITSA4" row link). Put specifics in `title`.
- Display values with `formatBRL`, `formatPct`, `formatPp`, `formatQuantity` (strips float noise: `4.000000000000001` → `4`).
- Copy is pt-BR; identifiers, props and test ids are English.

## Check

- A new page gets an e2e spec that starts with `// covers: /<route>`; `npm run e2e:covers` fails otherwise.
- Pages never import `@/db` or `drizzle-orm` (lint): read through a query in `src/features/<area>/queries.ts`.
- `npm run format:check && npm run lint && npm run typecheck && npm run test:coverage`, e2e for the flow (`/writing-e2e-tests`), and phone screenshots in light and dark before calling it done.

## Definition of done

- [ ] The page only reads params, calls a feature query and renders a feature component.
- [ ] Writes go through a server action: `requireUser()`, zod `safeParse`, `revalidatePath`, `ActionResult`.
- [ ] Copy is pt-BR; identifiers, props and test ids are English.
- [ ] Works on a phone viewport first, and in both light and dark themes (screenshots looked at).
- [ ] Rows and controls have unique accessible names; icon-only controls have an `aria-label`.
- [ ] An e2e spec with `// covers: /<route>` exercises the flow, and the checks above are green.
