# Why an inactive forum cannot be analyzed

**Scope:** `test` at `2f3f8097fc7ea7edbb21979900f64066c6b8472f`, source and local verification. The deployed app revision and deployed Firestore Rules are unverified.

**Caption:** The browser denies the read. The API charges the request, checks visibility, and denies the analysis.

GitHub renders the Mermaid blocks below; they are the source of truth. The PNGs in [`images/`](./images/) are 1440 × 900 renders of the same source (Mermaid 11.17.2) for slides, and must be regenerated when the Mermaid changes.

Related: [server-auth.md](../architecture/server-auth.md) (authentication and forum authorization), [ai-analysis.md](../architecture/ai-analysis.md) (cache, quotas, lock), [firestore-rules.md](../architecture/firestore-rules.md) (browser Rules).

## Primary diagram

Dotted links point to notes or to skipped work. They never mean "this runs next".

```mermaid
---
title: Why an inactive forum cannot be analyzed
config:
  flowchart:
    rankSpacing: 28
    nodeSpacing: 24
  themeVariables:
    edgeLabelBackground: "#FFFFFF"
---
flowchart LR
    subgraph PA["Path A · Fresh browser visit"]
        direction TB
        A1["Browse forums<br/>useForums() list query<br/>isActive == true AND isAdminDeleted == false"]
        A2["PASS · Query allowed, target excluded<br/>The inactive forum is not in the results"]
        A3["Open known forum URL<br/>/forum/:forumId renders the detail page"]
        A4a{"Firestore Rules<br/>forum get:<br/>creator or admin?"}
        A4b{"Firestore Rules<br/>comments query:<br/>parent forum visible?"}
        A5a["FAIL · Forum read denied<br/>Firestore permission denial"]
        A5b["FAIL · Parent visibility denies comments"]
        A6["Failed to load forum<br/>Back to Forums · Retry"]
        A7["NOT REACHED<br/>Forum details, What's Tea button,<br/>modal, analysis POST"]
        A1 --> A2
        A2 -->|"Later: the user opens the URL directly"| A3
        A3 --> A4a
        A3 --> A4b
        A4a -->|No| A5a
        A4b -->|No| A5b
        A5a --> A6
        A5b -.-|"Separate comments error,<br/>hidden by the forum error screen"| A6
        A6 -.-|"Early return"| A7
    end

    subgraph PB["Path B · Direct authenticated request"]
        direction TB
        B1["Receive analysis POST<br/>POST /api/analyzeMessages · method check"]
        B2["Read Bearer token<br/>Authorization header is caller-supplied input"]
        B3["PASS · Verify identity<br/>Firebase Auth: verifyIdToken(token, true)"]
        B4["PASS · Validate request<br/>JSON body, size, forumId, forceRegenerate = false"]
        B5["PASS · Request counter +1<br/>consumeUserRequest() · Firestore transaction"]
        B6["PASS · Forum retrieved<br/>Admin SDK read · bypasses client Rules"]
        B7{"API policy<br/>canViewForum():<br/>creator or admin?"}
        B8["FAIL · HTTP 403 Forbidden<br/>{&quot;error&quot;:&quot;Forbidden&quot;}<br/>Structured forbidden log"]
        NOTE["These operations have already<br/>happened when access is denied."]
        PRE["Conditional · Previously loaded page<br/>Not part of the fresh visit"] -.->|"Opening the modal sends the same POST"| B1
        B1 --> B2 --> B3 --> B4 --> B5 --> B6 --> B7
        B7 -->|No| B8
        B6 -.- NOTE
        subgraph SKIP["NOT REACHED · Analysis pipeline"]
            S1["The action already returned<br/><br/>Comment retrieval · cache lookup<br/>Generation quotas and lock<br/>Prompt and OpenAI call<br/>Output validation · persistence<br/>Successful rendering"]
        end
        B8 -.- S1
    end

    PA ~~~ PB

    classDef process fill:#DBEAFE,stroke:#2563EB,color:#172554
    classDef pass fill:#DCFCE7,stroke:#15803D,color:#14532D
    classDef decision fill:#FEF3C7,stroke:#B45309,color:#451A03
    classDef deny fill:#FEE2E2,stroke:#B91C1C,color:#450A0A,stroke-width:2px
    classDef skipped fill:#E5E7EB,stroke:#6B7280,color:#111827,stroke-dasharray:4 3
    classDef note fill:#FFFFFF,stroke:#6B7280,color:#111827,stroke-dasharray:2 2
    classDef conditional fill:#FFFFFF,stroke:#B45309,color:#451A03,stroke-dasharray:4 3

    class A1,A3,B1,B2 process
    class A2,B3,B4,B5,B6 pass
    class A4a,A4b,B7 decision
    class A5a,A5b,A6,B8 deny
    class A7,S1 skipped
    class NOTE note
    class PRE conditional
    style SKIP fill:#F3F4F6,stroke:#6B7280,stroke-dasharray:6 4,color:#374151
    style PA fill:#FAFAFA,stroke:#9CA3AF
    style PB fill:#FAFAFA,stroke:#9CA3AF
```

