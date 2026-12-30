const PASSWORD_ERROR_MESSAGE =
  "Password must be at least 8 characters and include uppercase, lowercase, number, and special character.";

const PASSWORD_RULES = [
  {
    key: "minLength",
    label: "At least 8 characters",
    test: (value) => value.length >= 8,
  },
  {
    key: "uppercase",
    label: "One uppercase letter (A–Z)",
    test: (value) => /[A-Z]/.test(value),
  },
  {
    key: "lowercase",
    label: "One lowercase letter (a–z)",
    test: (value) => /[a-z]/.test(value),
  },
  {
    key: "number",
    label: "One number (0–9)",
    test: (value) => /[0-9]/.test(value),
  },
  {
    key: "special",
    label: "One special character (@, #, $, !, %, &, *)",
    test: (value) => /[@#$!%&*]/.test(value),
  },
];

const getPasswordValidation = (password = "") => {
  const value = typeof password === "string" ? password : "";
  const rules = PASSWORD_RULES.map((rule) => ({
    key: rule.key,
    label: rule.label,
    valid: rule.test(value),
  }));
  const isValid = rules.every((rule) => rule.valid);

  return {
    rules,
    isValid,
    error: isValid ? "" : PASSWORD_ERROR_MESSAGE,
  };
};

module.exports = {
  PASSWORD_ERROR_MESSAGE,
  PASSWORD_RULES,
  getPasswordValidation,
};
