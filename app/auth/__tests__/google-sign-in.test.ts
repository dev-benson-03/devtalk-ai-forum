import type { Auth, AuthProvider, User, UserCredential } from "firebase/auth";
import { GOOGLE_SIGN_IN_FALLBACK, googleSignInMessage, signInWithGoogle } from "../google-sign-in";

const setCustomParameters = jest.fn();
jest.mock("firebase/auth", () => ({
  GoogleAuthProvider: jest.fn().mockImplementation(() => ({ providerId: "google.com", setCustomParameters })),
  signInWithPopup: jest.fn(),
}));

const auth = {} as Auth;
const user = { uid: "google-uid" } as User;
const failWith = (code: string, message = "Firebase: Error (secret@example.com).") =>
  jest.fn(async () => {
    throw Object.assign(new Error(message), { code });
  });

describe("signInWithGoogle", () => {
  beforeEach(() => setCustomParameters.mockClear());

  test("returns the signed-in user from a Google popup on the given Auth instance", async () => {
    const popup = jest.fn(async (_a: Auth, _p: AuthProvider) => ({ user }) as UserCredential);
    await expect(signInWithGoogle(auth, popup)).resolves.toEqual({ kind: "signed-in", user });
    expect(popup).toHaveBeenCalledTimes(1);
    expect(popup.mock.calls[0][0]).toBe(auth);
    expect(popup.mock.calls[0][1]).toMatchObject({ providerId: "google.com" });
    expect(setCustomParameters).toHaveBeenCalledWith({ prompt: "select_account" });
  });

  test.each(["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"])(
    "treats %s as a cancellation, not an error",
    async (code) => {
      await expect(signInWithGoogle(auth, failWith(code))).resolves.toEqual({ kind: "cancelled" });
    }
  );

  test.each([
    ["auth/popup-blocked", /allow pop-ups/i],
    ["auth/account-exists-with-different-credential", /email and password/i],
    ["auth/unauthorized-domain", /isn't available on this site/i],
    ["auth/operation-not-allowed", /isn't enabled/i],
    ["auth/network-request-failed", /network error/i],
  ])("maps %s to a fixed message", async (code, message) => {
    const result = await signInWithGoogle(auth, failWith(code));
    expect(result).toEqual({ kind: "failed", code, message: expect.stringMatching(message) });
  });

  test("never shows the error's own text, which can contain an email", async () => {
    const result = await signInWithGoogle(auth, failWith("auth/internal-error"));
    expect(result).toEqual({ kind: "failed", code: "auth/internal-error", message: GOOGLE_SIGN_IN_FALLBACK });
    expect(JSON.stringify(result)).not.toContain("secret@example.com");
  });

  test("reports a non-Firebase failure as unknown", async () => {
    const popup = jest.fn(async () => {
      throw new TypeError("boom");
    });
    await expect(signInWithGoogle(auth, popup)).resolves.toEqual({
      kind: "failed",
      code: "unknown",
      message: GOOGLE_SIGN_IN_FALLBACK,
    });
  });

  test("uses the fallback message for codes it doesn't know", () => {
    expect(googleSignInMessage("auth/something-new")).toBe(GOOGLE_SIGN_IN_FALLBACK);
  });
});