## Plain-language walkthrough

The setup: you are signed in. Someone else created a forum and then marked it inactive. You know its URL. You are not its creator, and your account has no admin claim.

**Path A: you use the website.**

1. You open the forum list. The page asks Firestore only for forums that are active and not deleted, and the Rules allow that query. The inactive forum simply isn't in the results. Nothing was denied yet. The forum was filtered out.
2. You paste the forum's URL anyway. The detail page starts two reads at the same time: the forum document and the forum's comments.
3. Firestore Rules check each read on their own. The forum read fails because an inactive forum is visible only to its creator or an admin. The comments read fails because comments follow their parent forum's visibility.
4. The page shows **Failed to load forum** with **Back to Forums** and **Retry**. It returns early, so the What's Tea button never appears and no analysis request is sent. The browser never sees an HTTP 403. It sees a Firestore permission denial.

**Path B: you skip the website and call the API yourself** (for example with curl and your own valid token).

1. The API accepts the POST, reads your Bearer token, and asks Firebase Auth to verify it, including a revocation check. You now have a trusted UID.
2. It validates the body: a well-formed forum ID and an optional true/false flag. Anything else is dropped.
3. It charges **one request** against your allowance of 20 per 10 minutes. This happens **before** it knows which forum you asked for, so even a denied request counts.
4. It reads the forum with the Admin SDK. Firestore Rules don't apply to the server, so the API has to make its own decision.
5. `canViewForum()` makes that decision with the same rule as the browser: inactive means creator or admin only. You are neither, so it logs a `forbidden` event and returns **HTTP 403** with `{"error":"Forbidden"}`.
6. Everything after that never runs: no comments read, no cache lookup, no generation quota or lock, no OpenAI call, nothing saved.

**Why two checks?** Hiding the forum in the list and failing the page load are only the website's behaviour. Anyone with a valid token can call the API directly. The server check in Path B is what actually stops another user from getting the analysis. That is the defence against broken object-level authorization.

**Conditional, not baseline: a page that was already open.** If you had the forum open while it was still active, the page keeps the forum and comments it already loaded, so the What's Tea button can still show. Clicking it sends the same POST as Path B, and the API returns 403. The modal then shows **Unable to spill the tea right now 🫖**.

## Companion: authorized lifecycle

What happens only after a caller passes the forum gate. The baseline denial above never reaches any of it.

There are two different **409** responses, at two different decisions:

| Decision or event | Response | What has already happened |
|---|---|---|
| OpenAI API key is missing | **HTTP 500** with `{"error":"OpenAI API key not configured"}` | Authentication and forum authorization passed. A valid normal cache hit returns before this check. Generation admission, generation quota charges, lock acquisition and the OpenAI call are still ahead. |
| An existing generation lock is live | **HTTP 409** with `reason: "in_progress"` and `Retry-After: 3` | Blocked at the generation gate, **before** any OpenAI call. |
| OpenAI returns an upstream error or invalid model output | **HTTP 502** with `reason: "upstream_error"` or `reason: "invalid_model_output"` | The request was admitted to generation. No analysis result is saved, and the lock is released. |
| The request loses its generation lock before publication | **HTTP 409** with `reason: "in_progress"` and `Retry-After: 3` | The OpenAI call, output validation and generation quota charges already happened. This request saves no analysis and leaves the current lock state untouched. |

