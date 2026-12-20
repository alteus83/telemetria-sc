# Telemetria SC — Star Citizen telemetry on a second screen

🇮🇹 **Guida in italiano: [LEGGIMI.md](LEGGIMI.md)**

A Windows app that shows live Star Citizen data on a second monitor, as a holographic cockpit display:

- **Server**: ping (with graph and packet loss), region, shard, IP, connection time, game build
- **Ship**: model, SCM/NAV mode, gear, lights, shields per side around the ship, speed dial, altitude tape, G meter, heading tape
- **Systems**: hydrogen, quantum, boost, warning lights, IFCS and power
- **Weapons**: weapons ready, decoys, noise, preset
- **Pilot**: health, oxygen, heart rate, hunger, thirst, outside temperature, radiation, gravity, aUEC
- **Event log**

The app sits as an **icon next to the clock**: when you start Star Citizen it opens the display on the
monitor you chose, and closes it when you quit the game. It detects by itself whether you started
**LIVE or PTU**. It **updates itself**.

It does not modify the game and does not read its memory: it only uses the telemetry the game itself
exposes and the `Game.log` file the game writes.

> ⚠️ The game telemetry is **not officially documented by CIG** and may change or stop working with a
> patch. Ping and server info (from `Game.log`) work anyway.

## Install

1. Open the **Releases** page: <https://github.com/alteus83/telemetria-sc/releases/latest>
2. Download **`TelemetriaSC-Setup-x.y.z.exe`** and open it.
3. Windows will show **"Windows protected your PC"** because the app is not digitally signed:
   click **More info → Run anyway**.
4. Follow the setup. At the end the **telemetry display** opens; **Settings** open from the icon
   next to the clock (right-click → **Settings…**).

Windows 10/11 64-bit only. The app follows the Windows language (Italian or English); you can change
it in Settings → **Language**.

## Settings

| Option | What it does |
|---|---|
| **Start with Windows** | The app starts with Windows, hidden next to the clock (off by default) |
| **Open the display when the game starts** | Opens/closes the display together with Star Citizen |
| **AUTOMATIC / LIVE / PTU** | AUTOMATIC (default) detects which version you started; LIVE/PTU force one |
| **Game folder** | The one containing `LIVE` and `PTU`. Found automatically; otherwise **Browse…** |
| **Enable telemetry in game** | Sets the Windows variable and the `user.cfg` lines (with a backup copy) |
| **MINIMAL / FULL** | Display type. **MINIMAL** (default): a small horizontal window (1280×360) with server, ping and event log; it has no Windows frame, drag its top bar to move it, it remembers where you put it (the Settings window too, which also closes by itself when the display opens). **FULL**: the whole cockpit on the chosen monitor |
| **Monitor** / **Full screen** | Where to show the display. Full screen applies to the FULL display only: **F11** full screen, **Esc** exits |
| **Telemetry passphrase** | Game 5.0 / PTU only: the same passphrase you set in the game's telemetry options. Never written to the log |
| **Language** | AUTOMATIC / ITALIANO / ENGLISH |

Opening the app shows only the telemetry display. To open Settings: the **⚙ F2** button at the top right of the display (or the **F2** key), or
right-click the icon next to the clock (on Windows 11 it may be hidden under the **^** arrow).
The centre of the display shows an original **stylized silhouette** chosen by ship category
(fighter, heavy fighter, small, medium, large, ground vehicle, bike), and the technical ship name
sent by the game (e.g. `MRAI_GUARDIAN_9764…`) is shown as a readable name (**GUARDIAN**, **Mirai**).

The display adapts by itself to **portrait monitors** with a vertical cockpit layout, and to
**bar displays** (very wide and short, e.g. **1920×480**) with a single-row "strip" layout
(no compass and no IFCS/power tags there). Just pick that monitor in Settings.

After pressing **Enable telemetry in game**, fully close the RSI Launcher (also from the icon next to
the clock) and restart the game. Data arrives **only when your character is in the game**.

**Star Citizen 5.0:** in the game's options (Comms, FOIP, VR & Head Tracking) set *Game Telemetry* and
*Game Telemetry Debug Info* to **Yes**, keep *Local Services Access* on **Local Only**. The app reads the *Game Telemetry Passphrase* from the
game profile by itself (like StarDeck); typing it in Settings is only a fallback. If the game accepts
the connection but sends nothing through the gRPC library, the app switches by itself to a direct
HTTP/2 reader that asks exactly like the official client. A missing or wrong passphrase shows a **PASSPHRASE** warning.
With Debug Info on, the ping shown is the **real** one measured by the game (**FROM THE GAME**), with
client and server FPS. The display also shows quantum travel (destination, ETA, distance), the tracked
contract, location, jurisdiction, armistice zone and CrimeStat. Fields a future game version adds are
written to the log as *"Telemetria: dato nuovo"* lines.

## About the ping

Star Citizen servers (on Google Cloud) usually **do not answer** measurements from outside. The app
tries, in order: **direct** ping, **TCP** estimate, **server area** estimate (from the server IP the
app finds its Google region, then times a public Amazon test point in the same city; `≈` means a
nearby city is used). If none works, the ping shows `---` and only the time
**to the Google network entry** is shown ("NETWORK TO GOOGLE") — useful to check your connection, but
**not** the ping to the server.

## Troubleshooting

The app writes a log to `%APPDATA%\Telemetria SC\registro.txt` (exact path at the bottom of the
Settings window).

**N/A values**: the game does not always send every value (it depends on the version: for
example LIVE 4.10 sends no shields or hull). If a value has never arrived after 15 seconds with
the ship (or character) present, the dashboard shows **N/A** (or **NOT PROVIDED BY THE GAME**)
instead of a misleading 0, and the log lists the missing values. Ports that stay silent are
probed at a low level (HTTP/2, plain web server, TLS, silent) and the log says when the game
closes the stream without sending data.

## Credits

The telemetry schema in `ponte/proto/sc/game/telemetry/v1/` is the **official** one published by Cloud
Imperium Games with the StarDeck source ([cig-oss/sc-stardeck-plugin](https://github.com/cig-oss/sc-stardeck-plugin)),
copied unchanged under the Star Citizen Developer Terms and Licence (`ponte/proto/sc/LICENSE-RSI.txt`).
Earlier versions used the reconstructed definitions of
[Verse Data Gateway](https://github.com/zolij/verse-data-gateway) (Apache-2.0). `Game.log` patterns
are inspired by [komandio-mobisync](https://github.com/komandio-labs/komandio-mobisync) (MIT).

Telemetry is read only from this PC and never sent anywhere; the passphrase is never written to the log.

Free, fan-made, independent project: not endorsed or supported by Roberts Space Industries or Cloud Imperium Games. Star Citizen is a trademark of its owners.
