# organic-cafe

Working copy of the Kaadu Café QR ordering and billing system, being rebuilt for a different café. The original is `mahaan-k-n/kaadu-cafe` and must not be changed.

Start with `MASTER_PROMPT.md` (full brief and the questions to ask the owner), then `README.md`. Node 22 + TypeScript run directly, Fastify 5, Postgres. `npm test` must stay green (102 tests); `npm run typecheck`; `npm run demo` serves on :8780 (owner / 482916).
Money is integer paise, the server sets all prices, guests have no login (signed QR codes), invoices are gapless and immutable. Do not weaken these.
