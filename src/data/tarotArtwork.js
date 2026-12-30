// Pamela Colman Smith, Rider-Waite-Smith Pamela-A (1910), public domain.
// Local PNGs matched Wikimedia Commons revisions by SHA-1 and byte size.
// https://commons.wikimedia.org/wiki/File:RWS_Tarot_1910_-_00_The_Fool.png
export const TAROT_ARTWORK_BY_ID = Object.freeze({
  0: '/tarot/00-the-fool.webp',
  1: '/tarot/01-the-magician.webp',
  2: '/tarot/02-the-high-priestess.webp',
  3: '/tarot/03-the-empress.webp',
  4: '/tarot/04-the-emperor.webp',
  5: '/tarot/05-the-hierophant.webp',
  6: '/tarot/06-the-lovers.webp',
  7: '/tarot/07-the-chariot.webp',
  8: '/tarot/08-strength.webp',
  9: '/tarot/09-the-hermit.webp',
  10: '/tarot/10-wheel-of-fortune.webp',
  11: '/tarot/11-justice.webp',
  12: '/tarot/12-the-hanged-man.webp',
  13: '/tarot/13-death.webp',
  14: '/tarot/14-temperance.webp',
  15: '/tarot/15-the-devil.webp',
  16: '/tarot/16-the-tower.webp',
  17: '/tarot/17-the-star.webp',
  18: '/tarot/18-the-moon.webp',
  19: '/tarot/19-the-sun.webp',
  20: '/tarot/20-judgement.webp',
  21: '/tarot/21-the-world.webp',
});

export function getTarotArtwork(cardId) {
  if (!Number.isInteger(cardId) || cardId < 0 || cardId > 21) return null;
  return TAROT_ARTWORK_BY_ID[cardId];
}
