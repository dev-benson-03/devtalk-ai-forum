# Who can do what: access and permissions

This page answers one question for every action in DevTalk: **who is allowed, who is refused, what they get back, and which code and test prove it.**

Status: **Verified** against the `test` branch at commit `64a0a4a` (the code has not changed since). Each row cites the rule or function that enforces it and the test that checks it. Line numbers drift as code changes, so treat them as pointers and search for the test name if a link lands in the wrong place.

What this page does not cover:

- **Deployment.** The browser rows hold only where the repository's `firestore.rules` is deployed. Today that is staging (`devtalk-staging`). Production (`devtalk-88046`) still has deny-all console rules, so every browser read there is refused. See [Where the rules are deployed](../README.md#where-the-rules-are-deployed).
- **Who can read stored account IDs.** Hiding your display name does not hide your account ID. See the README's "Hiding your display name" section. Deciding who should read stored IDs is planned as Mission B.

## The actors

| Actor | How DevTalk recognises them |
|---|---|
| **Visitor** | Not signed in. No Firebase ID token. |
| **Member** | Signed in with Firebase Auth. Every new account starts here. |
| **Creator** | A member whose UID equals the forum's `creatorId`. A forum with `creatorId: "anonymous"` (old data) has no creator. |
| **Admin** | A member whose verified ID token carries the custom claim `admin: true`. **No account has this claim yet**, so admin rights are switched off in practice (fail closed). A UID list, `sessionStorage` or a request field never makes anyone an admin. |

Enforced by: `isCreator` and `isAdmin` in [`firestore.rules`](../../firestore.rules) (browser) and in [`app/auth/forum-access.ts`](../../app/auth/forum-access.ts) (server). Tests: [`forum-access.test.ts`](../../app/auth/__tests__/forum-access.test.ts), [`admin-claim.test.ts`](../../app/auth/__tests__/admin-claim.test.ts).

## The one decision everything depends on: can this person see this forum?

Reading a forum, reading its comments, commenting on it and analyzing it all start with the same check, `canViewForum`. It exists twice, once in the Rules and once on the server, and the two must agree.

```mermaid
flowchart TD
    A["Request about a forum"] --> B{"Signed in?"}
    B -- "No" --> X1["Refused<br/>(Rules deny / API 401)"]
    B -- "Yes" --> C{"isAdminDeleted?"}
    C -- "Yes" --> D{"Admin claim?"}
    D -- "Yes" --> OK1["Can view"]
    D -- "No, even the creator" --> X3["Refused<br/>(Rules deny / API 403)"]
    C -- "No" --> E{"isActive == false?"}
    E -- "Yes" --> F{"Creator or admin?"}
    F -- "Yes" --> OK["Can view"]
    F -- "No" --> X2["Refused<br/>(Rules deny / API 403)"]
    E -- "No" --> OK

    classDef ok fill:#e8f5e9,stroke:#2e7d32,color:#1b5e20
    classDef no fill:#ffebee,stroke:#c62828,color:#b71c1c
    class OK,OK1 ok
    class X1,X2,X3 no
```

A **closed** forum (its `endTime` has passed) is still viewable. Closing stops new comments, not reading.

## Matrix

Legend: ✅ allowed · ❌ refused · — not applicable. For API rows, the status code is what the caller gets back.

### Reading (browser, Firestore Rules)

