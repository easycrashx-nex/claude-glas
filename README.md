# Glas

Ein Mod für die Claude-Desktop-App (Code-Tab): blaue, langsam ziehende Höhenlinien hinter dem Chat, runde Nachrichten und ein Eingabefeld, das leicht reagiert.

## Was er macht

- **Hintergrund:** fünf bewegte Szenen. Start ist `linien`, dazu gibt es `wasser`, `chrom`, `neon` und `nebel`.
- **Maus:** Bei `linien` verformen sich die Höhenlinien unter dem Zeiger ganz leicht.
- **Eingabefeld (bei `linien`):** Blaues Licht sammelt sich nahe der Maus, läuft um das Feld, während Claude arbeitet, und schickt beim Absenden eine Welle durch die Linien.
- **Menü und Seitenbereiche rechts:** Hinter dem Menü (bei `linien`) scheint blaues Licht durch. Im dunklen Modus sind Änderungen, Dateien, Terminal und die anderen Bereiche fast schwarz wie der Chat. Dafür nutzt der Look das Code-Farbschema „GitHub Dark High Contrast“, deine eigene Einstellung bleibt erhalten.
- **Arbeitszeile:** ein blauer Ring mit Laufzeit.
- **Hell und dunkel:** folgt der Einstellung der App. Gedacht ist er vor allem für den dunklen Modus.

## Bedienung

| Befehl | Wirkung |
| --- | --- |
| `/glas` | schaltet den Look in diesem Chat aus oder ein |
| `/glas linien` | wechselt den Hintergrund, ebenso `wasser`, `chrom`, `neon`, `nebel` |

## Installieren

In einer Terminal-Sitzung von Claude Code (mit `y` den Marktplatz hinzufügen, dann den Bereich wählen):

```
/plugin install glas --marketplace easycrashx-nex/claude-glas
```

Aus der Shell:

```
claude plugin install glas --marketplace easycrashx-nex/claude-glas
```

In der Desktop-App: neben dem Eingabefeld auf +, dann Plugins, Add marketplace mit `easycrashx-nex/claude-glas`, dann Add plugin.

## Grenzen

- Der runde Knopf zum Herunterscrollen behält seine orangen Punkte. Mods können ihn nicht umfärben.
- Die großen Seitenbereiche bleiben deckend. Mods können sie nur färben, nicht durchsichtig machen.
- Große Fenster wie „Umgebung bearbeiten“ oder „Gedächtnis“ bleiben grau. Die App nimmt sie von Mod-Farben aus.
- Kleine Menüs bleiben deckend, nehmen aber die Farbe des Looks an.
- Ist die linke Leiste eingeklappt, kann das Licht am rechten Rand auch ohne offenes Menü leuchten.
- Auf das Tippen kann das Eingabefeld nicht reagieren.
- Erlaubnis-Abfragen behalten den Look der App.
