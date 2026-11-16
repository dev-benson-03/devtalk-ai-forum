import React, { useRef, useState } from "react";
import { GOOGLE_SIGN_IN_INCOMPLETE, signInWithGoogle } from "../auth/google-sign-in";
import { firebaseAuth } from "../firebase";
import { errorCode } from "../firebase/error-code";
import { finishSignIn } from "./finish-sign-in";

/** "Continue with Google" for the login and signup pages. */
export const GoogleSignInButton: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A ref, not state: a second click in the same render must not open a second popup
  const pending = useRef(false);

  const handleClick = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);

    try {
      const result = await signInWithGoogle(firebaseAuth);
      if (result.kind === "signed-in") {
        await finishSignIn(result.user);
        return; // Navigating away: the button stays disabled
      }
      if (result.kind === "failed") {
        setError(result.message);
        console.error("[google-sign-in] failed", { code: result.code });
      }
    } catch (error) {
      // signInWithGoogle reports its own failures, so this is the completion step
      // (e.g. browser storage blocked) or anything unexpected
      setError(GOOGLE_SIGN_IN_INCOMPLETE);
      console.error("[google-sign-in] completion failed", { code: errorCode(error) });
    }
    pending.current = false;
    setBusy(false);
  };

  return (
    <div className="w-2/3 mt-6">
      <p className="text-center text-gray-600 mb-2">or</p>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className="w-full px-8 py-3 rounded-lg border-gray-800 border-2 text-gray-800 font-semibold bg-white
        hover:bg-gray-100 disabled:opacity-60 disabled:cursor-wait transition-all"
      >
        {busy ? "Waiting for Google…" : "Continue with Google"}
      </button>
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
    </div>
  );
};
