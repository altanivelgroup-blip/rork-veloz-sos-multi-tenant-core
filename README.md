<p align="center">
  <img src="web-veloz-sos/public/icon.png" alt="Veloz SOS Multi-Tenant Core" width="128" height="128">
</p>

<h1 align="center">Veloz SOS Multi-Tenant Core</h1>

<p align="center"><a href="https://rork.com/"><img src="https://rork.com/made-with-rork.svg" alt="Made with Rork"></a> · <a href="https://veloz-sos-multi-tenant-core.rork.app/">Veloz SOS</a></p>

<p align="center">Veloz SOS is a web app.</p>

## Apps

- Veloz SOS (Web) · [web\-veloz\-sos/](web-veloz-sos/)

## Run locally

```sh
cd 'web-veloz-sos'
bun install
bun run dev
```

## Deploy on Vercel

Use the existing Vercel project with **Root Directory** `web-veloz-sos` and
**Framework Preset** **TanStack Start**. The build command is `bun run build`;
leave the output directory automatic. Nitro builds the server routes as Vercel
Functions and serves the client assets. Do not deploy only `dist/client`: the
app also needs server rendering and API routes.

The same code also serves https://veloz-sos-multi-tenant-core.rork.app/ as a Cloudflare Worker;
`vite.config.ts` picks the Vercel build only when Vercel runs it.

`vite.config.ts` forces `jose`, `jwks-rsa` and `firebase-admin` to bundle into the
Vercel server output (`ssr.noExternal` + Nitro `noExternals`). Left external, jwks-rsa's
CommonJS `require()` of the ESM-only `jose` crashes every page load with `ERR_REQUIRE_ESM`
(HTTP 500). Do not remove those lists, and do not rely on `NODE_OPTIONS`.

**Required on Vercel:** `SUPABASE_SERVICE_ROLE_KEY` (secret, Production and Preview). Without it guest SOS,
dispatch and vendor registration fail there. Copy it from the project's environment variables in Rork.

Configure environment variables separately for Production and Preview. Server
code reads unprefixed secrets from `process.env`; only public browser settings
may use `VITE_` or `EXPO_PUBLIC_` prefixes. Do not commit credentials.

A pull request creates a preview without replacing production. Before merging,
verify `/`, a nested page, and `/api/integrations-status` in that preview.
