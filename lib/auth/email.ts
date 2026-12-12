const MAX_EMAIL_LENGTH = 255;

/**
 * Plain ASCII only. The database ignores accents and control characters when it
 * compares emails, so "a@gmaíl.com" would open the account of "a@gmail.com".
 */
const EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

export function isValidEmail(email: string): boolean {
  return email.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(email);
}
