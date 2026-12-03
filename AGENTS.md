# AI Collaboration Guidelines

These instructions apply to the entire repository. More specific `AGENTS.md`
instructions in a subdirectory take precedence within that directory.

## Communication and Sources of Truth

- Communicate in Chinese by default. Keep code naming consistent and follow the
  existing code style.
- Read relevant files and Git diffs before making changes. Preserve existing user
  work.
- Use the user's current request and the actual repository contents as the basis
  for decisions. Do not present assumptions as confirmed requirements.
- Record project goals, scope, and technical decisions in `docs/PROJECT.md`.
  Record run and verification commands in `README.md`.
- Keep `README.md` in English and provide its Chinese translation in
  `README.zh-CN.md`. Use English in all other project files.

## Development

- Make small, reviewable changes focused on the current task. Avoid unrelated
  refactoring.
- Prefer existing dependencies and project conventions. Explain the purpose of
  any new dependency.
- Do not choose an undecided technology stack without authorization or build
  complex architecture for requirements that have not been requested.
- Update relevant documentation when behavior changes. Validate external input
  as needed and avoid exposing sensitive information.
- Do not commit secrets, access tokens, real credentials, or private data. When
  environment variables are needed, provide an `.env.example` without real values.
- Do not create commits, push, force-overwrite history, or delete user files unless
  requested by the user.

## Verification and Delivery

- Run relevant tests, static checks, or manual verification according to the risk
  of the change. Behavior fixes should include verification that reproduces the
  original issue.
- When changing the interface, inspect actual rendering and interactions whenever
  the environment permits.
- Report missing runtime requirements or failed checks accurately. Do not claim
  verification succeeded when it did not.
- Briefly describe the changes, verification results, and remaining issues when
  delivering the work.
