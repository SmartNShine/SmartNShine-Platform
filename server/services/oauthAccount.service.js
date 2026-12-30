import User from "../models/User.model.js";
import {notifyNewUser} from "./adminNotification.service.js";

/** The provider signed the visitor in, but they may not use an account here. */
export class OAuthAccountError extends Error {
  constructor(code) {
    super(`OAuth sign-in refused: ${code}`);
    this.code = code;
  }
}

/**
 * Find, link or create the account for a Google or GitHub identity.
 * `email` must be null unless the provider has verified it.
 */
export async function accountForOAuth({provider, id, email, name, picture}) {
  // An undefined id would be dropped from the query below and match any user.
  if (!id) throw new OAuthAccountError("sign_in_failed");
  const idField = `${provider}Id`;

  const known = await User.findOne({[idField]: id});
  if (known) {
    known.lastLogin = new Date();
    await known.save();
    return {user: known, passwordRemoved: false};
  }

  if (!email) throw new OAuthAccountError("email_unverified");
  const user = await User.findOne({email: email.toLowerCase()});
  if (!user) {
    const created = await User.create({
      [idField]: id,
      email,
      name: name || email.split("@")[0],
      provider,
      profilePicture: picture,
      lastLogin: new Date(),
    });
    notifyNewUser(created, provider);
    return {user: created, passwordRemoved: false};
  }

  // Addresses get reassigned. A second identity must not take over the first one's account.
  if (user[idField]) throw new OAuthAccountError("account_conflict");

  // Sign-up never checks who owns the mailbox, so whoever set this password may be a
  // stranger waiting for the owner to arrive. Only a password set through an emailed
  // link is known to be the owner's.
  const passwordRemoved = Boolean(user.password) && !user.passwordVerifiedAt;
  if (passwordRemoved) {
    user.password = undefined;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
  }
  user[idField] = id;
  user.provider = provider;
  user.profilePicture ||= picture;
  user.lastLogin = new Date();
  await user.save();
  return {user, passwordRemoved};
}
