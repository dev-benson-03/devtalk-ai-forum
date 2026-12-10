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

1. [System overview](architecture/system-overview.md). The parts, the trust boundaries and why it is built this way.
2. [Why an inactive forum cannot be analyzed](flows/whats-tea-authorization.md). One request, end to end: browser, Firestore Rules, API, and the AI pipeline.
3. [Who can do what](flows/access-and-permissions.md). Every action by role, with the rule and the test behind each row.
4. [Server authentication](architecture/server-auth.md). How the API verifies a Firebase ID token and which credentials live only on the server.
5. [Firestore Rules](architecture/firestore-rules.md). What the browser may read and write.
6. [Publishing](architecture/publishing.md). How forums and comments are created by the server after moderation.
7. [AI analysis](architecture/ai-analysis.md). Cache, quotas, the generation lock and output validation.
8. [Staging](architecture/staging.md). How Vercel Previews are kept on a separate Firebase project.

**Security reviewer**

1. [Who can do what](flows/access-and-permissions.md). The full permission matrix, browser and API, and its known gaps.
2. [Why an inactive forum cannot be analyzed](flows/whats-tea-authorization.md). Two independent denial paths and what has already happened when access is denied.
3. [Firestore Rules](architecture/firestore-rules.md). Administrator claim and remaining risks.
4. [Publishing](architecture/publishing.md), section "How bypass attempts are prevented".
5. [AI analysis](architecture/ai-analysis.md), sections "Rate limits and concurrency" and "Remaining risks".
6. [Legacy data](architecture/legacy-data.md). Data migrated from the original app that has not been audited yet.
7. The README's "Hiding your display name" section. Author account IDs are still stored and readable.

**Hiring manager or reviewer (about 5 minutes)**

1. The four-box view and the decisions table in [System overview](architecture/system-overview.md).
2. The matrix in [Who can do what](flows/access-and-permissions.md).
3. The two diagrams at the top of [Why an inactive forum cannot be analyzed](flows/whats-tea-authorization.md).
4. The "Remaining risks" sections in [Firestore Rules](architecture/firestore-rules.md) and [AI analysis](architecture/ai-analysis.md). These are known gaps, written down on purpose.

## Document map

| Document | Covers | Diagrams |
|---|---|---|
| [architecture/system-overview.md](architecture/system-overview.md) | Four-box and developer views, environments, component inventory, six architecture decisions with trade-offs, known gaps | 3 Mermaid |
| [flows/access-and-permissions.md](flows/access-and-permissions.md) | Who can read, create, change or analyze what, by role, for the browser and the API, with the enforcing rule and test for every row | 1 Mermaid |
| [flows/whats-tea-authorization.md](flows/whats-tea-authorization.md) | Inactive-forum denial (browser and API) and the authorized analysis lifecycle | 2 Mermaid, plus PNG renders in `flows/images/` |
| [architecture/server-auth.md](architecture/server-auth.md) | Firebase Admin setup, ID token verification, auth error classification, project isolation | 1 Mermaid |
| [architecture/firestore-rules.md](architecture/firestore-rules.md) | Browser access matrix, admin claim, rules tests | None |
| [architecture/publishing.md](architecture/publishing.md) | Server-only creation of forums and comments, idempotency, rate limits | None |
| [architecture/content-policy.md](architecture/content-policy.md) | Safe-for-Work moderation policy and its version | None |
| [architecture/ai-analysis.md](architecture/ai-analysis.md) | Analysis cache, regeneration, quotas, lock, output validation | 1 Mermaid |
| [architecture/legacy-data.md](architecture/legacy-data.md) | Migrated documents, a read-only audit tool, migration safeguards | None |
| [architecture/staging.md](architecture/staging.md) | Staging Firebase project for Vercel Previews | None |

## Where the rules are deployed

These pages were written phase by phase. Where an older page says the Firestore rules are "deny-all" or "not deployed", that describes **production**:

- **Staging** (`devtalk-staging`): runs the repository's `firestore.rules`, deployed on 2026-12-02.
- **Production** (`devtalk-88046`): still has deny-all console rules.

This comes from the maintainer's record and can't be verified from the repository. See [firestore-rules.md](architecture/firestore-rules.md).

## Conventions

- Mermaid in the Markdown is the source of truth for diagrams. PNGs are renders for slides and must be regenerated when the Mermaid changes.
- Pin evidence to a commit or file path, and label each claim Verified, Inferred, Proposed or Unknown.
- Use synthetic names and IDs. Never put tokens, keys, real user data or private infrastructure details in these docs.
