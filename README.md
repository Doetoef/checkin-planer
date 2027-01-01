# Check-in-Planer

Private Web-App, die Touren mit möglichst vielen Check-ins innerhalb eines Zeitbudgets plant und unterwegs von Halt zu Halt führt.

- `index.html` ist die fertige App. `sw.js`, `manifest.webmanifest` und die Symbole machen sie installierbar.
- `src/` enthält die Einzelteile. Neu bauen: `npm pack leaflet@1.9.4` entpacken, dann `node src/build.js <Pfad>/package/dist`.
- Standorte werden in der App importiert und nur auf dem eigenen Gerät gespeichert. Sie gehören nicht in dieses Repository.
- Adresssuche, Karte und Wegführung kommen von OpenStreetMap-Diensten.
- Schrift: Figtree (OFL), Symbole: Lucide (ISC), Karte: Leaflet (BSD).
