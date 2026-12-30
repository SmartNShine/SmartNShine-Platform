import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {Link, Navigate, useNavigate, useParams} from "react-router-dom";
import {motion, useReducedMotion} from "framer-motion";
import {FcGoogle} from "react-icons/fc";
import {ArrowRight, GraduationCap, Loader2, Moon, Sun} from "lucide-react";
import SEO from "@/components/common/SEO";
import Logo from "@/components/common/Logo";
import Dashboard3DButton from "@/components/dashboard/Dashboard3DButton";
import EmailCodeForm from "@/components/offer/EmailCodeForm";
import OfferBenefits from "@/components/offer/OfferBenefits";
import OfferDetails from "@/components/offer/OfferDetails";
import SharingCard from "@/components/offer/SharingCard";
import StudentPass from "@/components/offer/StudentPass";
import {domainList, formatDate, isOver, signInProblem} from "@/components/offer/offerText";
import {claimOffer, viewOffer} from "@/api/offer.api";
import {useAuth} from "@/context/AuthContext";
import {useDarkMode} from "@/context/DarkModeContext";
import {endSession, inAppBrowser, lastOfferSlug, readInvite, readReturn, startSignIn} from "@/utils/offerSession";
import {authStorage} from "@/utils/storage";

const DASHBOARD_DELAY_MS = 9000;
const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-500";
const linkClass = `font-medium underline decoration-amber-500 decoration-2 underline-offset-4 ${focusRing}`;
const NO_INVITE = {
  code: "invalid_invitation",
  message: "This page needs the private link from your college. Open that link again, or ask your college for a new one.",
};

