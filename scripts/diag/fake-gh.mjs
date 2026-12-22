#!/usr/bin/env node
// Fake `gh` for codemode-isolation diagnostics: returns fixture issues for
// the plugin's REST calls. No network, no real GitHub operations.
const issues = [
  {
    number: 777,
    title: "Monitoring: app_unreachable",
    html_url: "https://fake-diag.invalid/issues/777",
    body: "<!-- monitoring-fingerprint:1111222233334444 --> fixture body",
  },
];
process.stdout.write(JSON.stringify(issues));