```mermaid
---
title: After the gate - authorized analysis lifecycle
config:
  flowchart:
    rankSpacing: 26
    nodeSpacing: 22
  themeVariables:
    edgeLabelBackground: "#FFFFFF"
---
flowchart LR
    G["PASS · Forum authorization<br/>Creator, admin, or any signed-in user if the forum is active"]
    C1["Load comments<br/>Admin SDK · up to 2,000 documents"]
    E422["422 · No comments to analyze"]
    C2["Prepare inputs<br/>Bounded comment text, counts, cache key"]
    D1{"Normal request<br/>and valid cache hit?"}
    OK1["200 · Cached analysis<br/>Request counter already charged;<br/>generation quotas untouched"]
    CFG{"OpenAI key configured?"}
    E500["500 · OpenAI API key not configured<br/>{&quot;error&quot;:&quot;OpenAI API key not configured&quot;}<br/>Before generation admission, quotas, lock and OpenAI"]
    GATE{"Generation gate<br/>Lock · cooldown · user and forum quotas"}
    E409["409 · in_progress · Retry-After: 3<br/>An existing lock blocks the request<br/>BEFORE any OpenAI call"]
    CD["Cooldown: 200 with previous valid result<br/>(normal request), otherwise 429"]
    E429["429 · Generation quota reached"]
    LOCK["Lock acquired, both generation counters +1<br/>One transaction"]
    AI["Build delimited prompt · call OpenAI<br/>30 s timeout, 1 retry"]
    V{"Output valid?<br/>Summary + exactly 3 roadmap steps"}
    E502["502 · upstream_error or invalid_model_output<br/>Request was admitted to generation<br/>No analysis saved · lock released"]
    PUB{"Publish transaction<br/>Still own the lock?"}
    E409b["409 · in_progress · Retry-After: 3<br/>Lock lost AFTER OpenAI call and validation<br/>Generation quotas already charged<br/>Saves nothing · leaves lock state untouched"]
    OK2["200 · Generated analysis<br/>Cache, forum fields, cooldown,<br/>lock release written atomically"]
    RISK["Visibility-change note · time-of-check/time-of-use risk<br/>The API checks forum visibility before analysis begins.<br/>At publication, the transaction checks whether the request<br/>still holds the generation lock. It does not recheck visibility.<br/>If access changes after the initial check, an already<br/>authorized request may continue. Identified in source;<br/>no incident or runtime occurrence was established."]

    G --> C1
    C1 -->|none| E422
    C1 --> C2 --> D1
    D1 -->|yes| OK1
    D1 -->|"no, or forced"| CFG
    CFG -->|no| E500
    CFG -->|yes| GATE
    GATE -->|live lock| E409
    GATE -->|cooldown| CD
    GATE -->|quota| E429
    GATE -->|granted| LOCK --> AI --> V
    V -->|"no, or upstream error"| E502
    V -->|yes| PUB
    PUB -->|no| E409b
    PUB -->|yes| OK2
    PUB -.- RISK

    classDef process fill:#DBEAFE,stroke:#2563EB,color:#172554
    classDef pass fill:#DCFCE7,stroke:#15803D,color:#14532D
    classDef decision fill:#FEF3C7,stroke:#B45309,color:#451A03
    classDef deny fill:#FEE2E2,stroke:#B91C1C,color:#450A0A
    classDef note fill:#FFFFFF,stroke:#B45309,color:#451A03,stroke-dasharray:4 3

    class C1,C2,LOCK,AI process
    class G,OK1,OK2 pass
    class D1,CFG,GATE,V,PUB decision
    class E422,E500,E409,E429,E502,E409b deny
    class CD process
    class RISK note
```

### Visibility-change note

> The API checks forum visibility before analysis begins. At publication, the transaction checks whether the request still holds the generation lock. It does not recheck forum visibility. If access changes after the initial authorization check, an already authorized request may continue. This is a time-of-check/time-of-use risk identified in source. The investigation did not establish an incident or runtime occurrence involving a visibility change.

The baseline denial concerns a forum that was **already inactive** when the API read it.

## Evidence

| Claim | Status | Source at 2f3f809 |
|---|---|---|
| List query is scoped to `isActive == true` and `isAdminDeleted == false` | Verified | `app/hooks/forum-data.ts:15-16`, used by `useForums()` in `app/hooks/useFirestore.ts:157` |
| Detail page starts the comments subscription and the forum read as siblings | Verified | `app/forum/forum-detail.tsx:16-17` (comments hook is called first) |
| Forum read error sets "Failed to load forum" and clears the forum | Verified | `app/hooks/useFirestore.ts` `useForum()` catch block |
| Early return shows heading, body text, Back to Forums and Retry | Verified | `app/forum/forum-detail.tsx:95-131` |
| Rules: inactive forum readable by creator or admin; comments follow parent | Verified | `firestore.rules:45-61`, `firestore.rules:101-106` |
| API order: method, auth, validate, request counter, forum read, `canViewForum`, 403 | Verified | `app/api/analyzeMessages.ts:129-178` |
| `verifyIdToken(idToken, true)` | Verified | `app/auth/authenticate.server.ts:47` |
| Extra body fields discarded | Verified | `app/api/analyze-request.ts:40-46` |
| Inactive non-owner gets 403 with no OpenAI call | Verified, test ran | `app/api/__tests__/analyzeMessages.test.ts:194-199` |
| Rules deny the inactive forum get and comments query for a non-owner | Verified, tests ran | `tests/firestore-rules/forums.test.ts:50-54`, `comments.test.ts:130-137` |
| Publish transaction checks lock ownership only | Verified (source) | `app/api/analysis-limits.server.ts:153-166` |
| 500 / 502 / 409 bodies and `Retry-After: 3` | Verified (source) | `app/api/analyzeMessages.ts:84-90, 238-334`; `inProgressRetryMs: 3_000` in `app/api/analysis-limits.server.ts:32` |
| Deployed revision and deployed Rules match this | Unknown | Not checked |
| Full browser-to-server flow in a real browser | Unknown | Not run |

Local runs on 2026-12-07, in a clean worktree of 2f3f809 (run by Claude Code, not in CI):

- `npx jest app/api/__tests__ app/auth`: 15 suites, 330 tests passed. This is a wider selection than the brief's 220, so the counts differ.
- `npx jest app/api/__tests__/analyzeMessages.test.ts -t "inactive forum"`: 1 passed.
- `npm run test:rules` (Firestore emulator, project `demo-devtalk`): 7 suites, 90 tests passed. This matches the brief.
