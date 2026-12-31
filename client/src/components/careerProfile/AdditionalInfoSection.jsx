export default function AdditionalInfoSection({profile, setProfile}) {
  const additional = profile.additionalInfo || {};

  const updateLanguages = (val) => {
    const langs = val
      .split(",")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => ({language: l, proficiency: "Fluent"}));
    setProfile({
      ...profile,
      additionalInfo: {...additional, languages: langs},
    });
  };

  const updateHobbies = (val) => {
    const hobbies = val
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean);
    setProfile({
      ...profile,
      additionalInfo: {...additional, hobbies},
    });
  };

  const languagesValue = (additional.languages || [])
    .map((l) => (typeof l === "string" ? l : l.language))
    .join(", ");

  const hobbiesValue = (additional.hobbies || []).join(", ");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-stone-100 dark:border-white/[0.08]">
        <div>
          <h3 className="text-xl font-bold text-stone-900 dark:text-white">
            Additional Information
          </h3>
          <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
            Spoken languages, hobbies, and personal career interests.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-bold text-stone-700 dark:text-zinc-300 mb-1.5 block">
            Spoken Languages (comma-separated)
          </label>
          <input
            type="text"
            value={languagesValue}
            onChange={(e) => updateLanguages(e.target.value)}
            placeholder="English, Spanish, German, Hindi"
            className="w-full px-4 py-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-brand-50/70 dark:bg-zinc-900/60 text-stone-900 dark:text-white placeholder-stone-400 dark:placeholder-zinc-500 focus:ring-2 focus:ring-brand-500 focus:outline-none text-sm transition-all shadow-xs"
          />
        </div>

        <div>
          <label className="text-xs font-bold text-stone-700 dark:text-zinc-300 mb-1.5 block">
            Hobbies & Interests (comma-separated)
          </label>
          <input
            type="text"
            value={hobbiesValue}
            onChange={(e) => updateHobbies(e.target.value)}
            placeholder="Research, design, reading, community work, chess, hiking"
            className="w-full px-4 py-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-brand-50/70 dark:bg-zinc-900/60 text-stone-900 dark:text-white placeholder-stone-400 dark:placeholder-zinc-500 focus:ring-2 focus:ring-brand-500 focus:outline-none text-sm transition-all shadow-xs"
          />
        </div>
      </div>
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h4 className="text-sm font-semibold">
            Research & Publications (optional)
          </h4>
          <button
            type="button"
            className="rounded-xl border px-3 py-2 text-xs dark:border-white/10"
            onClick={() =>
              setProfile({
                ...profile,
                additionalInfo: {
                  ...additional,
                  publications: [
                    ...(additional.publications || []),
                    {
                      title: "",
                      publisher: "",
                      date: "",
                      url: "",
                      description: "",
                    },
                  ],
                },
              })
            }
          >
            Add publication
          </button>
        </div>
        {(additional.publications || []).map((publication, index) => (
          <div
            key={index}
            className="grid gap-3 rounded-2xl border border-stone-200 p-4 dark:border-white/10 sm:grid-cols-2"
          >
            {["title", "publisher", "date", "url", "description"].map(
              (field) => (
                <label
                  key={field}
                  className="text-xs capitalize text-stone-600 dark:text-zinc-400"
                >
                  {field}
                  <input
                    aria-label={`Publication ${index + 1} ${field}`}
                    value={publication[field] || ""}
                    onChange={(event) =>
                      setProfile({
                        ...profile,
                        additionalInfo: {
                          ...additional,
                          publications: additional.publications.map(
                            (item, itemIndex) =>
                              itemIndex === index
                                ? {...item, [field]: event.target.value}
                                : item
                          ),
                        },
                      })
                    }
                    className="input-field mt-1.5"
                  />
                </label>
              )
            )}
            <button
              type="button"
              className="text-left text-xs text-red-600"
              onClick={() =>
                setProfile({
                  ...profile,
                  additionalInfo: {
                    ...additional,
                    publications: additional.publications.filter(
                      (_, itemIndex) => itemIndex !== index
                    ),
                  },
                })
              }
            >
              Remove publication
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
