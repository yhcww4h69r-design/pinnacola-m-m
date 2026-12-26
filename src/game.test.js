
import test from "node:test";
import assert from "node:assert/strict";

import {
  createDeck,
  createInitialGame,
  drawFromStock,
  drawFromDiscard,
  discardCard,
  validateScale,
  validateSet
} from "./game.js";

function card(rank, suit = "cuori") {
  return {
    id: `${rank}-${suit}`,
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
    validateScale([
      card("A"),
      card("2"),
      card("3")
    ]).valid,
    true
  );

  assert.equal(
    validateScale([
      card("Q"),
      card("K"),
      card("A")
    ]).valid,
    true
  );

  assert.equal(
    validateScale([
      card("K"),
      card("A"),
      card("2")
    ]).valid,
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

  const cards = ranks.map((rank, index) => ({
    ...card(rank),
    id: `p-${index}`
  }));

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
    card("A", "cuori"),
    card("A", "fiori")
  ]);

  assert.equal(result.valid, false);
});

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
    discardPile: [later],
    initialDiscardCardId: initial.id
  };

  const next = drawFromDiscard(game, "player1", 0);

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
