
import React, { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase.js";

const SESSION_KEY = "pinnacola-mm-session";

const RANKS = [
  "A", "2", "3", "4", "5", "6", "7",
  "8", "9", "10", "J", "Q", "K"
];

const SUITS = ["cuori", "quadri", "fiori", "picche"];

const SUIT_SYMBOLS = {
  cuori: "♥",
  quadri: "♦",
  fiori: "♣",
  picche: "♠"
};

function makeToken() {
  return `${crypto.randomUUID()}-${crypto.randomUUID()}`;
}

function cardLabel(card) {
  if (card.joker) return "JOLLY";
  return `${card.rank}${SUIT_SYMBOLS[card.suit] || ""}`;
}

function cardColor(card) {
  return card.joker || ["cuori", "quadri"].includes(card.suit)
    ? "#bd3d45"
    : "#202820";
}

function sortHandBySuit(cards) {
  const rankOrder = Object.fromEntries(
    RANKS.map((rank, index) => [rank, index])
  );

  const suitOrder = Object.fromEntries(
    SUITS.map((suit, index) => [suit, index])
  );

  return [...cards].sort((a, b) => {
    if (a.joker && b.joker) return 0;
    if (a.joker) return 1;
    if (b.joker) return -1;

    const suitDifference =
      (suitOrder[a.suit] ?? 99) - (suitOrder[b.suit] ?? 99);

    if (suitDifference !== 0) return suitDifference;

    return (rankOrder[a.rank] ?? 99) - (rankOrder[b.rank] ?? 99);
  });
}

function sortHandByNumber(cards) {
  const rankOrder = Object.fromEntries(
    RANKS.map((rank, index) => [rank, index])
  );

  const suitOrder = Object.fromEntries(
    SUITS.map((suit, index) => [suit, index])
  );

  return [...cards].sort((a, b) => {
    if (a.joker && b.joker) return 0;
    if (a.joker) return 1;
    if (b.joker) return -1;

    const rankDifference =
      (rankOrder[a.rank] ?? 99) - (rankOrder[b.rank] ?? 99);

    if (rankDifference !== 0) return rankDifference;

    return (suitOrder[a.suit] ?? 99) - (suitOrder[b.suit] ?? 99);
  });
}

function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

function jokerRepresentations(cards) {
  const result = {};

  for (const card of cards.filter(item => item.joker)) {
    const rank = window.prompt(
      "Quale valore rappresenta questo jolly? (A, 2–10, J, Q, K)"
    );

    if (!rank) throw new Error("Operazione annullata.");

    const normalizedRank = rank.trim().toUpperCase();

    if (!RANKS.includes(normalizedRank)) {
      throw new Error("Valore del jolly non valido.");
    }

    const suit = window.prompt(
      "Quale seme rappresenta? Scrivi: cuori, quadri, fiori o picche."
    );

    if (!suit) throw new Error("Operazione annullata.");

    const normalizedSuit = suit.trim().toLowerCase();

    if (!SUITS.includes(normalizedSuit)) {
      throw new Error("Seme del jolly non valido.");
    }

    result[card.id] = {
      rank: normalizedRank,
      suit: normalizedSuit
    };
  }

  return result;
}

export default function App() {
  const connected = Boolean(supabase);

  const [mode, setMode] = useState("home");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [room, setRoom] = useState(null);

  const [game, setGame] = useState(null);
  const [revision, setRevision] = useState(null);

  const [selectedCards, setSelectedCards] = useState([]);
  const [meldType, setMeldType] = useState("scale");
  const [discardIndex, setDiscardIndex] = useState(null);

  const [handSortMode, setHandSortMode] = useState("original");

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  const pollingRef = useRef(false);
  const busyRef = useRef(false);

  async function loadRoom(roomCode, token) {
    const { data, error } = await supabase.rpc("get_pin_room", {
      p_code: roomCode,
      p_token: token
    });

    if (error) throw error;

    setRoom(data);
    setCode(data.code);
    setMode("room");
    setRevision(Number(data.revision));

    return data;
  }

  async function refreshGame(roomCode, token) {
    const { data, error } = await supabase.functions.invoke(
      "pinnacola-game",
      {
        body: {
          action: "get",
          code: roomCode,
          token
        }
      }
    );

    if (error) throw error;
    if (data?.error) throw new Error(data.error);

    setGame(data.game);
    setRevision(data.revision);

    return data;
  }

  async function performAction(action, extra = {}) {
    const session = getSession();

    if (!session) {
      throw new Error("Sessione non trovata. Rientra nella stanza.");
    }

    if (revision === null) {
      throw new Error("Stato della partita non ancora caricato.");
    }

    busyRef.current = true;
    setBusy(true);
    setMessage("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "pinnacola-game",
        {
          body: {
            action,
            code: session.code,
            token: session.token,
            expectedRevision: revision,
            ...extra
          }
        }
      );

      if (error) {
        let detail = error.message;

        try {
          const body = await error.context?.json();
          if (body?.error) detail = body.error;
        } catch {
          // Mantiene il messaggio originale.
        }

        throw new Error(detail);
      }

      if (data?.error) throw new Error(data.error);

      setGame(data.game);
      setRevision(data.revision);
      setSelectedCards([]);
      setDiscardIndex(null);

      return data;
    } catch (error) {
      if (error?.status === 409 || error?.context?.status === 409) {
        await refreshGame(session.code, session.token);
      }

      throw error;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!supabase) return;

    const session = getSession();

    if (!session?.code || !session?.token) return;

    loadRoom(session.code, session.token)
      .then(() => refreshGame(session.code, session.token))
      .catch(() => {
        setMessage("Non riesco a recuperare la sessione salvata.");
      });
  }, []);

  // SINCRONIZZAZIONE REALTIME
  useEffect(() => {
    if (!supabase || !room?.code) return undefined;

    const channel = supabase
      .channel(`room-${room.code}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pin_room_signals",
          filter: `code=eq.${room.code}`
        },
        async () => {
          const session = getSession();

          if (!session?.token || busyRef.current || pollingRef.current) {
            return;
          }

          pollingRef.current = true;

          try {
            await loadRoom(room.code, session.token);
            await refreshGame(room.code, session.token);
          } catch (error) {
            console.error("Errore aggiornamento Realtime:", error);
          } finally {
            pollingRef.current = false;
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [room?.code]);

  // SINCRONIZZAZIONE AUTOMATICA OGNI 2 SECONDI
  useEffect(() => {
    if (!supabase || !room?.code) return undefined;

    const roomCode = room.code;

    const interval = window.setInterval(async () => {
      const session = getSession();

      if (
        !session?.token ||
        session.code !== roomCode ||
        busyRef.current ||
        pollingRef.current
      ) {
        return;
      }

      pollingRef.current = true;

      try {
        await loadRoom(roomCode, session.token);
        await refreshGame(roomCode, session.token);
      } catch (error) {
        console.error("Controllo automatico:", error);
      } finally {
        pollingRef.current = false;
      }
    }, 2000);

    return () => {
      window.clearInterval(interval);
    };
  }, [room?.code]);

  async function createRoom(event) {
    event.preventDefault();
    if (!supabase) return;

    busyRef.current = true;
    setBusy(true);
    setMessage("");

    try {
      const token = makeToken();

      const { data, error } = await supabase.rpc("create_pin_room", {
        p_host_name: name.trim(),
        p_host_token: token
      });

      if (error) throw error;

      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          code: data.code,
          token,
          role: "host"
        })
      );

      await loadRoom(data.code, token);
    } catch (error) {
      setMessage(error.message || "Impossibile creare la stanza.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function joinRoom(event) {
    event.preventDefault();
    if (!supabase) return;

    busyRef.current = true;
    setBusy(true);
    setMessage("");

    try {
      const token = makeToken();

      const { data, error } = await supabase.rpc("join_pin_room", {
        p_code: code.trim().toUpperCase(),
        p_guest_name: name.trim(),
        p_guest_token: token
      });

      if (error) throw error;

      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          code: data.code,
          token,
          role: "guest"
        })
      );

      await loadRoom(data.code, token);
    } catch (error) {
      setMessage(error.message || "Impossibile entrare nella stanza.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function startGame() {
    try {
      await performAction("start");
      setMessage("La partita è iniziata!");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function startNextHand() {
    try {
      await performAction("next_hand");
      setMessage("La mano successiva è iniziata!");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function drawStock() {
    try {
      await performAction("draw_stock");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function drawDiscard(index) {
    try {
      await performAction("draw_discard", {
        cardIndex: index
      });
    } catch (error) {
      setMessage(error.message);
    }
  }

  function toggleCard(cardId) {
    setSelectedCards(previous =>
      previous.includes(cardId)
        ? previous.filter(id => id !== cardId)
        : [...previous, cardId]
    );
  }

  async function laySelectedMeld() {
    if (!game) return;

    try {
      const cards = game.hand.filter(card =>
        selectedCards.includes(card.id)
      );

      const representations = jokerRepresentations(cards);

      await performAction("lay_meld", {
        cardIds: selectedCards,
        type: meldType === "scale" ? "scale" : "set",
        jokerRepresentations: representations
      });
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function addSelectedCards(meldId) {
    if (!game) return;

    try {
      const cards = game.hand.filter(card =>
        selectedCards.includes(card.id)
      );

      const representations = jokerRepresentations(cards);

      await performAction("add_cards", {
        meldId,
        cardIds: selectedCards,
        jokerRepresentations: representations
      });
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function replaceJoker(meldId, jokerId) {
    if (selectedCards.length !== 1) {
      setMessage("Seleziona una sola carta naturale dalla tua mano.");
      return;
    }

    try {
      await performAction("replace_joker", {
        meldId,
        jokerId,
        naturalCardId: selectedCards[0]
      });
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function discardSelected() {
    if (selectedCards.length !== 1) {
      setMessage("Seleziona una sola carta da scartare.");
      return;
    }

    try {
      await performAction("discard", {
        cardId: selectedCards[0]
      });
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function copyInvite() {
    const invite =
      `Unisciti alla mia partita di Pinnacola M&M! Codice stanza: ${room.code}`;

    try {
      await navigator.clipboard.writeText(invite);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setMessage("Comunica all'altro giocatore il codice mostrato.");
    }
  }

  function leaveRoom() {
    localStorage.removeItem(SESSION_KEY);
    setRoom(null);
    setGame(null);
    setRevision(null);
    setName("");
    setCode("");
    setMessage("");
    setMode("home");
  }

  const isMyTurn =
    game && game.currentPlayer === game.player;

  const myName =
    game?.player === "player1"
      ? room?.host_name
      : room?.guest_name;

  const opponentName =
    game?.player === "player1"
      ? room?.guest_name
      : room?.host_name;

  const selectedCount = selectedCards.length;

  const displayedHand =
    game
      ? handSortMode === "suit"
        ? sortHandBySuit(game.hand)
        : handSortMode === "number"
          ? sortHandByNumber(game.hand)
          : game.hand
      : [];

  return (
    <main className="app">
      <div className="top-label">IL TUO TAVOLO ONLINE</div>

      <section className="welcome">
        <div className="logo">M&M</div>
        <h1>Pinnacola</h1>
        <p className="subtitle">
          La vostra partita, ovunque voi siate.
        </p>

        <div className="status">
          <span className={connected ? "dot online" : "dot"} />
          {connected
            ? "Supabase configurato"
            : "Connessione da configurare"}
        </div>
      </section>

      {!room && mode === "home" && (
        <section className="game-card">
          <div className="card-icon">♠</div>
          <h2>Pronti a giocare?</h2>
          <p>
            Crea una stanza privata oppure entra in quella
            aperta dall'altra persona.
          </p>

          <button
            disabled={!connected}
            onClick={() => {
              setMode("create");
              setMessage("");
            }}
          >
            Nuova partita
          </button>

          <button
            className="secondary"
            disabled={!connected}
            onClick={() => {
              setMode("join");
              setMessage("");
            }}
          >
            Entra in una partita
          </button>
        </section>
      )}

      {!room && (mode === "create" || mode === "join") && (
        <section className="game-card">
          <button
            className="back-button"
            onClick={() => {
              setMode("home");
              setMessage("");
            }}
          >
            ← Indietro
          </button>

          <h2>
            {mode === "create"
              ? "Crea una stanza"
              : "Entra in una stanza"}
          </h2>

          <form onSubmit={mode === "create" ? createRoom : joinRoom}>
            <label htmlFor="player-name">Il tuo nome</label>
            <input
              id="player-name"
              value={name}
              onChange={event => setName(event.target.value)}
              placeholder="Come ti chiami?"
              maxLength={24}
              required
            />

            {mode === "join" && (
              <>
                <label htmlFor="room-code">Codice stanza</label>
                <input
                  id="room-code"
                  className="room-code-input"
                  value={code}
                  onChange={event =>
                    setCode(
                      event.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, "")
                        .slice(0, 8)
                    )
                  }
                  placeholder="ES. AB12CD34"
                  minLength={8}
                  maxLength={8}
                  required
                />
              </>
            )}

            <button type="submit" disabled={busy || !connected}>
              {busy
                ? "Attendi..."
                : mode === "create"
                  ? "Crea stanza"
                  : "Entra"}
            </button>
          </form>
        </section>
      )}

      {room && !game && (
        <section className="game-card room-card">
          <div className="card-icon">♠</div>
          <h2>La tua stanza</h2>
          <p>
            Condividi questo codice con l'altra persona
            per farla entrare.
          </p>

          <div className="room-code">{room.code}</div>

          <button onClick={copyInvite}>
            {copied ? "Codice copiato ✓" : "Copia invito"}
          </button>

          <div className="players">
            <div className="player-row">
              <span>{room.host_name}</span>
              <strong>Host</strong>
            </div>

            <div className="player-row">
              <span>
                {room.guest_name ||
                  "In attesa del secondo giocatore..."}
              </span>
              <strong>
                {room.guest_name ? "Connesso" : "In attesa"}
              </strong>
            </div>
          </div>

          <div className="room-status">
            {room.status === "ready"
              ? "Entrambi i giocatori sono presenti."
              : "La stanza è aperta: attendiamo l'altro giocatore."}
          </div>

          {room.status === "ready" && (
            <button
              onClick={startGame}
              disabled={busy || getSession()?.role !== "host"}
            >
              {busy ? "Attendi..." : "Inizia la partita"}
            </button>
          )}

          <button className="secondary" onClick={leaveRoom}>
            Esci dalla stanza
          </button>
        </section>
      )}

      {room && game && (
        <section className="game-card table-card">
          <h2>Tavolo di gioco</h2>
          <p className="hand-number">Mano {game.handNumber || 1}</p>

          <div className="game-score">
            <div>
              <strong>{myName || "Tu"}</strong>
              <span>{game.scores[game.player]} punti</span>
            </div>
            <div>
              <strong>{opponentName || "Avversario"}</strong>
              <span>
                {game.scores[
                  game.player === "player1" ? "player2" : "player1"
                ]} punti
              </span>
            </div>
          </div>

          <div className="turn-indicator">
            {game.status === "finished"
              ? `Partita terminata. Vincitore: ${
                  game.winner === game.player ? "tu" : "avversario"
                }`
              : game.status === "hand_finished"
                ? "Mano terminata."
                : isMyTurn
                  ? "È il tuo turno"
                  : "Turno dell'avversario"}
          </div>

          {(game.status === "hand_finished" || game.status === "finished") &&
            game.lastHandResult && (
              <div className="round-result">
                <h3>
                  {game.status === "finished"
                    ? "Risultato finale"
                    : "Fine mano"}
                </h3>

                <p>
                  {game.lastHandResult.closer === game.player
                    ? "Hai chiuso tu."
                    : `${opponentName || "L'avversario"} ha chiuso.`}
                </p>

                <div className="game-score">
                  <div>
                    <strong>{myName || "Tu"}</strong>
                    <span>
                      {game.lastHandResult.roundScores[game.player] > 0 ? "+" : ""}
                      {game.lastHandResult.roundScores[game.player]} punti questa mano
                    </span>
                    <span>
                      Totale: {game.lastHandResult.finalScores[game.player]}
                    </span>
                  </div>

                  <div>
                    <strong>{opponentName || "Avversario"}</strong>
                    <span>
                      {game.lastHandResult.roundScores[
                        game.player === "player1" ? "player2" : "player1"
                      ] > 0 ? "+" : ""}
                      {game.lastHandResult.roundScores[
                        game.player === "player1" ? "player2" : "player1"
                      ]} punti questa mano
                    </span>
                    <span>
                      Totale: {game.lastHandResult.finalScores[
                        game.player === "player1" ? "player2" : "player1"
                      ]}
                    </span>
                  </div>
                </div>

                {game.status === "finished" ? (
                  <p>
                    {game.winner === game.player
                      ? "Hai vinto la partita!"
                      : "L'avversario ha vinto la partita."}
                  </p>
                ) : game.player === "player1" ? (
                  <button onClick={startNextHand} disabled={busy}>
                    {busy ? "Attendi..." : "Inizia mano successiva"}
                  </button>
                ) : (
                  <p>In attesa che l'host inizi la mano successiva.</p>
                )}
              </div>
            )}

          <div className="pile-area">
            <div className="pile-box">
              <strong>Mazzo coperto</strong>
              <div className="card-back">M&M</div>
              <small>{game.stockCount} carte</small>

              {isMyTurn && game.phase === "draw" && (
                <button onClick={drawStock} disabled={busy}>
                  Pesca
                </button>
              )}
            </div>

            <div className="pile-box">
              <strong>Pozzo degli scarti</strong>

              <div className="discard-stack">
                {game.discardPile.length > 0
                  ? cardLabel(
                      game.discardPile[game.discardPile.length - 1]
                    )
                  : "Vuoto"}
              </div>

              <small>{game.discardPile.length} carte</small>
            </div>
          </div>

          {isMyTurn && game.phase === "draw" && (
            <div className="discard-options">
              <strong>Carte disponibili nel pozzo</strong>
              <p>
                Puoi scegliere una carta: prenderai anche tutte
                quelle che si trovano sopra di essa.
              </p>

              {game.discardPile.map((card, index) => (
                <button
                  className="secondary"
                  key={card.id}
                  onClick={() => drawDiscard(index)}
                  disabled={busy}
                >
                  Prendi da {cardLabel(card)} ({index + 1}ª carta)
                </button>
              ))}
            </div>
          )}

          <div className="opponent-info">
            {opponentName || "Avversario"}: {game.opponentCardCount} carte in mano
          </div>

          <div className="meld-area">
            <h3>Le tue combinazioni</h3>

            {game.melds[game.player].length === 0 && (
              <p>Non hai ancora calato combinazioni.</p>
            )}

            {game.melds[game.player].map(meld => (
              <div className="meld-box" key={meld.id}>
                <strong>
                  {meld.type === "scale" ? "Scala" : meld.type === "poker" ? "Poker" : "Tris"}
                  {meld.isPinnacola ? " · Pinnacola" : ""}
                </strong>

                <div className="meld-cards">
                  {meld.cards.map(card => (
                    <span key={card.id}>{cardLabel(card)}</span>
                  ))}
                </div>

                {isMyTurn && game.phase === "play" && (
                  <button
                    className="secondary"
                    onClick={() => addSelectedCards(meld.id)}
                    disabled={busy || selectedCount === 0}
                  >
                    Aggiungi carte selezionate
                  </button>
                )}
              </div>
            ))}

            <h3>Combinazioni avversarie</h3>

            {game.melds[
              game.player === "player1" ? "player2" : "player1"
            ].map(meld => (
              <div className="meld-box" key={meld.id}>
                <strong>
                  {meld.type === "scale" ? "Scala" : meld.type === "poker" ? "Poker" : "Tris"}
                </strong>

                <div className="meld-cards">
                  {meld.cards.map(card => (
                    <span key={card.id}>{cardLabel(card)}</span>
                  ))}
                </div>

                {isMyTurn && game.phase === "play" &&
                  meld.cards
                    .filter(card => card.joker)
                    .map(joker => (
                      <button
                        className="secondary"
                        key={joker.id}
                        onClick={() => replaceJoker(meld.id, joker.id)}
                        disabled={busy || selectedCount !== 1}
                      >
                        Sostituisci jolly selezionato
                      </button>
                    ))}
              </div>
            ))}
          </div>

          <div className="hand-area">
            <h3>La tua mano ({game.hand.length} carte)</h3>

            <div className="hand-sort-buttons">
              <button
                className="secondary"
                onClick={() =>
                  setHandSortMode(previous =>
                    previous === "suit" ? "original" : "suit"
                  )
                }
              >
                {handSortMode === "suit"
                  ? "Ripristina ordine"
                  : "Ordina per seme ↑"}
              </button>

              <button
                className="secondary"
                onClick={() =>
                  setHandSortMode(previous =>
                    previous === "number" ? "original" : "number"
                  )
                }
              >
                {handSortMode === "number"
                  ? "Ripristina ordine"
                  : "Ordina per numero ↑"}
              </button>
            </div>

            <div className="hand-cards">
              {displayedHand.map(card => {
                const selected = selectedCards.includes(card.id);
                const mandatory =
                  game.pendingMandatoryCardId === card.id;

                return (
                  <button
                    key={card.id}
                    className={`playing-card ${selected ? "selected" : ""} ${mandatory ? "mandatory" : ""}`}
                    style={{ color: cardColor(card) }}
                    onClick={() => toggleCard(card.id)}
                    disabled={!isMyTurn || game.phase !== "play" || busy}
                  >
                    {cardLabel(card)}
                    {mandatory && <small>OBBLIGATORIA</small>}
                  </button>
                );
              })}
            </div>

            <div className="selection-count">
              {selectedCount} carte selezionate
            </div>

            {isMyTurn && game.phase === "play" && (
              <>
                <label htmlFor="meld-type">Tipo di combinazione</label>
                <select
                  id="meld-type"
                  value={meldType}
                  onChange={event => setMeldType(event.target.value)}
                >
                  <option value="scale">Scala</option>
                  <option value="set">Tris o poker</option>
                </select>

                <button
                  onClick={laySelectedMeld}
                  disabled={busy || selectedCount < 3}
                >
                  Cala combinazione
                </button>

                <button
                  className="secondary"
                  onClick={discardSelected}
                  disabled={busy || selectedCount !== 1}
                >
                  Scarta carta selezionata
                </button>
              </>
            )}
          </div>

          <button
            className="secondary"
            onClick={() => {
              const session = getSession();

              if (!session) return;

              refreshGame(session.code, session.token)
                .catch(error => setMessage(error.message));
            }}
          >
            Aggiorna partita
          </button>

          <button className="secondary" onClick={leaveRoom}>
            Esci dalla stanza
          </button>
        </section>
      )}

      {message && (
        <p className="message" role="alert">
          {message}
        </p>
      )}

      <footer>PINNACOLA M&M · 2 GIOCATORI</footer>
    </main>
  );
}
