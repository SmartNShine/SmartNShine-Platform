import { DoneIcon } from "./StudioIcons";

export const GATE_STEPS = ["Setup", "Guide", "Checks", "Interview"];

/** Shared progress trail for prep + monitoring screens. */
export const InterviewGateTrail = ({ current = "guide" }) => {
  const currentIndex = current === "checks" ? 2 : 1;
  return (
    <ol className="flex items-center gap-2 text-xs" aria-label="Progress">
      {GATE_STEPS.map((step, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        return (
          <li key={step} className="flex items-center gap-2">
            {index > 0 && <span className="h-px w-5 bg-white/15 sm:w-8" aria-hidden="true" />}
            <span
              className={`flex items-center gap-1.5 ${active ? "font-semibold text-white" : done ? "text-neutral-400" : "text-neutral-600"}`}
              aria-current={active ? "step" : undefined}
            >
              {done ? (
                <DoneIcon className="h-4 w-4 text-emerald-400" />
              ) : (
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] tabular-nums ${
                    active ? "bg-amber-400 text-neutral-950" : "ring-1 ring-inset ring-white/15"
                  }`}
                >
                  {index + 1}
                </span>
              )}
              <span className="hidden sm:inline">{step}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
};

export default InterviewGateTrail;
