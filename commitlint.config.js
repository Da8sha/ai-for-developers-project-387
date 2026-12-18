export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    // Разрешаем русский в subject: отключаем требования к регистру
    "subject-case": [0],
    "header-case": [0],
    // Остальные правила conventional оставляем
    "type-enum": [
      2,
      "always",
      [
        "feat",
        "fix",
        "docs",
        "style",
        "refactor",
        "perf",
        "test",
        "build",
        "ci",
        "chore",
        "revert",
      ],
    ],
  },
};
