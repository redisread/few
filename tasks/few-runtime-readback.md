# Few runtime provider readback

Checked: 2026-12-31 UTC. This record contains non-secret resource metadata and validation results. No credentials are stored here.

## Few production resources

- Worker target: `few`.
- D1: `few`, UUID `fe1189c9-a557-4f0c-9537-b011c9706b1a`.
- D1 source backup: old `palette` database UUID `f49b1de6-dd2f-49be-a31f-5bf05e37f59a`; export size 248.6 KB; SHA-256 `bc98a9244a2944024568d580ad02c2554d44031c69cf53c53c412b4ad7360f6b`.
- D1 import validation: 22 tables, 949 rows, 36 indexes and 5 triggers; per-table counts matched; foreign-key violations: 0.
- R2: private Standard bucket `few-images`, public access disabled.
- R2 copy validation: 139 objects, 41,701,734 bytes; missing 0, extra 0, size/ETag/Content-Type mismatches 0.

The detailed D1 export and R2 manifest remain outside Git in the operator evidence store.

## DNS and Resend

Cloudflare zone: `jiahongw.com`, zone ID `f9692edb7019617e2c0ccaf292c76515`.

- `resend._domainkey.few.jiahongw.com`: Resend-provided TXT record was written and verified.
- `rsend.few.jiahongw.com`: CNAME to `rsend-apne1.forge.rmta.net`.
- `send.few.jiahongw.com`: CNAME to `send.forge.rmta.net`.
- Resend domain `few.jiahongw.com`: Verified / Resend Forge Ready, domain ID `156c33c9-c2da-4306-86fa-668a5860656a`, region Tokyo (`ap-northeast-1`).
- The `few-production` Resend API key is created with Sending access limited to `few.jiahongw.com`; its value is intentionally omitted and must be injected only through the approved secret channel.

## Public Apple / Google readback

The public checks were saved outside the repository at `/tmp/few-runtime-readback/platforms.json`.

- Apple lookup returned `resultCount: 0` for `com.jiahongw.few.nsh` and `com.jiahongw.few.nsh.dev`.
- Google Play returned HTTP 404 for `com.jiahongw.few.nsh` and `com.jiahongw.few.nsh.dev`.

Public absence is not proof of ownership. App Store Connect and Play Console must confirm bundle/package ownership and signing availability before native release.

## Cutover evidence

- The old `palette` Worker route and production build trigger were frozen as rollback baseline before merging the Few-only code.
- The formal Few configuration is now in `wrangler.jsonc`; it binds Worker `few`, D1 `few`, R2 `few-images`, route `few.jiahongw.com`, `APP_URL` `https://few.jiahongw.com`, and the Few sender address.
- Secrets are intentionally absent from Git and must be injected through the approved secret channel after the Resend key verification is complete.
