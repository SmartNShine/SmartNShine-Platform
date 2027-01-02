import {useCallback, useEffect, useRef, useState} from "react";
import {checkOfferCode, sendOfferCode} from "@/api/offer.api";
import Dashboard3DButton from "@/components/dashboard/Dashboard3DButton";

/** Confirms the college mailbox with a six-digit code, when the campaign asks for it. */
export default function EmailCodeForm({session, email, onVerified, onExpired}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [wait, setWait] = useState(0);
  const sent = useRef(false);

  const send = useCallback(async () => {
    setProblem("");
    try {
      const {retryAfter, alreadyVerified} = await sendOfferCode(session);
      if (alreadyVerified) return onVerified();
      setWait(retryAfter);
    } catch (error) {
      if (error.code === "session_expired") return onExpired();
      // After a refresh the last code is still good, so only start the countdown.
      if (error.code !== "otp_cooldown") setProblem(error.message);
      setWait(error.retryAfter || 0);
    }
  }, [session, onVerified, onExpired]);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    send();
  }, [send]);

  useEffect(() => {
    if (!wait) return undefined;
    const id = setTimeout(() => setWait((seconds) => seconds - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const submit = async (event) => {
    event.preventDefault();
    if (code.length !== 6) return setProblem("Enter all 6 digits.");
    setBusy(true);
    setProblem("");
    try {
      await checkOfferCode(session, code);
      onVerified();
    } catch (error) {
      if (error.code === "session_expired") return onExpired();
      setProblem(error.message);
      setCode("");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-md space-y-4">
      <div>
        <label htmlFor="offer-code" className="text-xl font-medium">Enter the code from your college email</label>
        <p id="offer-code-hint" className="mt-1 text-base text-zinc-600 [overflow-wrap:anywhere] dark:text-zinc-400">
          We sent 6 digits to {email}. They work for 5 minutes. Check spam if you don't see them.
        </p>
      </div>
      <input
        id="offer-code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
        aria-describedby="offer-code-hint offer-code-problem" aria-invalid={Boolean(problem)}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
        className="h-16 w-full rounded-2xl border border-zinc-300 bg-white px-5 text-3xl tabular-nums tracking-[0.35em] text-zinc-950 focus-visible:border-brand-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
      />
      <p id="offer-code-problem" role="alert" className="min-h-6 text-base text-rose-700 dark:text-rose-300">{problem}</p>
      <div className="flex flex-wrap items-center gap-5">
        <Dashboard3DButton type="submit" variant="warm" size="lg" disabled={busy}>{busy ? "Checking…" : "Claim my plan"}</Dashboard3DButton>
        <button
          type="button" disabled={wait > 0 || busy} onClick={send}
          className="rounded-sm py-2 text-base underline decoration-brand-500 decoration-2 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500 disabled:no-underline disabled:opacity-60"
        >
          {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
        </button>
      </div>
    </form>
  );
}
