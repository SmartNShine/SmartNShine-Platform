import { Mail, MessageSquare, Sparkles, Clock, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export default function ContactBanner({ activeTab, setActiveTab }) {
  const { user } = useAuth(); // Visitors see the plain heading of the landing pages.
  return (
    <div className={user ? "relative overflow-hidden rounded-2xl sm:rounded-3xl border border-stone-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-950 p-5 sm:p-6 lg:py-6 lg:px-8 shadow-xs mb-6" : "mb-6"}>

      <div className="relative z-10 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="space-y-2">
            {user && (
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-stone-100 border border-stone-200 text-stone-700 dark:text-zinc-200 text-xs font-bold w-fit dark:bg-white/[0.06] dark:border-white/10">
                <Sparkles className="w-3.5 h-3.5 text-brand-600" />
                <span>We're Here to Help</span>
              </div>
            )}

            <h1 className={user ? "text-2xl sm:text-3xl lg:text-4xl font-extrabold text-stone-900 dark:text-white tracking-tight" : "text-4xl font-normal leading-[1.08] tracking-tight text-stone-900 dark:text-white sm:text-5xl lg:text-6xl"}>
              Get in Touch
            </h1>

            <p className={user ? "text-xs sm:text-sm text-stone-600 dark:text-zinc-300 max-w-2xl leading-relaxed" : "max-w-xl text-lg font-light leading-relaxed text-stone-600 dark:text-zinc-400"}>
              Have questions regarding AI resume optimization, subscription billing, or bug reports? Our specialized engineering and career support teams are standing by.
            </p>
          </div>

          {/* Quick Badges */}
          <div className="flex flex-wrap md:flex-col items-start gap-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-zinc-950 border border-stone-200/80 dark:border-white/5 text-xs font-bold text-stone-700 dark:text-zinc-300">
              <Clock className="w-3.5 h-3.5 text-brand-500" />
              <span>Average Response: &lt; 2 Hours</span>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-zinc-950 border border-stone-200/80 dark:border-white/5 text-xs font-bold text-stone-700 dark:text-zinc-300">
              <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
              <span>Direct Support & Encryption</span>
            </div>
          </div>
        </div>

        {/* Tab Toggle Navigation */}
        <div className="flex items-center gap-2 pt-2 border-t border-stone-100 dark:border-white/5">
          <button
            onClick={() => setActiveTab("contact")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer active:scale-95 ${
              activeTab === "contact"
                ? "bg-stone-900 text-white dark:bg-white dark:text-gray-900 shadow-md shadow-black/10 dark:shadow-white/10"
                : "bg-stone-100 dark:bg-zinc-800/80 text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-200 dark:hover:bg-zinc-700"
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Direct Contact</span>
          </button>

          <button
            onClick={() => setActiveTab("feedback")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer active:scale-95 ${
              activeTab === "feedback"
                ? "bg-stone-900 text-white dark:bg-white dark:text-gray-900 shadow-md shadow-black/10 dark:shadow-white/10"
                : "bg-stone-100 dark:bg-zinc-800/80 text-stone-600 dark:text-zinc-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-200 dark:hover:bg-zinc-700"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Product Feedback & Bugs</span>
          </button>
        </div>
      </div>
    </div>
  );
}
