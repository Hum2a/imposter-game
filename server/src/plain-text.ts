/**
 * Cleans what players type before anybody else sees it. The page shows text as text, so markup is
 * harmless; what is left is text that lies: characters nobody can see, and ones that turn the
 * reading direction around or pile up over the lines above.
 */

/** Controls, direction marks, zero-width and blank "letters". The joiner in emoji such as 👩‍🚀 stays. */
const UNSEEN = /[\p{Cc}\u00AD\u061C\u115F\u1160\u200B\u200C\u200E\u200F\u2028-\u202E\u2060-\u206F\u2800\u3164\uFEFF\uFFA0\uFFF9-\uFFFB]|\u034F|\u17B4|\u17B5|[\u180B-\u180F]|[\u{E0000}-\u{E007F}]/gu
/** A joiner anywhere but after part of an emoji. */
const STRAY_JOINER = /(?<![\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F])\u200D/gu
/** No written language needs more than three marks on one letter. */
const PILES = /(\p{M}{3})\p{M}+/gu

export function plainText(raw: string): string {
  return raw.replace(/[\t\r\n\u2028\u2029]/g, ' ').replace(UNSEEN, '').replace(STRAY_JOINER, '').replace(PILES, '$1').trim()
}

/**
 * The pictures the game knows: a drawn suspect, a preset, or a Discord picture by its fingerprint.
 * Anything else could point other players' browsers at any file on Discord's server.
 */
const PICTURE = /^(?:s:\d{5}|p:[a-z0-9_-]{1,40}|(?:d:\d{5,32}:)?(?:a_)?[0-9a-f]{32})$/

export const knownPicture = (raw: string): string => (PICTURE.test(raw.trim()) ? raw.trim() : '')
