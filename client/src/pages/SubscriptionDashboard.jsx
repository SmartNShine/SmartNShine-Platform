import {useState, useEffect} from "react";
import {useNavigate, useLocation} from "react-router-dom";
import {
  FaCrown,
  FaCalendarAlt,
  FaChartLine,
  FaRocket,
  FaExclamationTriangle,
  FaCheckCircle,
  FaStar,
  FaCog,
  FaShoppingCart,
  FaMoneyBillWave,
} from "react-icons/fa";
import {
  getSubscriptionStatus,
  getUsageStats,
  getSubscriptionHistory,
  cancelSubscription,
  getAIConfig,
  updateAIPreference,
} from "@/api/subscription.api";
import toast from "react-hot-toast";
import {useToggle} from "@/hooks";
import {useAuth} from "@/context/AuthContext";
import CollegeOfferCard from "@/components/offer/CollegeOfferCard";
import SharingCard from "@/components/offer/SharingCard";

/**
 * Subscription Dashboard Component
 * Shows current subscription, usage statistics, and management options
 * @param {boolean} embedded - Whether the component is embedded in another page (removes outer container)
 */
const SubscriptionDashboard = ({embedded = false}) => {
  const {user: authUser} = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState(null);
  const [usage, setUsage] = useState(null);
  const [history, setHistory] = useState([]);
  const [aiConfig, setAiConfig] = useState(null);
  const [
    showCancelModal,
    toggleCancelModal,
    setShowCancelModalTrue,
    setShowCancelModalFalse,
  ] = useToggle(false);
  const [cancelReason, setCancelReason] = useState("");
  const [
    showAISettings,
    toggleAISettings,
    setShowAISettingsTrue,
    setShowAISettingsFalse,
  ] = useToggle(false);
  const [selectedAI, setSelectedAI] = useState("auto");
  const isAdmin = authUser?.role === "admin" || subscription?.isAdmin === true;

  useEffect(() => {
    fetchDashboardData();

    // Show success message if redirected after payment
    if (location.state?.subscriptionActivated) {
      toast.success("🎉 Subscription activated successfully!");
    }
  }, []);

  const fetchDashboardData = async () => {
    try {
      const [subData, usageData, historyData, aiData] = await Promise.all([
        getSubscriptionStatus(),
        getUsageStats(),
        getSubscriptionHistory(),
        getAIConfig(),
      ]);

      console.log("📊 Dashboard - Subscription data:", subData);
      console.log("📊 Dashboard - Usage data:", usageData);
      console.log("📊 Dashboard - History data:", historyData);

      // Extract subscription from response (API returns {success: true, subscription: {...}})
      const fetchedSub = subData?.subscription || subData;
      const adminFromApi = fetchedSub?.isAdmin === true || usageData?.stats?.isAdmin === true;
      setSubscription(adminFromApi ? {...fetchedSub, isAdmin: true} : fetchedSub);
      const hasAdminAccess = authUser?.role === "admin" || adminFromApi;
      const isPro = fetchedSub?.tier === "pro" || usageData?.stats?.tier === "pro";

      const resolveLimit = (itemKey, fallbackLimit) => {
        const item = usageData?.stats?.usage?.[itemKey];
        if (hasAdminAccess) return Infinity;
        // A college offer is Pro with caps, so show the server's numbers.
        if (isPro && !usageData?.stats?.promotion) {
          if (["resumes", "aiGenerations", "atsScans", "coverLetters"].includes(itemKey)) {
            return Infinity;
          }
        }
        if (!item) return fallbackLimit ?? 0;
        if (
          item.unlimited === true ||
          item.limit === null ||
          item.limit === "unlimited" ||
          item.limit === Infinity
        ) {
          return Infinity;
        }
        return typeof item.limit === "number" ? item.limit : (fallbackLimit ?? 0);
      };

      // Transform usage data from nested structure to flat structure
      const transformedUsage = usageData?.stats?.usage
        ? {
            resumesUsed: usageData.stats.usage.resumes?.used || 0,
            resumesLimit: resolveLimit("resumes", usageData.stats.usage.resumes?.limit),
            aiGenerationsUsed: usageData.stats.usage.aiGenerations?.used || 0,
            aiGenerationsLimit: resolveLimit("aiGenerations", usageData.stats.usage.aiGenerations?.limit),
            atsScansUsed: usageData.stats.usage.atsScans?.used || 0,
            atsScansLimit: resolveLimit("atsScans", usageData.stats.usage.atsScans?.limit),
            jobMatchesUsed: usageData.stats.usage.jobMatches?.used || 0,
            jobMatchesLimit: resolveLimit("jobMatches", usageData.stats.usage.jobMatches?.limit),
            coverLettersUsed: usageData.stats.usage.coverLetters?.used || 0,
            coverLettersLimit: resolveLimit("coverLetters", usageData.stats.usage.coverLetters?.limit),
            resetDate: usageData.stats.resetDate || null,
          }
        : usageData;

      setUsage(transformedUsage);
      // Extract history from response (API returns {success: true, history: [...]})
      setHistory(historyData?.history || historyData || []);
      setAiConfig(aiData);
      setSelectedAI(aiData?.preference || "auto");
    } catch (error) {
      toast.error("Failed to load subscription data");
      console.error("Dashboard fetch error:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelSubscription = async () => {
    try {
      await cancelSubscription(cancelReason);
      toast.success(
        "Subscription cancelled. Access until " + formatDate(subscription.endDate)
      );
      setShowCancelModalFalse();
      fetchDashboardData();
    } catch (error) {
      toast.error(error.error || "Failed to cancel subscription");
    }
  };

  const handleRenewSubscription = async () => {
    try {
      // Get current subscription details
      if (!subscription?.tier || !subscription?.plan) {
        toast.error("Unable to determine subscription details");
        return;
      }

      // Show loading toast
      toast.loading("Opening the plans...", {duration: 1500});

      // Simply redirect to pricing page - user will select the same plan
      // This is cleaner than pre-creating the order
      setTimeout(() => {
        navigate("/pricing");
      }, 1500);
    } catch (error) {
      console.error("Renew error:", error);
      toast.error("Couldn't open the plans");
    }
  };

  const handleUpdateAIPreference = async (preference) => {
    try {
      await updateAIPreference(preference);
      setSelectedAI(preference);
      toast.success(`AI preference updated to ${preference.toUpperCase()}`);
      setShowAISettingsFalse();
      fetchDashboardData();
    } catch (error) {
      toast.error(error.error || "Failed to update AI preference");
    }
  };

  const getProgressColor = (percentage) => {
    if (percentage >= 90) return "bg-red-500";
    if (percentage >= 70) return "bg-yellow-500";
    return "bg-green-500";
  };

  const getTierColor = (tier) => {
    const colors = {
      free: "text-stone-600 dark:text-gray-300",
      "one-time": "text-brand-700",
      pro: "text-brand-500 dark:text-brand-400",
    };
    return colors[tier] || "text-stone-600 dark:text-gray-300";
  };

  const getTierBadge = (tier) => {
    const badges = {
      free: {bg: "bg-stone-100 dark:bg-zinc-800", text: "text-stone-800 dark:text-zinc-200", icon: <FaStar />},
      "one-time": {
        bg: "bg-stone-100 dark:bg-white/[0.06]",
        text: "text-brand-800 dark:text-brand-300",
        icon: <FaRocket />,
      },
      pro: {bg: "bg-stone-100 dark:bg-white/[0.06]", text: "text-brand-800 dark:text-brand-300", icon: <FaCrown className="text-brand-500" />},
    };
    return badges[tier] || badges.free;
  };

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const formatPrice = (amount) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount);
  };

  // Calculate purchase statistics
  const getPurchaseStats = () => {
    // A free college offer isn't a purchase.
    const purchases = (history || []).filter((h) => h.source !== "college_promotion");
    if (purchases.length === 0) return null;

    const stats = {
      total: purchases.length,
      oneTimePlans: purchases.filter((h) => h.tier === "one-time").length,
      proPlans: purchases.filter((h) => h.tier === "pro").length,
      totalSpent: purchases.reduce((sum, h) => sum + (h.amount || 0), 0),
      hasActivePro:
        subscription?.tier === "pro" && subscription?.status === "active",
    };

    return stats;
  };

  // Get all active one-time plans with their individual expiry dates
  const getActiveOneTimePlans = () => {
    if (!history || history.length === 0) return [];

    return history
      .filter(
        (h) =>
          h.tier === "one-time" &&
          h.status === "active" &&
          new Date(h.endDate) > new Date()
      )
      .sort((a, b) => new Date(b.startDate) - new Date(a.startDate)); // Sort by newest first
  };

  // The running Pro plan. The newest purchase already includes the days left on earlier ones,
  // and a cancelled plan runs until its end date.
  const getActiveProPlans = () => {
    if (!history || history.length === 0) return [];

    return history
      .filter(
        (h) =>
          h.tier === "pro" &&
          h.source !== "college_promotion" &&
          (h.status === "active" || (h.status === "cancelled" && subscription?.canAddTime)) &&
          new Date(h.endDate) > new Date()
      )
      .sort((a, b) => new Date(b.startDate) - new Date(a.startDate))
      .slice(0, 1);
  };

  if (loading) {
    return (
      <div
        className={
          embedded
            ? "flex items-center justify-center py-12"
            : "min-h-screen bg-stone-100 dark:bg-gray-900 flex items-center justify-center"
        }
      >
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-brand-500 mx-auto"></div>
          <p className="mt-4 text-stone-600 dark:text-gray-300">
            Loading dashboard...
          </p>
        </div>
      </div>
    );
  }

  const badge = getTierBadge(subscription?.tier || "free");

  // Content component (without outer wrapper)
  const DashboardContent = () => (
    <div
      className={embedded ? "" : "workspace-container"}
    >
      {/* Header - only show if not embedded */}
      {!embedded && (
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-stone-900 dark:text-gray-900 dark:text-white mb-1">
            Subscription Dashboard
          </h1>
          <p className="text-stone-600 dark:text-gray-700 dark:text-gray-300 text-sm">
            Manage your subscription and track your usage
          </p>
        </div>
      )}

      {!isAdmin && subscription?.promotion && (
        <>
          <CollegeOfferCard offer={subscription.promotion} />
          <SharingCard className="mb-6" />
        </>
      )}

      {/* Current Plan Card - Only show for Free tier */}
      {!isAdmin && subscription?.tier === "free" && (
        <div className="bg-white/80 dark:bg-white/5 backdrop-blur-xl rounded-2xl shadow-lg dark:shadow-2xl border border-stone-200/50 dark:border-white/10 p-6 mb-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center">
            <div className="flex items-center mb-4 md:mb-0">
              <div
                className={`${badge.bg} ${badge.text} p-3 rounded-full text-2xl mr-3`}
              >
                {badge.icon}
              </div>
              <div>
                <h2 className="text-2xl font-bold text-stone-900 dark:text-white uppercase">
                  Free Plan
                </h2>
                <p className="text-stone-600 dark:text-gray-300 text-sm">
                  <span className="flex items-center text-green-600">
                    <FaCheckCircle className="mr-2" /> Active
                  </span>
                </p>
              </div>
            </div>
            <button
              onClick={() => navigate("/pricing")}
              className="bg-action text-action-fg px-5 py-2.5 rounded-xl font-semibold hover:bg-action-hover transition-all shadow-md hover:shadow-lg text-sm"
            >
              Upgrade Now
            </button>
          </div>
        </div>
      )}

      {/* Admin / Direct Pro Plan Card */}
      {(isAdmin || (subscription?.tier === "pro" && !subscription?.promotion?.inUse && getActiveProPlans().length === 0)) && (
        <div className="bg-gradient-to-br from-brand-500/10 via-white/80 to-brand-500/10 dark:from-brand-500/10 dark:via-zinc-900/90 dark:to-brand-500/10 backdrop-blur-xl rounded-2xl shadow-lg dark:shadow-2xl border border-brand-500/30 p-6 mb-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="flex items-center gap-4">
              <div className="p-3.5 rounded-2xl bg-stone-100 text-stone-700 border border-stone-200 shadow-inner dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10">
                <FaCrown className="text-2xl" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-stone-900 dark:text-white">
                    {isAdmin
                      ? "Administrator Pro Access"
                      : "Active Pro Plan"}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    Active • Unlimited
                  </span>
                </div>
                <p className="text-sm text-stone-600 dark:text-zinc-300 mt-0.5">
                  {isAdmin
                    ? "Your administrator account has unrestricted access to all features, AI models, and resume tools."
                    : "You have full access to all Pro features with unlimited generations."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs px-3 py-1.5 rounded-xl font-semibold bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 border border-stone-200 dark:border-zinc-700">
                {isAdmin
                  ? "Admin Lifetime Access"
                  : "Unlimited Plan"}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Active Pro Plans Timeline */}
      {(() => {
        const activeProPlans = getActiveProPlans();
        if (activeProPlans.length === 0) return null;

        return (
          <div className="mb-6 mt-6">
            <div className="flex items-center mb-4">
              <FaCrown className="text-2xl text-brand-500 mr-2" />
              <div>
                <h2 className="text-xl font-bold text-stone-900 dark:text-white">
                  Your Pro Plan
                </h2>
                <p className="text-xs text-stone-600 dark:text-gray-300">
                  {activeProPlans[0].status === "cancelled"
                    ? "Cancelled. You keep full access until the end date."
                    : "You have full access until the end date."}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeProPlans.map((plan, index) => {
                const daysRemaining = Math.max(
                  0,
                  Math.ceil(
                    (new Date(plan.endDate) - new Date()) /
                      (1000 * 60 * 60 * 24)
                  )
                );
                // A plan bought early also holds the days left on the one before it.
                const start = new Date(plan.startDate).getTime();
                const length = new Date(plan.endDate).getTime() - start;
                const progressPercentage = Math.min(100, Math.max(0, ((Date.now() - start) / length) * 100));

                return (
                  <div
                    key={plan._id || index}
                    className="bg-white/80 dark:bg-white/5 backdrop-blur-xl rounded-2xl shadow-lg dark:shadow-2xl border border-stone-200/50 dark:border-white/10 overflow-hidden"
                  >
                    <div className="bg-stone-100 dark:bg-white/[0.06] p-4 border-b border-stone-200 dark:border-white/10">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h3 className="text-base font-bold text-stone-900 dark:text-white">
                            Pro Plan
                          </h3>
                          <p className="text-xs text-stone-600 dark:text-gray-300">
                            {plan.plan === "monthly" ? "Monthly" : "Yearly"}{" "}
                            Subscription
                          </p>
                          <p className="text-xs text-stone-500 dark:text-gray-400 mt-0.5">
                            Started: {formatDate(plan.startDate)}
                          </p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${plan.status === "cancelled" ? "bg-stone-200 dark:bg-white/10 text-stone-700 dark:text-gray-300" : "bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300"}`}>
                          {plan.status === "cancelled" ? "Cancelled" : "Active"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 mb-3">
                        <div>
                          <p className="text-xs text-stone-600 dark:text-gray-400 mb-1">
                            Ends On
                          </p>
                          <p className="text-sm font-bold text-stone-900 dark:text-white">
                            {formatDate(plan.endDate)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-stone-600 dark:text-gray-400 mb-1">
                            Days Left
                          </p>
                          <p className="text-2xl font-bold text-brand-700 dark:text-brand-400">
                            {daysRemaining}
                          </p>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="mb-3">
                        <div className="flex justify-between text-xs text-stone-600 dark:text-gray-400 mb-1">
                          <span>Plan Progress</span>
                          <span>{Math.round(progressPercentage)}%</span>
                        </div>
                        <div className="w-full bg-stone-200/50 dark:bg-white/10 rounded-full h-2">
                          <div
                            className="h-2 rounded-full bg-brand-500 transition-all"
                            style={{width: `${progressPercentage}%`}}
                          ></div>
                        </div>
                      </div>

                      <div className="bg-white dark:bg-black rounded-lg p-3 mb-3 border border-stone-200 dark:border-zinc-800">
                        <p className="text-xs font-semibold text-stone-700 dark:text-gray-300 mb-2">
                          ✨ Your Pro Benefits:
                        </p>
                        <ul className="text-xs text-stone-600 dark:text-gray-400 space-y-1">
                          <li>🤖 Unlimited AI Requests</li>
                          <li>📄 Unlimited resumes</li>
                          <li>🎯 Premium AI Models (GPT-5.4)</li>
                          <li>💎 Priority Support</li>
                        </ul>
                      </div>

                      <div className="bg-white dark:bg-black rounded-lg p-3 mb-4 border border-stone-200 dark:border-zinc-800">
                        <p className="text-xs text-stone-600 dark:text-gray-400 mb-1">
                          💳 Active until {formatDate(plan.endDate)}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-gray-500">
                          You won't be charged automatically. Add a month
                          anytime and the days left are kept.
                        </p>
                      </div>

                      {plan.receiptId && (
                        <p className="text-xs text-stone-500 dark:text-gray-400">
                          Receipt: {plan.receiptId}
                        </p>
                      )}
                    </div>

                    {/* Action Buttons for Pro Plan */}
                    <div className="p-3 bg-stone-100 dark:bg-white/5 flex flex-wrap gap-2 border-t border-stone-200/50 dark:border-white/10">
                      {!isAdmin && (
                        <>
                          <button
                            onClick={() => navigate("/pricing")}
                            className="flex-1 bg-action text-action-fg px-3 py-1.5 rounded-lg font-semibold hover:bg-action-hover transition-all text-xs"
                          >
                            Change Plan
                          </button>
                          <button
                            onClick={handleRenewSubscription}
                            className="flex-1 bg-green-600 text-white px-3 py-1.5 rounded-lg font-semibold hover:bg-green-700 transition-all text-xs"
                          >
                            Add Another Month
                          </button>
                        </>
                      )}
                      {plan.status !== "cancelled" && (
                        <button
                          onClick={setShowCancelModalTrue}
                          className="flex-1 bg-red-600 text-white px-3 py-1.5 rounded-lg font-semibold hover:bg-red-700 transition-all text-xs"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* All Active One-Time Plans */}
      {(() => {
        const activeOneTimePlans = getActiveOneTimePlans();
        if (activeOneTimePlans.length === 0) return null;

        return (
          <div className="mb-6">
            <div className="flex items-center mb-4">
              <FaRocket className="text-2xl text-brand-700 mr-2" />
              <div>
                <h2 className="text-xl font-bold text-stone-900 dark:text-white">
                  Active One-Time Plans
                </h2>
                <p className="text-xs text-stone-600 dark:text-gray-300">
                  You have {activeOneTimePlans.length} active one-time plan
                  {activeOneTimePlans.length > 1 ? "s" : ""}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeOneTimePlans.map((plan, index) => {
                const daysRemaining = Math.max(
                  0,
                  Math.ceil(
                    (new Date(plan.endDate) - new Date()) /
                      (1000 * 60 * 60 * 24)
                  )
                );
                const progressPercentage = Math.min(
                  100,
                  ((21 - daysRemaining) / 21) * 100
                );

                return (
                  <div
                    key={plan._id || index}
                    className="bg-white dark:bg-black rounded-xl shadow-sm dark:shadow-lg border border-stone-200 dark:border-zinc-800 overflow-hidden"
                  >
                    <div className="bg-stone-100 dark:bg-white/[0.06] p-4 border-b border-stone-200 dark:border-white/10">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h3 className="text-base font-bold text-stone-900 dark:text-white">
                            One-Time Plan #{activeOneTimePlans.length - index}
                          </h3>
                          <p className="text-xs text-stone-500 dark:text-gray-400 mt-0.5">
                            Started: {formatDate(plan.startDate)}
                          </p>
                        </div>
                        <span className="bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 px-2 py-0.5 rounded-full text-xs font-semibold">
                          Active
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 mb-3">
                        <div>
                          <p className="text-xs text-stone-600 dark:text-gray-400 mb-0.5">
                            Expires On
                          </p>
                          <p className="text-sm font-bold text-stone-900 dark:text-white">
                            {formatDate(plan.endDate)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-stone-600 dark:text-gray-400 mb-0.5">
                            Days Left
                          </p>
                          <p className="text-xl font-bold text-brand-700 dark:text-brand-400">
                            {daysRemaining}
                          </p>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="mb-3">
                        <div className="flex justify-between text-xs text-stone-600 dark:text-gray-400 mb-1">
                          <span>Time Used</span>
                          <span>{Math.round(progressPercentage)}%</span>
                        </div>
                        <div className="w-full bg-stone-200/50 dark:bg-white/10 rounded-full h-1.5">
                          <div
                            className={`h-1.5 rounded-full transition-all ${
                              progressPercentage >= 90
                                ? "bg-red-500"
                                : progressPercentage >= 70
                                  ? "bg-yellow-500"
                                  : "bg-green-500"
                            }`}
                            style={{width: `${progressPercentage}%`}}
                          ></div>
                        </div>
                      </div>

                      <div className="bg-white dark:bg-black rounded-lg p-3 mb-3 border border-stone-200 dark:border-zinc-800">
                        <p className="text-xs font-semibold text-stone-700 dark:text-gray-300 mb-2">
                          ✨ Your Plan Includes:
                        </p>
                        <ul className="text-xs text-stone-600 dark:text-gray-400 space-y-1">
                          <li>🤖 150 AI Requests (21-day period)</li>
                          <li>📄 1 Resume</li>
                          <li>🎯 Premium AI Models (GPT-5.4)</li>
                          <li>⚡ Full Feature Access</li>
                        </ul>
                      </div>

                      {plan.receiptId && (
                        <p className="text-xs text-stone-500 dark:text-gray-400">
                          Receipt: {plan.receiptId}
                        </p>
                      )}
                    </div>

                    {/* Action Buttons for One-Time Plan */}
                    {!isAdmin && (
                      <div className="p-3 bg-stone-100 dark:bg-white/5 flex flex-wrap gap-2 border-t border-stone-200/50 dark:border-white/10">
                        <button
                          onClick={() => navigate("/pricing")}
                          className="flex-1 bg-action text-action-fg px-3 py-1.5 rounded-lg font-semibold hover:bg-action-hover transition-all text-xs"
                        >
                          Upgrade to Pro
                        </button>
                        <button
                          onClick={handleRenewSubscription}
                          className="flex-1 bg-action text-action-fg px-3 py-1.5 rounded-lg font-semibold hover:bg-action-hover transition-all text-xs"
                        >
                          Buy Another
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!isAdmin && (
              <div className="mt-4 bg-brand-50 dark:bg-brand-900/10 border-l-4 border-brand-500 p-3 rounded-r-lg">
                <p className="text-xs text-brand-800 dark:text-brand-300">
                  💡 <strong>Tip:</strong> Each one-time plan gives you 21 days of
                  access from its purchase date. You can buy multiple plans to
                  extend your access period!
                </p>
              </div>
            )}
          </div>
        );
      })()}

      {/* Purchase Statistics */}
      {(() => {
        const stats = getPurchaseStats();
        if (!stats || stats.total === 0) return null;

        return (
          <div className="bg-gradient-to-br from-brand-50/50 to-brand-50/30 dark:from-gray-800 dark:to-gray-700 rounded-xl shadow-lg p-6 mb-6">
            <div className="flex items-center mb-4">
              <FaChartLine className="text-2xl text-brand-700 mr-3" />
              <h2 className="text-xl font-bold text-stone-900 dark:text-white">
                Purchase Statistics
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              {/* Total Purchases */}
              <div className="bg-white/80 dark:bg-white/5 backdrop-blur-xl rounded-2xl p-3 shadow-lg dark:shadow-2xl border border-stone-200/50 dark:border-white/10">
                <div className="flex items-center justify-between mb-1.5">
                  <FaShoppingCart className="text-xl text-brand-700" />
                  <span className="text-2xl font-bold text-stone-900 dark:text-white">
                    {stats.total}
                  </span>
                </div>
                <p className="text-xs text-stone-600 dark:text-gray-300 font-medium">
                  Total Purchases
                </p>
              </div>

              {/* One-Time Plans */}
              {stats.oneTimePlans > 0 && (
                <div className="bg-white/80 dark:bg-white/5 backdrop-blur-xl rounded-2xl p-3 shadow-lg dark:shadow-2xl border border-stone-200/50 dark:border-white/10">
                  <div className="flex items-center justify-between mb-1.5">
                    <FaRocket className="text-xl text-brand-600" />
                    <span className="text-2xl font-bold text-brand-700">
                      {stats.oneTimePlans}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-gray-300 font-medium">
                    One-Time Plans
                  </p>
                </div>
              )}

              {/* Pro Plans */}
              {stats.proPlans > 0 && (
                <div className="bg-white/80 dark:bg-white/5 backdrop-blur-xl rounded-2xl p-3 shadow-lg dark:shadow-2xl border border-stone-200/50 dark:border-white/10">
                  <div className="flex items-center justify-between mb-1.5">
                    <FaCrown className="text-xl text-brand-500" />
                    <span className="text-2xl font-bold text-brand-600 dark:text-brand-400">
                      {stats.proPlans}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-gray-300 font-medium">
                    Pro Plans
                  </p>
                </div>
              )}

              {/* Total Spent */}
              <div className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900 dark:to-emerald-900 rounded-lg p-3 shadow-md">
                <div className="flex items-center justify-between mb-1.5">
                  <FaMoneyBillWave className="text-xl text-green-600" />
                  <span className="text-xl font-bold text-green-700 dark:text-green-400">
                    {formatPrice(stats.totalSpent)}
                  </span>
                </div>
                <p className="text-xs text-stone-700 dark:text-gray-700 dark:text-gray-300 font-medium">
                  Total Investment
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* AI Engine Status */}
      <div className="bg-white/80 dark:bg-white/5 backdrop-blur-xl rounded-2xl shadow-lg dark:shadow-2xl p-6 mb-6 border border-stone-200/50 dark:border-white/10">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <h2 className="text-xl font-bold text-stone-900 dark:text-white">
                AI Engine
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                Active
              </span>
            </div>
            <p className="text-sm text-stone-600 dark:text-gray-300">
              Powered by <span className="font-bold text-stone-900 dark:text-white">OpenAI GPT-5.4</span> — Enterprise-grade reasoning, recruiter-calibrated STAR achievements, and deep ATS analysis.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-stone-100 text-stone-700 dark:text-zinc-200 border border-stone-200 dark:bg-white/[0.06] dark:border-white/10">
              <span className="w-2 h-2 rounded-full bg-brand-500 animate-pulse"></span>
              OpenAI GPT-5.4
            </span>
          </div>
        </div>
      </div>

      {/* Usage Statistics */}
      <div className="bg-white/80 dark:bg-white/5 backdrop-blur-xl rounded-2xl shadow-lg dark:shadow-2xl p-6 mb-6 border border-stone-200/50 dark:border-white/10">
        <h2 className="text-xl font-bold text-stone-900 dark:text-white mb-4">
          Usage Statistics
        </h2>

        {usage && (
          <div className="space-y-4">
            {/* Resumes */}
            {usage.resumesLimit !== undefined && (
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <span className="font-semibold text-sm text-stone-700 dark:text-gray-200">
                    Resumes Generated
                  </span>
                  <span className="text-sm text-stone-600 dark:text-gray-300 flex items-center gap-1.5">
                    <span className="font-semibold text-stone-900 dark:text-white">
                      {usage.resumesUsed}
                    </span>
                    <span>/</span>
                    {usage.resumesLimit === Infinity ? (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        Unlimited
                      </span>
                    ) : (
                      <span>{usage.resumesLimit}</span>
                    )}
                  </span>
                </div>
                {usage.resumesLimit !== Infinity && usage.resumesLimit > 0 && (
                  <div className="w-full bg-stone-200/50 dark:bg-white/10 rounded-full h-2 shadow-inner">
                    <div
                      className={`h-2 rounded-full transition-all ${getProgressColor(
                        (usage.resumesUsed / usage.resumesLimit) * 100
                      )}`}
                      style={{
                        width: `${Math.min(
                          (usage.resumesUsed / usage.resumesLimit) * 100,
                          100
                        )}%`,
                      }}
                    ></div>
                  </div>
                )}
              </div>
            )}

            {/* AI Requests */}
            {usage.aiGenerationsLimit !== undefined && (
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <span className="font-semibold text-sm text-stone-700 dark:text-gray-200">
                    AI Requests{" "}
                    {subscription?.tier === "one-time"
                      ? "(21-day period)"
                      : subscription?.promotion?.inUse ? "(College Offer)" : "(This Month)"}
                  </span>
                  <span className="text-sm text-stone-600 dark:text-gray-300 flex items-center gap-1.5">
                    <span className="font-semibold text-stone-900 dark:text-white">
                      {usage.aiGenerationsUsed}
                    </span>
                    <span>/</span>
                    {usage.aiGenerationsLimit === Infinity ? (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        Unlimited
                      </span>
                    ) : (
                      <span>{usage.aiGenerationsLimit}</span>
                    )}
                  </span>
                </div>
                {usage.aiGenerationsLimit !== Infinity && usage.aiGenerationsLimit > 0 && (
                  <div className="w-full bg-stone-200/50 dark:bg-white/10 rounded-full h-2 shadow-inner">
                    <div
                      className={`h-2 rounded-full transition-all ${getProgressColor(
                        (usage.aiGenerationsUsed / usage.aiGenerationsLimit) *
                          100
                      )}`}
                      style={{
                        width: `${Math.min(
                          (usage.aiGenerationsUsed / usage.aiGenerationsLimit) *
                            100,
                          100
                        )}%`,
                      }}
                    ></div>
                  </div>
                )}
                {usage.aiGenerationsLimit !== Infinity && (
                  <div className="mt-1">
                    <p className="text-xs text-stone-500 dark:text-gray-400">
                      💡 AI features include: Resume parsing, content
                      enhancement, summary generation, and skills categorization
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* ATS Scans */}
            {usage.atsScansLimit !== undefined &&
              (usage.atsScansLimit > 0 || usage.atsScansLimit === Infinity) && (
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="font-semibold text-sm text-stone-700 dark:text-gray-200">
                      ATS Scans
                    </span>
                    <span className="text-sm text-stone-600 dark:text-gray-300 flex items-center gap-1.5">
                      <span className="font-semibold text-stone-900 dark:text-white">
                        {usage.atsScansUsed || 0}
                      </span>
                      <span>/</span>
                      {usage.atsScansLimit === Infinity ? (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          Unlimited
                        </span>
                      ) : (
                        <span>{usage.atsScansLimit}</span>
                      )}
                    </span>
                  </div>
                  {usage.atsScansLimit !== Infinity && usage.atsScansLimit > 0 && (
                    <div className="w-full bg-stone-200/50 dark:bg-white/10 rounded-full h-2 shadow-inner">
                      <div
                        className={`h-2 rounded-full transition-all ${getProgressColor(
                          (usage.atsScansUsed / usage.atsScansLimit) * 100
                        )}`}
                        style={{
                          width: `${Math.min(
                            (usage.atsScansUsed / usage.atsScansLimit) * 100,
                            100
                          )}%`,
                        }}
                      ></div>
                    </div>
                  )}
                </div>
              )}

            {/* TEMPORARILY HIDDEN FOR RAZORPAY COMPLIANCE - Job Matches */}

            {/* Cover Letters */}
            {usage.coverLettersLimit !== undefined &&
              (usage.coverLettersLimit > 0 || usage.coverLettersLimit === Infinity) && (
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="font-semibold text-sm text-stone-700 dark:text-gray-200">
                      Cover Letters
                    </span>
                    <span className="text-sm text-stone-600 dark:text-gray-300 flex items-center gap-1.5">
                      <span className="font-semibold text-stone-900 dark:text-white">
                        {usage.coverLettersUsed || 0}
                      </span>
                      <span>/</span>
                      {usage.coverLettersLimit === Infinity ? (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          Unlimited
                        </span>
                      ) : (
                        <span>{usage.coverLettersLimit}</span>
                      )}
                    </span>
                  </div>
                  {usage.coverLettersLimit !== Infinity && usage.coverLettersLimit > 0 && (
                    <div className="w-full bg-stone-200/50 dark:bg-white/10 rounded-full h-2 shadow-inner">
                      <div
                        className={`h-2 rounded-full transition-all ${getProgressColor(
                          (usage.coverLettersUsed / usage.coverLettersLimit) *
                            100
                        )}`}
                        style={{
                          width: `${Math.min(
                            (usage.coverLettersUsed / usage.coverLettersLimit) *
                              100,
                            100
                          )}%`,
                        }}
                      ></div>
                    </div>
                  )}
                </div>
              )}

            {/* Reset Date */}
            {usage.resetDate && (
              <div className="bg-stone-100 dark:bg-white/[0.06] border border-stone-200 dark:border-white/10 rounded-lg p-3 mt-3">
                <p className="text-xs text-brand-800 dark:text-brand-200 font-semibold">
                  Usage resets on: {formatDate(usage.resetDate)}
                </p>
              </div>
            )}
          </div>
        )}

        {!usage && (
          <p className="text-sm text-stone-600 dark:text-gray-300">
            No usage data available
          </p>
        )}
      </div>

      {/* Payment History */}
      <div className="bg-white/80 dark:bg-white/5 backdrop-blur-xl rounded-2xl shadow-lg dark:shadow-2xl p-6 border border-stone-200/50 dark:border-white/10">
        <h2 className="text-xl font-bold text-stone-900 dark:text-white mb-4">
          Payment History
        </h2>

        {history && history.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-stone-100 dark:bg-white/5">
                <tr>
                  <th className="px-3 py-2 text-left text-xs text-stone-700 dark:text-gray-200 font-semibold">
                    Date
                  </th>
                  <th className="px-3 py-2 text-left text-xs text-stone-700 dark:text-gray-200 font-semibold">
                    Receipt ID
                  </th>
                  <th className="px-3 py-2 text-left text-xs text-stone-700 dark:text-gray-200 font-semibold">
                    Plan
                  </th>
                  <th className="px-3 py-2 text-left text-xs text-stone-700 dark:text-gray-200 font-semibold">
                    Amount
                  </th>
                  <th className="px-3 py-2 text-left text-xs text-stone-700 dark:text-gray-200 font-semibold">
                    Payment ID
                  </th>
                  <th className="px-3 py-2 text-left text-xs text-stone-700 dark:text-gray-200 font-semibold">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-gray-700">
                {history.map((payment, index) => (
                  <tr
                    key={payment._id || payment.receiptId || `payment-${index}`}
                    className="hover:bg-brand-50/50 dark:hover:bg-white/5 transition-colors"
                  >
                    <td className="px-3 py-2 text-xs text-stone-600 dark:text-gray-300">
                      {formatDate(payment.createdAt || payment.date)}
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-mono text-xs text-brand-700 dark:text-brand-400">
                        {payment.receiptId || "LEGACY"}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`font-semibold text-xs ${getTierColor(
                          payment.tier
                        )}`}
                      >
                        {payment.tier?.toUpperCase()} - {payment.plan}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-semibold text-xs text-stone-900 dark:text-white">
                      {formatPrice(payment.amount)}
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-mono text-xs text-stone-500 dark:text-gray-500 dark:text-gray-600 dark:text-gray-400 break-all">
                        {payment.paymentId ? payment.paymentId : "N/A"}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          payment.status === "active"
                            ? "bg-green-100 text-green-800"
                            : payment.status === "expired"
                              ? "bg-stone-100 text-stone-800"
                              : "bg-stone-100 text-stone-700 dark:text-zinc-200 dark:bg-white/[0.06]"
                        }`}
                      >
                        {payment.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-6">
            <p className="text-sm font-medium text-stone-600 dark:text-gray-300 mb-1">
              {isAdmin
                ? "Administrator Account — Unlimited access active (No billing required)"
                : "No payment history yet"}
            </p>
            {!isAdmin && (
              <button
                onClick={() => navigate("/pricing")}
                className="text-sm text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 font-semibold mt-2"
              >
                View Plans →
              </button>
            )}
          </div>
        )}
      </div>

      {/* Cancel Subscription Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-md w-full p-5">
            <h3 className="text-xl font-bold text-stone-900 dark:text-gray-900 dark:text-white mb-3">
              Cancel Subscription
            </h3>
            <p className="text-sm text-stone-600 dark:text-gray-700 dark:text-gray-300 mb-3">
              Are you sure you want to cancel your subscription? You'll continue
              to have access until {formatDate(subscription?.endDate)}.
            </p>
            <textarea
              placeholder="Tell us why you're cancelling (optional)"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full border border-stone-300 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-900 dark:text-white rounded-lg p-2.5 mb-3 focus:ring-2 focus:ring-brand-500 focus:border-transparent text-sm"
              rows="3"
            />
            <div className="flex gap-3">
              <button
                onClick={setShowCancelModalFalse}
                className="flex-1 bg-stone-200/50 dark:bg-white/10 text-stone-700 dark:text-gray-200 py-1.5 rounded-lg hover:bg-stone-300/50 dark:hover:bg-white/20 transition-all text-sm border border-stone-200/50 dark:border-white/10"
              >
                Keep Subscription
              </button>
              <button
                onClick={handleCancelSubscription}
                className="flex-1 bg-red-600 text-white py-1.5 rounded-lg hover:bg-red-700 transition-all text-sm"
              >
                Cancel Subscription
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // Called, not rendered as a component: it is a new function on every render, and React
  // would throw away what the student typed in the cards inside it.
  if (embedded) {
    return DashboardContent();
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-white to-stone-50 dark:from-zinc-950 dark:via-zinc-900 dark:to-zinc-950 py-8">
      <div className="workspace-container">
        {DashboardContent()}
      </div>
    </div>
  );
};

export default SubscriptionDashboard;
