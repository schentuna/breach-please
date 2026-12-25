# Payments, orders and critical business rules

Read this if the project takes payments or orders, or has rules worth cheating, such as coupons, stock or plans.

Scanners rarely find these flaws. Read the flow and think like a malicious user (A06).

- **Prices and permissions must be calculated on the server:** do not trust a price, total, discount, role or plan sent by the browser (CWE-602). The server should look up the price from the product id.
- **Edge values:** reject invalid negative, zero, fractional and very large quantities.
- **Replays and race conditions:** can two simultaneous requests use the same coupon, refund or stock item twice (CWE-362)? The fix is a transaction, a unique constraint or an idempotency key.
- **Skipped steps:** does calling the "success" page or the next step's endpoint without paying confirm the order? Confirmation must rely on the provider's signed webhook or a query made from the server. The amount, currency and order must match.
- **Card data:** card numbers must never reach your server or logs. Use the provider's hosted payment page or fields. Test only in the provider's test environment.
