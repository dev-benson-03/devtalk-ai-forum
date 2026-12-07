# DevTalk documentation

Start here. This page lists every document in `docs/`, who each one is for, and how far to trust its status lines.

Labels used across these docs:

- **Verified**: checked in the code, or by running it.
- **Inferred**: reasoned from the code, not run.
- **Proposed**: not built yet.
- **Unknown**: not checked.

Unless a page says otherwise, a page describes the `test` branch. What is deployed to production has not been verified against these docs.

## Reading order by audience

**New developer (about 30 minutes)**

1. [Why an inactive forum cannot be analyzed](flows/whats-tea-authorization.md). One request, end to end: browser, Firestore Rules, API, and the AI pipeline.
2. [Server authentication](architecture/server-auth.md). How the API verifies a Firebase ID token and which credentials live only on the server.
3. [Firestore Rules](architecture/firestore-rules.md). What the browser may read and write, with the access matrix.
4. [Publishing](architecture/publishing.md). How forums and comments are created by the server after moderation.
5. [AI analysis](architecture/ai-analysis.md). Cache, quotas, the generation lock and output validation.
6. [Staging](architecture/staging.md). How Vercel Previews are kept on a separate Firebase project.

**Security reviewer**

1. [Why an inactive forum cannot be analyzed](flows/whats-tea-authorization.md). Two independent denial paths and what has already happened when access is denied.
2. [Firestore Rules](architecture/firestore-rules.md). Access matrix, administrator claim, and remaining risks.
3. [Publishing](architecture/publishing.md), section "How bypass attempts are prevented".
4. [AI analysis](architecture/ai-analysis.md), sections "Rate limits and concurrency" and "Remaining risks".
5. [Legacy data](architecture/legacy-data.md). Data migrated from the original app that has not been audited yet.
6. The README's "Hiding your display name" section. Author account IDs are still stored and readable.

**Hiring manager or reviewer (about 5 minutes)**

1. The two diagrams at the top of [Why an inactive forum cannot be analyzed](flows/whats-tea-authorization.md).
2. The "Remaining risks" sections in [Firestore Rules](architecture/firestore-rules.md) and [AI analysis](architecture/ai-analysis.md). These are known gaps, written down on purpose.

## Document map

| Document | Covers | Diagrams |
|---|---|---|
| [flows/whats-tea-authorization.md](flows/whats-tea-authorization.md) | Inactive-forum denial (browser and API) and the authorized analysis lifecycle | 2 Mermaid, plus PNG renders in `flows/images/` |
| [architecture/server-auth.md](architecture/server-auth.md) | Firebase Admin setup, ID token verification, auth error classification, project isolation | 1 Mermaid |
| [architecture/firestore-rules.md](architecture/firestore-rules.md) | Browser access matrix, admin claim, rules tests | None |
| [architecture/publishing.md](architecture/publishing.md) | Server-only creation of forums and comments, idempotency, rate limits | None |
| [architecture/content-policy.md](architecture/content-policy.md) | Safe-for-Work moderation policy and its version | None |
| [architecture/ai-analysis.md](architecture/ai-analysis.md) | Analysis cache, regeneration, quotas, lock, output validation | 1 Mermaid |
| [architecture/legacy-data.md](architecture/legacy-data.md) | Migrated documents, a read-only audit tool, migration safeguards | None |
| [architecture/staging.md](architecture/staging.md) | Staging Firebase project for Vercel Previews | None |

## Known drift in older status lines

These pages were written phase by phase. Some opening status lines describe the code as it was then:

| Page | Status line | Current state at `test` |
|---|---|---|
| [server-auth.md](architecture/server-auth.md) | "No route uses these modules yet" | **Verified outdated.** `app/api/analyzeMessages.ts` and `app/api/publish-route.server.ts` both import `requireUser`. |
| [firestore-rules.md](architecture/firestore-rules.md) | "They are **not deployed**" | **Unknown.** Which rules are live in each Firebase project can't be confirmed from the repository. |

Correcting these lines is a separate small change.

## Planned (Mission A)

- **Proposed** `architecture/system-overview.md`: one developer-level diagram and one simple four-box view of the whole system.
- **Proposed** `flows/access-and-permissions.md`: a permission matrix (who can read, create, change or analyze what) where every row links to the code and the test that prove it.

## Conventions

- Mermaid in the Markdown is the source of truth for diagrams. PNGs are renders for slides and must be regenerated when the Mermaid changes.
- Pin evidence to a commit or file path, and label each claim Verified, Inferred, Proposed or Unknown.
- Use synthetic names and IDs. Never put tokens, keys, real user data or private infrastructure details in these docs.
