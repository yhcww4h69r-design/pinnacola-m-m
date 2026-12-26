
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

// ==========================================
// VALIDAZIONE DELLE COMBINAZIONI
// ==========================================

const RANK_INDEX = {
  A: 0,
  "2": 1,
  "3": 2,
  "4": 3,
  "5": 4,
  "6": 5,
  "7": 6,
  "8": 7,
  "9": 8,
  "10": 9,
  J: 10,
  Q: 11,
  K: 12
};

const VALID_SUITS = ["cuori", "quadri", "fiori", "picche"];

// Restituisce la carta rappresentata.
// Per i jolly è obbligatorio dichiarare rank e suit.
function getEffectiveCard(card) {
  if (!card || typeof card !== "object") {
    throw new Error("Carta non valida.");
  }

  if (card.joker) {
    const represented = card.represents;

    if (
      !represented ||
      !Object.hasOwn(RANK_INDEX, represented.rank) ||
      !VALID_SUITS.includes(represented.suit)
    ) {
      throw new Error(
        "Devi specificare quale carta rappresenta il jolly."
      );
    }

    return {
      rank: represented.rank,
      suit: represented.suit
    };
  }

  if (
    !Object.hasOwn(RANK_INDEX, card.rank) ||
    !VALID_SUITS.includes(card.suit)
  ) {
    throw new Error("Carta naturale non valida.");
  }

  return {
    rank: card.rank,
    suit: card.suit
  };
}

// Controlla una scala dello stesso seme.
// L'Asso può essere prima del 2 o dopo il K.
export function validateScale(cards) {
  if (!Array.isArray(cards) || cards.length < 3) {
    return {
      valid: false,
      reason: "Una scala deve contenere almeno 3 carte."
    };
  }

  if (cards.length > 13) {
    return {
      valid: false,
      reason: "Una scala non può superare 13 carte."
    };
  }

  try {
    const effectiveCards = cards.map(getEffectiveCard);

    const suit = effectiveCards[0].suit;

    if (!effectiveCards.every(card => card.suit === suit)) {
      return {
        valid: false,
        reason: "Tutte le carte devono essere dello stesso seme."
      };
    }

    const positions = effectiveCards.map(
      card => RANK_INDEX[card.rank]
    );

    if (new Set(positions).size !== positions.length) {
      return {
        valid: false,
        reason: "La scala contiene valori ripetuti."
      };
    }

    // Verifica la sequenza circolare:
    // ... Q-K-A-2-3 ...
    const isConsecutive = Array.from(
      { length: 13 },
      (_, start) => {
        const expected = new Set(
          Array.from(
            { length: cards.length },
            (_, offset) => (start + offset) % 13
          )
        );

        return positions.every(position =>
          expected.has(position)
        );
      }
    ).some(Boolean);

    if (!isConsecutive) {
      return {
        valid: false,
        reason: "Le carte non formano una scala consecutiva."
      };
    }

    const hasJoker = cards.some(card => card.joker);

    return {
      valid: true,
      type: "scale",
      hasJoker,
      isPinnacola: cards.length >= 7 && !hasJoker,
      doublesScore: cards.length >= 7 && !hasJoker
    };
  } catch (error) {
    return {
      valid: false,
      reason: error.message
    };
  }
}

// Controlla tris e poker.
// Le carte devono avere lo stesso valore e semi diversi.
export function validateSet(cards) {
  if (
    !Array.isArray(cards) ||
    cards.length < 3 ||
    cards.length > 4
  ) {
    return {
      valid: false,
      reason: "Un tris o poker deve contenere 3 o 4 carte."
    };
  }

  try {
    const effectiveCards = cards.map(getEffectiveCard);

    const rank = effectiveCards[0].rank;

    if (!effectiveCards.every(card => card.rank === rank)) {
      return {
        valid: false,
        reason: "Tutte le carte devono avere lo stesso valore."
      };
    }

    const suits = effectiveCards.map(card => card.suit);

    if (new Set(suits).size !== suits.length) {
      return {
        valid: false,
        reason: "I semi devono essere tutti diversi."
      };
    }

    const hasJoker = cards.some(card => card.joker);
    const isPoker = cards.length === 4;

    return {
      valid: true,
      type: isPoker ? "poker" : "tris",
      hasJoker,
      doublesScore: isPoker && !hasJoker
    };
  } catch (error) {
    return {
      valid: false,
      reason: error.message
    };
  }
}

