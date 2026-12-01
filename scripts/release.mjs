// Publishes the versions committed on main to npm: `npm run release`.
// Version bumps go through a PR first (see docs/CONTRIBUTING.md), so this
// refuses to run unless the checkout is exactly origin/main with every
// changeset already applied. That way npm never gets a version git doesn't have.
//
// A fix release (only some fixes, while main has unreleased features) is
// published from a `release/*` branch made from the last release tag. It also
// has to be exactly its origin branch with every changeset applied, and main
// must already have the same version of every package (merged through a PR),
// so the next release from main starts from it.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");

const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const run = (cmd, ...args) =>
  execFileSync(cmd, args, { cwd: root, stdio: "inherit" });

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const branch = git("branch", "--show-current");
const fixRelease = branch.startsWith("release/");
if (branch !== "main" && !fixRelease)
  fail(
    `Releases are published from main or a release/* branch (on ${branch}).`,
  );

if (git("status", "--porcelain"))
  fail("The working tree has changes. Commit them through a PR first.");

git("fetch", "--quiet", "origin", "main", branch);
if (git("rev-parse", "HEAD") !== git("rev-parse", `origin/${branch}`))
  fail(`Local ${branch} is not origin/${branch}. Run \`git pull\` first.`);

const pending = readdirSync(join(root, ".changeset")).filter(
  (file) => file.endsWith(".md") && file !== "README.md",
);
if (pending.length)
  fail(
    `Unreleased changesets: ${pending.join(", ")}.\n` +
      "  Run `npx changeset version` on a branch and merge it through a PR first.",
  );

if (fixRelease) {
  // every package has the same version here and on main
  const behind = readdirSync(join(root, "packages")).flatMap((dir) => {
    const path = `packages/${dir}/package.json`;
    let here;
    try {
      here = JSON.parse(readFileSync(join(root, path), "utf8")).version;
    } catch {
      return [];
    }
    let onMain;
    try {
      onMain = JSON.parse(git("show", `origin/main:${path}`)).version;
    } catch {
      onMain = "(none)";
    }
    return here === onMain ? [] : [`${dir} ${here} (main: ${onMain})`];
  });
  if (behind.length)
    fail(
      `main doesn't have the versions of this release:\n  ${behind.join("\n  ")}\n` +
        "  Merge the version bumps into main through a PR first.",
    );
}

run("npm", "run", "build");
run("npm", "run", "test:run");
run("npm", "run", "test:dist");
run("npm", "run", "test:types");
run("npx", "changeset", "publish");
run("git", "push", "origin", "--tags");
