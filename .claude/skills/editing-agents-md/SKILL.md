---
name: editing-agents-md
description: >
  Decide whether a rule belongs in AGENTS.md, a skill, or a linter in carteira-auvp, and write
  it so it holds; also how to add or change a skill under .claude/skills and keep the README
  Mermaid diagram in sync. Use before adding, editing or removing any instruction in AGENTS.md,
  when a convention keeps getting broken, or when creating a new skill.
---

# Editing AGENTS.md and skills

`AGENTS.md` loads in full in every session. A line there is paid for by every task, so the test is "is this worth loading every time?", not "is this true?".

## Where does a rule go?

Stop at the first rung that fits:

1. **Linter / typecheck** (`eslint.config.mjs`, `tsconfig.json`) — a code pattern a tool can see.
2. **A test** — a behavior (e.g. formatting, accessible names) a unit or e2e test can pin.
3. **A skill** (`.claude/skills/<name>/SKILL.md`) — applies to one kind of task (migrations, e2e, PRs).
4. **AGENTS.md** — applies to almost every task and nothing above can carry it.

## Writing a rule

- State it as an invariant ("`src/domain/` is pure"), then the reason in one clause.
- Tag it: `[lint: <tool>]` when CI catches it (the text is only the why), `[review]` when only a reader does.
- Every link says when to read it ("read before touching Vercel…"). No bare links.
- Grep for an existing rule that says the opposite before adding yours; fix stale neighbors in the same diff.
- Keep the file under ~200 lines. Task detail moves to a skill.
- Never edit inside the `<!-- BEGIN:nextjs-agent-rules -->` block: `next dev` rewrites it.

## Adding a skill

- Folder `.claude/skills/<verb-ing-noun>/SKILL.md` with frontmatter `name` (same as the folder) and a `description` that says what it does **and when to use it** (trigger phrases, paths). The description is all that loads until the skill is invoked.
- Body: the process as steps, the rules with their reason, the commands, and the traps already hit in this repo. Point to files rather than pasting code.
- List the skill in the `## Skills` table of `AGENTS.md`, with its path and when to read it.
- End it with a `## Definition of done` checklist: the checks that tell the task is finished.
- Skills are in English and written for any contributor: no personal data, no references to one person's instance.
- Name skills after the action (`changing-the-schema`, `writing-e2e-tests`), one per common task.

## README architecture diagram

Both READMEs (`README.md`, `README.pt-BR.md`) keep the same Mermaid `flowchart` of the architecture. Any change that adds/removes a layer, route group, table, external service or script updates it in the same PR. Validate the syntax (Mermaid validator or GitHub preview); use `#lt;`/`#gt;` for angle brackets inside labels.

## Definition of done

- [ ] The rule sits on the lowest rung that can carry it (lint, test, skill, then AGENTS.md).
- [ ] It is tagged `[lint: …]` or `[review]`, and no other rule contradicts it.
- [ ] A new skill has a trigger-rich `description`, a definition of done, and a row in the AGENTS.md table.
- [ ] `AGENTS.md` stays under ~200 lines and the Next.js managed block is untouched.
- [ ] The Mermaid diagram matches the code in both READMEs.
