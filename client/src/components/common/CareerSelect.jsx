import {useEffect, useId, useMemo, useRef, useState} from "react";
import {Search, X, ChevronDown, Sparkles, Briefcase, Check} from "lucide-react";

/** Searchable, keyboard-accessible suggestions with optional free-text roles. */
export default function CareerSelect({
  roles = [],
  selectedRole = "",
  displayRoleTitle,
  onSelect,
  allowCustomRole = true,
  showOptionIcon = true,
  label = "Target job role",
  placeholder = "Search or type a role",
}) {
  const id = useId();
  const rootRef = useRef(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  useEffect(() => {
    if (open && activeIndex >= 0)
      document
        .getElementById(`${id}-option-${activeIndex}`)
        ?.scrollIntoView({block: "nearest"});
  }, [id, open, activeIndex]);

  const trimmed = query.trim();
  const matches = useMemo(() => {
    if (!trimmed) return roles;
    const q = trimmed.toLowerCase();
    return roles.filter(
      (role) =>
        role.name.toLowerCase().includes(q) ||
        role.id.toLowerCase().includes(q) ||
        role.topics?.some((topic) => topic.toLowerCase().includes(q))
    );
  }, [roles, trimmed]);
  const exact = matches.some(
    (role) => role.name.toLowerCase() === trimmed.toLowerCase()
  );

  const pick = (value) => {
    onSelect(value);
    setQuery("");
    setOpen(false);
    setActiveIndex(-1);
  };

  return (
    <div ref={rootRef} className="relative min-w-0">
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
      >
        {label}
      </label>
      <div
        className={`flex h-11 items-center gap-2.5 rounded-xl border bg-white px-3 transition-[border-color,box-shadow] duration-150 dark:bg-white/[0.03] ${
          open
            ? "border-brand-500 ring-4 ring-brand-500/10 dark:border-brand-400/60 dark:ring-brand-400/10"
            : "border-zinc-200 hover:border-zinc-300 dark:border-white/10 dark:hover:border-white/20"
        }`}
      >
        <Search className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          autoComplete="off"
          maxLength={160}
          aria-activedescendant={
            open && activeIndex >= 0 && matches[activeIndex]
              ? `${id}-option-${activeIndex}`
              : undefined
          }
          value={
            open
              ? query
              : displayRoleTitle ||
                roles.find((entry) => entry.id === selectedRole)?.name ||
                selectedRole ||
                ""
          }
          placeholder={
            open && displayRoleTitle ? displayRoleTitle : placeholder
          }
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((current) =>
                Math.max(
                  0,
                  Math.min(
                    matches.length - 1,
                    current + (event.key === "ArrowDown" ? 1 : -1)
                  )
                )
              );
            }
            if (
              event.key === "Enter" &&
              activeIndex >= 0 &&
              matches[activeIndex]
            ) {
              event.preventDefault();
              pick(matches[activeIndex].id);
              return;
            }
            if (event.key === "Tab") {
              setOpen(false);
              setQuery("");
            }
            if (event.key === "Escape") {
              setOpen(false);
              setQuery("");
              event.currentTarget.blur();
            }
            if (event.key === "Enter" && trimmed) {
              event.preventDefault();
              const exactRole = matches.find(
                (role) =>
                  role.name.toLowerCase() === trimmed.toLowerCase() ||
                  role.id.toLowerCase() === trimmed.toLowerCase()
              );
              if (exactRole) pick(exactRole.id);
              else if (matches.length === 1) pick(matches[0].id);
              else if (allowCustomRole) pick(trimmed);
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
        />
        {selectedRole && !open && (
          <button
            type="button"
            onClick={() => onSelect("")}
            aria-label={`Clear ${label}`}
            className="rounded-md p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </div>

      {open && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl shadow-zinc-900/10 dark:border-white/10 dark:bg-zinc-950 dark:shadow-black/40"
        >
          {allowCustomRole && trimmed && !exact && (
            <li
              role="option"
              aria-selected={false}
              onClick={() => pick(trimmed)}
              className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-zinc-100 data-[active=true]:bg-zinc-100 dark:hover:bg-white/[0.06] dark:data-[active=true]:bg-white/10"
            >
              <Sparkles
                className="h-4 w-4 text-brand-700 dark:text-brand-300"
                aria-hidden="true"
              />
              <span className="text-sm text-zinc-900 dark:text-zinc-100">
                Use “{trimmed}”
              </span>
              <span className="ml-auto text-xs text-zinc-400">Custom role</span>
            </li>
          )}
          {!trimmed && (
            <li className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
              Suggestions
            </li>
          )}
          {matches.map((role, index) => (
            <li
              key={role.id}
              id={`${id}-option-${index}`}
              aria-label={role.name}
              data-active={index === activeIndex}
              role="option"
              aria-selected={selectedRole === role.id}
              onClick={() => pick(role.id)}
              className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-zinc-100 data-[active=true]:bg-zinc-100 dark:hover:bg-white/[0.06] dark:data-[active=true]:bg-white/10"
            >
              {showOptionIcon && (
                <Briefcase
                  className="h-4 w-4 shrink-0 text-zinc-400"
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {role.name}
                </span>
                {role.topics?.length > 0 && (
                  <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {role.topics.slice(0, 4).join(" · ")}
                  </span>
                )}
              </span>
              {selectedRole === role.id && (
                <Check
                  className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-400"
                  aria-hidden="true"
                />
              )}
            </li>
          ))}
          {matches.length === 0 && (
            <li className="px-3 py-2 text-xs text-zinc-500 dark:text-zinc-400">
              {allowCustomRole
                ? "No match. Press Enter to use it as a custom role."
                : roles.length
                  ? "No matching background. Select Other / Custom Branch or Domain to add yours."
                  : "No suggestions available."}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
