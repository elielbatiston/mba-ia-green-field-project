import { ChannelNameUnavailableError } from './channels.errors';

/** Deixa margem para o sufixo numérico dentro do limite de 50 caracteres da coluna. */
export const CHANNEL_NAME_BASE_MAX_LENGTH = 40;
export const CHANNEL_NAME_FALLBACK = 'canal';
const MAX_ATTEMPTS = 1000;

/**
 * Deriva o nome base do canal a partir do prefixo do e-mail:
 * - usa apenas a parte antes do `@`, em minúsculas;
 * - descarta a sub-etiqueta `+tag` (ex.: `ana+news@x.com` -> `ana`);
 * - troca caracteres fora de [a-z0-9._-] por `-`;
 * - limita o tamanho e remove separadores nas pontas.
 */
export function deriveChannelBaseName(email: string): string {
  const at = email.lastIndexOf('@');
  const localPart = (at >= 0 ? email.slice(0, at) : email).toLowerCase();
  const withoutSubaddress = localPart.split('+')[0];

  const sanitized = withoutSubaddress
    .replace(/[^a-z0-9._-]+/g, '-')
    .slice(0, CHANNEL_NAME_BASE_MAX_LENGTH)
    .replace(/^[-._]+|[-._]+$/g, '');

  return sanitized || CHANNEL_NAME_FALLBACK;
}

/**
 * Resolve um nome de canal único: usa o nome base e, em colisão, acrescenta `-2`, `-3`, ...
 */
export async function resolveUniqueChannelName(
  email: string,
  isTaken: (name: string) => Promise<boolean>,
): Promise<string> {
  const base = deriveChannelBaseName(email);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    if (!(await isTaken(candidate))) {
      return candidate;
    }
  }

  throw new ChannelNameUnavailableError();
}
