// Ponte sicuro tra la schermata e l'app: espone solo l'apertura delle Impostazioni
// e i pulsanti riduci/chiudi della finestra minimale.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("telemetriaApp", {
  apriImpostazioni: () => ipcRenderer.invoke("impostazioni:apri"),
  riduci: () => ipcRenderer.invoke("schermata:riduci"),
  chiudi: () => ipcRenderer.invoke("schermata:chiudi"),
});
