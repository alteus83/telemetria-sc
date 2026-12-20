# Telemetria SC — Telemetria di Star Citizen su schermo secondario

🇬🇧 **English guide: [README.md](README.md)**

Un'app per Windows che mostra in tempo reale, su un secondo monitor:

- **Server**: ping con grafico, pacchetti persi, regione, shard, IP, da quanto sei connesso, build del gioco
- **Nave**: modello, modalità SCM/NAV, carrello, luci
- **Volo**: velocità, velocità verticale, G, altitudine, prua
- **Sistemi**: scudi (anche per lato), scafo, idrogeno, quantum, boost
- **Spie**, **IFCS e potenza**, **armi e contromisure**
- **Personaggio**: salute, ossigeno, battito, fame, sete, temperatura esterna, radiazioni, gravità, aUEC
- **Eventi**: ingresso nell'universo, cambio shard, morti, ecc.

L'app resta come **icona vicino all'orologio**: quando avvii Star Citizen apre da sola la
schermata sul monitor scelto, quando chiudi il gioco la chiude.

Non modifica il gioco e non legge la sua memoria: usa solo la telemetria che il gioco
stesso offre e il file `Game.log` che il gioco scrive.

> ⚠️ La telemetria **non è documentata ufficialmente da CIG** e può cambiare o smettere di
> funzionare con una patch. Ping e dati del server (dal `Game.log`) funzionano comunque.

---

## 1. Installare l'app

1. Apri la pagina **Releases** del repository:
   <https://github.com/alteus83/telemetria-sc/releases/latest>
2. Scarica **`TelemetriaSC-Setup-x.y.z.exe`**.
3. Aprilo. Windows mostrerà **"PC protetto da Windows"** perché l'app non è firmata
   digitalmente: clicca **Ulteriori informazioni → Esegui comunque**.
4. Segui l'installazione. Alla fine si apre la **schermata della telemetria**; le
   **Impostazioni** si aprono dall'icona vicino all'orologio (tasto destro → **Impostazioni…**).

Non serve installare nient'altro (niente Node.js, niente comandi).

## 2. Impostazioni

