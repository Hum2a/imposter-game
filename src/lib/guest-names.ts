/** Made-up names for guests. Two safe lists, so every pairing is fine to show a table. */

const EN = {
  first: 'Sneaky Shifty Suspicious Jolly Sleepy Fancy Wobbly Cheeky Dramatic Mysterious Nervous Smug Grumpy Dizzy Sparkly Bashful Giggly Plucky Zesty Puzzled Daring Whispering Velvet Cosmic'.split(' '),
  second: 'Otter Badger Pigeon Llama Teapot Pickle Waffle Walrus Noodle Penguin Hedgehog Biscuit Raccoon Turnip Lobster Magpie Crumpet Narwhal Detective Moustache Trombone Gecko Pancake Wombat'.split(' '),
}
/** These adjectives keep one form, so they agree with every noun. */
const ES = {
  first: 'Nutria Tejón Paloma Llama Tetera Croqueta Morsa Pingüino Erizo Galleta Mapache Nabo Langosta Urraca Magdalena Narval Detective Bigote Trombón Tortilla Lechuza Churro Pulpo Cactus'.split(' '),
  second: 'Fugaz Audaz Veloz Genial Feliz Elegante Brillante Invisible Sonriente Valiente Prudente Insaciable Ausente Impaciente Galante Flotante Radiante Inocente Culpable Imparable Triunfante Rebelde Amable Alegre'.split(' '),
}
const PT = {
  first: 'Capivara Lontra Tatu Tucano Lhama Panqueca Coxinha Pastel Bule Morsa Pinguim Biscoito Guaxinim Nabo Lagosta Pombo Brigadeiro Detetive Bigode Trombone Tapioca Coruja Cacto Jabuti'.split(' '),
  second: 'Fugaz Audaz Veloz Genial Feliz Elegante Brilhante Imprevisível Sorridente Valente Prudente Incansável Ausente Impaciente Galante Flutuante Radiante Inocente Improvável Imbatível Triunfante Rebelde Amável Alegre'.split(' '),
}

export const GUEST_NAME_LISTS = [EN, ES, PT]

/** Never gives back `current`, so a reroll always changes something. */
export function makeGuestName(language = 'en', current = '', random = Math.random): string {
  const { first, second } = language.startsWith('es') ? ES : language.startsWith('pt') ? PT : EN
  const names = first.length * second.length
  const at = (n: number) => `${first[Math.floor(n / second.length)]} ${second[n % second.length]}`
  const n = Math.floor(random() * names)
  return at(n) === current ? at((n + 1) % names) : at(n)
}

/** True for our names (and the old "Guest"), which are fine to replace in one tap. */
export function isGuestName(name: string): boolean {
  const [a = '', b = '', ...rest] = name.split(' ')
  if (rest.length) return false
  return name === 'Guest' || GUEST_NAME_LISTS.some((l) => l.first.includes(a) && l.second.includes(b))
}
