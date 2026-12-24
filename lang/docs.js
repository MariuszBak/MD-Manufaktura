// Dokumenty otwierane z menu Pomoc.
window.DOCS = {
  welcome: {
    pl: `# Witaj w MD Manufakturze

Możesz pisać wprost w dokumencie albo w kodzie markdown. Widok zmienisz przyciskami nad dokumentem: **Kod**, **Obok siebie** i **Dokument**.

## Od czego zacząć

- **Plik › Otwórz folder** pokaże po lewej wszystkie dokumenty z folderu. Każdy otworzy się w osobnej karcie.
- **Ikony po lewej** przełączają panel: pliki, szukanie w plikach, spis treści i ustawienia.
- **Pole u góry** znajdzie plik, nagłówek albo polecenie.
- **Pasek na dole** pokazuje liczbę słów i stron, a także powiększenie, skalę treści i czcionki.

## Co warto wiedzieć

- **Zapisz** (Ctrl+S) zapisuje plik \`.md\` na dysku. Kropka na karcie oznacza niezapisane zmiany.
- Otwarte karty i niezapisane zmiany wrócą po ponownym uruchomieniu.
- **PDF** i wydruk są białe, chyba że w ustawieniach zaznaczysz ciemne tło.
- Link w dokumencie otworzysz, klikając go z wciśniętym Ctrl.

## Przykłady

- [x] Zadanie wykonane
- [ ] Zadanie do zrobienia

| Skrót        | Działanie        |
| ------------ | ---------------- |
| Ctrl+B       | Pogrubienie      |
| Ctrl+K       | Link             |
| Ctrl+F       | Znajdź           |
| Ctrl+Shift+F | Szukaj w plikach |

> Cytat zaczyna się od znaku większości.

\`\`\`js
const powitanie = "Zażółć gęślą jaźń";
\`\`\`
`,
    en: `# Welcome to MD Manufaktura

You can write straight in the document or in markdown code. Switch views with the buttons above the document: **Code**, **Side by side** and **Document**.

## Getting started

- **File › Open folder** shows all documents from a folder on the left. Each one opens in its own tab.
- **Icons on the left** switch the panel: files, search in files, contents and settings.
- **The box at the top** finds a file, a heading or a command.
- **The bar at the bottom** shows the number of words and pages, along with zoom, content scale and fonts.

## Good to know

- **Save** (Ctrl+S) saves the \`.md\` file to disk. A dot on a tab means unsaved changes.
- Open tabs and unsaved changes come back when you start the app again.
- **PDF** and print are white unless you choose a dark background in the settings.
- To open a link in the document, click it while holding Ctrl.

## Examples

- [x] Finished task
- [ ] Task to do

| Shortcut     | Action          |
| ------------ | --------------- |
| Ctrl+B       | Bold            |
| Ctrl+K       | Link            |
| Ctrl+F       | Find            |
| Ctrl+Shift+F | Search in files |

> A quote starts with a greater-than sign.

\`\`\`js
const greeting = "Hello, world";
\`\`\`
`,
  },
  syntax: {
    pl: `# Składnia markdown

| Chcesz uzyskać          | Wpisz w kodzie              |
| ----------------------- | --------------------------- |
| Nagłówek                | \`# Tytuł\`, \`## Rozdział\`    |
| **Pogrubienie**         | \`**tekst**\`                 |
| *Kursywa*               | \`*tekst*\`                   |
| ~~Przekreślenie~~       | \`~~tekst~~\`                 |
| Lista                   | \`- punkt\`                   |
| Lista numerowana        | \`1. punkt\`                  |
| Zadanie                 | \`- [ ] do zrobienia\`        |
| Cytat                   | \`> cytat\`                   |
| Link                    | \`[opis](https://adres.pl)\`  |
| Obraz                   | \`![opis](obrazy/plan.png)\`  |
| Linia                   | \`---\`                       |
| Nowa strona w druku     | \`<!-- pagebreak -->\`        |

Blok kodu zaczyna się i kończy trzema znakami \`\` \` \`\`. Po pierwszych możesz podać język, na przykład js.

W widoku dokumentu działają te same początki wierszy: wpisz \`#\`, \`-\`, \`1.\`, \`>\` albo \`[]\` i spację.
`,
    en: `# Markdown syntax

| To get                | Type in code                |
| --------------------- | --------------------------- |
| Heading               | \`# Title\`, \`## Chapter\`     |
| **Bold**              | \`**text**\`                  |
| *Italic*              | \`*text*\`                    |
| ~~Strikethrough~~     | \`~~text~~\`                  |
| List                  | \`- item\`                    |
| Numbered list         | \`1. item\`                   |
| Task                  | \`- [ ] to do\`               |
| Quote                 | \`> quote\`                   |
| Link                  | \`[text](https://site.com)\`  |
| Image                 | \`![text](images/plan.png)\`  |
| Line                  | \`---\`                       |
| Page break in print   | \`<!-- pagebreak -->\`        |

A code block starts and ends with three \`\` \` \`\` characters. After the first three you can name a language, for example js.

The same line starts work in the document view: type \`#\`, \`-\`, \`1.\`, \`>\` or \`[]\` and a space.
`,
  },
};
