import type { User } from "firebase/auth";
import { clearLegacyRoleFlags, hasAdminClaim } from "../auth/admin-claim";

/**
 * What every sign-in path does once Firebase has a user: email/password
 * login, signup and Google.
 */
export async function finishSignIn(user: User): Promise<void> {
  // Admin comes only from the verified custom claim (fresh token), never a UID
  const isAdmin = await hasAdminClaim(user, true);
  clearLegacyRoleFlags(sessionStorage);
  sessionStorage.setItem("anonymous", "false");
  alert(isAdmin ? "Admin logged in!" : "User logged in!");
  window.location.href = "/";
}
