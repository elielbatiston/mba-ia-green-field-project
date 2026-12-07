/** Padroniza o e-mail para comparação e armazenamento (trim + minúsculas). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