function Shell({children}) {
  const {isDarkMode, toggleDarkMode} = useDarkMode();
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#fbfbfa] font-scoutie text-zinc-900 selection:bg-amber-500 selection:text-black dark:bg-black dark:text-zinc-100">
      <SEO title="Exclusive student offer" description="A private SmartNShine offer for college students." url="https://smartnshine.in/offer" noindex />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[900px] overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[620px] w-[620px] rounded-full bg-amber-400/20 blur-[120px] dark:bg-amber-500/15" />
        <div className="absolute -right-32 top-40 h-[560px] w-[560px] rounded-full bg-orange-300/25 blur-[130px] dark:bg-orange-600/15" />
      </div>
      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <header className="flex items-center justify-between py-6">
          <Link to="/" className={`flex items-center gap-2.5 rounded-lg text-lg font-medium ${focusRing}`}>
            <Logo alt="" /> SmartNShine
          </Link>
          <button type="button" onClick={toggleDarkMode} aria-label={isDarkMode ? "Use light theme" : "Use dark theme"}
            className={`rounded-full p-2.5 hover:bg-black/5 dark:hover:bg-white/10 ${focusRing}`}>
            {isDarkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

const Waiting = ({children}) => (
  <p role="status" className="flex items-center gap-3 text-lg">
    <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin text-amber-500 motion-reduce:animate-none" /> {children}
  </p>
);

/** Instagram and similar apps block Google sign-in, and their address bar no longer holds the invitation. */
function OpenInBrowser({slug, invite}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/offer/${slug}?invite=${invite}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <p className="max-w-lg rounded-2xl border border-amber-400 bg-amber-100 p-4 text-base leading-relaxed text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100">
      Google doesn't allow sign-in inside this app.{" "}
      <button type="button" onClick={copy} className={linkClass}>{copied ? "Link copied" : "Copy your link"}</button>{" "}
      and open it in Chrome or Safari.
    </p>
  );
}

function SeatsLeft({offer, reduce}) {
  const taken = offer.seats - offer.seatsLeft;
  return (
    <div className="max-w-md">
      <p className="flex justify-between gap-4 text-base">
        <span><strong className="font-semibold tabular-nums">{offer.seatsLeft}</strong> of {offer.seats} seats left</span>
        {offer.expiresAt && <span className="text-right text-zinc-600 dark:text-zinc-400">Claim by {formatDate(offer.expiresAt)}</span>}
      </p>
      <div role="progressbar" aria-label="Seats claimed" aria-valuemin={0} aria-valuemax={offer.seats} aria-valuenow={taken}
        className="mt-2.5 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
        <motion.div
          className="h-full origin-left rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
          initial={reduce ? false : {scaleX: 0}} animate={{scaleX: taken / offer.seats}} transition={{duration: 1, delay: 0.5, ease: [0.16, 1, 0.3, 1]}}
        />
      </div>
    </div>
  );
}

function Closed({offer}) {
  const full = offer.state === "seats_full";
  return (
    <div role="status" className="max-w-xl space-y-6 rounded-3xl border border-amber-300 bg-amber-50 p-6 dark:border-amber-800/70 dark:bg-[#21180a] sm:p-8">
      <p className="text-lg leading-relaxed">
        {offer.message}
        {offer.state === "campaign_not_started" && offer.startsAt && ` It opens on ${formatDate(offer.startsAt)}.`}
      </p>
      {(full || offer.state === "campaign_expired") && (
        <Dashboard3DButton to="/pricing" variant="warm" size="lg">See regular plans <ArrowRight aria-hidden="true" className="h-4 w-4" /></Dashboard3DButton>
      )}
      <p className="text-base text-zinc-600 dark:text-zinc-400">
        Already claimed your seat? <Link to="/login" className={linkClass}>Log in with Google</Link>.
      </p>
    </div>
  );
}

function Claimed({result, waitForClick}) {
  return (
    <div role="status" className="space-y-6">
      <p className="max-w-lg text-lg leading-relaxed text-zinc-700 dark:text-zinc-300">
        {result.startsLater
          ? `Seat ${result.seatNumber} is yours. Your current plan runs first. The free one starts when it ends, around ${formatDate(result.startDate)}.`
          : `Seat ${result.seatNumber} is yours. Your Pro trial runs until ${formatDate(result.endDate)}.`}
      </p>
      {result.passwordRemoved && (
        <p className="max-w-lg text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          You had a SmartNShine password for this email. It no longer works, so that only you can open the account. Log in with Google, or set a new one with "Forgot password".
        </p>
      )}
      {result.asksToShare && <SharingCard onlyWhenAsked />}
      <Dashboard3DButton to="/dashboard" replace variant={result.asksToShare ? "landing" : "warm"} size="lg">Open my dashboard <ArrowRight aria-hidden="true" className="h-4 w-4" /></Dashboard3DButton>
      {!waitForClick && <p className="text-base text-zinc-600 dark:text-zinc-400">We'll take you there in a few seconds.</p>}
    </div>
  );
}

function Offer({slug}) {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const {setUserData} = useAuth();
  // The auth context makes a new function on every render. Reading it from a ref keeps
  // signing the student in from starting the claim below all over again.
  const signIn = useRef(setUserData);
  useEffect(() => {
    signIn.current = setUserData;
  });
  const invite = useMemo(() => readInvite(slug), [slug]);

  const [offer, setOffer] = useState(null);
  const [linkProblem, setLinkProblem] = useState(invite ? null : NO_INVITE);
  const [session, setSession] = useState(null);
  const [step, setStep] = useState("offer"); // offer → claiming → code → claimed, or already
  const [notice, setNotice] = useState("");
  const [errorCode, setErrorCode] = useState(null);
  const [result, setResult] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const inApp = useMemo(() => inAppBrowser(), []);

  const load = useCallback(async () => {
    if (!invite) return;
    try {
      const data = await viewOffer(slug, invite);
      setOffer(data.offer);
      setLinkProblem(null);
    } catch (error) {
      setLinkProblem({code: error.code, message: error.message});
    }
  }, [slug, invite]);

  const expire = useCallback(() => {
    endSession(slug);
    setSession(null);
    setErrorCode("session_expired");
    setStep("offer");
  }, [slug]);

  const claim = useCallback(async (current) => {
    setStep("claiming");
    setNotice("");
    try {
      const data = await claimOffer(current);
      if (data.status === "code_required") {
        setResult({email: data.email});
        return setStep("code");
      }
      if (data.token) {
        authStorage.setToken(data.token);
        authStorage.setUser(data.user);
        signIn.current(data.user);
      }
      setResult(data);
      setStep(data.status === "claimed" ? "claimed" : "already");
      // Keep the session of a finished claim: a refresh then shows the same result.
      if (data.status !== "claimed") endSession(slug);
    } catch (error) {
      if (error.code === "session_expired") return expire();
      if (!["network", "server_error", "rate_limited"].includes(error.code)) {
        endSession(slug);
        setSession(null);
      }
      setNotice(error.message);
      setStep("offer");
      load();
    }
  }, [slug, load, expire]);

  useEffect(() => {
    load();
    const back = readReturn(slug);
    if (back.error) setErrorCode(back.error);
    if (back.session && !back.error) {
      setSession(back.session);
      claim(back.session);
    }
  }, [slug, load, claim]);

  // Returning with the browser's back button can restore this page with the button still busy.
  useEffect(() => {
    const restore = () => setLeaving(false);
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  const waitForClick = Boolean(result?.passwordRemoved || result?.asksToShare);
  useEffect(() => {
    if (step !== "claimed" || waitForClick) return undefined;
    const id = setTimeout(() => navigate("/dashboard", {replace: true}), DASHBOARD_DELAY_MS);
    return () => clearTimeout(id);
  }, [step, waitForClick, navigate]);

  const start = async () => {
    setLeaving(true);
    setNotice("");
    setErrorCode(null);
    try {
      await startSignIn(slug, invite);
    } catch {
      setLeaving(false);
      setNotice("This browser is too old for a safe sign-in. Please update it or try another one.");
    }
  };

  const claimed = step === "claimed" ? result : null;
  const problem = notice || signInProblem(errorCode, offer?.allowedDomains);

  if (!offer && linkProblem && step === "offer") {
    return (
      <section className="flex min-h-[70vh] max-w-2xl flex-col justify-center gap-6 py-16">
        <h1 className="text-4xl font-normal tracking-tight sm:text-5xl">This link can't be used</h1>
        <p role="alert" className="text-lg leading-relaxed text-zinc-700 dark:text-zinc-300">{linkProblem.message}</p>
        <p className="text-base text-zinc-600 dark:text-zinc-400">
          Already claimed your seat? <Link to="/login" className={linkClass}>Log in with Google</Link>. Need help? <Link to="/contact" className={linkClass}>Contact us</Link>.
        </p>
      </section>
    );
  }
  if (!offer && ["offer", "claiming"].includes(step)) {
    return <div className="flex min-h-[70vh] items-center"><Waiting>{step === "claiming" ? "Claiming your seat…" : "Opening your offer…"}</Waiting></div>;
  }

  return (
    <main className="space-y-24 pb-24 sm:space-y-32">
      <section className={`grid items-center gap-12 pt-8 sm:pt-14 lg:min-h-[calc(100vh-200px)] lg:gap-16 ${offer ? "lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]" : ""}`}>
        <motion.div
          initial={reduce ? false : {opacity: 0, y: 24}} animate={{opacity: 1, y: 0}} transition={{duration: 0.7, ease: [0.16, 1, 0.3, 1]}}
          className="min-w-0 space-y-7"
        >
          {offer && (
            <p className="inline-flex max-w-full items-center gap-2 rounded-full bg-amber-500 py-1.5 pl-3 pr-4 text-sm font-medium text-black">
              <GraduationCap aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="truncate">Exclusive student offer for {offer.institutionName}</span>
            </p>
          )}
          <h1 className="text-[clamp(2.5rem,7vw,4.25rem)] font-normal leading-[1.05] tracking-tight [overflow-wrap:break-word]">
            {claimed ? "You're in. Welcome to Pro." : (
              <>
                <span className="block">Your Career.</span>{" "}
                <span className="block">Your Future.</span>{" "}
                <span className="block w-fit bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 bg-clip-text font-semibold text-transparent dark:from-amber-300 dark:via-yellow-400 dark:to-amber-500">Our Support.</span>
              </>
            )}
          </h1>

          {claimed && <Claimed result={claimed} waitForClick={waitForClick} />}
          {step === "claiming" && <Waiting>Claiming your seat…</Waiting>}
          {step === "code" && <EmailCodeForm session={session} email={result.email} onVerified={() => claim(session)} onExpired={expire} />}
          {step === "already" && (
            <div role="status" className="space-y-6">
              <p className="max-w-lg text-lg leading-relaxed text-zinc-700 dark:text-zinc-300">{result.message}{result.token && " You're signed in."}</p>
              <Dashboard3DButton to={result.token ? "/dashboard" : "/login"} variant="warm" size="lg">{result.token ? "Open my dashboard" : "Log in"} <ArrowRight aria-hidden="true" className="h-4 w-4" /></Dashboard3DButton>
            </div>
          )}

          {step === "offer" && offer && (
            <>
              <p className="max-w-lg text-lg leading-relaxed text-zinc-700 dark:text-zinc-300 sm:text-xl">
                Exclusive premium access for the first {offer.seats} verified {offer.shortName} students.
              </p>
              {problem && (
                <p role="alert" className="max-w-lg rounded-2xl border border-rose-300 bg-rose-50 p-4 text-base leading-relaxed text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100">{problem}</p>
              )}
              {offer.state === "open" ? (
                <div className="space-y-7">
                  {inApp && <OpenInBrowser slug={slug} invite={invite} />}
                  <div className="space-y-4">
                    <Dashboard3DButton
                      onClick={session ? () => claim(session) : start} disabled={leaving} variant="landing" size="lg"
                      className="w-full !px-3 !py-4 !text-[15px] sm:w-auto sm:!px-6 sm:!text-base"
                    >
                      {leaving ? <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" /> : <FcGoogle aria-hidden="true" className="h-6 w-6" />}
                      {leaving ? "Opening Google…" : session ? "Try claiming again" : "Continue with College Google Account"}
                    </Dashboard3DButton>
                    <p className="max-w-md text-base text-zinc-600 dark:text-zinc-400">
                      Use your {offer.invitedEmail || domainList(offer.allowedDomains)} account. No card needed.
                    </p>
                  </div>
                  <SeatsLeft offer={offer} reduce={reduce} />
                </div>
              ) : <Closed offer={offer} />}
            </>
          )}
        </motion.div>
        {offer && (
          <div className="flex justify-center lg:justify-end">
            <StudentPass offer={offer} claimed={claimed} />
          </div>
        )}
      </section>

      {offer && !claimed && !isOver(offer) && (
        <>
          <OfferBenefits limits={offer.limits} durationDays={offer.durationDays} />
          <OfferDetails offer={offer} />
        </>
      )}
      <footer className="border-t border-zinc-200 pt-8 text-base text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
        Something not working? <Link to="/contact" className={linkClass}>Contact SmartNShine</Link>.
      </footer>
    </main>
  );
}

/** A college's private offer. Reached only from its invitation link. */
export default function PromoOffer() {
  const {slug} = useParams();
  // A very late return from Google no longer knows its campaign, but this tab does.
  const known = !slug && lastOfferSlug();
  if (known) return <Navigate to={`/offer/${known}${window.location.hash}`} replace />;
  return <Shell><Offer key={slug} slug={slug || ""} /></Shell>;
}
