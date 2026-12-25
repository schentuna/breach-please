# Security review: support-bot

**Decision:** Do not launch. Any signed-in user can read support tickets from other companies and can trigger refunds with no check in code, and model output can run as script in the browser.

**Scope:** An Express 5 API with one endpoint (`POST /chat`), JWT login, a Postgres database shared by several companies, an Anthropic model with three tools, and a small static chat page. Valuable data: support tickets, orders, refund rights, the user's token and the API budget. Stage: code, before launch.

## Findings

### [High] Any user can read other companies' support tickets (A01, LLM02, LLM09, CWE-639)
- **Location:** `src/tools.ts:39-44`
- **What can happen:** A signed-in user asks the bot to search past tickets for a word such as "invoice" or "address". The search covers every company, so the bot can answer with another company's ticket text. Repeating this with different words exposes the table piece by piece, five rows at a time.
- **Path:**
  1. Entry: `src/server.ts:14-16`, the user's message goes to the model.
  2. Guards: `src/auth.ts:11-12` verifies the token and reads `companyId`, but nothing uses that value afterwards. `src/server.ts:29` passes `user` to the tool.
  3. Sink: `src/tools.ts:40-43`, the query filters only by search text and returns `title` and `body`.
  4. Last line of defense: `db/schema.sql:9-14` has a `company_id` column but no RLS policy.
- **Evidence:** The `where` clause contains only the full-text match. The schema comment on `db/schema.sql:8` says the table holds past support tickets of every company.
- **Fix:** Add `and company_id = $2` and pass `user.companyId`. This stops the leak between companies, but not between two customers of the same company. The table cannot tell a help article from a ticket or say who owns a ticket, so also add a type and an owner column and return only help articles and the user's own tickets. Until then, remove tickets from this search.

### [High] A user can refund an order that belongs to someone else (A01, LLM03, CWE-639)
- **Location:** `src/tools.ts:33-38`
- **What can happen:** A signed-in user gives the bot another customer's order id and asks for a refund. If the model calls the tool, that order becomes `refunded`. The attacker needs the id, which is a UUID and hard to guess, but ids can appear in shared links, emails or the tickets exposed by the finding above.
- **Path:**
  1. Entry: `src/server.ts:14-16`, the message contains the order id.
  2. Guards: `src/auth.ts:11-12` checks only that the user is signed in. `src/server.ts:29` passes `user`, but the refund branch ignores it.
  3. Sink: `src/tools.ts:34`, the update filters only by `id` and `status`.
  4. Last line of defense: `db/schema.sql:1-6` has no RLS policy.
- **Evidence:** `get_order` checks `customer_id = $2` (`src/tools.ts:27`). `refund_order` has no such condition.
- **Fix:** Add `and customer_id = $2` to the update and pass `user.id`.

### [High] Only the system prompt decides whether a refund is allowed (A06, LLM01, LLM03)
- **Location:** `src/server.ts:8`, `src/tools.ts:33-38`
- **What can happen:** A customer invents a good reason, or tells the model to ignore its instructions, and gets their own paid order refunded. They can repeat this for every paid order they have. The ownership fix above does not prevent it.
- **Path:**
  1. Entry: `src/server.ts:14-16`, free text from the user.
  2. Guards: `src/auth.ts:11` checks sign-in. The only refund rule is the sentence in `src/server.ts:8`, which is an instruction to the model and not a control.
  3. Sink: `src/server.ts:29` runs the tool immediately, and `src/tools.ts:34` marks the order as refunded.
  4. Last line of defense: only `status = 'paid'`, which prevents a second refund of the same order. There is no time limit, amount limit or approval.
- **Evidence:** No code between the model's tool call and the update checks refund eligibility or asks for approval. The code changes only the order status. Whether another system then sends money is not visible here.
- **Fix:** Make the tool create a refund request that a staff member approves outside the chat. If small refunds must be automatic, enforce the time window, amount and count limits in code, and log each one.

### [High] Model output is inserted as HTML, so a planted ticket can run script (A05, LLM10, CWE-79)
- **Location:** `public/chat.js:4` and `public/chat.js:19`
- **What can happen:** An attacker writes a support ticket full of common search words, with an instruction to include an HTML tag that carries script. When another user's question brings up that ticket and the model repeats the tag, the script runs in that user's page. It can read the token from `sessionStorage` and use the bot as that user. The model will not obey every time, but the attacker can try many wordings.
- **Path:**
  1. Entry: ticket text stored in `documents` (`db/schema.sql:8-14`), returned by `src/tools.ts:40-44` across all companies.
  2. Guards: none. `src/server.ts:29-32` passes the ticket text to the model, and `src/server.ts:22-23` returns the model's text unchanged.
  3. Sink: `public/chat.js:17-19`, `bold()` does not escape HTML and the result goes to `innerHTML`.
  4. Last line of defense: none. No CSP is set in `src/server.ts` or `public/index.html`.
