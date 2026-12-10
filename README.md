# DevTalk

DevTalk is a discussion forum for developers. Members start a forum around a question, others reply, and an AI summary called **What's Tea** reads the thread and reports its tone, main points and suggested next steps.

It began as a four-person capstone project. Since graduating in December 2025, Devyn Benson has maintained it alone, with a focus on making it safe to run: who can see what, how content is checked before it is published, and how AI costs are kept bounded.

## What works today

- **Accounts.** Email and password sign-up and sign-in with Firebase Authentication.
- **Forums and comments.** Members create forums and comment on them. Each forum closes to new comments after the time limit its creator picks.
- **Server-side publishing.** The browser never writes a forum or comment directly. The server verifies the user's ID token, validates the request, applies a rate limit, checks the forum, runs Safe-for-Work moderation and only then writes. If moderation is unavailable, posting is blocked rather than let through.
- **What's Tea analysis.** An OpenAI model (`gpt-4o-mini`) summarizes a forum's comments. Results are cached, generations are rate-limited per user and per forum, a lock stops duplicate calls, and the model's output is validated before it is saved.
- **Access control in two layers.** Firestore Security Rules decide what the browser may read. The API repeats the same checks on the server. See [Who can do what](docs/flows/access-and-permissions.md).
- **Separate staging.** Vercel Preview deployments use their own Firebase project, and the build refuses to start if the configuration points at the wrong one.
- **Tests and CI.** Every pull request runs the type check, the Jest suite, a production build, and the Firestore Rules tests against the Firebase emulator.

## Not built yet

Being clear about this matters more than a long feature list.

- **Voting.** The upvote and downvote buttons are displayed but do nothing yet.
- **Threaded replies.** The data model has a `parentId` field, but no screen sets it.
- **Admin tools.** Admin rights exist in the Rules and the API (a verified `admin` token claim), but no account has the claim and there is no admin screen.
- **Google sign-in.** In progress in a draft pull request.
- **Production.** The current version runs on a staging preview only. The production Firebase project still has deny-all rules, and there is no public production release of this version yet.

## How it is built

| Part | Technology |
|---|---|
| Web app | React, React Router 7 (server rendering), TypeScript, Vite, Tailwind CSS |
| Server | React Router server routes on Vercel: `/api/forums`, `/api/comments`, `/api/analyzeMessages` |
| Data and auth | Firebase Authentication, Cloud Firestore, Firestore Security Rules, Firebase Admin SDK on the server |
| AI | OpenAI moderation for publishing, `gpt-4o-mini` for What's Tea |
| Testing | Jest, Testing Library, Firebase emulator for Rules tests, GitHub Actions |

The short version of the design is **browsers read, the server writes**. The [system overview](docs/architecture/system-overview.md) explains the parts, the trust boundaries and six design decisions with their trade-offs.

## Run it locally

Prerequisites: Node.js 22 and npm. Java 21 is needed only for the Firestore Rules tests (Firebase emulator).

```sh
npm install
cp .env.example .env.local   # fill in your own Firebase and OpenAI values
npm run dev
```

`.env.example` explains every variable. Variables starting with `VITE_` are built into the browser bundle. `OPENAI_API_KEY` and the `FIREBASE_ADMIN_*` variables are server-only and must never start with `VITE_`.

Checks:

```sh
npm run typecheck
npm test              # Jest suite
npm run test:rules    # Firestore Rules tests in the emulator
npm run build
```

## Privacy

### Hiding your display name

Hiding your display name changes the name shown on your forums and comments. DevTalk still stores your Firebase account ID with each post. Signed-in users who have permission to read the post can also read that ID.

On the dashboard this setting is currently labelled **Go Anonymous**. Clearer wording is planned in a separate change.

**Engineering rationale:** The current setting changes the displayed author name while retaining the account link in the stored document. The account ID can connect multiple posts to the same account. Whether it identifies a person depends on what other information a reader has. Comment read permissions follow the parent forum's visibility.

Sources: [forum publishing](app/api/publish.server.ts) (`creatorId`), [stored comment fields](app/api/publish.server.ts) (`userId`), [comment read rules](firestore.rules) (`match /comments/{commentId}`).

## Documentation

- [Documentation index](docs/README.md): start here. Reading order for developers, security reviewers and hiring managers, plus known gaps in the docs.
- [Who can do what](docs/flows/access-and-permissions.md): every action by role (visitor, member, creator, admin), with the rule and the test behind each row.
- [Why an inactive forum cannot be analyzed](docs/flows/whats-tea-authorization.md): the two denial paths for What's Tea analysis (browser and direct API), plus the authorized analysis lifecycle.
- [Architecture notes](docs/architecture/): server authentication, Firestore Rules, AI analysis, publishing, content policy, legacy data and staging.

## Project history

DevTalk started as the "AI Forum Voting App", a capstone project built by Tyran, Nicole, Devyn and Jayden. The capstone demo was deployed at https://capstoneproject-chi.vercel.app.

![Screenshot of the original capstone version](./screenshot.png)

Devyn's contribution to the capstone: supporting AI workflow integration, structured OpenAI API outputs, Firebase-connected front-end workflows, forum and message testing, and usability improvements, plus documentation and testing flows to make the project easier to understand and maintain.

Since December 2025, Devyn has maintained DevTalk alone. That work uses Claude Code as an AI pair programmer: Devyn sets the direction and decisions, and reviews and merges every change.

## Credits

- Original capstone team: Tyran, Nicole, Devyn, Jayden
- Libraries: [React](https://react.dev/), [React Router](https://reactrouter.com/), [Firebase](https://firebase.google.com/), [OpenAI](https://platform.openai.com/), [Tailwind CSS](https://tailwindcss.com/), [Jest](https://jestjs.io/)
