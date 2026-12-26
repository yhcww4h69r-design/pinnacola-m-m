
import test from "node:test";
import assert from "node:assert/strict";

import {
  createDeck,
  createInitialGame,
  drawFromStock,
  drawFromDiscard,
  discardCard,
  validateScale,
  validateSet,
  addCardsToMeld,
  replaceMeldJoker,
  calculateHandPoints,
  calculateMeldPoints,
  calculateRoundScores,
  finishHand
} from "./game.js";

// ==========================================
// FUNZIONI DI SUPPORTO PER I TEST
// ==========================================

function card(rank, suit = "cuori", id = null) {
  return {
    id: id || `${rank}-${suit}`,
    rank,
    suit,
    joker: false
  };
}

function joker(id, rank, suit = "cuori") {
  return {
    id,
    rank: "JOKER",
    suit: null,
    joker: true,
    represents: { rank, suit }
  };
}

function scaleMeld(cards, owner = "player1") {
  return {
    id: "meld-scale",
    owner,
    type: "scale",
    cards,
    hasJoker: cards.some(c => c.joker),
    isPinnacola: false,
    isPinnacolone: false,
    doublesScore: false
  };
}

// Il giocatore attivo nei test è sempre player1.
// La combinazione può appartenere a player1 oppure player2.
function meldGame(meld, hand, owner = "player1") {
  return {
    ...createInitialGame(),
    currentPlayer: "player1",
    phase: "play",
    hands: {
      player1: hand,
      player2: []
    },
    melds: {
      player1: owner === "player1" ? [meld] : [],
      player2: owner === "player2" ? [meld] : []
    }
  };
}

// ==========================================
// TEST GENERALI
// ==========================================

test("Il mazzo contiene 108 carte e 4 jolly", () => {
  const deck = createDeck();

  assert.equal(deck.length, 108);
  assert.equal(deck.filter(c => c.joker).length, 4);
  assert.equal(new Set(deck.map(c => c.id)).size, 108);
});

test("La distribuzione iniziale assegna 13 carte a ciascuno", () => {
  const game = createInitialGame();

  assert.equal(game.hands.player1.length, 13);
  assert.equal(game.hands.player2.length, 13);
  assert.equal(game.stock.length, 81);
  assert.equal(game.discardPile.length, 1);
});

test("Sono valide le scale A-2-3, Q-K-A e K-A-2", () => {
  assert.equal(
    validateScale([card("A"), card("2"), card("3")]).valid,
    true
  );

  assert.equal(
    validateScale([card("Q"), card("K"), card("A")]).valid,
    true
  );

  assert.equal(
    validateScale([card("K"), card("A"), card("2")]).valid,
    true
  );
});

test("Una scala con carte non consecutive non è valida", () => {
  const result = validateScale([
    card("A"),
    card("3"),
    card("4")
  ]);

  assert.equal(result.valid, false);
});

