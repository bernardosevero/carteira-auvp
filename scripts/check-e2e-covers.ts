// Every screen has an e2e spec (#43). Each spec names the routes it exercises with a comment:
//   // covers: /ativos, /ativos/[id]
// This script lists the routes from src/app/**/page.tsx and fails when one is named by no spec,
// or when a spec names a route that no longer exists (a renamed page would otherwise pass).
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const APP_DIR = "src/app";
const E2E_DIR = "e2e";
const COVERS = /^\s*\/\/\s*covers:\s*(.+)$/gm;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

/** src/app/(app)/ativos/[id]/page.tsx → /ativos/[id]. Route groups `(name)` are not in the URL. */
export function routeOf(pageFile: string): string {
  const segments = relative(APP_DIR, pageFile)
    .split(sep)
    .slice(0, -1)
    .filter((s) => !(s.startsWith("(") && s.endsWith(")")));
  return `/${segments.join("/")}`;
}

function main() {
  const routes = new Set(
    walk(APP_DIR)
      .filter((f) => /[\\/]page\.tsx$/.test(f))
      .map(routeOf),
  );

  const coveredBy = new Map<string, string[]>();
  for (const spec of walk(E2E_DIR).filter((f) => f.endsWith(".spec.ts"))) {
    for (const [, list] of readFileSync(spec, "utf8").matchAll(COVERS)) {
      for (const route of list.split(/[\s,]+/).filter(Boolean)) {
        coveredBy.set(route, [...(coveredBy.get(route) ?? []), spec]);
      }
    }
  }

  const uncovered = [...routes].filter((r) => !coveredBy.has(r)).sort();
  const unknown = [...coveredBy.keys()].filter((r) => !routes.has(r)).sort();

  for (const r of uncovered) {
    console.error(`No e2e spec covers ${r}. Add a spec with \`// covers: ${r}\` in ${E2E_DIR}/.`);
  }
  for (const r of unknown) {
    console.error(
      `${coveredBy.get(r)!.join(", ")} covers ${r}, which is not a page in ${APP_DIR}.`,
    );
  }
  if (uncovered.length > 0 || unknown.length > 0) process.exit(1);
  console.log(`e2e covers all ${routes.size} routes.`);
}

main();
