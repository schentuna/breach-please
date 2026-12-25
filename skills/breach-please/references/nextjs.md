# Next.js

Read this if the project uses Next.js.

- Server Actions can be called directly with POST even if they do not appear in the interface. Look for identity, authorization and input checks inside each one. TypeScript types are not checked at runtime, so a caller can send any value. Validate every argument with a schema. A check on the page does not protect the action.
- `proxy.ts` (formerly `middleware.ts`) is not an authorization boundary. Check authorization where the data is read.
- If a whole database record is passed to a Client Component, every field goes to the browser. Pass only the fields that are needed, and put `import 'server-only'` in the data layer.
- Treat `[param]`, `searchParams`, `route.ts` and `images.remotePatterns` as paths for untrusted input.
- With `output: 'export'`, `headers`, `redirects`, Proxy and Server Actions do not work. Headers must be set at the hosting provider. Do not report a header as present because it appears in `next.config`.
- A CSP with nonces needs dynamic rendering on every request and does not work with static output. For static sites, consider script hashes or SRI. If `unsafe-inline` remains, say clearly that the protection is weaker. Next.js output contains inline scripts, so try the CSP on the built site first or the page may break.

## Starter commands

Output is a candidate to investigate, not a finding.

```bash
# Server Actions
git grep -nE "['\"]use server['\"]"
```

## Sources

- Next.js data security: https://nextjs.org/docs/app/guides/data-security
- Next.js CSP: https://nextjs.org/docs/app/guides/content-security-policy