| Voce | A cosa serve |
|---|---|
| **Avvia all'accensione del PC** | Se attiva, l'app parte da sola con Windows (nascosta nell'icona). Puoi attivarla o spegnerla quando vuoi |
| **Apri la schermata quando parte il gioco** | Apre e chiude la schermata insieme a Star Citizen |
| **AUTOMATICA / LIVE / PTU** | Con **AUTOMATICA** (predefinita) l'app capisce da sola se hai avviato la LIVE o la PTU guardando da quale cartella parte il gioco, e legge il `Game.log` giusto. LIVE o PTU servono solo per forzarne una |
| **Cartella del gioco** | Quella che contiene `LIVE` e `PTU` (es. `C:\Giochi\StarCitizen`). Con la scelta automatica viene aggiornata da sola all'avvio del gioco; altrimenti premi **Sfoglia…** |
| **Attiva telemetria nel gioco** | Fa da solo i passi del punto 3 (variabile di Windows e `user.cfg`, con copia di sicurezza) |
| **MINIMALE / COMPLETA** | Tipo di schermata. **MINIMALE** (predefinita): una finestra orizzontale piccola (1280×360) con server, ping e registro eventi. **COMPLETA**: tutto il cruscotto sul monitor scelto. Cambiando la scelta, la schermata aperta si riapre da sola nella nuova forma |
| **Monitor** | Su quale schermo aprire la schermata (nella minimale: dove compare la prima volta) |
| **Schermo intero** | Solo per la schermata COMPLETA: **F11** attiva/disattiva, **Esc** esce dallo schermo intero |
| **Passphrase della telemetria** | Solo per il gioco 5.0 (e PTU): la frase segreta che scrivi nelle opzioni di telemetria del gioco. Va scritta **uguale** qui. Con il pulsante a forma di occhio la vedi per controllarla. Non viene mai scritta nel registro |
| **Lingua** | AUTOMATICA (quella di Windows), ITALIANO o ENGLISH: vale per schermata, Impostazioni e menu |

Le impostazioni si salvano subito. Quando apri l'app compare solo la schermata della
telemetria; le Impostazioni si aprono così:
- sulla schermata, pulsante **⚙ F2** in alto a destra (oppure il tasto **F2**);
- tasto destro sull'icona vicino all'orologio → **Impostazioni…** (su Windows 11 l'icona può
  essere nascosta sotto la freccetta **^**).

**Schermata minimale.** Non ha la cornice di Windows: si sposta **trascinando la striscia in
alto** (quella con la scritta TELEMETRIA SC) e si allarga o si stringe tirando i bordi. L'app
ricorda dove l'hai messa (anche dopo averla chiusa o riavviato il PC); se quel monitor non c'è più,
riparte in alto al centro del monitor scelto. Anche la finestra Impostazioni riapre dove l'hai
lasciata, e si chiude da sola quando si apre la schermata. In alto a destra ci sono **⚙ F2** (Impostazioni), **–** (riduci a
icona) e **✕** (chiude la schermata: l'app resta vicino all'orologio e la riapre col gioco).
Mostra solo quello che i deck StarDeck non mostrano: ping con grafico e pacchetti persi, FPS,
regione, tempo di connessione, shard, IP, versione del gioco e il registro degli eventi.

Al centro del cruscotto completo c'è una **sagoma stilizzata** della nave, scelta in base al tipo di nave
(caccia, caccia pesante, piccola, media, grande, mezzo di terra, moto): sono disegni originali
dell'app, non immagini ufficiali. Il nome tecnico mandato dal gioco (es. `MRAI_GUARDIAN_9764…`)
diventa un nome leggibile (**GUARDIAN**, costruttore **Mirai**).

La schermata si adatta da sola ai **monitor verticali** (più alti che larghi) con un cruscotto
disposto in verticale, e agli **schermi a barra** (molto larghi e bassi, es. **1920×480**) con
un cruscotto "a striscia" su una sola fila: server, nave con scudi e dati di volo, spie, sistemi,
armi, pilota ed eventi. Sulla striscia non compaiono la bussola (la prua è tra i dati di volo) e
le targhette IFCS e potenza. Basta scegliere quel monitor nelle Impostazioni.

## 3. Attivare la telemetria nel gioco

Senza questo passo funzionano solo ping e dati del server; con questo passo anche nave,
volo, sistemi, armi e personaggio.

### LIVE (4.10.x)

1. Apri **PowerShell** (tasto Windows, scrivi `powershell`, Invio).
2. Incolla e premi Invio:
   ```
   setx GRPC_CLIENT_SERVER_ENABLED true
   ```
   Deve rispondere `OPERAZIONE RIUSCITA` (o `SUCCESS`).
3. **Chiudi completamente l'RSI Launcher**, anche dall'icona vicino all'orologio
   (tasto destro → Esci), poi riaprilo e avvia il gioco.

Sulla LIVE si possono solo **leggere** i dati.

### PTU / 5.0

Nella cartella `PTU` del gioco apri o crea `user.cfg` con il Blocco note e aggiungi:

```
server.game.telemetry.enabled = 1
grpc.client.server.port = 29420
grpc.client.server.external = 0
```

e nelle Impostazioni dell'app scegli **PTU**.

Nella 5.0 il gioco ha nelle opzioni (sezione **FOIP**) le voci della telemetria: *Game Telemetry*,
*Actions*, *Debug Info*, *Passphrase* e accesso *Local/External*:
- **Game Telemetry**: **Yes** (indispensabile);
- **Game Telemetry Debug Info**: **Yes**, così il ping è quello **vero** misurato dal gioco;
- **Game Telemetry Actions**: può restare **No** (l'app legge soltanto, non comanda il gioco);
- **Local Services Access**: **Local Only** (solo questo PC);
- **Game Telemetry Passphrase**: l'app la **legge da sola** dal profilo del gioco
  (`LIVE\USER\Client\…\Profiles\default\attributes.xml`), come fa StarDeck, anche dopo un
  *Regenerate*. Scriverla nelle Impostazioni (voce **Passphrase della telemetria**) serve solo se
  compare l'avviso **PASSPHRASE**.

Se la passphrase manca o è diversa, la schermata mostra l'avviso **PASSPHRASE** e il registro
dice se il gioco la chiede o l'ha rifiutata. L'app la manda come indicato nello schema
ufficiale del gioco (`authorization: Bearer <passphrase>`).

**Dati della 5.0 sul cruscotto.**
- **Ping vero** e **FPS** (del gioco e del server), se nel gioco è attivo *Debug Info*: in alto a
  destra del pannello SERVER compare **DAL GIOCO**. Senza Debug Info l'app usa la sua stima.
- **Viaggio quantico**: nel pannello SISTEMI, durante allineamento, viaggio e raffreddamento,
  con destinazione, tempo all'arrivo e distanza.
- **Contratto** seguito: titolo, obiettivo attuale, obiettivi completati e tempo rimasto
  (nel monitor verticale e nella striscia prende il posto del registro eventi).
- **Luogo**, giurisdizione, zona di armistizio, **CrimeStat** e nome del giocatore nel pannello PILOTA.
- Avviso quando sei nel **menu principale** o in **caricamento**.
- Il nome della nave arriva già leggibile dal gioco (es. *Aurora Mk I MR*).

**Due modi di leggere i dati.** Su alcuni PC il gioco accetta il collegamento ma non manda dati
alla libreria gRPC usata dall'app. In quel caso, dopo pochi secondi, l'app passa da sola a un
secondo modo (**diretto**) che fa la richiesta esattamente come il client ufficiale, e tiene quello
che funziona. Il registro lo dice (*"dati ricevuti … (modo diretto)"*) e, se un modo resta muto,
scrive anche cosa ha risposto il gioco.

Se una versione futura del gioco manda dati che l'app non conosce ancora, li scrive nel
registro con righe *"Telemetria: dato nuovo (non ancora nel cruscotto)"*.

### Verifica

In `Game.log` deve comparire la riga:

```
Local services server is running on 127.0.0.1:XXXX
```

I dati arrivano **solo quando il personaggio è in gioco** (non nel menu).

L'app prova da sola anche **tutte le porte su cui il gioco è in ascolto**, nel caso una build
apra la telemetria su una porta diversa da quella richiesta. Nel registro (punto 6) trovi le
porte provate e il motivo per cui non hanno risposto. Per le porte che restano mute l'app
guarda anche "a basso livello" cosa c'è dietro (per esempio: *risponde in HTTP/2*, cioè il
linguaggio della telemetria; *server web normale*; *connessione cifrata*; *resta muta*) e
scrive quando il gioco chiude il collegamento **senza mandare dati**.

### Dati non forniti dal gioco (N/D)

Il gioco **non manda sempre tutti i dati**: dipende dalla versione (per esempio la LIVE 4.10
non manda scudi e scafo). Per molti numeri un dato mancante arriverebbe come **0** e sembrerebbe
"serbatoio vuoto" o "scafo 0%". Per evitarlo l'app osserva quali dati arrivano davvero: se dopo
**15 secondi** con la nave (o il personaggio) un dato non è mai arrivato, al suo posto compare
**N/D** e le righe di spie o targhette senza dati dicono **NON FORNITO DAL GIOCO**. Se il dato
arriva più tardi, compare subito. Il registro elenca quali dati mancano
(riga *"Telemetria: dati NON forniti dal gioco"*).

Velocità, velocità verticale, altitudine radar e prua non vengono controllati, perché lo 0 lì è
un valore normale (nave ferma o atterrata).

## 4. Le spie in alto nella schermata

| Spia | Verde significa | Se è rossa |
|---|---|---|
| GIOCO | Star Citizen è aperto | il gioco è chiuso |
| LOG | `Game.log` trovato | cartella sbagliata: controlla le Impostazioni |
| TELEMETRIA | il gioco sta inviando dati | personaggio non in gioco o telemetria non attiva (punto 3) |

## 5. Note sul ping

I server di Star Citizen (su Google Cloud) di solito **non rispondono** a misure dall'esterno.
L'app prova questi metodi in ordine e si ferma sul primo che funziona (in alto a destra del
pannello SERVER compare quale):

