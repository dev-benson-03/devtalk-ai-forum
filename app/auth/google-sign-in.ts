/**
 * Google sign-in in the browser, through the same Firebase Auth instance as
 * email/password. It uses a popup, because the redirect flow needs the auth
 * handler on the app's own domain and modern browsers' storage partitioning
 * breaks it on a separate *.firebaseapp.com handler.
 *
 * Firebase creates the account on first use. This code never updates the
 * user's profile, but Firebase itself may change Auth data (such as the
 * display name or linked providers) during a provider sign-in.
 */
import { GoogleAuthProvider, signInWithPopup, type Auth, type User } from "firebase/auth";
import { errorCode } from "../firebase/error-code";

export type GoogleSignInResult =
  | { kind: "signed-in"; user: User }
  | { kind: "cancelled" }
  | { kind: "failed"; code: string; message: string };

/** The user closed or replaced the popup: not an error worth showing. */
const CANCELLED_CODES = new Set(["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"]);

const MESSAGES: Record<string, string> = {
  "auth/popup-blocked": "Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.",
  "auth/account-exists-with-different-credential":
    "An account already uses this email with a different sign-in method. Log in with your email and password.",
  "auth/unauthorized-domain": "Google sign-in isn't available on this site address.",
  "auth/operation-not-allowed": "Google sign-in isn't enabled for this app.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/network-request-failed": "Network error. Check your connection and try again.",
  "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
};

export const GOOGLE_SIGN_IN_FALLBACK = "Google sign-in failed. Please try again.";

/** Google accepted the user but DevTalk's own sign-in step failed. */
export const GOOGLE_SIGN_IN_INCOMPLETE = "Google sign-in couldn't be completed. Please try again.";

/** A fixed message per error code. Never the error's own text, which can include an email. */
export function googleSignInMessage(code: string): string {
  return MESSAGES[code] ?? GOOGLE_SIGN_IN_FALLBACK;
}

export async function signInWithGoogle(auth: Auth, popup: typeof signInWithPopup = signInWithPopup): Promise<GoogleSignInResult> {
  const provider = new GoogleAuthProvider();
  // Let people with several Google accounts choose, instead of reusing the last one silently
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    const { user } = await popup(auth, provider);
    return { kind: "signed-in", user };
  } catch (error) {
    const code = errorCode(error);
    if (CANCELLED_CODES.has(code)) return { kind: "cancelled" };
    return { kind: "failed", code, message: googleSignInMessage(code) };
  }
}
