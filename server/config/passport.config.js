import passport from "passport";
import {Strategy as GoogleStrategy} from "passport-google-oauth20";
import {Strategy as GitHubStrategy} from "passport-github2";
import User from "../models/User.model.js";
import {accountForOAuth} from "../services/oauthAccount.service.js";

/**
 * Passport Configuration for OAuth Authentication
 * Supports Google and GitHub OAuth 2.0
 */

export const isOAuthConfigured = (provider) => {
  const id = process.env[`${provider.toUpperCase()}_CLIENT_ID`];
  const secret = process.env[`${provider.toUpperCase()}_CLIENT_SECRET`];
  return Boolean(id && secret && !id.includes("PLACEHOLDER"));
};

// ==========================================
// SERIALIZE/DESERIALIZE USER
// ==========================================

// Serialize user to store in session
passport.serializeUser((user, done) => {
  done(null, user.id);
});

// Deserialize user from session
passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (error) {
    done(error, null);
  }
});

// ==========================================
// GOOGLE OAUTH STRATEGY
// ==========================================

// Only initialize Google strategy if credentials are provided
if (isOAuthConfigured("google")) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: `${process.env.SERVER_URL}/api/auth/google/callback`,
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0];
          const {user, passwordRemoved} = await accountForOAuth({
            provider: "google",
            id: profile.id,
            email: email?.verified === true ? email.value : null,
            name: profile.displayName,
            picture: profile.photos?.[0]?.value,
          });
          done(null, user, {passwordRemoved});
        } catch (error) {
          done(error);
        }
      }
    )
  );
  console.log("✅ Google OAuth strategy initialized");
} else {
  console.log(
    "⚠️  Google OAuth not configured - set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET"
  );
}

// ==========================================
// GITHUB OAUTH STRATEGY
// ==========================================

// Only initialize GitHub strategy if credentials are provided
if (isOAuthConfigured("github")) {
  passport.use(
    new GitHubStrategy(
      {
        clientID: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        callbackURL: `${process.env.SERVER_URL}/api/auth/github/callback`,
        scope: ["user:email"],
        // Without this, passport drops GitHub's "verified" flag.
        allRawEmails: true,
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails?.find(
            ({primary, verified}) => primary && verified
          );
          const {user, passwordRemoved} = await accountForOAuth({
            provider: "github",
            id: profile.id,
            email: email?.value,
            name: profile.displayName || profile.username,
            picture: profile.photos?.[0]?.value,
          });
          done(null, user, {passwordRemoved});
        } catch (error) {
          done(error);
        }
      }
    )
  );
  console.log("✅ GitHub OAuth strategy initialized");
} else {
  console.log(
    "⚠️  GitHub OAuth not configured - set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET"
  );
}

export default passport;
