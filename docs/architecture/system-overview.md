# System overview

**Scope:** `test` at `64a0a4a`. This page describes the source and its local verification. Production deployment is unverified.

Labels: **Verified** (checked in code or by running it), **Inferred** (reasoned from the code, not run), **Proposed** (not built), **Unknown** (not checked).

This page answers three questions:

1. What are the parts?
2. Where does each security decision happen?
3. Why is it built this way, and what did each choice cost?

For one request traced end to end, see [Why an inactive forum cannot be analyzed](../flows/whats-tea-authorization.md).

## View 1: four boxes (5-minute read)

```mermaid
---
title: DevTalk in four boxes
config:
  flowchart:
    rankSpacing: 40
    nodeSpacing: 30
  themeVariables:
    edgeLabelBackground: "#FFFFFF"
---
flowchart LR
    B["Browser app<br/>React pages<br/>Firebase Web SDK"]
    S["DevTalk server<br/>Vercel · React Router<br/>Pages + 3 API routes"]
    F["Firebase<br/>Auth (sign-in)<br/>Firestore (data + Rules)"]
    O["OpenAI<br/>Moderation<br/>Discussion analysis"]

    B -->|"1 · Sign in, get ID token"| F
    B -->|"2 · Read forums and comments<br/>(Firestore Rules decide)"| F
    B -->|"3 · Publish or analyze<br/>(Bearer ID token)"| S
    S -->|"4 · Verify token · read and write<br/>with service credentials"| F
    S -->|"5 · Moderate posts · analyze discussions"| O

    classDef ours fill:#DBEAFE,stroke:#2563EB,color:#172554
    classDef ext fill:#E5E7EB,stroke:#6B7280,color:#111827
    class B,S ours
    class F,O ext
```

The one rule that explains the whole picture: **browsers read, the server writes.**

- The browser reads forums and comments straight from Firestore, and Firestore Rules decide what it may see.
- Everything that creates content or spends money goes through the server: publishing a forum, posting a comment, and running an analysis. The server checks identity and permissions itself.

## View 2: developer view with trust boundaries

