export const PASSWORD_ERROR_MESSAGE =
  "Password must be at least 8 characters and include uppercase, lowercase, number, and special character.";

export const PASSWORD_RULES = [
  {
    key: "minLength",
    label: "At least 8 characters",
    test: (value) => value.length >= 8,
  },
  {
    key: "uppercase",
    label: "Uppercase letter (A–Z)",
    test: (value) => /[A-Z]/.test(value),
  },
  {
    key: "lowercase",
    label: "Lowercase letter (a–z)",
    test: (value) => /[a-z]/.test(value),
  },
  {
    key: "number",
    label: "Number (0–9)",
    test: (value) => /[0-9]/.test(value),
  },
  {
    key: "special",
    label: "Special char (@ # $ ! % & *)",
    test: (value) => /[@#$!%&*]/.test(value),
  },
];

export const getPasswordValidation = (password = "") => {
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
