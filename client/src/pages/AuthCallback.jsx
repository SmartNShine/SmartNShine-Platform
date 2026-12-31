import {useEffect, useRef, useState} from "react";
import {useNavigate} from "react-router-dom";
import {useAuth} from "@/context/AuthContext";
import {config} from "@/utils/constants";
import {collectOAuthSignIn} from "@/utils/oauthSignIn";
import {authStorage} from "@/utils/storage";
import {isNewlyCreatedAccount, trackSignUp} from "@/utils/metaPixel";
import {Loader2} from "lucide-react";

const takeSavedPath = () => {
  const path = sessionStorage.getItem("auth_redirect_after_login");
  sessionStorage.removeItem("auth_redirect_after_login");
  return path || "/dashboard";
};

/**
 * OAuth Callback Handler
 * Processes OAuth redirects from Google/GitHub
 */
const AuthCallback = () => {
  const navigate = useNavigate();
  const {setUserData} = useAuth();
  const [passwordRemoved, setPasswordRemoved] = useState(false);
  // Both change identity when the user is set. Reading them from a ref keeps that from
  // running the sign-in below a second time.
  const latest = useRef({});
  useEffect(() => {
    latest.current = {navigate, setUserData};
  });

  useEffect(() => {
    let stopped = false;

    const finish = async () => {
      try {
        const result = await collectOAuthSignIn();
        if (stopped) return;
        if (!result) {
          latest.current.navigate("/login", {replace: true});
          return;
        }

        const response = await fetch(`${config.apiUrl}/auth/me`, {
          headers: {Authorization: `Bearer ${result.token}`},
        });
        if (!response.ok) throw new Error("Failed to fetch user data");
        const data = await response.json();
        if (stopped) return;

        const user = data.user || data;
        authStorage.setToken(result.token);
        authStorage.setUser(user);
        latest.current.setUserData(user);
        if (isNewlyCreatedAccount(user)) {
          trackSignUp(user._id || user.id, result.provider);
        }

        if (result.passwordRemoved) setPasswordRemoved(true);
        else latest.current.navigate(takeSavedPath(), {replace: true});
      } catch (error) {
        if (stopped) return;
        console.error("OAuth callback error:", error);
        const code = encodeURIComponent(error.code || "sign_in_failed");
        latest.current.navigate(`/login?error=${code}`, {replace: true});
      }
    };

    finish();
    return () => {
      stopped = true;
    };
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-stone-50 via-white to-stone-50 dark:from-zinc-950 dark:via-zinc-900 dark:to-zinc-950">
      {passwordRemoved ? (
        <div role="status" className="max-w-md px-6 text-center">
          <h2 className="text-2xl font-bold text-stone-900 dark:text-white mb-3">
            You&apos;re signed in
          </h2>
          <p className="text-stone-600 dark:text-gray-400 mb-6">
            This account had a password that was never confirmed by email. It no
            longer works, so that only you can open the account. Keep signing in
            this way, or set a new one with &quot;Forgot password&quot;.
          </p>
          <button
            type="button"
            onClick={() => navigate(takeSavedPath(), {replace: true})}
            className="px-6 py-3 rounded-xl bg-action hover:bg-action-hover text-action-fg font-semibold transition-colors"
          >
            Continue
          </button>
        </div>
      ) : (
        <div className="text-center">
          <Loader2 className="w-16 h-16 animate-spin text-brand-700 dark:text-brand-400 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-stone-900 dark:text-white mb-2">
            Completing Sign In...
          </h2>
          <p className="text-stone-600 dark:text-gray-400">
            Please wait while we set up your account
          </p>
        </div>
      )}
    </div>
  );
};

export default AuthCallback;
