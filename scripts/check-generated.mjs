import { execSync } from "node:child_process";

const status = execSync("git status --porcelain -- tsp-output src/sdk", {
  encoding: "utf8",
}).trim();

if (status) {
  console.error(
    "Generated files are out of date. Re-run `npm run generate` and commit the result:\n",
  );
  console.error(status);
  process.exit(1);
}

console.log("Generated files are up to date.");
