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

function getSale({promotion, pricing}) {
  if (Array.isArray(promotion?.offers)) return promotion;

  // Older pricing responses expose the saved promotion and the actual plan prices separately.
  const now = Date.now();
  if (
    !promotion?.enabled ||
    !(new Date(promotion.endDate).getTime() > now) ||
    (promotion.startDate && new Date(promotion.startDate).getTime() > now)
  ) return null;

  const offers = [
    {tier: "pro", name: "Pro", price: pricing?.pro?.monthly},
    {tier: "one-time", name: "21-day pass", price: pricing?.["one-time"]},
  ].flatMap(({tier, name, price}) =>
    price?.amount > 0 && price.amount < price.originalAmount
      ? [{tier, name, price: price.amount, regularPrice: price.originalAmount}]
      : []
  );
  return {...promotion, offers};
}

/** The strip is shared by public pages and the full-width and compact admin previews. */
export function SaleBannerStrip({sale, compact = false, button = true, blendIntoPage = false}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const theme = SALE_THEMES[sale.theme] ?? SALE_THEMES[DEFAULT_SALE_THEME];
  const remaining = sale.endDate ? new Date(sale.endDate).getTime() - now : null;
  if (remaining !== null && remaining <= 0) return null;

  return (
    <section aria-label="Current offer" className={`relative isolate ${blendIntoPage ? "z-40" : "overflow-hidden"} ${theme.foreground}`}>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 -z-10 overflow-hidden ${theme.banner} ${
          blendIntoPage
            ? "-bottom-8 [mask-image:linear-gradient(to_bottom,#000_calc(100%_-_2rem),transparent)] sm:-bottom-12 sm:[mask-image:linear-gradient(to_bottom,#000_calc(100%_-_3rem),transparent)]"
            : "bottom-0"
        }`}
      >
        <div className={`absolute inset-x-0 top-0 overflow-hidden ${blendIntoPage ? "bottom-8 sm:bottom-12" : "bottom-0"}`}>
          <span className="absolute inset-y-0 left-0 w-1/4 animate-sale-sheen bg-gradient-to-r from-transparent via-white/20 to-transparent motion-reduce:hidden" />
          {theme.sparks && SPARKS.slice(compact ? 4 : 0).map(({left, top, delay}, index) => (
            <span key={left} style={{left, top, animationDelay: delay}}
              className={`absolute h-1 w-1 ${!compact && index < 4 ? "hidden lg:block" : ""} animate-sale-twinkle rounded-full bg-amber-200 motion-reduce:animate-none motion-reduce:opacity-60`} />
          ))}
        </div>
      </div>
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

export default function SaleBanner({blendIntoPage = false}) {
  const [sale, setSale] = useState(null);
  const {pathname} = useLocation();
  useEffect(() => {
    let current = true;
    getPricing().then((data) => {
      if (current) setSale(getSale(data));
    }).catch(() => {});
    return () => {
      current = false;
    };
  }, []);

  return sale?.offers?.length
    ? <SaleBannerStrip sale={sale} button={pathname !== "/pricing"} blendIntoPage={blendIntoPage} />
    : null;
}
