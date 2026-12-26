
const SUITS = ["cuori", "quadri", "fiori", "picche"];
const RANKS = [
  "A", "2", "3", "4", "5", "6",
  "7", "8", "9", "10", "J", "Q", "K"
];

export function createDeck() {
  const deck = [];

  for (let pack = 0; pack < 2; pack++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        deck.push({
          id: `${pack}-${suit}-${rank}`,
          suit,
          rank,
          joker: false
        });
      }
    }

    for (let j = 0; j < 2; j++) {
      deck.push({
        id: `${pack}-joker-${j}`,
        suit: null,
        rank: "JOKER",
        joker: true
      });
    }
  }

  return deck;
}

export function shuffleDeck(deck) {
  const cards = [...deck];

  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }

  return cards;
}

export function createInitialGame() {
  const deck = shuffleDeck(createDeck());

  const player1 = deck.splice(0, 13);
  const player2 = deck.splice(0, 13);
  const firstDiscard = deck.pop();

  return {
    hands: {
      player1,
      player2
    },
    stock: deck,
    discardPile: [firstDiscard],
    currentPlayer: "player1",
    turn: 1
  };
}

export function cardPoints(card) {
  if (card.joker) return 25;

  if (card.rank === "A") return 15;

  if (["J", "Q", "K"].includes(card.rank)) return 10;

  const value = Number(card.rank);

  if (value >= 2 && value <= 5) return 5;
  if (value >= 6 && value <= 10) return 10;

  return 0;
}
