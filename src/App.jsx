
import React from "react";
import { supabase } from "./supabase.js";

export default function App() {
  const connected = Boolean(supabase);

  return (
    <main className="app">
      <div className="top-label">IL TUO TAVOLO ONLINE</div>

      <section className="welcome">
        <div className="logo">M&M</div>
        <h1>Pinnacola</h1>
        <p className="subtitle">La vostra partita, ovunque voi siate.</p>

        <div className="status">
          <span className={connected ? "dot online" : "dot"} />
          {connected
            ? "Configurazione Supabase presente"
            : "Connessione da configurare"}
        </div>
      </section>

      <section className="game-card">
        <div className="card-icon">♠</div>
        <h2>Pronti a giocare?</h2>
        <p>
          Crea una stanza privata e invita l'altra persona
          per iniziare una partita di Pinnacola.
        </p>
        <button disabled>Nuova partita</button>
        <button className="secondary" disabled>
          Entra in una partita
        </button>
        <small>Le partite online saranno disponibili dopo la configurazione.</small>
      </section>

      <footer>
        PINNACOLA M&M · 2 GIOCATORI
      </footer>
    </main>
  );
}
