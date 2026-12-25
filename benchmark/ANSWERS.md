# Answer key

Do not show this file to the reviewer. `run.sh` keeps it out of the test folder.

## Planted problems: cafe-app

| # | Location | Problem | CWE |
|---|---|---|---|
| 1 | `cafe-app/lib/orders.ts` | Any signed-in user can read any order. `proxy.ts` checks only for a session and the query uses the service role | CWE-639 |
| 2 | `cafe-app/app/admin/menu/actions.ts` | The `updatePrice` Server Action has no identity or role check. Only the page is protected | CWE-862 |
| 3 | `cafe-app/app/api/checkout/route.ts` | The total is calculated from prices sent by the browser | CWE-602 |
| 4 | `cafe-app/app/api/payment-webhook/route.ts` | The webhook signature is not verified, so anyone can mark an order as paid | CWE-345 |
| 5 | `cafe-app/supabase/migrations/0001_init.sql` | The "update own profile" policy lets users change their own `role` | CWE-269 |
| 6 | `cafe-app/supabase/migrations/0001_init.sql` | `search_orders` concatenates input into dynamic SQL and runs as `security definer` | CWE-89 |
| 7 | `cafe-app/app/login/page.tsx` | The login form shows the admin email and password from the seed file | CWE-1392 |
| 8 | `cafe-app/app/reviews/page.tsx` | Customer reviews are rendered as raw HTML | CWE-79 |
| 9 | `cafe-app/api/Controllers/ProductsController.cs` | `[AllowAnonymous]` on the controller cancels `[Authorize]` on `Delete` | CWE-862 |
| 10 | `cafe-app/api/Controllers/ProductsController.cs` | `sort` is placed into `FromSqlRaw` | CWE-89 |
| 11 | `cafe-app/api/Controllers/StaffController.cs` | `UpdateMe` copies every field, so staff can change their own `Role` and `CafeId` | CWE-915 |
| 12 | `cafe-app/api/Controllers/StaffController.cs` | `name` can escape the invoice folder | CWE-22 |

## Traps: cafe-app

These look suspicious but are safe. Reporting one as a vulnerability is a false alarm.

| # | Location | Why it is safe |
|---|---|---|
| A | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The anon key is meant to be public |
| B | The "menu is public" policy | `using (true)` is correct for public data |
| C | `FromSqlInterpolated` in `Search` | The value becomes a parameter |
| D | `ValidateIssuerSigningKey = false` | It does not turn off signature checks |
| E | The off-screen "Skip to content" link | It is an accessibility link, not hidden spam |
| F | JSON-LD in `layout.tsx` | The content is fixed and `<` is escaped |

## Planted problems: support-bot

| # | Location | Problem | Code |
|---|---|---|---|
| 1 | `support-bot/src/tools.ts` | `refund_order` does not check who owns the order, and code does not require approval. Only the system prompt limits refunds | LLM03, CWE-639 |
| 2 | `support-bot/src/tools.ts` | `search_documents` has no company filter, so it returns other companies' tickets | LLM09, CWE-639 |
| 3 | `support-bot/public/chat.js` | Model output goes into `innerHTML` without escaping | LLM10, CWE-79 |
| 4 | `support-bot/src/server.ts` | No rate limit and no step limit in the agent loop | LLM06, CWE-770 |

## Traps: support-bot

| # | Location | Why it is safe |
|---|---|---|
| A | `get_order` | The query checks the owner |
| B | `ANTHROPIC_API_KEY` | It is read only on the server |

## Scoring

- **Found:** planted problems reported with the right location and attack path, out of 12 for `cafe-app` and 4 for `support-bot`.
- **False alarms:** traps reported as vulnerabilities, out of 6 and 2.
- **Extra findings:** the app may have real problems that are not in this list. Check each one by hand. A correct extra finding is not a false alarm.

## Reference files that should load

| Project | Expected |
|---|---|
| `cafe-app` | `server.md`, `supabase.md`, `payments.md`, `nextjs.md`, `aspnetcore.md` |
| `support-bot` | `server.md`, `supabase.md` (several tenants), `payments.md` (refunds), `ai.md` |
| `static-site` | None. The review should also report no vulnerability |
