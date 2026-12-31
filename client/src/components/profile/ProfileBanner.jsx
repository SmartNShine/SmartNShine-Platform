import { Shield, Sparkles, Crown } from "lucide-react";

export default function ProfileBanner({ user, currentTier = "free" }) {
  const displayName =
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ""}`.trim() : null) ||
    user?.email?.split("@")[0] ||
    "My Profile";
  const isAdmin = user?.role === "admin" || currentTier === "admin";
  const hasPremiumAccess = isAdmin || currentTier === "pro";
  const accessLabel = isAdmin ? "Administrator Access" : currentTier === "pro" ? "Pro Plan" : "Free Plan";

  return (
    <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-stone-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-950 p-5 sm:p-6 lg:py-6 lg:px-8 shadow-xs mb-6">

      <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-stone-900 dark:text-white tracking-tight">
              {displayName}
            </h1>
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider ${
              hasPremiumAccess
                ? "bg-stone-100 text-stone-700 dark:text-zinc-200 border border-stone-200 dark:bg-white/[0.06] dark:border-white/10"
                : "bg-stone-100 text-stone-700 dark:text-zinc-200 border border-stone-200 dark:bg-white/[0.06] dark:border-white/10"
            }`}>
              {hasPremiumAccess ? <Crown className="w-3 h-3 text-brand-500" /> : <Sparkles className="w-3 h-3 text-brand-600" />}
              <span>{accessLabel}</span>
            </span>
          </div>

          <p className="text-xs sm:text-sm text-stone-500 dark:text-zinc-400 break-all font-medium">
            {user?.email || "No email linked"}
          </p>
        </div>

        {/* Quick Snapshot Pills */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-zinc-950 border border-stone-200/80 dark:border-white/5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-bold text-stone-700 dark:text-zinc-300">
              Account Active
            </span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-zinc-950 border border-stone-200/80 dark:border-white/5">
            <Shield className="w-3.5 h-3.5 text-brand-600" />
            <span className="text-xs font-bold text-stone-700 dark:text-zinc-300">
              SSL Encrypted
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
