import {CAREER_BRANCHES} from "@/utils/careerBranches";
import CareerSelect from "./CareerSelect";

export default function CareerBranchSelect({
  value,
  onChange,
  label = "Branch / domain (optional)",
  customValue = "",
  onCustomChange,
}) {
  const roles = [{id: "", name: "All backgrounds"}, ...CAREER_BRANCHES];
  return (
    <div className="space-y-2">
      <CareerSelect
        roles={roles}
        selectedRole={value || ""}
        displayRoleTitle={
          roles.find((item) => item.id === value)?.name || value || ""
        }
        onSelect={onChange}
        label={label}
        allowCustomRole={false}
        showOptionIcon={false}
        placeholder="Search a branch or professional domain"
      />
      {value === "other" && onCustomChange && (
        <label className="block text-xs text-stone-600 dark:text-zinc-400">
          Custom branch / domain
          <input
            aria-label="Custom branch / domain"
            maxLength={160}
            value={customValue}
            onChange={(event) => onCustomChange(event.target.value)}
            placeholder="e.g. Polymer Engineering"
            className="input-field mt-1.5"
          />
        </label>
      )}
    </div>
  );
}
