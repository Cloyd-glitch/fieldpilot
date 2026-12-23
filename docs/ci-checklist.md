# Section 9 — automatic checks

The build guide finishes with Phase 8, then describes automatic checks in section 9 and release checks in section 10. Section 9 has no numbered P9 checkpoints. The workflow below runs on every push and pull request.

## What runs

| Check | Expected result |
| --- | --- |
| Repository safety | No tracked secret files or recognizable credentials in tracked text and available Git history. The scanner reports locations without printing matching values. |
| Fresh database | CI starts its own PostgreSQL and Redis containers, initializes the restricted app role, and applies all migrations. |
| Build and tests | All packages build and all existing tests pass, including tenant isolation. |
| Offline AI | The mock evaluator passes its accuracy and invented-field thresholds without calling an external model. |
| Web | Design tokens match and Playwright, including the accessibility checks, passes. |
| Desktop | Electron launches under a virtual display and its smoke test checks renderer isolation and PDF generation. Receipt totals still need comparison with an actual invoice. |

## Verify on GitHub

1. Open the repository on GitHub and select **Actions**.
2. Open the `ci` run for the commit you pushed.
3. Open the `test` job and confirm every step is green. A yellow run is still in progress. Open a failed step for its error message.

## Verify locally

Use a separate disposable test database. Follow the README's separate database setup with a new name such as `fieldpilot_ci_local`. Set both database URLs to that database in the same PowerShell window before running the commands. Keep your original database and Docker volumes intact. Tests create records in the selected database.

~~~powershell
pnpm check:repository
pnpm test:repository
pnpm -r build
pnpm -r test
pnpm evaluate:ai:offline
pnpm --filter web tokens:check
pnpm --filter web exec playwright install chromium
pnpm --filter web test:e2e
pnpm --filter @fieldpilot/desktop exec install-electron
pnpm --filter @fieldpilot/desktop test:smoke
~~~

Stop any existing local web and API servers before browser tests so they cannot use your everyday database. Desktop smoke needs a graphical session. Linux CI uses a virtual display. Keep AI, payments, notifications and webhooks in mock or disabled mode for local checks.

The temporary Linux runner sets the ownership and permissions required by Electron's bundled sandbox helper. This step runs only in CI. Local Linux installations may need their own sandbox setup.

The repository scanner checks common credential formats and sensitive filenames. It cannot prove that history has no secrets. Review dependency findings with `pnpm audit` and rotate any credential that was ever committed. Section 10's restore, fresh-clone and final manual checks remain separate. Earlier pending checkpoints remain pending until verified.
