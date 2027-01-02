import CareerBranchSelect from "./CareerBranchSelect";
import CareerSelect from "./CareerSelect";
import {CAREER_ROLES, getCareerRoleSuggestions} from "@/utils/careerBranches";

export default function CareerContextFields({
  value = {},
  onChange,
  preparation = false,
}) {
  const set = (field, next) => onChange({...value, [field]: next});
  const suggestions = getCareerRoleSuggestions(value.branch);
  const selectedRole = value.targetJobRole || value.customJobRole || "";
  const selectedRoleName = CAREER_ROLES.find(
    (role) => role.id === selectedRole || role.name === selectedRole
  )?.name;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <CareerBranchSelect
        value={value.branch}
        onChange={(branch) => set("branch", branch)}
        customValue={value.customBranch}
        onCustomChange={(branch) => set("customBranch", branch)}
      />
      <CareerSelect
        roles={suggestions}
        selectedRole={selectedRole}
        displayRoleTitle={selectedRoleName || selectedRole}
        onSelect={(role) => set("targetJobRole", role)}
      />
      <label className="text-xs text-stone-600 dark:text-zinc-400">
        Professional domain (optional)
        <input
          aria-label="Professional domain (optional)"
          value={value.professionalDomain || ""}
          maxLength={160}
          onChange={(event) => set("professionalDomain", event.target.value)}
          placeholder="e.g. Manufacturing, finance, research"
          className="input-field mt-1.5"
        />
      </label>
      <label className="text-xs text-stone-600 dark:text-zinc-400">
        Experience level
        <select
          aria-label="Experience level"
          value={value.experienceLevel || ""}
          onChange={(event) => set("experienceLevel", event.target.value)}
          className="input-field mt-1.5"
        >
          <option value="">Not specified</option>
          <option value="fresher">Student / Fresher</option>
          <option value="junior">Junior</option>
          <option value="mid">Mid-level</option>
          <option value="senior">Senior</option>
          <option value="lead">Lead</option>
        </select>
      </label>
      {preparation && (
        <>
          <label className="text-xs text-stone-600 dark:text-zinc-400">
            Target company (optional)
            <input
              maxLength={160}
              value={value.targetCompany || ""}
              onChange={(event) => set("targetCompany", event.target.value)}
              className="input-field mt-1.5"
            />
          </label>
        </>
      )}
      <p className="text-xs text-stone-500 dark:text-zinc-400 sm:col-span-2">
        Suggested roles match your selected background. Type a custom role and
        press Enter to use any career objective, including another profession.
      </p>
    </div>
  );
}
