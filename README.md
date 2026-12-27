# Check-in-Planer

Private Web-App, die Routen mit möglichst vielen Stopps innerhalb eines Zeitbudgets plant.

- `index.html` ist die fertige App (eine einzige Datei).
- `src/` enthält die Einzelteile. Neu bauen: `npm pack leaflet@1.9.4` entpacken, dann `node src/build.js <Pfad>/package/dist`.
- Standorte werden in der App importiert und nur auf dem eigenen Gerät gespeichert. Sie gehören nicht in dieses Repository.
- Adresssuche, Karte und Routen kommen von OpenStreetMap-Diensten, die Navigation von Google Maps.