Green nodes are security controls. Red nodes are known gaps, listed under [Known gaps](#known-gaps-on-this-map).

```mermaid
---
title: DevTalk developer view · test @ 64a0a4a
config:
  flowchart:
    rankSpacing: 34
    nodeSpacing: 22
  themeVariables:
    edgeLabelBackground: "#FFFFFF"
---
flowchart LR
    subgraph CLIENT["Browser · untrusted"]
        direction TB
        P["Pages<br/>forums · forum/:id · create-forum<br/>login · signup · userdashboard"]
        H["Read hooks<br/>useForums · useForum · useComments<br/>(live subscriptions)"]
        PC["publish-client<br/>AnalysisService"]
        G1["Display-name setting<br/>(sessionStorage)"]
    end

    subgraph SERVER["Vercel · DevTalk server · trusted"]
        direction TB
        R["API routes<br/>POST /api/forums<br/>POST /api/comments<br/>POST /api/analyzeMessages"]
        AU["requireUser<br/>verifyIdToken(token, true)"]
        V["Input validation<br/>body size · field rules"]
        L["Limits<br/>per-user requests · generation quotas<br/>lock · cooldown"]
        AZ["Authorization<br/>canViewForum · canForceRegenerate<br/>posting eligibility"]
        M["Moderation<br/>fail closed"]
        AN["Analysis<br/>cache · prompt · strict output check"]
        R --> AU --> V --> L --> AZ
        AZ --> M
        AZ --> AN
    end

    subgraph FIREBASE["Firebase project · one per environment"]
        direction TB
        FA["Firebase Auth<br/>email + password"]
        RU["Firestore Rules<br/>deny by default · canViewForum"]
        subgraph DB["Firestore"]
            direction TB
            C1["Browser-readable<br/>forums · comments"]
            C2["Server-only<br/>analysisCache · analysisState<br/>analysisRateLimits · publishRequests<br/>publishRateLimits"]
        end
        RU --> C1
    end

    subgraph AI["OpenAI · external"]
        direction TB
        OM["Moderation API"]
        OC["Chat model<br/>gpt-4o-mini"]
    end

    P --> H
    P --> PC
    H -->|"Web SDK reads"| RU
    P -->|"sign in"| FA
    PC -->|"HTTPS + Bearer ID token"| R
    AU -->|"verify token"| FA
    L -->|"Admin SDK transactions"| C2
    AZ -->|"Admin SDK reads (bypass Rules)"| C1
    M -->|"publish"| C1
    M --> OM
    AN --> OC
    AN -->|"cache + results"| C2

    GAP1["Gap · author account ID<br/>stored on every post"]
    GAP2["Gap · same visibility rule<br/>in two places"]
    G1 -.- GAP1
    RU -.- GAP2
    AZ -.- GAP2

    classDef code fill:#DBEAFE,stroke:#2563EB,color:#172554
    classDef control fill:#DCFCE7,stroke:#15803D,color:#14532D
    classDef ext fill:#E5E7EB,stroke:#6B7280,color:#111827
    classDef gap fill:#FEE2E2,stroke:#B91C1C,color:#450A0A,stroke-dasharray:4 3
    class P,H,PC,G1,R,AN code
    class AU,V,L,AZ,M,RU control
    class FA,C1,C2,OM,OC ext
    class GAP1,GAP2 gap
    style CLIENT fill:#FAFAFA,stroke:#9CA3AF
    style SERVER fill:#FAFAFA,stroke:#15803D
    style FIREBASE fill:#FAFAFA,stroke:#9CA3AF
    style AI fill:#FAFAFA,stroke:#9CA3AF
```

How to read it: every arrow that crosses into the server box carries a Bearer ID token, and everything inside the green-bordered box is code we control and trust. The browser box is untrusted. Anything it sends, including the URL, the request body, or a "hide my name" flag, is only input.

## Environments

```mermaid
flowchart LR
    GH["GitHub<br/>feature branch → PR to test → test → main"]
    CI["CI on PRs<br/>typecheck · Jest · build<br/>Rules tests on emulator"]
    PV["Vercel Preview<br/>every branch push"]
    PR["Vercel Production<br/>main"]
    ST["Firebase devtalk-staging<br/>synthetic data · repo Rules deployed"]
    PD["Firebase devtalk-88046<br/>console Rules deny-all"]
    GH --> CI
    GH --> PV --> ST
    GH --> PR --> PD
    classDef code fill:#DBEAFE,stroke:#2563EB,color:#172554
    classDef ext fill:#E5E7EB,stroke:#6B7280,color:#111827
    classDef gap fill:#FEE2E2,stroke:#B91C1C,color:#450A0A
    class GH,CI,PV,PR code
    class ST ext
    class PD gap
```

- **Verified (code):** a deployment says which environment it is in with `DEVTALK_FIREBASE_ENV`, and Vercel's own `VERCEL_ENV` must agree. The build compares the browser's Firebase config with reviewed bindings in `app/firebase/web-config-bindings.ts`, so a Preview build can't silently point at production (`app/firebase/projects.ts`).
- **Maintainer's record, not verifiable from the repository:**
  - Staging runs the repo Rules.
  - Production still has deny-all Rules.
  - The production domain has been removed until a reviewed release.

## Component inventory

| Component | Where | Trust | Notes |
|---|---|---|---|
| Pages and hooks | `app/routes/`, `app/forum/`, `app/browseforums/`, `app/hooks/` | Untrusted (runs in the browser) | Reads use live Firestore subscriptions |
| Sign-in | `app/account/login.tsx`, `signup.tsx` | Untrusted | Firebase email and password. Google sign-in is in draft PR #21 |
| Publish routes | `app/api/createForum.ts`, `createComment.ts`, `publish-route.server.ts`, `publish.server.ts` | Trusted | Auth, validation, rate limit, moderation, idempotent receipts |
| Analysis route | `app/api/analyzeMessages.ts` and `analysis-*.ts` | Trusted | See [ai-analysis.md](ai-analysis.md) |
| Authentication | `app/auth/authenticate.server.ts` | Trusted | 401 for a bad token, 503 when Firebase is unavailable |
| Authorization | `app/auth/forum-access.ts`, `admin-claim.ts` | Trusted | Admin = `admin: true` custom claim. No account has it yet |
| Moderation | `app/moderation/` | Trusted | Fails closed: if moderation is down, nothing is published |
| Firestore Rules | `firestore.rules` | Enforced by Google | Browser reads only. Every browser create is denied |
| Admin SDK setup | `app/firebase/admin*.server.ts` | Trusted | Service-account credentials are server-only |
| CI | `.github/workflows/ci.yml` | n/a | Runs on PRs. Rules tests use emulator project `demo-devtalk` |

## Architecture decisions and trade-offs

Every decision below shows what was chosen, what it costs, the strongest argument against it, and what would make us change it.

### D1. Browsers read Firestore directly; all writes go through the server

| | |
|---|---|
| **Chosen** | Hybrid. The browser reads under Firestore Rules with live updates. Writes and AI calls go through API routes. |
| **Option A** | Everything through the API (backend-for-frontend). The browser never talks to Firestore. |
| **Option B** | Everything in the browser under Rules (how the original capstone worked). |
| **Gains** | Live updates without building a push system. Reads cost no server time. Writes get server-side identity, validation and moderation, which Rules alone can't do (Rules can't call OpenAI). |
| **Sacrifices** | Two copies of the visibility rule: `firestore.rules` and `canViewForum`. Reads aren't logged by our code. |
| **Counterargument** | Option A gives one policy point, full audit logs and no Rules language to learn. It costs live updates and adds server load on every page view. |
| **Revisit when** | The two rule copies drift, reads need an audit trail (for example regulated data), or a mobile client needs the same API. |

### D2. Publishing is server-only and moderation fails closed

