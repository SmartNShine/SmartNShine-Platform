# Electronics and Telecommunication support

ENTC is an optional career preference, not an access restriction. Students can still choose software interviews, any resume layout and any portfolio theme.

## Student flow

1. Save **Electronics and Telecommunication** under Career Profile → Personal Info → Branch.
2. Interview setup filters roles by the selected branch. ENTC shows **Electronics and Telecommunication — Fundamentals**, **Embedded Systems Engineer**, and **Telecommunication Engineer**. CSE and IT show software roles. Switching branches clears a role that is no longer available; **All branches** shows every role and allows custom roles. Questions, adaptive turns, grading and reports share the same role context. Existing interview formats and access limits still apply.
3. On Templates, select the ENTC branch to preview relevant example resumes. Using a layout creates an empty starter with skill categories and an optional coursework section. Fictional preview names, projects and achievements are never inserted into the draft.
4. Resume role scoring includes electronics and telecom profiles, relevant degree fields, hardware tools, project evidence and engineering measurements. Embedded Systems remains available under its existing role identifier.
5. Select the **Electronics and Telecommunication** portfolio theme for the existing education/project layout with subtle engineering styling. Add project photos, a demo URL and a documentation/case-study URL. Missing links stay hidden.

## Data and rollout

- Career preference: `CareerProfile.personalInfo.branch`; resume preference: `Resume.branch`. ENTC uses `entc`. Both fields are optional, so existing documents need no migration.
- Electronics skill categories survive AI structuring, profile saving, resume import and profile-to-resume export.
- New institutions receive a separate ENTC department alongside the existing ECE department. Existing ECE ids and assignments are preserved.
- Existing institutions can add ENTC through TPO Settings. An optional idempotent backfill is available from the `server` directory:

  ```sh
  node --env-file=.env scripts/addEntcDepartment.js --dry-run
  node --env-file=.env scripts/addEntcDepartment.js --apply
  ```

  The script only appends a missing ENTC department; it does not rename ECE, reactivate existing departments or reassign students. Run the dry run against the intended database before applying. It is not run automatically on deployment.

## Verification

```sh
npm run test:interview --prefix server
node client/tests/entc-workflows.mjs
npm run build --prefix client
```

The browser checks use local API fixtures. AI integration checks capture mocked provider requests; they do not spend API credits or validate live model answer quality.
