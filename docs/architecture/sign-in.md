# Browser sign-in

DevTalk signs people in with Firebase Authentication only. There are two methods, and both end in the same step (`app/account/finish-sign-in.ts`): read the admin claim from a fresh ID token, clear the old sessionStorage role flags, set the anonymous preference to `false`, and go to `/`.

| Method | Where | Creates the account |
|---|---|---|
| Email and password | `app/account/login.tsx`, `app/account/signup.tsx` | Signup, which also sets the Auth display name to the chosen username |
| Google | `app/account/GoogleSignInButton.tsx` on both pages, using `app/auth/google-sign-in.ts` | Firebase, on the first Google sign-in, with the Google account's name |

## Where profile data lives

There is no Firestore profile document. A user's public name is the Firebase Auth `displayName`, which reaches the server as the ID token's `name` claim. `displayNameFor` in `app/api/publish.server.ts` uses that claim, then the email, then "User". Admin status is the `admin` custom claim. No feature reads a `users` or `profiles` collection, and `firestore.rules` denies any collection it doesn't name.

## Google sign-in

- It uses a popup with `prompt=select_account`. The redirect flow is not used, because it needs the auth handler on the app's own domain.
- The site's domain must be listed under Authentication, Settings, Authorized domains in the matching Firebase project. Otherwise the error is `auth/unauthorized-domain`.
- Closing the popup, or a second popup replacing the first, counts as a cancellation: no message is shown and the button works again.
- Other failures show a fixed message per error code. The browser log gets only the code, never the error text, which can contain an email.
- The button ignores clicks while a popup is open.
- If Google succeeds but the app's own completion step fails (for example, browser storage is blocked), the button shows a fixed message, logs only a sanitized code and works again.
- The app never updates the Google user's profile. Firebase itself may change Auth data, such as the display name or linked providers, during a provider sign-in, so the display name is not guaranteed to stay the same.

## Same email on both methods

Firebase keeps one account per email address by default, and the app does not verify email addresses at signup.

- **Observed on the Auth emulator only:** an email/password account with an unverified address later signed in with Google using the same address. It kept its UID, its password stopped working, and its display name became the Google name.
- **Firebase's documented conditions** ("Verified email addresses" in [Manage users](https://firebase.google.com/docs/auth/users)): a provider is trusted only for addresses it issues, such as Google for `@gmail.com`. Email/password without verification is untrusted, and a trusted provider can overwrite an untrusted one. The outcome depends on the domain, on whether the address was verified, and on the project's account-linking setting, so not every same-email sign-in behaves like the emulator run.
- Verify live behavior only with disposable staging accounts.
