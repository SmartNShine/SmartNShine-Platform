import {Link} from "react-router-dom";
import {CalendarCheck, ChevronDown, MailCheck, UserRoundCheck} from "lucide-react";
import {domainList, formatDate} from "./offerText";

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500";
const linkClass = `font-medium underline decoration-brand-500 decoration-2 underline-offset-4 ${focusRing}`;

function questions(offer) {
  const domains = domainList(offer.allowedDomains);
  return [
    ["Does SmartNShine see my Google password?",
      "No. You sign in on Google's own page, and if you use Google's two-step verification it happens there too. Google only tells us your name, email address and profile photo."],
    ["I already have a SmartNShine account. What happens to it?",
      `We add the offer to it, and your resumes stay. ${offer.startsAfterExistingPlan
        ? "If you're on a paid plan, that plan runs to its end first and the free days start after it."
        : "If you're on a paid plan, we leave it alone and don't use up a seat."} If you signed up with a password, it stops working, because we never checked back then that the mailbox was yours. Sign in with Google from now on, or set a new password with "Forgot password".`],
    ...(offer.asksToShare ? [["Can my college see what I do on SmartNShine?",
      `Only if you say yes. After you claim, we ask whether the ${offer.shortName} placement cell can see your progress. The offer is the same if you say no, and you can change your answer later on your plan page.`]] : []),
    ["How do I log in after claiming?",
      "Use the normal login page and choose Google. You won't need this link again."],
    [`What happens after ${offer.durationDays} days?`,
      "Your account moves to the free plan. Your resumes, portfolios and reports stay where they are. We don't have your card, so nothing can be charged."],
    ["Google says this browser may not be secure. What now?",
      "You probably opened the link inside another app, like Instagram. Open it in Chrome or Safari instead."],
    ["I don't have a college Google account.",
      `This offer checks for a ${domains} account managed by your college. If you don't have one, ask your college's IT team.`],
  ];
}

export default function OfferDetails({offer}) {
  const steps = [
    [UserRoundCheck, "Pick your college account", `Google asks which account to use. Choose the one ending in ${domainList(offer.allowedDomains)}.`],
    ...(offer.needsEmailCode ? [[MailCheck, "Enter the code we email you", "It confirms that you can open your college mailbox."]] : []),
    [CalendarCheck, "Your plan starts", `You get a seat and a free ${offer.durationDays}-day Pro trial. No payment details needed.`],
  ];
  const terms = [
    `One seat for each student, for ${domainList(offer.allowedDomains)} accounts only. It can't be passed on.`,
    `There are ${offer.seats} seats, given in the order students claim them.${offer.expiresAt ? ` Claim yours by ${formatDate(offer.expiresAt)}.` : ""}`,
    `The plan is free for ${offer.durationDays} days from the day it starts, with the limits shown above. It never renews by itself.`,
    "If the offer closes, plans that were already claimed keep running until their end date.",
  ];

  return (
    <>
      <section aria-labelledby="offer-steps" className="space-y-8">
        <h2 id="offer-steps" className="text-3xl font-normal tracking-tight sm:text-4xl">How to claim it</h2>
        <ol className={`grid gap-8 ${steps.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
          {steps.map(([Icon, title, text]) => (
            <li key={title} className="border-t-2 border-brand-500 pt-5">
              <Icon aria-hidden="true" className="h-7 w-7 text-brand-600 dark:text-brand-400" />
              <h3 className="mt-4 text-xl font-medium">{title}</h3>
              <p className="mt-2 max-w-md text-base leading-relaxed text-zinc-600 dark:text-zinc-400">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        <section aria-labelledby="offer-terms" className="space-y-6">
          <h2 id="offer-terms" className="text-2xl font-normal tracking-tight sm:text-3xl">Offer terms</h2>
          <ul className="list-disc space-y-4 pl-5 text-base leading-relaxed text-zinc-600 marker:text-brand-500 dark:text-zinc-400">
            {terms.map((term) => <li key={term}>{term}</li>)}
          </ul>
          <p className="text-base text-zinc-600 dark:text-zinc-400">
            Our <Link to="/terms-and-conditions" className={linkClass}>terms and conditions</Link> and{" "}
            <Link to="/privacy-policy" className={linkClass}>privacy policy</Link> apply too.
          </p>
        </section>

        <section aria-labelledby="offer-questions">
          <h2 id="offer-questions" className="text-2xl font-normal tracking-tight sm:text-3xl">Questions</h2>
          <div className="mt-4 divide-y divide-zinc-200 dark:divide-zinc-800">
            {questions(offer).map(([question, answer]) => (
              <details key={question} className="group">
                <summary className={`flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-5 text-lg [&::-webkit-details-marker]:hidden ${focusRing}`}>
                  {question}
                  <ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 text-brand-600 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none dark:text-brand-400" />
                </summary>
                <p className="max-w-2xl pb-6 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
