import {useEffect, useState} from "react";
import {Link, useLocation} from "react-router-dom";
import {ArrowRight} from "lucide-react";
import {getPricing} from "@/api/subscription.api";
import {formatRupees} from "@/utils/planPrice";
import {DEFAULT_SALE_THEME, SALE_THEMES} from "./saleThemes";

const SPARKS = [
  {left: "2%", top: "30%", delay: "0s"}, {left: "7%", top: "72%", delay: "1.1s"}, {left: "12%", top: "20%", delay: "2.2s"},
  {left: "17%", top: "62%", delay: "0.6s"}, {left: "81%", top: "18%", delay: "1.7s"}, {left: "88%", top: "76%", delay: "2.6s"},
  {left: "93%", top: "24%", delay: "0.9s"}, {left: "98%", top: "66%", delay: "2s"},
];

function timeLeft(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  if (days) return `${days}d ${hours}h left`;
  const pad = (value) => String(value).padStart(2, "0");
  return `${pad(hours)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)} left`;
}

/** The strip itself. The admin preview uses it too; `compact` is how it looks on a phone. */
export function SaleBannerStrip({sale, compact = false, button = true}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const theme = SALE_THEMES[sale.theme] ?? SALE_THEMES[DEFAULT_SALE_THEME];
  const remaining = sale.endDate ? new Date(sale.endDate).getTime() - now : null;
  if (remaining !== null && remaining <= 0) return null;

  return (
    <section aria-label="Current offer" className={`relative isolate overflow-hidden ${theme.banner}`}>
      <span aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 w-1/4 animate-sale-sheen bg-gradient-to-r from-transparent via-white/20 to-transparent motion-reduce:hidden" />
      {/* The left half sits behind the text on phones, so only wide screens get those. */}
      {theme.sparks && SPARKS.slice(compact ? 4 : 0).map(({left, top, delay}, index) => (
        <span key={left} aria-hidden="true" style={{left, top, animationDelay: delay}}
          className={`absolute -z-10 h-1 w-1 ${!compact && index < 4 ? "hidden lg:block" : ""} animate-sale-twinkle rounded-full bg-brand-200 motion-reduce:animate-none motion-reduce:opacity-60`} />
      ))}
      <div className={`mx-auto flex max-w-7xl items-center gap-x-5 gap-y-2 px-4 py-2 text-sm sm:py-2.5 ${compact ? "justify-between" : "justify-between sm:flex-wrap sm:justify-center"}`}>
        {sale.badgeText && !compact && (
          <span className={`hidden shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset sm:inline ${theme.badge}`}>{sale.badgeText}</span>
        )}
        <p className="min-w-0 leading-snug">
          <span className="font-semibold [overflow-wrap:anywhere]">{sale.title}</span>
          {remaining !== null && <span className={`ml-2 text-xs tabular-nums opacity-90 ${compact ? "" : "sm:hidden"}`}>{timeLeft(remaining)}</span>}
          <span className={compact ? "block" : "block sm:ml-3 sm:inline"}>
            {sale.offers.map(({tier, name, price, regularPrice}) => (
              <span key={tier} className="mr-3 inline-block last:mr-0">
                {name}{" "}
                <span className="whitespace-nowrap">
                  <strong className={`text-base font-bold ${theme.price}`}>{formatRupees(price)}</strong>{" "}
                  <s><span className="sr-only">instead of </span>{formatRupees(regularPrice)}</s>
                </span>
              </span>
            ))}
          </span>
          {remaining !== null && !compact && <span className="ml-3 hidden text-sm tabular-nums opacity-90 sm:inline">{timeLeft(remaining)}</span>}
        </p>
        {button && <Link to="/pricing" className={`group inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${theme.button}`}>
          {sale.ctaText}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
        </Link>}
      </div>
    </section>
  );
}

/** Shows the running sale at the top of public pages, and nothing when there is none. */
export default function SaleBanner() {
  const [sale, setSale] = useState(null);
  const {pathname} = useLocation();
  useEffect(() => {
    let current = true;
    getPricing().then(({promotion}) => current && setSale(promotion)).catch(() => {}); // Pages work without it.
    return () => {
      current = false;
    };
  }, []);

  return sale?.offers?.length ? <SaleBannerStrip sale={sale} button={pathname !== "/pricing"} /> : null;
}
