# Few runtime provider readback

Checked: 2026-12-31 UTC. This is a read-only preparation record; no resource or production write was performed.

## Public DNS / mail-domain readback

The result was obtained through Cloudflare public DoH (`https://cloudflare-dns.com/dns-query`) and saved outside the repository at `/tmp/few-runtime-readback/dns.json`.

- `few.jiahongw.com`: NXDOMAIN.
- `send.few.jiahongw.com`: NXDOMAIN.
- `palette.jiahongw.com`: Cloudflare A records `172.67.186.195` and `104.21.36.65`.
- `send.palette.jiahongw.com`: CNAME `send.forge.rmta.net.`.

This confirms that the proposed Few host and mail subdomain are not publicly published through this resolver. It does not prove Cloudflare custom-domain, DNS write, TLS certificate, Resend domain ownership, or sender availability.

## Public Apple / Google readback

The public checks were saved outside the repository at `/tmp/few-runtime-readback/platforms.json`.

- Apple lookup returned `resultCount: 0` for `com.jiahongw.few.nsh` and `com.jiahongw.few.nsh.dev`.
- Google Play returned HTTP 404 for `com.jiahongw.few.nsh` and `com.jiahongw.few.nsh.dev`.

Public absence is not proof of ownership or availability. App Store Connect and Play Console must confirm bundle/package ownership and signing availability before native release.

## Cloudflare / Resend access

The available Cloudflare MCP session was attempted read-only and refused:

- Worker listing: missing `workers-scripts.read`.
- Zone/DNS listing: missing `zone.read`.
- D1 and R2 metadata: the same connection does not have the required `d1.*` / `workers-r2.*` scopes.
- Resend: no operator credentials are available in this agent session.

Therefore this record intentionally leaves Worker versions/routes, D1 metadata/counts, R2 settings/object manifest, TLS details, Resend verification, and current secret metadata unfilled. An operator with the required read scopes must run the commands in `tasks/few-runtime-inventory.md` and attach the resulting checksums before resource creation or cutover.