1. **DIRETTO**: il normale `ping` di Windows.
2. **STIMA · TCP**: tempo di risposta a una richiesta di connessione.
3. **STIMA · ZONA DEL SERVER**: dall'IP del server ricava la regione Google in cui si trova
   (elenco ufficiale di Google, es. Francoforte) e misura il tempo di risposta di un punto di prova
   pubblico di Amazon **nella stessa città**. Alla voce VERSO compare la città; il simbolo `≈`
   indica che non c'è un punto di prova nella stessa città e si usa quella più vicina (stima meno precisa).
4. **SERVER NON MISURABILE**: se nient'altro funziona, il ping resta `---` e viene mostrato solo
   il tempo **fino all'ingresso nella rete Google** ("RETE FINO A GOOGLE"): utile per vedere se la
   tua connessione è stabile, ma **non** è il ping verso il server.

Dalla 5.0, con **Debug Info** attivo nelle opzioni del gioco, l'app mostra il ping **misurato dal
gioco stesso** (**DAL GIOCO**) al posto di queste stime.

Il registro dell'app (punto 6) dice perché un metodo non ha funzionato.
Il valore può differire da quello di `r_displayinfo` nel gioco, che non è accessibile dall'esterno.

## Aggiornamenti

Dalla versione 2.1.1 l'app si aggiorna da sola: controlla all'avvio e ogni 4 ore, scarica la
nuova versione in silenzio e la installa con un clic sull'avviso (o quando chiudi l'app).

