// A password link carries its secret after the #, which browsers send to no
// server, so it reaches no access log.
const secretParameter = 'password-link';

/** passwordLinkUrl is the page where the person an admin gives it to chooses a password. */
export function passwordLinkUrl(secret: string): string {
  return `${location.origin}${import.meta.env.BASE_URL}#${secretParameter}=${secret}`;
}

/** linkSecretIn is the secret of the password link that was opened, if one was. */
export function linkSecretIn(hash: string): string | undefined {
  return new URLSearchParams(hash.slice(1)).get(secretParameter) ?? undefined;
}
