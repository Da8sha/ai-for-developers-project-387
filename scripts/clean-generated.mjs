import { rmSync } from "node:fs";

for (const dir of ["tsp-output", "src/sdk"]) {
  rmSync(dir, { recursive: true, force: true });
}
