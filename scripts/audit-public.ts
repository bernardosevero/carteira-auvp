// Fails when the repo contains something that must not go public: personal portfolio
// positions, the personal deploy's domain, Neon endpoints, e-mails or non-public question texts.
//
// The specific strings live in a LOCAL file, outside the repo, so this script never leaks them:
//   AUDIT_PUBLIC_LIST=/path/to/list.txt npm run audit:public
// Default path: ~/.carteira-auvp/audit-public.txt. One entry per line; `#` starts a comment.
//   ticker <TICKER> <number>   a line that has the ticker and that exact number (a position)
//   number <number>            that exact number anywhere (a distinctive quantity or price)
//   <any other text>           a case-insensitive substring (domain, e-mail, question excerpt)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

type Rule = { label: string; test: (line: string) => boolean };

/** Placeholder addresses the code and docs use on purpose. */
const ALLOWED_EMAILS = new Set([
  "voce@gmail.com",
  "eu@gmail.com",
  "intruso@gmail.com",
  "outra@exemplo.com",
  "e2e@carteira.test",
  "noreply@anthropic.com",
]);
const ALLOWED_EMAIL_DOMAINS = ["example.com", "exemplo.com", "carteira.test"];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
/** Neon compute endpoint ids: `ep-`, two words and an id, joined by hyphens. */
const NEON_ENDPOINT = /\bep-[a-z]+-[a-z]+-[a-z0-9]+\b/;
/** Files that are binary or generated and cannot hold the data above. */
const SKIPPED = /\.(png|jpe?g|gif|ico|webp|woff2?|ttf)$/i;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function builtInRules(): Rule[] {
  return [
    { label: "Neon endpoint", test: (line) => NEON_ENDPOINT.test(line) },
    {
      label: "e-mail",
      test: (line) =>
        [...line.matchAll(EMAIL)].some(([email]) => {
          const lower = email.toLowerCase();
          if (ALLOWED_EMAILS.has(lower)) return false;
          return !ALLOWED_EMAIL_DOMAINS.some((d) => lower.endsWith(`@${d}`));
        }),
    },
  ];
}

/**
 * The number as a whole token: 9.81 also matches 9,81 (pt-BR) and "9.81." at the end of a
 * sentence, but not 19.81, 9.812, B9 or a longer dotted version such as 9.81.0.
 */
function exactNumber(n: string): RegExp {
  const body = escape(n).replace(/\\\./, "[.,]");
  return new RegExp(`(^|[^0-9A-Za-z.,])${body}([^0-9A-Za-z.,]|[.,](?![0-9])|$)`);
}

function localRules(path: string): Rule[] {
  return readFileSync(path, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((entry, i): Rule => {
      const position = entry.match(/^ticker\s+(\S+)\s+(\S+)$/i);
      if (position) {
        const ticker = new RegExp(`(^|[^A-Za-z0-9])${escape(position[1])}([^A-Za-z0-9]|$)`);
        const number = exactNumber(position[2]);
        return {
          label: `position #${i + 1}`,
          test: (line) => ticker.test(line) && number.test(line),
        };
      }
      const value = entry.match(/^number\s+(\S+)$/i);
      if (value) {
        const number = exactNumber(value[1]);
        return { label: `number #${i + 1}`, test: (line) => number.test(line) };
      }
      const needle = entry.toLowerCase();
      return {
        label: `local entry #${i + 1}`,
        test: (line) => line.toLowerCase().includes(needle),
      };
    });
}

function main() {
  const listPath =
    process.env.AUDIT_PUBLIC_LIST ?? join(homedir(), ".carteira-auvp", "audit-public.txt");
  if (!existsSync(listPath)) {
    console.error(
      `Audit list not found: ${listPath} (set AUDIT_PUBLIC_LIST). Refusing to pass without it.`,
    );
    process.exit(2);
  }
  const rules = [...builtInRules(), ...localRules(listPath)];

  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    encoding: "utf8",
  })
    .split("\n")
    .filter((f) => f && !SKIPPED.test(f) && existsSync(f));

  // Report the rule label and location only: printing the line would echo the secret.
  const hits: string[] = [];
  for (const file of files) {
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      for (const rule of rules) if (rule.test(line)) hits.push(`${file}:${i + 1}  ${rule.label}`);
    });
  }

  if (hits.length > 0) {
    console.error(`Audit failed: ${hits.length} hit(s)\n${hits.join("\n")}`);
    process.exit(1);
  }
  console.log(`Audit ok: ${files.length} files, ${rules.length} rules.`);
}

main();
