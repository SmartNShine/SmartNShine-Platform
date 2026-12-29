import {useRef} from "react";
import {motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform} from "framer-motion";
import {formatDate, isOver, seatNumber} from "./offerText";

const SPRING = {stiffness: 170, damping: 18, mass: 0.5};

/**
 * The student's pass. Blank before claiming, then turned over with their name and seat.
 * It leans towards the pointer and catches the light; with reduced motion it stays still.
 */
export default function StudentPass({offer, claimed}) {
  const reduce = useReducedMotion();
  const box = useRef(null);
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.35);
  const rotateY = useSpring(useTransform(x, [0, 1], [-13, 13]), SPRING);
  const rotateX = useSpring(useTransform(y, [0, 1], [10, -10]), SPRING);
  const shineX = useTransform(x, (value) => value * 100);
  const shineY = useTransform(y, (value) => value * 100);
  const shine = useMotionTemplate`radial-gradient(circle at ${shineX}% ${shineY}%, rgba(255,255,255,0.75), rgba(255,255,255,0) 46%)`;

  const lean = (event) => {
    if (reduce || event.pointerType !== "mouse") return;
    const rect = box.current.getBoundingClientRect();
    x.set((event.clientX - rect.left) / rect.width);
    y.set((event.clientY - rect.top) / rect.height);
  };
  const rest = () => {
    x.set(0.5);
    y.set(0.35);
  };

  const seat = claimed?.seatNumber ?? offer.seats - offer.seatsLeft + 1;
  const over = !claimed && isOver(offer);
  const [label, holder] = claimed ? ["Issued to", claimed.name || "You"] : over ? ["This pass is", "No longer available"] : ["This pass is for", "You, if you study here"];

  return (
    <div ref={box} onPointerMove={lean} onPointerLeave={rest} className="w-full max-w-[460px] [perspective:1300px]">
      <motion.div
        key={claimed ? "claimed" : "blank"}
        initial={reduce ? false : claimed ? {rotateY: 180, scale: 0.92} : {opacity: 0, y: 36, rotateY: -28}}
        animate={{opacity: 1, y: 0, rotateY: 0, scale: 1}}
        transition={{type: "spring", stiffness: 70, damping: 14, delay: claimed ? 0.15 : 0.1}}
        className="[transform-style:preserve-3d]"
      >
        <motion.div
          style={reduce ? undefined : {rotateX, rotateY}}
          className="relative flex aspect-[1.586] w-full flex-col justify-between overflow-hidden rounded-[26px] bg-[linear-gradient(135deg,#fde68a_0%,#fbbf24_34%,#f59e0b_62%,#d97706_100%)] p-5 text-amber-950 shadow-[0_40px_80px_-28px_rgba(217,119,6,0.75)] ring-1 ring-inset ring-white/50 sm:p-7"
        >
          <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 mix-blend-soft-light" style={{background: shine}} />
          <svg aria-hidden="true" viewBox="0 0 460 290" preserveAspectRatio="xMaxYMid slice" className="pointer-events-none absolute inset-0 h-full w-full text-amber-900/[0.13]">
            {[60, 100, 140, 180, 220, 260].map((radius) => (
              <circle key={radius} cx="410" cy="290" r={radius} fill="none" stroke="currentColor" strokeWidth="12" />
            ))}
          </svg>

          <div className="relative flex items-start justify-between gap-4">
            {offer.logoUrl ? (
              <img src={offer.logoUrl} alt={offer.institutionName} referrerPolicy="no-referrer" className="h-10 max-w-[180px] object-contain object-left sm:h-12" />
            ) : (
              <p className="text-base font-semibold leading-tight sm:text-lg">{offer.institutionName}</p>
            )}
            <p className="shrink-0 text-sm font-medium">SmartNShine</p>
          </div>

          <div className="relative">
            <p className="text-[clamp(1.75rem,8.5vw,2.6rem)] font-semibold leading-none tracking-tight">Pro trial</p>
            <p className="mt-2 text-sm font-medium sm:text-base">Free for {offer.durationDays} days</p>
          </div>

          <div className="relative flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-amber-950/75">{label}</p>
              <p className="truncate text-base font-semibold sm:text-lg">{holder}</p>
              {claimed && <p className="text-xs font-medium text-amber-950/75">Valid until {formatDate(claimed.endDate)}</p>}
            </div>
            {!over && (
              <div className="shrink-0 text-right">
                <p className="text-xs font-medium text-amber-950/75">{claimed ? "Seat" : "Next seat"}</p>
                <p className="text-3xl font-semibold leading-none tabular-nums sm:text-4xl">{seatNumber(seat, offer.seats)}</p>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
