
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase.js";

const SESSION_KEY = "pinnacola-mm-session";

function makeToken() {
  return `${crypto.randomUUID()}-${crypto.randomUUID()}`;
}

export default function App() {
  const connected = Boolean(supabase);
  const [mode, setMode] = useState("home");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [room, setRoom] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  async function loadRoom(roomCode, token) {
    const { data, error } = await supabase.rpc("get_pin_room", {
      p_code: roomCode,
      p_token: token
    });

    if (error) throw error;

    setRoom(data);
    setCode(data.code);
    setMode("room");
    return data;
  }

  useEffect(() => {
    if (!supabase) return;

    try {
      const saved = localStorage.getItem(SESSION_KEY);
      if (!saved) return;

      const session = JSON.parse(saved);

      if (session?.code && session?.token) {
        loadRoom(session.code, session.token).catch(() => {
          localStorage.removeItem(SESSION_KEY);
        });
      }
    } catch {
      localStorage.removeItem(SESSION_KEY);
    }
  }, []);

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
          try {
            const saved = JSON.parse(
              localStorage.getItem(SESSION_KEY) || "null"
            );

            if (saved?.token) {
              await loadRoom(room.code, saved.token);
            }
          } catch (error) {
            setMessage(error.message || "Errore di aggiornamento.");
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [room?.code]);

  async function createRoom(event) {
    event.preventDefault();
    if (!supabase) return;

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
      setBusy(false);
    }
  }

  async function joinRoom(event) {
    event.preventDefault();
    if (!supabase) return;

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
      setBusy(false);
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
      setMessage(
        "Non riesco a copiare automaticamente. Comunica il codice mostrato."
      );
    }
  }

  function leaveRoom() {
    localStorage.removeItem(SESSION_KEY);
    setRoom(null);
    setName("");
    setCode("");
    setMessage("");
    setMode("home");
  }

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
              onChange={(event) => setName(event.target.value)}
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
                  onChange={(event) =>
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
                  autoCapitalize="characters"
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

      {room && (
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

          <small>
            La partita vera e propria sarà il prossimo passaggio di sviluppo.
          </small>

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

