
const SUITS = ["cuori", "quadri", "fiori", "picche"];

const RANKS = [
  "A", "2", "3", "4", "5", "6",
  "7", "8", "9", "10", "J", "Q", "K"
];

const OTHER_PLAYER = {
  player1: "player2",
  player2: "player1"
};

const RANK_INDEX = Object.fromEntries(
  RANKS.map((rank, index) => [rank, index])
);

// ==========================================
// CREAZIONE E MESCOLAMENTO DEL MAZZO
// ==========================================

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

// ==========================================
// INIZIO DELLA PARTITA
// ==========================================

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

    initialDiscardCardId: firstDiscard.id,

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

// ==========================================
// CONTROLLO DEL TURNO
// ==========================================

function checkTurn(game, player) {
  if (!game || game.status !== "playing") {
    throw new Error("La partita non è in corso.");
  }

  if (!OTHER_PLAYER[player]) {
    throw new Error("Giocatore non valido.");
  }

  if (player !== game.currentPlayer) {
    throw new Error("Non è il tuo turno.");
  }
}

// ==========================================
// PESCA DAL MAZZO COPERTO
// ==========================================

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

// ==========================================
// PESCA DAL POZZO DEGLI SCARTI
// ==========================================

export function drawFromDiscard(
  game,
  player,
  cardIndex = null
) {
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

  const takenCards = pile.slice(index);
  const selectedCard = pile[index];

  const isInitialCard =
    selectedCard.id === game.initialDiscardCardId;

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

// ==========================================
// SCARTO E PASSAGGIO DEL TURNO
// ==========================================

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
    throw new Error(
      "La carta selezionata non è nella tua mano."
    );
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

// ==========================================
// VALORE DELLE CARTE
// ==========================================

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

export function calculateHandPoints(hand) {
  return hand.reduce(
    (total, card) => total + cardPoints(card),
    0
  );
}

// ==========================================
// DESCRIZIONE DELLE CARTE
// ==========================================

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
// IDENTIFICAZIONE DELLA CARTA RAPPRESENTATA
// ==========================================

function getEffectiveCard(card) {
  if (!card || typeof card !== "object") {
    throw new Error("Carta non valida.");
  }

  if (card.joker) {
    const represented = card.represents;

    if (
      !represented ||
      !Object.prototype.hasOwnProperty.call(
        RANK_INDEX,
        represented.rank
      ) ||
      !SUITS.includes(represented.suit)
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
    !Object.prototype.hasOwnProperty.call(
      RANK_INDEX,
      card.rank
    ) ||
    !SUITS.includes(card.suit)
  ) {
    throw new Error("Carta naturale non valida.");
  }

  return {
    rank: card.rank,
    suit: card.suit
  };
}

// ==========================================
// VALIDAZIONE DELLE SCALE
// ==========================================

export function validateScale(cards) {
  if (!Array.isArray(cards) || cards.length < 3) {
    return {
      valid: false,
      reason: "Una scala deve contenere almeno 3 carte."
    };
  }

  if (cards.length > 14) {
    return {
      valid: false,
      reason: "La scala contiene troppe carte."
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

    const hasJoker = cards.some(card => card.joker);

    const positions = effectiveCards.map(
      card => RANK_INDEX[card.rank]
    );

    // PINNACOLONE NATURALE:
    // A-2-3-4-5-6-7-8-9-10-J-Q-K-A

    if (cards.length === 14) {
      if (hasJoker) {
        return {
          valid: false,
          reason: "La pinnacolone non può contenere jolly."
        };
      }

      const counts = {};

      for (const position of positions) {
        counts[position] = (counts[position] || 0) + 1;
      }

      const correctPinnacolone =
        counts[0] === 2 &&
        RANKS.slice(1).every(
          (_, index) => counts[index + 1] === 1
        );

      if (!correctPinnacolone) {
        return {
          valid: false,
          reason: "Le carte non formano una pinnacolone."
        };
      }

      return {
        valid: true,
        type: "scale",
        hasJoker: false,
        isPinnacola: true,
        isPinnacolone: true,
        doublesScore: true
      };
    }

    if (new Set(positions).size !== positions.length) {
      return {
        valid: false,
        reason: "La scala contiene valori ripetuti."
      };
    }

    // Verifica la sequenza circolare:
    // A-2-3 ... Q-K-A-2-3 ...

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

    return {
      valid: true,
      type: "scale",
      hasJoker,
      isPinnacola: cards.length >= 7 && !hasJoker,
      isPinnacolone: false,
      doublesScore: cards.length >= 7 && !hasJoker
    };
  } catch (error) {
    return {
      valid: false,
      reason: error.message
    };
  }
}

// ==========================================
// VALIDAZIONE DI TRIS E POKER
// ==========================================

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
      isPinnacola: false,
      isPinnacolone: false,
      doublesScore: isPoker && !hasJoker
    };
  } catch (error) {
    return {
      valid: false,
      reason: error.message
    };
  }
}

// ==========================================
// VALIDAZIONE GENERALE DELLE COMBINAZIONI
// ==========================================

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

// ==========================================
// CREAZIONE DI UNA COMBINAZIONE
// ==========================================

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
    isPinnacolone: result.isPinnacolone || false,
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

// ==========================================
// AGGIUNGERE CARTE A UNA COMBINAZIONE ESISTENTE
// ==========================================

