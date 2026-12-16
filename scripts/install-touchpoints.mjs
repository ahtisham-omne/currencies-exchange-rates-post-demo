// Installs dependencies for every touchpoint app, in parallel.
import { run, touchpoints } from "./touchpoints.mjs";

/* npm starts this script and names its own CLI in npm_execpath. Running that with this
   Node works everywhere; Windows won't start npm.cmd without a shell. */
const npmCli = process.env.npm_execpath;
const [npm, npmArgs] = /npm-cli\.c?js$/.test(npmCli ?? "") ? [process.execPath, [npmCli]] : ["npm", []];
const codes = await Promise.all(
  touchpoints.map((t) => run(t.slug, npm, [...npmArgs, "install", "--legacy-peer-deps", "--no-audit", "--no-fund"], t.dir).done),
);
process.exitCode = codes.some((c) => c !== 0) ? 1 : 0;
