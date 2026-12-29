// Who owns the site. The name, the handle and the links live only here and in i18n.ts (captions in three languages).
export const SITE = {
  first: 'Name',
  last: 'Surname',
  name: 'Name Surname',
  /** the first name in the signature “… by Name” and the letter on the tab icon */
  by: 'Name',
  nick: '@name',
  /** what the place behind the main link is called: Instagram, Telegram, email */
  link: 'Profile',
  /** the rental handle (things.ts, rental.ts) */
  rent: '@rental',
  credit: 'https://pontelis.com/',
}
/** profile address by handle, without @. For Instagram: `https://www.instagram.com/${nick}/` */
export const profile = (nick: string) => `https://example.com/${nick.replace('@', '')}/`
