import { useState } from "react";
import { Pause, Play } from "lucide-react";
import amazon from "../../assets/company-logos/amazon.svg";
import fyers from "../../assets/company-logos/fyers.svg";
import solitics from "../../assets/company-logos/solitics.png";
import codity from "../../assets/company-logos/codity.png";
import siemens from "../../assets/company-logos/siemens.svg";
import zebra from "../../assets/company-logos/zebra.svg";
import connecticus from "../../assets/company-logos/connecticus.png";
import tcs from "../../assets/company-logos/tcs.svg";
import hcl from "../../assets/company-logos/hcl.png";
import "./CompanyLogoMarquee.css";

const companies = [
  { name: "Amazon", logo: amazon },
  { name: "FYERS", logo: fyers },
  { name: "Solitics", logo: solitics, logoBackground: "bg-[#141331]" },
  { name: "Codity.AI", logo: codity },
  { name: "Siemens", logo: siemens },
  { name: "Zebra", logo: zebra },
  { name: "Connecticus", logo: connecticus, logoScale: "scale-125" },
  { name: "TCS", logo: tcs },
  { name: "HCL", logo: hcl },
];

export default function CompanyLogoMarquee() {
  const [paused, setPaused] = useState(false);
  const motionLabel = paused ? "Resume logo scroll" : "Pause logo scroll";

  return (
    <section
      aria-labelledby="company-logo-heading"
      className="border-y border-zinc-200/80 bg-[#fbfbfa] bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.08),_transparent_65%)] px-4 py-7 font-scoutie text-zinc-900 dark:border-zinc-800 dark:bg-[#090909] dark:text-zinc-100 sm:px-6 sm:py-9"
    >
      <div className="mx-auto max-w-7xl">
        <div className="company-marquee__header mb-4 sm:mb-5">
          <h2
            id="company-logo-heading"
            className="text-balance text-center text-base font-semibold leading-snug tracking-tight sm:text-xl"
          >
            Resumes built with our templates were selected at these companies
          </h2>
          <button
            type="button"
            className="company-marquee__control size-10 items-center justify-center rounded-full border border-zinc-200 bg-white/90 text-zinc-700 transition-colors hover:border-amber-400 hover:bg-amber-50 hover:text-zinc-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-amber-500 dark:hover:bg-amber-950/40 dark:hover:text-white"
            aria-label={motionLabel}
            title={motionLabel}
            onClick={() => setPaused((previous) => !previous)}
          >
            {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
          </button>
        </div>

        <div className="company-marquee__viewport">
          <div className="company-marquee__track" data-paused={paused}>
            {[false, true].map((duplicate) => (
              <ul
                key={String(duplicate)}
                role="list"
                className="company-marquee__group"
                aria-hidden={duplicate ? true : undefined}
              >
                {companies.map(({ name, logo, logoBackground = "bg-white", logoScale = "" }) => (
                  <li
                    key={name}
                    className="flex w-32 shrink-0 flex-col items-center justify-center gap-1.5 rounded-2xl border border-zinc-200/90 bg-white px-2.5 py-3 shadow-sm shadow-zinc-950/5 dark:border-zinc-800 dark:bg-zinc-900 sm:w-36"
                  >
                    <div className={`flex h-9 w-full items-center justify-center rounded-lg px-2 py-1 ${logoBackground}`}>
                      <img src={logo} alt="" className={`max-h-full max-w-full object-contain ${logoScale}`} />
                    </div>
                    <span className="text-[13px] font-semibold leading-5 text-zinc-700 dark:text-zinc-200">{name}</span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
