# ASP.NET Core

Read this if the project has an ASP.NET Core backend. Read `server.md` too, it covers EF Core and SQL injection. If the project is moving here from Supabase, also read `supabase.md` and match every RLS rule to its equivalent.

- **Endpoints left open (A01, CWE-862):** without a fallback policy, an endpoint with no `[Authorize]` or `RequireAuthorization()` is public. Prefer a `FallbackPolicy` that requires a signed-in user, then list every `[AllowAnonymous]` and ask why it is there. `[AllowAnonymous]` on a controller also cancels `[Authorize]` on its actions. Check minimal API groups, SignalR hubs and health or admin endpoints too.
- **Signed in is not enough (A01, CWE-639):** `[Authorize]` does not check who owns the record. Look for an owner or tenant filter in the query. If EF Core global query filters provide it, review every `IgnoreQueryFilters()` and every raw SQL call.
- **JWT validation (A07):** issuer, audience, lifetime and signature must all be checked. Look for `ValidateIssuer`, `ValidateAudience`, `ValidateLifetime` or `RequireSignedTokens` set to `false`, and for a custom `SignatureValidator` that accepts everything. `ReadJwtToken` only decodes a token, so its claims must not be trusted. `ValidateIssuerSigningKey = false` alone does not turn off signature checks, so do not report it as such. A symmetric signing key must be long, random and outside the repository. `RequireHttpsMetadata = false` is acceptable only in development.
- **Middleware order (A01):** `UseAuthentication` must come before `UseAuthorization`, and both before the endpoints they protect.
- **Configuration secrets (A02):** look for passwords in the connection strings of every `appsettings*.json`, and in Git history. Use user secrets in development, and environment variables or a secret store in production.
- **Production settings (A02, A10):** the developer exception page must be off, and Swagger should not be public without a reason. `SetIsOriginAllowed(_ => true)` together with `AllowCredentials()` lets any site make requests with the user's session.

## Starter commands

Output is a candidate to investigate, not a finding.

```bash
# ASP.NET Core: access rules and JWT settings
git grep -nE 'AllowAnonymous|\[Authorize|RequireAuthorization|FallbackPolicy' -- '*.cs'
git grep -nE '(Validate(Issuer|Audience|Lifetime)|RequireSignedTokens|RequireExpirationTime|RequireHttpsMetadata) *= *false|SignatureValidator|ReadJwtToken' -- '*.cs'

# Passwords in .NET connection strings, shows only file names
git grep -liE '(password|pwd|accountkey) *= *[^;" ]+' -- '*appsettings*.json'
```

## Sources

- OWASP .NET Security: https://cheatsheetseries.owasp.org/cheatsheets/DotNet_Security_Cheat_Sheet.html
- ASP.NET Core security: https://learn.microsoft.com/aspnet/core/security/