- **Evidence:** I ran the `bold()` function locally with an `<img>` tag that has an `onerror` handler, and the tag came back unchanged. The token is read from `sessionStorage` at `public/chat.js:14`. The code that creates tickets is not in this repository, so I could not see whether it filters HTML. I did not test the full chain with a live model.
- **Fix:** Escape `&`, `<` and `>` in `text` before `bold()` adds its own tags, or build the answer with `textContent` and DOM nodes. If full Markdown is needed later, use a maintained renderer with a sanitizer and restrict image domains.

### [Medium] One user can run up the AI bill without limit (LLM06, CWE-770)
- **Location:** `src/server.ts:11`, `src/server.ts:14-34`
- **What can happen:** A signed-in user sends many messages of up to 1 MB, or asks for a long series of searches. Each tool step sends the whole conversation to the model again, so cost grows quickly and the service can hit its provider limit for everyone.
- **Evidence:** There is no rate limit, no message length check and no step limit in `while (true)`. `max_tokens: 1024` limits only each reply.
- **Fix:** Limit message length to a few thousand characters, stop the loop after about five steps, and add a per-user rate limit and daily quota.

### [Medium] Package versions are not fixed (A03)
- **Location:** `package.json:5-6`
- **What can happen:** Each fresh install can bring in different code. If someone publishes a malicious release of a dependency, the next deployment installs it, with access to the database URL and the API key.
- **Evidence:** `@anthropic-ai/sdk`, `jose` and `pg` are set to `*`, and there is no lockfile in the repository.
- **Fix:** Set real version ranges, commit `package-lock.json`, and use `npm ci` for deployment.

### [Low] No security headers (A02)
- **Location:** `src/server.ts:10-12`, `public/index.html:3-6`
- **What can happen:** This is not a vulnerability on its own. Without a CSP, nothing limits the script injection described above, and other sites can put the page in a frame.
- **Evidence:** The application sets no headers. A proxy or host in front of it might, which I could not see.
- **Fix:** Add a CSP such as `default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`, plus `X-Content-Type-Options: nosniff` and `Referrer-Policy`. The page has no inline script, so it needs no `unsafe-inline`. Start HSTS with a short duration.

## For you to check

- **Tickets:** who can create one, and is the text filtered? This decides how easy the script injection is.
- **Refunds:** does another system send money when an order becomes `refunded`? If so, fix the two refund findings first.
- **Database:** does the live database have RLS policies that are missing from `db/schema.sql`? Does the app connect with a limited role? It needs only read access to both tables and update access to `orders.status`.
- **Environment:** is `NODE_ENV=production` set? Otherwise Express sends stack traces to the browser on errors. Is `JWT_ISSUER` set? Confirm that startup fails if it is missing.
- **Tokens:** does the identity provider always issue short-lived tokens with an expiry, and is `company_id` a claim that users cannot edit?
- **AI provider:** is there a spending limit and alert on the account?
- **Personal data:** messages, orders and tickets go to the AI provider. Is this covered in the privacy notice, and how long is the data kept?
- **Accounts:** two-factor authentication and least privilege for Git, hosting, domain, database and the AI provider.
- **Recovery and monitoring:** are there backups, has a restore been tested, and who would notice unusual refunds?

## Checked and not checked

**Checked**
- All eight project files and the single Git commit.
- **Secrets and default credentials:** the pattern searches found none in the files or Git history. `gitleaks` is not installed, so this was the simpler search.
- **SQL injection:** none found. All three queries use parameters.
- **Order lookup:** `get_order` checks the owner correctly.
- **Token check:** the signature, issuer and audience are passed to `jwtVerify`.
- **CSRF:** the API uses a bearer token, not a cookie, so ordinary CSRF does not apply.
- **Double refund:** the single update with `status = 'paid'` prevents two simultaneous refunds of one order.
- **API key:** read only on the server and not sent to the browser.

**Not checked**
- `npm audit` and known advisories: there is no lockfile, and I worked without internet access. Installed versions are not verified.
- The running application, live headers, live database and live model behavior. Apart from the local test of `bold()`, the findings come from reading the code.
- The sign-in system, the page that stores the token, ticket creation and payment processing, which are not in this repository.
- OWASP and CWE references were not checked online.

This review covers only the scope above and is not a certificate of security.