test("Una scala naturale di 7 carte è una pinnacola", () => {
  const result = validateScale([
    card("A"),
    card("2"),
    card("3"),
    card("4"),
    card("5"),
    card("6"),
    card("7")
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.isPinnacola, true);
  assert.equal(result.doublesScore, true);
});

test("Una scala di 7 carte con jolly non raddoppia", () => {
  const result = validateScale([
    card("A"),
    card("2"),
    card("3"),
    card("4"),
    card("5"),
    card("6"),
    joker("j1", "7")
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.hasJoker, true);
  assert.equal(result.isPinnacola, false);
  assert.equal(result.doublesScore, false);
});

test("Una pinnacolone naturale è valida", () => {
  const ranks = [
    "A", "2", "3", "4", "5", "6", "7",
    "8", "9", "10", "J", "Q", "K", "A"
  ];

  const cards = ranks.map((rank, index) =>
    card(rank, "cuori", `p-${index}`)
  );

  const result = validateScale(cards);

  assert.equal(result.valid, true);
  assert.equal(result.isPinnacolone, true);
  assert.equal(result.doublesScore, true);
});

test("Un tris naturale è valido", () => {
  const result = validateSet([
    card("A", "cuori"),
    card("A", "quadri"),
    card("A", "fiori")
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.type, "tris");
});

test("Un poker naturale raddoppia", () => {
  const result = validateSet([
    card("K", "cuori"),
    card("K", "quadri"),
    card("K", "fiori"),
    card("K", "picche")
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.type, "poker");
  assert.equal(result.doublesScore, true);
});

test("Un poker con jolly è valido ma non raddoppia", () => {
  const result = validateSet([
    card("K", "cuori"),
    card("K", "quadri"),
    card("K", "fiori"),
    joker("j2", "K", "picche")
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.hasJoker, true);
  assert.equal(result.doublesScore, false);
});

test("Non sono validi due semi uguali in un tris", () => {
  const result = validateSet([
    card("A", "cuori"),
    card("A", "cuori", "a2"),
    card("A", "fiori")
  ]);

  assert.equal(result.valid, false);
});

// ==========================================
// TEST PESCA E SCARTO
// ==========================================

test("La carta iniziale del pozzo può essere presa liberamente", () => {
  const initial = card("A");
  const extra = card("2", "quadri");

  const game = {
    ...createInitialGame(),
    currentPlayer: "player1",
    phase: "draw",
    discardPile: [initial, extra],
    initialDiscardCardId: initial.id
  };

  const next = drawFromDiscard(game, "player1", 0);

  assert.equal(next.pendingMandatoryCardId, null);
  assert.equal(next.hands.player1.length, 15);
});

test("Una successiva carta del pozzo deve essere calata", () => {
  const initial = card("A");
  const later = card("2", "quadri");

  const game = {
    ...createInitialGame(),
    currentPlayer: "player1",
    phase: "draw",
    discardPile: [initial, later],
    initialDiscardCardId: initial.id
  };

  const next = drawFromDiscard(game, "player1", 1);

  assert.equal(next.pendingMandatoryCardId, later.id);
});

test("La pesca dal mazzo coperto aggiunge una carta", () => {
  const game = createInitialGame();
  const next = drawFromStock(game, "player1");

  assert.equal(next.hands.player1.length, 14);
  assert.equal(next.phase, "play");
  assert.equal(next.stock.length, 80);
});

test("Lo scarto passa il turno all'altro giocatore", () => {
  const game = drawFromStock(
    createInitialGame(),
    "player1"
  );

  const cardId = game.hands.player1[0].id;
  const next = discardCard(game, "player1", cardId);

  assert.equal(next.currentPlayer, "player2");
  assert.equal(next.phase, "draw");
  assert.equal(next.hands.player1.length, 13);
});

// ==========================================
// TEST ATTACCHI ALLE PROPRIE COMBINAZIONI
// ==========================================

test("Si può aggiungere una carta alla propria scala", () => {
  const meld = scaleMeld([
    card("4"),
    card("5"),
    card("6")
  ]);

  const game = meldGame(meld, [
    card("7"),
    card("9", "quadri")
  ]);

  const next = addCardsToMeld(
    game,
    "player1",
    meld.id,
    ["7-cuori"]
  );

  assert.equal(next.hands.player1.length, 1);
  assert.equal(next.melds.player1[0].cards.length, 4);
  assert.equal(
    next.melds.player1[0].cards.some(c => c.rank === "7"),
    true
  );
});

test("Non si possono aggiungere carte alle combinazioni avversarie", () => {
  const meld = scaleMeld([
    card("4"),
    card("5"),
    card("6")
  ], "player2");

  const game = meldGame(
    meld,
    [card("7"), card("9", "quadri")],
    "player2"
  );

  assert.throws(
    () => addCardsToMeld(
      game,
      "player1",
      meld.id,
      ["7-cuori"]
    ),
    /combinazioni avversarie/
  );
});

test("Non si può aggiungere una carta che rende invalida la propria scala", () => {
  const meld = scaleMeld([
    card("4"),
    card("5"),
    card("6")
  ]);

  const game = meldGame(meld, [
    card("8"),
    card("9", "quadri")
  ]);

  assert.throws(
    () => addCardsToMeld(
      game,
      "player1",
      meld.id,
      ["8-cuori"]
    ),
    /consecutiva/
  );

  assert.equal(game.hands.player1.length, 2);
  assert.equal(game.melds.player1[0].cards.length, 3);
});

test("Si può aggiungere un jolly dichiarato alla propria scala", () => {
  const meld = scaleMeld([
    card("4"),
    card("5"),
    card("6")
  ]);

  const game = meldGame(meld, [
    {
      id: "joker-hand",
      rank: "JOKER",
      suit: null,
      joker: true
    },
    card("9", "quadri")
  ]);

  const next = addCardsToMeld(
    game,
    "player1",
    meld.id,
    ["joker-hand"],
    {
      "joker-hand": {
        rank: "7",
        suit: "cuori"
      }
    }
  );

  assert.equal(next.hands.player1.length, 1);
  assert.equal(next.melds.player1[0].hasJoker, true);
  assert.equal(next.melds.player1[0].cards.length, 4);
});

test("L'attacco deve includere la carta obbligatoria del pozzo", () => {
  const meld = scaleMeld([
    card("4"),
    card("5"),
    card("6")
  ]);

  const mandatory = card("7");

  const game = {
    ...meldGame(meld, [
      mandatory,
      card("9", "quadri"),
      card("10", "quadri")
    ]),
    pendingMandatoryCardId: mandatory.id
  };

  assert.throws(
    () => addCardsToMeld(
      game,
      "player1",
      meld.id,
      ["9-quadri"]
    ),
    /carta scelta dal pozzo/
  );
});

test("Il credito della pinnacola va al proprietario che la completa", () => {
  const meld = scaleMeld([
    card("4"),
    card("5"),
    card("6")
  ]);

  const game = meldGame(meld, [
    card("7"),
    card("8"),
    card("9"),
    card("10"),
    card("J", "quadri")
  ]);

  const next = addCardsToMeld(
    game,
    "player1",
    meld.id,
    [
      "7-cuori",
      "8-cuori",
      "9-cuori",
      "10-cuori"
    ]
  );

  assert.equal(next.melds.player1[0].isPinnacola, true);
  assert.equal(next.hasPlayedPinnacola.player1, true);
  assert.equal(next.hasPlayedPinnacola.player2, false);
});

// ==========================================
// TEST SOSTITUZIONE JOLLY
// ==========================================

test("Si può sostituire un jolly con la carta esatta", () => {
  const jokerCard = joker("joker-table", "6");

  const meld = scaleMeld([
    card("4"),
    card("5"),
    jokerCard,
    card("7")
  ], "player2");

  const game = meldGame(
    meld,
    [card("6")],
    "player2"
  );

  const next = replaceMeldJoker(
    game,
    "player1",
    meld.id,
    "joker-table",
    "6-cuori"
  );

  // La carta naturale viene calata e il jolly torna in mano:
  // il numero di carte in mano resta uno.
  assert.equal(next.hands.player1.length, 1);

  assert.equal(
    next.hands.player1.some(
      c => c.id === "joker-table" && c.joker
    ),
    true
  );

  assert.equal(
    next.melds.player2[0].cards.some(
      c => c.id === "6-cuori" && !c.joker
    ),
    true
  );

  assert.equal(next.melds.player2[0].hasJoker, false);
  assert.equal(next.melds.player2[0].owner, "player2");
});

test("Non si può sostituire un jolly con una carta di seme diverso", () => {
  const jokerCard = joker("joker-table", "6", "cuori");

  const meld = scaleMeld([
    card("4"),
    card("5"),
    jokerCard,
    card("7")
  ], "player2");

  const game = meldGame(
    meld,
    [card("6", "quadri")],
    "player2"
  );

  assert.throws(
    () => replaceMeldJoker(
      game,
      "player1",
      meld.id,
      "joker-table",
      "6-quadri"
    ),
    /carta naturale esatta/
  );

  assert.equal(game.hands.player1.length, 1);
  assert.equal(game.melds.player2[0].cards[2].joker, true);
});

test("La sostituzione del jolly non cambia il proprietario della combinazione", () => {
  const meld = scaleMeld([
    card("4"),
    card("5"),
    joker("joker-table", "6"),
    card("7")
  ], "player2");

  const game = meldGame(
    meld,
    [card("6")],
    "player2"
  );

  const next = replaceMeldJoker(
    game,
    "player1",
    meld.id,
    "joker-table",
    "6-cuori"
  );

  assert.equal(next.melds.player2[0].owner, "player2");
  assert.equal(next.melds.player1.length, 0);
  assert.equal(next.melds.player2.length, 1);
});

// ==========================================
// TEST PUNTEGGI
// ==========================================

test("I valori delle carte sono corretti", () => {
  assert.equal(calculateHandPoints([
    card("2"),
    card("5", "quadri"),
    card("6", "fiori"),
    card("10", "picche"),
    card("J", "cuori"),
    card("Q", "quadri"),
    card("K", "fiori"),
    card("A", "picche"),
    joker("score-joker", "3")
  ]), 100);
});

test("Una combinazione doppia raddoppia il proprio punteggio", () => {
  const meld = {
    ...scaleMeld([
      card("A"),
      card("2"),
      card("3"),
      card("4"),
      card("5"),
      card("6"),
      card("7")
    ]),
    doublesScore: true
  };

  assert.equal(calculateMeldPoints(meld), 110);
});

test("Il punteggio di fine mano assegna il bonus di 100 a chi chiude", () => {
  const meld1 = {
    ...scaleMeld([
      card("A"),
      card("2"),
      card("3")
    ], "player1"),
    doublesScore: false
  };

  const meld2 = {
    ...scaleMeld([
      card("4"),
      card("5"),
      card("6")
    ], "player2"),
    doublesScore: false
  };

  const game = {
    ...createInitialGame(),
    melds: {
      player1: [meld1],
      player2: [meld2]
    },
    hands: {
      player1: [],
      player2: [
        card("2"),
        card("3", "quadri")
      ]
    }
  };

  const scores = calculateRoundScores(game, "player1");

  // Player1: 15 + 5 + 5 + 100 bonus = 125.
  // Player2: 5 + 5 + 10 punti calati - 10 in mano = 10.
  assert.equal(scores.player1, 125);
  assert.equal(scores.player2, 10);
});

test("Non si può chiudere senza aver calato una pinnacola", () => {
  const game = {
    ...createInitialGame(),
    hands: {
      player1: [],
      player2: []
    },
    hasPlayedPinnacola: {
      player1: false,
      player2: false
    }
  };

  assert.throws(
    () => finishHand(game, "player1"),
    /pinnacola/
  );
});

test("La chiusura assegna il bonus e aggiorna il punteggio", () => {
  const meld = {
    ...scaleMeld([
      card("A"),
      card("2"),
      card("3"),
      card("4"),
      card("5"),
      card("6"),
      card("7")
    ]),
    isPinnacola: true,
    doublesScore: true
  };

  const game = {
    ...createInitialGame(),
    hands: {
      player1: [],
      player2: [
        card("2"),
        card("3", "quadri")
      ]
    },
    melds: {
      player1: [meld],
      player2: []
    },
    hasPlayedPinnacola: {
      player1: true,
      player2: false
    }
  };

  const next = finishHand(game, "player1");

  assert.equal(next.scores.player1, 210);
  assert.equal(next.scores.player2, -10);
  assert.equal(next.status, "hand_finished");
  assert.equal(next.lastHandResult.closer, "player1");
});

