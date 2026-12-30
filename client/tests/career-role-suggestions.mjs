import assert from "node:assert/strict";
import test from "node:test";
import {
  CAREER_BRANCHES,
  CAREER_ROLES,
  getCareerRoleSuggestions,
} from "../src/utils/careerBranches.js";

test("each branch offers only its catalog roles, including branches with no preset roles", () => {
  for (const branch of CAREER_BRANCHES) {
    assert.deepEqual(
      getCareerRoleSuggestions(branch.id),
      branch.roles,
      branch.name
    );
  }
  assert.deepEqual(getCareerRoleSuggestions("other"), []);
  assert.deepEqual(getCareerRoleSuggestions("custom-unlisted-branch"), []);
  assert.deepEqual(getCareerRoleSuggestions(""), CAREER_ROLES);
});

test("API roles retain their descriptions and inherit branch metadata from the catalog", () => {
  const supplied = [
    {
      id: "frontend",
      name: "Frontend Engineer",
      branch: "",
      topics: ["Accessibility"],
    },
    {
      id: "custom-mechanical",
      name: "Mechanical Reliability Engineer",
      branch: "mechanical",
    },
    {id: "unassigned", name: "Unassigned role"},
  ];
  const mechanical = getCareerRoleSuggestions("mechanical", supplied);
  assert.ok(mechanical.some((entry) => entry.id === "custom-mechanical"));
  assert.ok(mechanical.every((entry) => entry.branch === "mechanical"));
  assert.ok(!mechanical.some((entry) => entry.id === "frontend"));
  assert.deepEqual(
    getCareerRoleSuggestions("cse", supplied).find(
      (entry) => entry.id === "frontend"
    ).topics,
    ["Accessibility"]
  );
  assert.ok(
    getCareerRoleSuggestions("", supplied).some(
      (entry) => entry.id === "unassigned"
    )
  );
});
