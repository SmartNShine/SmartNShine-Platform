import { Filter } from "lucide-react";

export default function TemplatesBanner({
  categories,
  selectedCategory,
  setSelectedCategory,
  totalTemplates,
}) {
  return (
    <div className="mb-6">

      <div className="relative z-10 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="space-y-2">
            <h1 className="text-4xl font-normal leading-[1.08] tracking-tight text-stone-900 dark:text-white sm:text-5xl lg:text-6xl">
              Resume Templates
            </h1>

            <p className="max-w-xl text-lg font-light leading-relaxed text-stone-600 dark:text-zinc-400">
              {totalTemplates} ATS-friendly layouts for technical, corporate, leadership, academic and creative careers. Pick one, choose a colour and add your details.
            </p>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100 dark:border-white/5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-400 dark:text-zinc-500 mr-1">
            <Filter className="w-3.5 h-3.5" />
            <span>Category:</span>
          </div>

          {categories.map((category) => (
            <button
              key={category}
              aria-pressed={selectedCategory === category}
              onClick={() => setSelectedCategory(category)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 cursor-pointer active:scale-95 ${
                selectedCategory === category
                  ? "bg-stone-900 text-white dark:bg-white dark:text-gray-900 shadow-md shadow-black/10 dark:shadow-white/10"
                  : "bg-stone-100 dark:bg-zinc-800/80 text-stone-700 dark:text-zinc-300 hover:bg-stone-200 dark:hover:bg-zinc-700 border border-stone-200/60 dark:border-white/5"
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
