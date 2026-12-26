
const SUITS = ["cuori", "quadri", "fiori", "picche"];

const RANKS = [
  "A", "2", "3", "4", "5", "6",
  "7", "8", "9", "10", "J", "Q", "K"
];

const OTHER_PLAYER = {
  player1: "player2",
  player2: "player1"
};

// Crea due mazzi francesi completi, con quattro jolly ciascuno.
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

// Mescola le carte senza modificare il mazzo originale.
export function shuffleDeck(deck) {
  const cards = [...deck];

  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }

  return cards;
}

// Prepara una nuova mano.
export function createInitialGame() {
  const deck = shuffleDeck(createDeck());

  const player1 = deck.splice(0, 13);
  const player2 = deck.splice(0, 13);
  const firstDiscard = deck.pop();

  return {
    status: "playing",

    hands: {
      player1,
      player2
    },

    stock: deck,

    discardPile: [firstDiscard],

    currentPlayer: "player1",

    turn: 1,

    phase: "draw",

    pendingMandatoryCardId: null,

    melds: {
      player1: [],
      player2: []
    },

    hasPlayedPinnacola: {
      player1: false,
      player2: false
    },

    scores: {
      player1: 0,
      player2: 0
    }
  };
}

// Controlla che il giocatore possa effettuare l'azione.
function checkTurn(game, player) {
  if (!game || game.status !== "playing") {
    throw new Error("La partita non è in corso.");
  }

  if (player !== game.currentPlayer) {
    throw new Error("Non è il tuo turno.");
  }
}

// Pesca dal mazzo coperto.
export function drawFromStock(game, player) {
  checkTurn(game, player);

  if (game.phase !== "draw") {
    throw new Error("Hai già pescato in questo turno.");
  }

  if (game.stock.length === 0) {
    throw new Error("Il mazzo coperto è esaurito.");
  }

  const stock = [...game.stock];
  const card = stock.pop();

  return {
    ...game,

    stock,

    hands: {
      ...game.hands,
      [player]: [...game.hands[player], card]
    },

    phase: "play",

    pendingMandatoryCardId: null
  };
}

// Pesca dal pozzo degli scarti.
// cardIndex indica la carta scelta contando dall'inizio del pozzo.
// Tutte le carte successive vengono aggiunte alla mano.
export function drawFromDiscard(game, player, cardIndex = null) {
  checkTurn(game, player);

  if (game.phase !== "draw") {
    throw new Error("Hai già pescato in questo turno.");
  }

  const pile = [...game.discardPile];

  if (pile.length === 0) {
    throw new Error("Il pozzo degli scarti è vuoto.");
  }

  const index =
    cardIndex === null ? pile.length - 1 : cardIndex;

  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= pile.length
  ) {
    throw new Error("Posizione della carta non valida.");
  }

  const selectedCard = pile[index];

  // La prima carta iniziale può essere presa liberamente.
  const isInitialCard = pile.length === 1 && index === 0;

  const takenCards = pile.slice(index);

  return {
    ...game,

    discardPile: pile.slice(0, index),

    hands: {
      ...game.hands,
      [player]: [
        ...game.hands[player],
        ...takenCards
      ]
    },

    phase: "play",

    pendingMandatoryCardId: isInitialCard
      ? null
      : selectedCard.id
  };
}

// Scarta una carta e passa il turno all'avversario.
export function discardCard(game, player, cardId) {
  checkTurn(game, player);

  if (game.phase !== "play") {
    throw new Error("Devi prima pescare una carta.");
  }

  if (game.pendingMandatoryCardId) {
    const mandatoryCardStillInHand =
      game.hands[player].some(
        card => card.id === game.pendingMandatoryCardId
      );

    if (mandatoryCardStillInHand) {
      throw new Error(
        "Devi prima giocare la carta scelta dal pozzo."
      );
    }
  }

  const hand = [...game.hands[player]];

  const cardIndex = hand.findIndex(
    card => card.id === cardId
  );

  if (cardIndex === -1) {
    throw new Error("La carta selezionata non è nella tua mano.");
  }

  const [discardedCard] = hand.splice(cardIndex, 1);

  return {
    ...game,

    hands: {
      ...game.hands,
      [player]: hand
    },

    discardPile: [
      ...game.discardPile,
      discardedCard
    ],

    currentPlayer: OTHER_PLAYER[player],

    turn: game.turn + 1,

    phase: "draw",

    pendingMandatoryCardId: null
  };
}

// Calcola il valore di una carta secondo le regole concordate.
export function cardPoints(card) {
  if (card.joker) return 25;

  if (card.rank === "A") return 15;

  if (["J", "Q", "K"].includes(card.rank)) {
    return 10;
  }

  const value = Number(card.rank);

  if (value >= 2 && value <= 5) return 5;

  if (value >= 6 && value <= 10) return 10;

  return 0;
}

// Calcola il totale delle carte di una mano.
export function calculateHandPoints(hand) {
  return hand.reduce(
    (total, card) => total + cardPoints(card),
    0
  );
}

// Restituisce una descrizione leggibile della carta.
export function getCardLabel(card) {
  if (card.joker) return "Jolly";

  const suits = {
    cuori: "♥",
    quadri: "♦",
    fiori: "♣",
    picche: "♠"
  };

  return `${card.rank}${suits[card.suit]}`;
}

 
