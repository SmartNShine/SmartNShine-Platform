const statuses = {
  direct: "Direct evidence",
  related: "Transferable evidence",
  missing: "No evidence in the source",
};

export default function TailoringReview({ review }) {
  const { requirements, edits, surfacedSkills, reordered = 0, summaryAddition } = review;
  const hasChanges = Boolean(edits || surfacedSkills.length || reordered || summaryAddition);
  return (
    <details open={hasChanges} className="mb-3 shrink-0 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 dark:border-blue-500/30 dark:bg-blue-950/30">
      <summary className="cursor-pointer text-sm font-semibold">
        Review job tailoring <span className="ml-1 font-normal">· {hasChanges ? "See what changed" : "No content changes applied"}</span>
      </summary>
      <div className="mt-2 max-h-60 space-y-2 overflow-y-auto text-sm">
        <p>Your original resume is unchanged. Review this draft before saving it as a new resume.</p>
        {hasChanges && <p><span className="rounded bg-amber-200 px-1 text-gray-950">Highlighted text</span> shows applied changes in the preview. Downloads use the revised text with the template’s regular styling.</p>}
        {summaryAddition && <p><strong>Added to Summary</strong> · {summaryAddition}</p>}
        {reordered > 0 && <p>Moved relevant skills, projects, or bullet points higher in {reordered === 1 ? "one list" : `${reordered} lists`}.</p>}
        {edits > 0 && <p>{edits} wording {edits === 1 ? "edit" : "edits"} applied to supported content.</p>}
        {surfacedSkills.length > 0 && <p>Project technologies surfaced in Skills: {surfacedSkills.join(", ")}.</p>}
        {requirements.map(({ requirement, status, evidence }) => (
          <div key={requirement} className="rounded-lg border border-blue-200/80 p-2 dark:border-blue-500/20">
            <p className="font-semibold">{requirement}</p>
            <p className="text-xs text-gray-700 dark:text-zinc-300">{statuses[status]}</p>
            {evidence.length > 0 ? (
              <ul className="mt-1 list-disc space-y-1 pl-4 text-xs">
                {evidence.map(({ label, excerpt }, index) => (
                  <li key={index}><strong>{label}</strong> · {excerpt}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-xs">If you have this experience, add the project or role where you used it and describe your contribution.</p>
            )}
          </div>
        ))}
      </div>
    </details>
  );
}
