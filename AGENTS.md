<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Account cover rules live in src/lib/brands/*.ts, condensed from the original Skill files kept in src/skills/; update both together. Why: the Skill files are the source of truth.
- Fixed account logos are composited client-side onto the generated image (src/lib/compose-cover.ts), never drawn by the model. Why: the Skill forbids AI-redrawn logos.
- Account visual rules and per-column footer copy stay server-only: the browser imports src/lib/brands/public.ts (names, categories, logo flag) and never src/lib/brands/index.ts or prompt-builder, and no API response returns the built prompt. Why: the rules are a proprietary asset and must not render on the page or ship in the client bundle.
- Flowcharts use a lazy client-only editor at /flowchart and a shared nodes/edges model with Dagre layout; only explicit generation parses input. Why: the cover module remains independent and mode changes cannot overwrite edits.
- Flowchart canvas and data-driven SVG/PNG export share geometry, label wrapping, and scoped CSS palette tokens. Why: all nodes and edges export with real vector text and padded bounds regardless of viewport zoom.
- GPT image flowcharts use a separate public server route with the existing third-party image configuration; prompt helpers are server-only and JPG conversion is browser-side. Why: credentials remain private and native image libraries are unsupported on the hosted runtime.
- Flowchart image delivery stays server-side, preferring inline data, with bounded safe redirects and download-only retries; credentials are sent only to the configured provider origin and logs exclude signed URLs. Why: avoid leaked keys, extra generation charges and opaque transient delivery failures.
- Both flowchart engines stay mounted with independent state, with image generation selected initially. Why: switching engines must not discard structured edits or generated images.
- Video-channel backgrounds use independent server-only rules and an image-edits endpoint with real multipart references; final sizing and video-overlay previews run in browser canvas. Why: preserve the other modules and never misrepresent reference usage or generate a second simulation image.
- Background review screenshots and video frames remain browser-only, separate from model references and final PNG; only explicit manual top-space confirmation gates optional date/place text. Why: platform UI cannot be inferred from a video rectangle or advertised as automatically verified.
- Background uploads share count, byte and header-based dimension validation between browser and server; the server bounds streamed JSON before decoding and sends ordered KV arrays (legacy single KV supported) before other references. Why: reject oversized requests early and preserve all reference images and precedence.
- Custom accounts use validated browser-local text settings and explicit server-side generic prompts; built-in identity collisions are rejected and built-in profiles remain immutable. Why: allow no-login customization without replacing proprietary account rules or persisting image data.
- Script drafts, versions and knowledge are owner-scoped database rows; public templates are immutable bases with per-user editable copies, and private account/quality rules are server-only database records. Why: public navigation must not expose private writing or allow another user to overwrite it.
- Script generation uses an authenticated dedicated text endpoint and browser-side document parsing; cover handoff is one-shot validated session storage. Why: separate model credentials and preserve existing image workflows.
- Script identity is validated by one root auth provider; identity changes remount private workspaces and sign-out cancels and clears caches before replacing navigation. Why: stale drafts and imports must not survive account changes.
- Script requests consume an auth.uid()-derived PostgreSQL quota under a per-owner transaction lock before model calls; knowledge writes use an owner-scoped locked deduplication trigger. Why: browser checks alone cannot prevent concurrent quota bypass or duplicate imports.
- Knowledge imports normalize JSON and document fields into an explicit allowlist with a selectable preview before persistence. Why: never trust uploaded owner IDs or misrepresent invalid originals as imported.
- Script text upstream errors are reduced to sanitized code/type/message/request-id (src/lib/script/upstream.server.ts) and each request logs one size/timing-only meta line; TEXT_API_JSON_MODE selects strict or prompt-only JSON (one fallback only on explicit response_format rejection), TEXT_API_MAX_TOKENS bounds output, and /api/script-test is a user-clicked, quota-counted tiny probe. Why: diagnose provider failures without leaking secrets, prompts or user content, or double-billing on 5xx.
- Script drafts save through the SECURITY INVOKER `save_script_draft` RPC (draft + version in one transaction, owner checked by auth.uid()), sending only the three output columns. Why: no half-saved drafts and no extra generation fields breaking the insert.
- Script reference URLs are fetched only by the authenticated, quota-counted /api/script-reference-url (https public hostnames, DoH private-IP rejection, manual re-validated redirects, size/time/type limits); images go one per user click to /api/script-reference-image using VISION_API_* falling back to TEXT_API_*. Why: prevent SSRF and uncontrolled model cost; only labelled plain text ever enters references or drafts.
