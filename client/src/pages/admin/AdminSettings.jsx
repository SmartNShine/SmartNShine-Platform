import { useState, useEffect } from "react";
import {
  Settings as SettingsIcon,
  Save,
  RefreshCw,
  AlertCircle,
  CheckCircle,
  Shield,
  Zap,
  ToggleRight,
} from "lucide-react";
import { getSettings, updateSettings, resetSettings } from "@/api/admin.api";
import { useToggle } from "@/hooks";

export default function AdminSettings() {
  const [settings, setSettings] = useState(null);
  const [loading, , setLoadingTrue, setLoadingFalse] = useToggle(true);
  const [saving, , setSavingTrue, setSavingFalse] = useToggle(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [activeTab, setActiveTab] = useState("general");

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoadingTrue();
      const settingsRes = await getSettings();
      setSettings(settingsRes.data.settings);
      setError(null);
    } catch (err) {
      console.error("Error fetching settings:", err);
      setError(err.response?.data?.error || "Failed to load settings");
    } finally {
      setLoadingFalse();
    }
  };

  const handleSaveSettings = async () => {
    try {
      setSavingTrue();
      await updateSettings(settings);
      setSuccess("Settings saved.");
      setTimeout(() => setSuccess(null), 3500);
      fetchData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to save settings");
    } finally {
      setSavingFalse();
    }
  };

  const handleResetSettings = async () => {
    if (
      !window.confirm(
        "Reset all settings here to their defaults? The sale under Pricing & Sale stays as it is."
      )
    ) {
      return;
    }

    try {
      setSavingTrue();
      await resetSettings();
      setSuccess("Settings reset to defaults successfully!");
      setTimeout(() => setSuccess(null), 3000);
      fetchData();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to reset settings");
    } finally {
      setSavingFalse();
    }
  };

  const updateSettingValue = (path, value) => {
    const keys = path.split(".");
    const newSettings = { ...settings };
    let current = newSettings;

    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]]) current[keys[i]] = {};
      current = current[keys[i]];
    }

    current[keys[keys.length - 1]] = value;
    setSettings(newSettings);
  };

  const tabs = [
    { id: "general", label: "General", icon: SettingsIcon },
    { id: "ai", label: "AI Quotas", icon: Zap },
    { id: "features", label: "Features", icon: ToggleRight },
    { id: "security", label: "Security & Limits", icon: Shield },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="flex flex-col items-center gap-4">
          <RefreshCw className="w-7 h-7 animate-spin text-zinc-400" />
          <p className="text-gray-600 dark:text-zinc-400 font-semibold text-sm">
            Loading settings…
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md mb-2">
            <SettingsIcon className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-400" />
            <span className="text-[11px] font-mono uppercase text-zinc-700 dark:text-zinc-300 tracking-wider">
              System
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-white tracking-tight">
            System Settings
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Site details, AI quotas, feature switches and limits. Prices and sales are under Pricing & Sale.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={fetchData}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-mono rounded-md transition-colors shadow-2xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            onClick={handleResetSettings}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 border border-rose-200 dark:border-rose-800/50 text-rose-600 dark:text-rose-400 text-xs font-mono rounded-md transition-colors disabled:opacity-50 cursor-pointer"
          >
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            onClick={handleSaveSettings}
            disabled={saving}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-zinc-900 dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-mono font-medium rounded-md shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "Saving..." : "Save All Changes"}</span>
          </button>
        </div>
      </div>

      {/* Alert Messages */}
      {success && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 rounded-lg p-3 flex items-center gap-2.5">
          <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
          <p className="text-xs font-mono text-emerald-700 dark:text-emerald-300">
            {success}
          </p>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 rounded-lg p-3 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
          <p className="text-xs font-mono text-rose-700 dark:text-rose-300">
            {error}
          </p>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-zinc-200 dark:border-zinc-800">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono whitespace-nowrap transition-colors cursor-pointer ${
                isActive
                  ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 font-semibold shadow-xs"
                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT: GENERAL SETTINGS */}
      {activeTab === "general" && settings && (
        <div className="bg-white dark:bg-zinc-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-5 animate-fadeIn shadow-xs">
          <h3 className="text-base font-bold text-gray-900 dark:text-white">
            General System Preferences
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                Site Name
              </label>
              <input
                type="text"
                value={settings.siteName || ""}
                onChange={(e) =>
                  updateSettingValue("siteName", e.target.value)
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs sm:text-sm focus:ring-2 focus:ring-orange-500 outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                Support Contact Email
              </label>
              <input
                type="email"
                value={settings.contactEmail || ""}
                onChange={(e) =>
                  updateSettingValue("contactEmail", e.target.value)
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs sm:text-sm focus:ring-2 focus:ring-orange-500 outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                Site Meta Description
              </label>
              <textarea
                rows="2"
                value={settings.siteDescription || ""}
                onChange={(e) =>
                  updateSettingValue("siteDescription", e.target.value)
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs sm:text-sm focus:ring-2 focus:ring-orange-500 outline-hidden"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: AI QUOTAS */}
      {activeTab === "ai" && settings && (
        <div className="bg-white dark:bg-zinc-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-6 animate-fadeIn shadow-xs">
          <h3 className="text-base font-bold text-gray-900 dark:text-white">
            AI Quota Limits per Subscription Tier
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Free */}
            <div className="p-5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/5 space-y-3">
              <span className="text-xs font-black uppercase text-gray-600 dark:text-zinc-400">
                Starter Free
              </span>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 dark:text-zinc-400 mb-1">
                  Daily Limit
                </label>
                <input
                  type="number"
                  value={settings.aiQuota?.free?.daily ?? 10}
                  onChange={(e) =>
                    updateSettingValue(
                      "aiQuota.free.daily",
                      Number(e.target.value)
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 dark:text-zinc-400 mb-1">
                  Monthly Limit
                </label>
                <input
                  type="number"
                  value={settings.aiQuota?.free?.monthly ?? 200}
                  onChange={(e) =>
                    updateSettingValue(
                      "aiQuota.free.monthly",
                      Number(e.target.value)
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 text-sm font-bold"
                />
              </div>
            </div>

            {/* One-Time */}
            <div className="p-5 rounded-xl bg-blue-500/10 border border-blue-500/20 space-y-3">
              <span className="text-xs font-black uppercase text-blue-600 dark:text-blue-400">
                One-Time Pass (21 Days)
              </span>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 dark:text-zinc-400 mb-1">
                  Daily Limit
                </label>
                <input
                  type="number"
                  value={settings.aiQuota?.["one-time"]?.daily ?? 150}
                  onChange={(e) =>
                    updateSettingValue(
                      "aiQuota.one-time.daily",
                      Number(e.target.value)
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 dark:text-zinc-400 mb-1">
                  Monthly Limit
                </label>
                <input
                  type="number"
                  value={settings.aiQuota?.["one-time"]?.monthly ?? 150}
                  onChange={(e) =>
                    updateSettingValue(
                      "aiQuota.one-time.monthly",
                      Number(e.target.value)
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 text-sm font-bold"
                />
              </div>
            </div>

            {/* Pro */}
            <div className="p-5 rounded-xl bg-purple-500/10 border border-purple-500/20 space-y-3">
              <span className="text-xs font-black uppercase text-purple-600 dark:text-purple-400">
                Pro Unlimited
              </span>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 dark:text-zinc-400 mb-1">
                  Daily Limit
                </label>
                <input
                  type="number"
                  value={settings.aiQuota?.pro?.daily ?? 1000}
                  onChange={(e) =>
                    updateSettingValue(
                      "aiQuota.pro.daily",
                      Number(e.target.value)
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-500 dark:text-zinc-400 mb-1">
                  Monthly Limit
                </label>
                <input
                  type="number"
                  value={settings.aiQuota?.pro?.monthly ?? 10000}
                  onChange={(e) =>
                    updateSettingValue(
                      "aiQuota.pro.monthly",
                      Number(e.target.value)
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 text-sm font-bold"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: FEATURES */}
      {activeTab === "features" && settings && (
        <div className="bg-white dark:bg-zinc-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-5 animate-fadeIn shadow-xs">
          <h3 className="text-base font-bold text-gray-900 dark:text-white">
            System Feature Flags
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {Object.entries(settings.features || {}).map(([feature, enabled]) => (
              <div
                key={feature}
                className="flex items-center justify-between p-4 rounded-xl bg-gray-50 dark:bg-zinc-800/80 border border-gray-200 dark:border-white/5"
              >
                <span className="text-xs font-bold text-gray-800 dark:text-zinc-200 capitalize">
                  {feature.replace(/([A-Z])/g, " $1")}
                </span>
                <button
                  onClick={() =>
                    updateSettingValue(`features.${feature}`, !enabled)
                  }
                  className={`w-12 h-6 rounded-full p-1 transition-colors ${
                    enabled
                      ? "bg-emerald-500"
                      : "bg-gray-300 dark:bg-zinc-700"
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      enabled ? "translate-x-6" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB CONTENT: SECURITY & RATE LIMITS */}
      {activeTab === "security" && settings && (
        <div className="bg-white dark:bg-zinc-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-5 animate-fadeIn shadow-xs">
          <h3 className="text-base font-bold text-gray-900 dark:text-white">
            Security & Rate Limiting
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                Password Minimum Length
              </label>
              <input
                type="number"
                value={settings.security?.passwordMinLength ?? 8}
                onChange={(e) =>
                  updateSettingValue(
                    "security.passwordMinLength",
                    Number(e.target.value)
                  )
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                Max Resumes Per User
              </label>
              <input
                type="number"
                value={settings.storage?.maxResumesPerUser ?? 10}
                onChange={(e) =>
                  updateSettingValue(
                    "storage.maxResumesPerUser",
                    Number(e.target.value)
                  )
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-sm font-bold"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