export function addCardsToMeld(
  game,
  player,
  meldId,
  cardIds,
  jokerRepresentations = {}
) {
  checkTurn(game, player);

  if (game.phase !== "play") {
    throw new Error("Devi prima pescare una carta.");
  }

  if (!Array.isArray(cardIds) || cardIds.length === 0) {
    throw new Error("Seleziona almeno una carta da aggiungere.");
  }

  if (new Set(cardIds).size !== cardIds.length) {
    throw new Error("Hai selezionato una carta più di una volta.");
  }

  const ownerKey = Object.keys(game.melds).find(key =>
    game.melds[key].some(meld => meld.id === meldId)
  );

  if (!ownerKey) {
    throw new Error("La combinazione selezionata non esiste.");
  }

  const existingMeld = game.melds[ownerKey].find(
    meld => meld.id === meldId
  );

  const hand = [...game.hands[player]];

  const addedCards = cardIds.map(id => {
    const card = hand.find(item => item.id === id);

    if (!card) {
      throw new Error(
        "Una delle carte selezionate non è nella tua mano."
      );
    }

    if (!card.joker) {
      return { ...card };
    }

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
  });

  if (
    game.pendingMandatoryCardId &&
    !cardIds.includes(game.pendingMandatoryCardId)
  ) {
    throw new Error(
      "Devi giocare la carta scelta dal pozzo."
    );
  }

  const combinedCards = [
    ...existingMeld.cards,
    ...addedCards
  ];

  const validation = validateMeld(
    combinedCards,
    existingMeld.type
  );

  if (!validation.valid) {
    throw new Error(validation.reason);
  }

  const updatedMeld = {
    ...existingMeld,
    cards: combinedCards,
    hasJoker: validation.hasJoker,
    isPinnacola: validation.isPinnacola || false,
    isPinnacolone: validation.isPinnacolone || false,
    doublesScore: validation.doublesScore
  };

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
      [ownerKey]: game.melds[ownerKey].map(meld =>
        meld.id === meldId ? updatedMeld : meld
      )
    },

    // Il credito della pinnacola va al giocatore
    // che completa la combinazione, non al proprietario.
    // Inoltre deve trattarsi di una pinnacola appena completata.
    hasPlayedPinnacola: {
      ...game.hasPlayedPinnacola,
      [player]:
        game.hasPlayedPinnacola[player] ||
        (!existingMeld.isPinnacola && updatedMeld.isPinnacola)
    },

    pendingMandatoryCardId:
      game.pendingMandatoryCardId &&
      cardIds.includes(game.pendingMandatoryCardId)
        ? null
        : game.pendingMandatoryCardId
  };
}

// ==========================================
// SOSTITUZIONE DI UN JOLLY GIA' CALATO
// ==========================================

export function replaceMeldJoker(
  game,
  player,
  meldId,
  jokerId,
  naturalCardId
) {
  checkTurn(game, player);

  if (game.phase !== "play") {
    throw new Error("Devi prima pescare una carta.");
  }

  const ownerKey = Object.keys(game.melds).find(key =>
    game.melds[key].some(meld => meld.id === meldId)
  );

  if (!ownerKey) {
    throw new Error("La combinazione selezionata non esiste.");
  }

  const meld = game.melds[ownerKey].find(
    item => item.id === meldId
  );

  const jokerIndex = meld.cards.findIndex(
    card => card.id === jokerId && card.joker
  );

  if (jokerIndex === -1) {
    throw new Error(
      "Il jolly indicato non è presente nella combinazione."
    );
  }

  const jokerCard = meld.cards[jokerIndex];
  const represented = jokerCard.represents;

  if (!represented) {
    throw new Error(
      "Il jolly calato non ha una carta dichiarata."
    );
  }

  const hand = [...game.hands[player]];

  const naturalIndex = hand.findIndex(
    card => card.id === naturalCardId
  );

  if (naturalIndex === -1) {
    throw new Error(
      "La carta naturale non è nella tua mano."
    );
  }

  const naturalCard = hand[naturalIndex];

  if (
    naturalCard.joker ||
    naturalCard.rank !== represented.rank ||
    naturalCard.suit !== represented.suit
  ) {
    throw new Error(
      "Puoi sostituire il jolly solo con la carta naturale esatta che rappresenta."
    );
  }

  const updatedCards = [...meld.cards];

  updatedCards[jokerIndex] = { ...naturalCard };

  const validation = validateMeld(
    updatedCards,
    meld.type
  );

  if (!validation.valid) {
    throw new Error(validation.reason);
  }

  const updatedMeld = {
    ...meld,
    cards: updatedCards,
    hasJoker: validation.hasJoker,
    isPinnacola: validation.isPinnacola || false,
    isPinnacolone: validation.isPinnacolone || false,
    doublesScore: validation.doublesScore
  };

  const remainingHand = hand.filter(
    card => card.id !== naturalCardId
  );

  // Il jolly recuperato torna in mano senza la vecchia dichiarazione.
  // Potrà essere riutilizzato immediatamente o in seguito.

  remainingHand.push({
    id: jokerCard.id,
    rank: "JOKER",
    suit: null,
    joker: true
  });

  return {
    ...game,

    hands: {
      ...game.hands,
      [player]: remainingHand
    },

    melds: {
      ...game.melds,
      [ownerKey]: game.melds[ownerKey].map(item =>
        item.id === meldId ? updatedMeld : item
      )
    },

    hasPlayedPinnacola: {
      ...game.hasPlayedPinnacola,
      [ownerKey]:
        game.hasPlayedPinnacola[ownerKey] ||
        updatedMeld.isPinnacola
    },

    pendingMandatoryCardId:
      game.pendingMandatoryCardId === naturalCardId
        ? null
        : game.pendingMandatoryCardId
  };
}