| Action | Visitor | Member | Creator | Admin | Enforced by | Tests |
|---|---|---|---|---|---|---|
| List forums | ❌ | ✅ only the query for listed forums (`isActive == true`, `isAdminDeleted == false`) | same as member | ✅ every forum | `allow list` in `match /forums` | [forums.test.ts:65](../../tests/firestore-rules/forums.test.ts#L65), [:70](../../tests/firestore-rules/forums.test.ts#L70), [:80](../../tests/firestore-rules/forums.test.ts#L80), [:84](../../tests/firestore-rules/forums.test.ts#L84) |
| Read an active forum (open, closed or legacy) | ❌ | ✅ | ✅ | ✅ | `allow get: if canViewForum(...)` | [forums.test.ts:42](../../tests/firestore-rules/forums.test.ts#L42), [:46](../../tests/firestore-rules/forums.test.ts#L46) |
| Read an inactive (hidden) forum | ❌ | ❌ | ✅ | ✅ | `canViewForum` → `isInactive` branch | [forums.test.ts:50](../../tests/firestore-rules/forums.test.ts#L50) |
| Read an admin-deleted forum | ❌ | ❌ | ❌ | ✅ | `canViewForum` → `isAdminDeleted` branch | [forums.test.ts:56](../../tests/firestore-rules/forums.test.ts#L56) |
| Read a forum's comments | ❌ | Follows the parent forum's row above | same | same | `allow read` in `match /comments` reads the parent with `get()` | [comments.test.ts:124](../../tests/firestore-rules/comments.test.ts#L124), [:130](../../tests/firestore-rules/comments.test.ts#L130), [:139](../../tests/firestore-rules/comments.test.ts#L139), [publishing.test.ts:184](../../tests/firestore-rules/publishing.test.ts#L184) |

### Creating (server API only)

Browsers can't create forums or comments at all. Every create goes through the server, which checks the token, validates the body, applies a rate limit, checks the forum, runs Safe-for-Work moderation and then writes with the Admin SDK.

| Action | Visitor | Member | Creator | Admin | Enforced by | Tests |
|---|---|---|---|---|---|---|
| Create a forum or comment **directly in Firestore** | ❌ | ❌ | ❌ | ❌ | `allow create: if false` | [forums.test.ts:95](../../tests/firestore-rules/forums.test.ts#L95), [comments.test.ts:88](../../tests/firestore-rules/comments.test.ts#L88), [:97](../../tests/firestore-rules/comments.test.ts#L97), [:104](../../tests/firestore-rules/comments.test.ts#L104) |
| `POST /api/forums` | ❌ 401 | ✅ 201, owned by the verified UID | — | ✅ 201 | `requireUser`, then `publishForum` in `app/api/publish.server.ts` | [publish-routes.test.ts:127](../../app/api/__tests__/publish-routes.test.ts#L127), [:150](../../app/api/__tests__/publish-routes.test.ts#L150), [:186](../../app/api/__tests__/publish-routes.test.ts#L186) |
| `POST /api/comments` on an open forum | ❌ 401 | ✅ 201 | ✅ 201 | ✅ 201 | `forumGate` (`canViewForum` + `acceptsComments`) before and inside the transaction | [publish-routes.test.ts:127](../../app/api/__tests__/publish-routes.test.ts#L127), [:307](../../app/api/__tests__/publish-routes.test.ts#L307) |
| Comment on a **closed** forum (past `endTime`) | ❌ 401 | ❌ 409 `forum_closed` | ❌ 409\* | ❌ 409\* | `acceptsComments` | [publish-routes.test.ts:371](../../app/api/__tests__/publish-routes.test.ts#L371) |
| Comment on an **inactive** forum | ❌ 401 | ❌ 403 | ❌ 409 (can see it, can't post) | ❌ 409\* | `canViewForum`, then `acceptsComments` | [publish-routes.test.ts:371](../../app/api/__tests__/publish-routes.test.ts#L371) |
| Comment on an **admin-deleted** forum | ❌ 401 | ❌ 403 | ❌ 403 | ❌ 409 | same | [publish-routes.test.ts:371](../../app/api/__tests__/publish-routes.test.ts#L371) |
| Comment on a missing forum | ❌ 401 | ❌ 404 | — | ❌ 404 | same | [publish-routes.test.ts:371](../../app/api/__tests__/publish-routes.test.ts#L371) |
| Post as someone else (spoofed `creatorId`, `userId`, name or admin flag in the body) | — | ❌ 400 | ❌ 400 | ❌ 400 | Body allow-list; identity comes only from the token | [publish-routes.test.ts:186](../../app/api/__tests__/publish-routes.test.ts#L186), [:359](../../app/api/__tests__/publish-routes.test.ts#L359) |

\* **Inferred**: the test runs this case for another role only; this cell follows the same code path. A repeated identical request returns 200 with the original result instead of 201.

All refusals in this table happen **before** moderation runs and before any write. A request refused for the forum's state also uses none of the user's posting allowance ([publish-routes.test.ts:585](../../app/api/__tests__/publish-routes.test.ts#L585), [:592](../../app/api/__tests__/publish-routes.test.ts#L592)).

### Changing and deleting (browser, Firestore Rules)

| Action | Visitor | Member | Creator | Admin | Enforced by | Tests |
|---|---|---|---|---|---|---|
| Hide or re-show a forum (`isActive` only) | ❌ | ❌ | ✅ unless admin-deleted | ✅ | `creatorVisibility()`, `adminModeration()` | [forums.test.ts:115](../../tests/firestore-rules/forums.test.ts#L115), [:130](../../tests/firestore-rules/forums.test.ts#L130), [:152](../../tests/firestore-rules/forums.test.ts#L152) |
| Soft-delete or restore a forum (`isAdminDeleted`) | ❌ | ❌ | ❌ | ✅ | `adminModeration()` | [forums.test.ts:157](../../tests/firestore-rules/forums.test.ts#L157) |
| Edit a forum's text, owner, counters or analysis | ❌ | ❌ | ❌ | ❌ | `affectedKeys().hasOnly(...)` | [forums.test.ts:120](../../tests/firestore-rules/forums.test.ts#L120), [:163](../../tests/firestore-rules/forums.test.ts#L163), [:169](../../tests/firestore-rules/forums.test.ts#L169) |
| Hard-delete a forum | ❌ | ❌ | ❌ | ✅ | `allow delete: if isAdmin()` | [forums.test.ts:177](../../tests/firestore-rules/forums.test.ts#L177) |
| Edit a comment | ❌ | ❌ | ❌ | ❌ | `allow update: if false` | [comments.test.ts:153](../../tests/firestore-rules/comments.test.ts#L153) |
| Delete a comment | ❌ | ❌ | ❌ | ✅ | `allow delete: if isAdmin()` | [comments.test.ts:159](../../tests/firestore-rules/comments.test.ts#L159) |

**No screen uses these yet (Verified).** `updateForum` and `deleteForum` in `app/hooks/useFirestore.ts` are only called from their own unit tests. The Rules allow these actions so the product can add them later without loosening anything.

### AI analysis ("What's Tea", `POST /api/analyzeMessages`)

| Action | Visitor | Member | Creator | Admin | Enforced by | Tests |
|---|---|---|---|---|---|---|
| Analyze an active forum | ❌ 401 | ✅ 200 (cache first) | ✅ 200 | ✅ 200 | `requireUser`, then `canViewForum` | [analyzeMessages.test.ts:144](../../app/api/__tests__/analyzeMessages.test.ts#L144), [:219](../../app/api/__tests__/analyzeMessages.test.ts#L219), [:352](../../app/api/__tests__/analyzeMessages.test.ts#L352) |
| Analyze an inactive forum | ❌ 401 | ❌ 403 | ✅ 200 | ✅ 200 | `canViewForum` | [analyzeMessages.test.ts:194](../../app/api/__tests__/analyzeMessages.test.ts#L194) |
| Analyze an admin-deleted forum | ❌ 401 | ❌ 403 | ❌ 403 | ✅ 200 | `canViewForum` | [analyzeMessages.test.ts:183](../../app/api/__tests__/analyzeMessages.test.ts#L183), [:189](../../app/api/__tests__/analyzeMessages.test.ts#L189) |
| Force a fresh analysis (skip the cache) | ❌ 401 | ❌ 403 | ✅ | ✅ | `canForceRegenerate` | [analyzeMessages.test.ts:410](../../app/api/__tests__/analyzeMessages.test.ts#L410), [:421](../../app/api/__tests__/analyzeMessages.test.ts#L421) |
| Claim admin or another UID in the request body | — | ❌ ignored (403 when forcing) | — | — | Identity comes only from the verified token | [analyzeMessages.test.ts:201](../../app/api/__tests__/analyzeMessages.test.ts#L201) |

Allowed requests can still be slowed or refused by limits that apply to everyone, admins included: 20 requests per user per 10 minutes, 10 new generations per user per day, 24 per forum per day, a forum cooldown, and the generation lock (409 while another request is generating). These are about cost and fairness, not permission. See [AI analysis](../architecture/ai-analysis.md) and the [authorized lifecycle diagram](whats-tea-authorization.md).

### Server-only data

| Collection | Browser access | Enforced by | Tests |
|---|---|---|---|
| `analysisCache`, `analysisState`, `analysisRateLimits`, `publishRequests`, `publishRateLimits` | ❌ for everyone, admins included. Only the server (Admin SDK) reads and writes them. | `allow read, write: if false` | [server-collections.test.ts:47](../../tests/firestore-rules/server-collections.test.ts#L47) |
| Any collection not named in the Rules | ❌ | Deny by default | [server-collections.test.ts:59](../../tests/firestore-rules/server-collections.test.ts#L59) |

## Known gaps

These are written down on purpose. Each one is a real limit of the current design.

| Gap | Label | Why it matters | Where it's tracked |
|---|---|---|---|
| Hiding your display name does not hide your account ID. Anyone who can read the post can read `creatorId` or `userId`. | **Verified** | Posts by the same account can be linked. | README "Hiding your display name"; Mission B |
| The visibility check runs twice: once in `firestore.rules`, once in `forum-access.ts`. Nothing forces the two to stay the same. | **Verified** | A change to one without the other would let the browser and the API disagree. | Proposed: one shared table of cases that both test suites read |
| During analysis, `publishGeneration` re-checks the lock but not the forum's visibility. A forum hidden while the model is running still gets its new analysis saved. | **Inferred** from the code, not reproduced | The saved analysis stays hidden with the forum, so nothing leaks to members, but the write still happens. | [whats-tea-authorization.md](whats-tea-authorization.md) |
| No account has the admin claim, so the admin column is untested in a real deployment. | **Verified** | Admin rights exist in code and tests only. | Separate task: grant the claim to the maintainer's account |
| Production still runs deny-all Rules. | Maintainer's record | Everything in the browser tables is refused in production today. | [Where the rules are deployed](../README.md#where-the-rules-are-deployed) |

## How to check this page yourself

```sh
npm run test:rules                       # browser rows (Firestore emulator)
npx jest app/api/__tests__ app/auth      # API rows and the shared helpers
```

To watch a row change, edit one branch of `canViewForum` in `firestore.rules` (for example, change `isAdmin()` to `true` in the admin-deleted branch) and run `npm run test:rules`. The test at `forums.test.ts:56` should fail. Then make the same change in `app/auth/forum-access.ts` and run the jest command: `forum-access.test.ts` and `analyzeMessages.test.ts:183` should fail. Undo both changes when you are done.
