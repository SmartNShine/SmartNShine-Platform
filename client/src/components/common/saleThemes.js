/** Banner colours for the sale. The keys match the server's sale themes. */
export const SALE_THEMES = {
  "new-year": {
    label: "Midnight and gold",
    banner: "bg-gradient-to-r from-[#0b1033] via-[#2a2170] to-[#0b1033]",
    foreground: "text-white",
    badge: "bg-amber-300/15 text-amber-200 ring-amber-300/40",
    price: "text-amber-300",
    button: "bg-amber-300 text-[#0b1033] hover:bg-amber-200",
    sparks: true,
  },
  "rakhi-festive": {
    label: "Orange",
    banner: "bg-gradient-to-r from-orange-800 via-rose-700 to-orange-800",
    foreground: "text-white",
    badge: "bg-white/15 text-white ring-white/40",
    price: "text-yellow-200",
    button: "bg-white text-orange-800 hover:bg-orange-50",
  },
  "gold-luxury": {
    label: "Gold",
    banner: "bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400",
    foreground: "text-amber-950",
    badge: "bg-amber-950/10 text-amber-950 ring-amber-950/30",
    price: "text-amber-950",
    button: "bg-amber-950 text-amber-100 hover:bg-black",
  },
  "crimson-festive": {
    label: "Red",
    banner: "bg-gradient-to-r from-rose-800 via-red-700 to-rose-800",
    foreground: "text-white",
    badge: "bg-white/15 text-white ring-white/40",
    price: "text-yellow-200",
    button: "bg-white text-rose-800 hover:bg-rose-50",
  },
  "vibrant-indigo": {
    label: "Blue",
    banner: "bg-gradient-to-r from-blue-700 via-indigo-600 to-blue-700",
    foreground: "text-white",
    badge: "bg-white/15 text-white ring-white/40",
    price: "text-cyan-200",
    button: "bg-white text-blue-800 hover:bg-blue-50",
  },
};

export const DEFAULT_SALE_THEME = "new-year";
