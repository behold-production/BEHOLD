---
trigger: always_on
---

# Behold Aspire Project Conventions

- **API Resilience**: Background `GET` calls in `frontend/src/services/api.js` should pass `silent: true` and provide cached/verified fallbacks so transient `502`/`504` responses never trigger spurious error toasts on page load. Only user-triggered mutations (`POST`, `PUT`, `DELETE`) should surface error toasts.
- **Vercel Serverless (`api/index.js` & `vercel.json`)**: Keep `/api/health` fast without blocking on `connectDB()`, and keep `backend/src/config/db.js` connection timeouts below Vercel's function timeout. Never hardcode private LAN IPs in `frontend/.env` or production bundles.
- **Brand Palette**: Primary `#0E7490` (hover `#0B5C73`), mobile background `#F8FAFC`, desktop background `#FBF8F1`, primary text `#0E1111`.
- **Verification**: Always run `npm run test --prefix frontend`, `npm run test --prefix backend`, `npm run lint --prefix frontend`, `npm run lint --prefix backend`, and `npm run build --prefix frontend` before committing and pushing to `main`.
