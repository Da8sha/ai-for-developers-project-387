import { defineConfig } from "@hey-api/openapi-ts";

export default defineConfig({
  input: "tsp-output/openapi/openapi.yaml",
  output: "src/sdk",
  plugins: [
    {
      name: "@hey-api/client-fetch",
    },
  ],
});
