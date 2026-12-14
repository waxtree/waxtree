Checkpoint 9 — 14 dic 2026

Redesign dell'interfaccia (branch redesign/digging-mode)

Come tornare al design precedente
- Il design di prima è salvato nel tag git "design-v1" (lo stato di main
  al commit e1e55b6, prima del redesign). Vive solo in locale, nel repo:
  niente su Supabase, nessuno spazio extra.
- Per guardarlo:      git checkout design-v1
- Per tornare qui:    git checkout redesign/digging-mode
- Per ripartire da lì su un nuovo branch:
                      git switch -c <nome-branch> design-v1

Cosa cambia nel redesign
- Font: via Geist. Schibsted Grotesk per l'interfaccia, Kameron (quello del
  login) per nomi di artisti/label, titoli delle release, wordmark e titoli.
  Entrambi self-hosted in public/fonts e public/auth/fonts (licenza OFL).
- Colori: fondo verde salvia piatto, testo verde foresta, lime solo per gli
  evidenziatori. Header, sidebar e pannello destro un tono più scuro dello
  stesso verde. Tema scuro nuovo in verde notte. Colori dei generi terrosi,
  niente viola e niente fluo.
- Digging mode: release in lista divisa da linee, un solo bottone Explore,
  Bandcamp/Beatport/Discogs come link di testo, azioni delle tracce visibili
  al passaggio del mouse, albero con linee guida, nessuna emoji.
- Header: solo il wordmark "Waxtree" + "beta", logo tolto.
- Dashboard: data del giorno, titoli in Kameron, copertine come copertine di
  dischi, release aperta come scheda sotto la fila.
- Onboarding: fondo piatto con vinile e asterisco del login, titoli in
  Kameron, barra fissa in basso con Back / passo / Continue.
- Walkthrough: card con titolo in Kameron e progresso come linea,
  oscuramento verde scuro e contorno lime sull'area evidenziata.
