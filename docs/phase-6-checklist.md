# Phase 6 verification

Use made-up data and a separate test database. Keep the API provider set to mock for all automated tests. The [README](../README.md) explains local setup and how to run the suites.

| Checkpoint | How to verify | Expected result |
| --- | --- | --- |
| P6-1 | Run `pnpm --filter api test` and `node apps/api/scripts/evaluate-ai.mjs` after building. | Mock extraction makes no external requests. The offline evaluator reports its results on 36 cases. |
| P6-2 | Follow the optional Gemini evaluation in the README only after confirming billing is disabled and free-tier access is available. Review the real-model report. | At least 90% intent accuracy and no invented address, time or price. **Pending** until a real evaluation is reviewed. |
| P6-3 | Run `pnpm --filter api test` and `pnpm --filter web test:e2e`. Open Chat to booking and use the manual booking link if extraction fails. | Invalid output is rejected. No booking is created and manual entry remains available. |
| P6-4 | Run `pnpm --filter api test` and find the monthly limit test. | Extraction stops at the configured limit. Manual booking still saves. |
| P6-5 | Run `pnpm --filter api test` and find the offline extraction test. Try a made-up message asking to change an invoice. | The draft cannot change records. Only explicit approval creates a booking. |

The browser test also checks the review flow and runs axe on the draft screen. Owners can set per-unit prices under Service price list. Estimates use those stored prices and never a model-supplied price.

The real evaluation sends made-up messages to Google and may encounter free-tier rate limits. The key alone cannot establish whether billing is disabled. Keep billing disabled and stop if you cannot confirm the free-tier conditions.