// Controlla una combinazione in base al tipo.
export function validateMeld(cards, type) {
  if (type === "scale") {
    return validateScale(cards);
  }

  if (type === "set") {
    return validateSet(cards);
  }

  return {
    valid: false,
    reason: "Tipo di combinazione non riconosciuto."
  };
}

// Crea una combinazione solo se è valida.
export function createMeld(cards, type, owner) {
  const result = validateMeld(cards, type);

  if (!result.valid) {
    throw new Error(result.reason);
  }

  return {
    id: crypto.randomUUID(),
    owner,
    type: result.type,
    cards: cards.map(card => ({ ...card })),
    hasJoker: result.hasJoker,
    isPinnacola: result.isPinnacola || false,
    doublesScore: result.doublesScore
  };
}

 
// ==========================================
// CALARE UNA COMBINAZIONE SUL TAVOLO
// ==========================================


export function layMeld(
  game,
  player,
  cardIds,
  type,
  jokerRepresentations = {}
) {
  checkTurn(game, player);

  if (game.phase !== "play") {
    throw new Error("Devi prima pescare una carta.");
  }

  if (!Array.isArray(cardIds) || cardIds.length < 3) {
    throw new Error("Seleziona almeno 3 carte.");
  }

  if (new Set(cardIds).size !== cardIds.length) {
    throw new Error("Hai selezionato una carta più di una volta.");
  }

  const hand = [...game.hands[player]];

  const selectedCards = cardIds.map(id => {
    const card = hand.find(item => item.id === id);

    if (!card) {
      throw new Error(
        "Una delle carte selezionate non è nella tua mano."
      );
    }

    if (card.joker) {
      const representation = jokerRepresentations[id];

      if (!representation) {
        throw new Error(
          "Devi dichiarare quale carta rappresenta ogni jolly."
        );
      }

      return {
        ...card,
        represents: {
          rank: representation.rank,
          suit: representation.suit
        }
      };
    }

    return { ...card };
  });

  if (
    game.pendingMandatoryCardId &&
    !cardIds.includes(game.pendingMandatoryCardId)
  ) {
    throw new Error(
      "Devi giocare la carta scelta dal pozzo."
    );
  }

  const meld = createMeld(selectedCards, type, player);

  const remainingHand = hand.filter(
    card => !cardIds.includes(card.id)
  );

  return {
    ...game,

    hands: {
      ...game.hands,
      [player]: remainingHand
    },

    melds: {
      ...game.melds,
      [player]: [
        ...game.melds[player],
        meld
      ]
    },

    hasPlayedPinnacola: {
      ...game.hasPlayedPinnacola,
      [player]:
        game.hasPlayedPinnacola[player] ||
        meld.isPinnacola
    },

    pendingMandatoryCardId:
      game.pendingMandatoryCardId &&
      cardIds.includes(game.pendingMandatoryCardId)
        ? null
        : game.pendingMandatoryCardId
  };
}


  // Se hai raccolto dal pozzo, devi giocare
  // proprio la carta che hai scelto.
  if (
    game.pendingMandatoryCardId &&
    !cardIds.includes(game.pendingMandatoryCardId)
  ) {
    throw new Error(
      "Devi includere nella combinazione la carta scelta dal pozzo."
    );
  }

  // Verifica la validità della combinazione.
  const meld = createMeld(selectedCards, type, player);

  // Rimuove dalla mano tutte le carte calate.
  const remainingHand = hand.filter(
    card => !cardIds.includes(card.id)
  );

  return {
    ...game,

    hands: {
      ...game.hands,
      [player]: remainingHand
    },

    melds: {
      ...game.melds,
      [player]: [
        ...game.melds[player],
        meld
      ]
    },

    hasPlayedPinnacola: {
      ...game.hasPlayedPinnacola,
      [player]:
        game.hasPlayedPinnacola[player] ||
        meld.isPinnacola
    },

    pendingMandatoryCardId:
      game.pendingMandatoryCardId &&
      cardIds.includes(game.pendingMandatoryCardId)
        ? null
        : game.pendingMandatoryCardId
  };
}

 
