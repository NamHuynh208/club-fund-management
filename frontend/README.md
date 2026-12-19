# Frontend: Quỹ CLB

A React 19 + Vite + TypeScript + Tailwind 4 SPA. See [../README.md](../README.md)
for the project overview and [../DEPLOY.md](../DEPLOY.md) for deployment.

```bash
npm install
npm run dev       # dev server :5173, proxy /api -> localhost:8000
npm run build     # typecheck + production build into dist/
```

- `src/lib/config.ts` reads `/clubconfig.json` (club name, brand color).
  Customize it by editing `public/clubconfig.json`, no code changes needed.
- Shared components live in `src/components/ui.tsx` (buttons, cards, badges,
  tables...). The style is flat and green, with no rounded corners or gradients
  (CSS variables `--brand-*` in `src/index.css`).