## 6. Se qualcosa non va

L'app scrive un registro in `%APPDATA%\Telemetria SC\registro.txt` (il percorso esatto è in
fondo alla finestra Impostazioni). Mandalo insieme a uno screenshot.

---

## Per sviluppatori

| Comando | Cosa fa |
|---|---|
| `npm run app` | avvia l'app (Electron) dal codice |
| `npm run pacchetto` | crea l'installatore Windows in `release/` (meglio su Windows) |
| `npm run ponte` | solo il motore, da terminale, con la pagina su `http://localhost:8787` (impostazioni in `ponte/config.json`, vedi `ponte/config.esempio.json`) |
| `npm run demo` | come sopra, con dati simulati |
| `npm run demo:parziale` | dati simulati di un gioco che non manda tutto: dopo 15 secondi compaiono gli N/D |
| `npm run dev` | pagina in modalità sviluppo (con il ponte avviato a parte) |
| `npm test` | test automatici |

A ogni modifica del codice su GitHub, l'automazione `.github/workflows/app-windows.yml`
costruisce l'installatore su una macchina Windows e lo pubblica nella pagina Releases.

Struttura:

```
app/              app Windows (Electron): icona, impostazioni, finestre
ponte/            motore della telemetria (Node.js)
  server.mjs      server web + flusso dati verso la schermata
  telemetria.mjs  collegamento alla telemetria del gioco
  gamelog.mjs     lettura del Game.log
  ping.mjs        misura del ping
  processo.mjs    controllo "il gioco è aperto?"
  demo.mjs        dati simulati
  index.mjs       avvio da terminale
  proto/          definizioni del protocollo di telemetria
  test/           test automatici
src/              schermata (React)
build/            icona per l'installatore
```

## Crediti e licenze

Lo schema della telemetria (`ponte/proto/sc/game/telemetry/v1/`) è quello **ufficiale**
pubblicato da Cloud Imperium Games con il codice di StarDeck
([cig-oss/sc-stardeck-plugin](https://github.com/cig-oss/sc-stardeck-plugin)), copiato senza
modifiche e coperto dalla *Star Citizen Developer Terms and Licence* (copia in
`ponte/proto/sc/LICENSE-RSI.txt`, note in `ponte/proto/sc/NOTICE.txt`). Le prime versioni
dell'app usavano le definizioni ricostruite dal progetto
[Verse Data Gateway](https://github.com/zolij/verse-data-gateway) (Apache-2.0, copia in
`ponte/proto/LICENSE-Apache-2.0.txt`, che copre anche i file `ponte/proto/grpc/`). Le espressioni per leggere il `Game.log` si ispirano a
[komandio-mobisync](https://github.com/komandio-labs/komandio-mobisync) (MIT).

**Dati e privacy:** l'app legge la telemetria solo da questo PC (127.0.0.1) e non manda i dati del
gioco da nessuna parte; la passphrase resta nelle impostazioni dell'app sul PC e non viene mai
scritta nel registro. Per segnalazioni: la pagina *Issues* del progetto su GitHub.

Progetto amatoriale, gratuito e **indipendente**: non è approvato né supportato da Roberts Space
Industries o Cloud Imperium Games. Star Citizen è un marchio dei
rispettivi proprietari.