| | |
|---|---|
| **Chosen** | Every forum and comment goes through `/api/forums` or `/api/comments`. If moderation can't answer, the post is refused. |
| **Option** | Fail open: publish now and review later, or queue posts until moderation recovers. |
| **Gains** | No unmoderated content is ever public. The policy version is stored with each post. |
| **Sacrifices** | An OpenAI outage stops all posting. Each post costs a moderation call and adds latency. |
| **Counterargument** | For a small community, a short outage that blocks posting may annoy users more than a rare unmoderated post would harm them. |
| **Revisit when** | Outages are frequent enough to hurt, or a second moderation provider is affordable. |
| **Owner decision** | Confirmed by the maintainer on 2026-12-09: block posting during an outage, because letting unmoderated posts through would leave the project most exposed. |

### D3. Firestore holds the limits, lock and cache (no extra infrastructure)

| | |
|---|---|
| **Chosen** | Rate limits, the generation lock, cooldowns and the analysis cache are Firestore documents updated in transactions. |
| **Option** | A key-value store built for counters and locks, such as Redis. |
| **Gains** | One vendor, one set of credentials, and transactions we already understand. Nothing new to secure or pay for. |
| **Sacrifices** | Every request pays for Firestore reads and writes. One hot document, such as a popular forum's lock, can't take high write rates. Old counter documents need cleanup. **Inferred:** contention behaviour under real load is untested; current tests use an in-memory fake. |
| **Counterargument** | Redis is the standard tool for this and is faster and cheaper per operation at scale. |
| **Revisit when** | Real traffic shows transaction retries or contention, or the Firestore bill is dominated by limiter writes. |

### D4. The OpenAI analysis call runs inside the request

| | |
|---|---|
| **Chosen** | The API calls OpenAI synchronously: 30-second timeout and 1 retry. Duplicate requests get 409 and retry. |
| **Option** | A background job: return "accepted", generate in a worker, and notify or poll for the result. |
| **Gains** | No queue or worker to run, secure or monitor. Easy to test and reason about. |
| **Sacrifices** | The user waits for the model. The request must fit the hosting platform's function time limit. A slow model means many 409 retries. |
| **Counterargument** | Queues are the standard answer for slow, expensive work. They also make retries and cost control easier. |
| **Revisit when** | Analyses regularly take longer than users will wait, or a longer or more expensive model is needed. |

### D5. Admin is a verified token claim, not a flag in the app

| | |
|---|---|
| **Chosen** | Admin rights come only from `admin: true` on the verified Firebase ID token. Both Rules and server code check it. |
| **Option** | A `roles` collection read at request time, or the old approach: a hardcoded UID checked in the browser (removed). |
| **Gains** | The browser can't fake it. One check works in both Rules and server code without an extra read. |
| **Sacrifices** | Granting or removing admin needs an Admin SDK script, not a UI. A removed claim stays valid until the user's token refreshes. **Inferred:** a token lasts up to about an hour. No account has the claim yet. |
| **Counterargument** | A roles collection is visible, auditable and editable without scripts. |
| **Revisit when** | More than one or two people need admin, or removal must take effect at once. |

### D6. One Firebase project per environment, with build-time checks

| | |
|---|---|
| **Chosen** | Separate projects for staging and production. The build refuses a config that doesn't match its environment. |
| **Option** | One project with environment prefixes on collections. |
| **Gains** | A Preview build can't touch production data. Staging can be reset freely. |
| **Sacrifices** | Two consoles, and Rules and credentials are deployed separately to each. They have already diverged: staging has the repo Rules, production is still deny-all. |
| **Counterargument** | One project is simpler for a solo maintainer. |
| **Revisit when** | Never for production data. Automate Rules deployment, so the two projects can't diverge silently, before the production release. |

## Known gaps on this map

| Gap | Status | Planned in |
|---|---|---|
| Hiding your display name still stores your account ID on each post, readable by signed-in readers | Verified (`app/api/publish.server.ts`) | UI wording #28. Data access in Mission B |
| The visibility rule lives in `firestore.rules` and `app/auth/forum-access.ts`, and no single test checks that both copies agree | Inferred (only `forum-access.test.ts` imports `canViewForum`) | Proposed shared test-case table |
| Publish rechecks the generation lock, not forum visibility (time-of-check/time-of-use) | Verified in source. No incident established | [whats-tea-authorization.md](../flows/whats-tea-authorization.md) |
| Upvote and Downvote buttons on the forum page have no handlers, and Rules deny comment updates | Verified (`app/forum/forum-detail.tsx`, `firestore.rules`) | Not scheduled |
| Production still has deny-all Rules | Maintainer's record | Production release |
| Limiter and lock tested only against an in-memory fake, not real Firestore | Verified (`app/api/__fixtures__/fake-firestore.ts`) | Mission D (emulator concurrency tests) |

## Deliberately not built

These are reasonable for larger systems, but each would add cost and attack surface without solving a DevTalk problem today:

- **Multi-tenancy.** There is one community, with no organisations to separate.
- **Kubernetes or containers in production.** Vercel runs the server. The `Dockerfile` is the template's and isn't used for deployment (Inferred).
- **Web application firewall, or a separate identity provider.** Firebase Auth and Rules cover today's identity needs. Revisit with paid users or enterprise sign-in.
- **Message queues.** See D4 for when this changes.
