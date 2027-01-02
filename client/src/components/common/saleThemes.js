/** Banner colours for the sale. The keys match the server's sale themes. */
export const SALE_THEMES = {
  "new-year": {
    label: "Midnight and gold",
    banner: "bg-gradient-to-r from-[#101429] via-[#292051] to-[#101429]",
    foreground: "text-white",
    badge: "bg-amber-300/15 text-amber-200 ring-amber-300/40",
    price: "text-amber-300",
    button: "bg-amber-300 text-[#0b1033] hover:bg-amber-200",
    sparks: true,
  },
  "rakhi-festive": {
    label: "Orange",
    banner: "bg-gradient-to-r from-[#582613] via-[#8a3c21] to-[#582613]",
    foreground: "text-white",
    badge: "bg-white/15 text-white ring-white/40",
    price: "text-yellow-200",
    button: "bg-white text-orange-800 hover:bg-orange-50",
  },
  "gold-luxury": {
    label: "Gold",
    banner: "bg-gradient-to-r from-[#e9bf69] via-[#ffe3a9] to-[#e9bf69]",
    foreground: "text-[#38230f]",
    badge: "bg-[#592b08]/10 text-[#503008] ring-[#592b08]/30",
    price: "text-[#44260f]",
    button: "bg-[#422711] text-[#fff1d1] hover:bg-amber-950",
  },
  "crimson-festive": {
    label: "Red",
    banner: "bg-gradient-to-r from-[#53182c] via-[#842a41] to-[#53182c]",
    foreground: "text-white",
    badge: "bg-white/15 text-white ring-white/40",
    price: "text-yellow-200",
    button: "bg-white text-rose-800 hover:bg-rose-50",
  },
  "vibrant-indigo": {
    label: "Blue",
    banner: "bg-gradient-to-r from-[#152747] via-[#293e75] to-[#152747]",
    foreground: "text-white",
    badge: "bg-white/15 text-white ring-white/40",
    price: "text-cyan-200",
    button: "bg-white text-blue-800 hover:bg-blue-50",
  },
};

export const DEFAULT_SALE_THEME = "new-year";
