<p align="right"><b>Polski</b> · <a href="#english">English</a></p>

<p align="center"><img src="icon.svg" width="88" alt=""></p>

<h1 align="center">MD Manufaktura</h1>

<p align="center">
  <b>Edytor markdown, w którym piszesz wprost w gotowym dokumencie.</b><br>
  Otwórz folder, pisz w kartach, wydrukuj albo zapisz jako PDF. Bez konta i bez internetu.
</p>

<p align="center">
  <a href="https://mariuszbak.github.io/MD-Manufaktura/"><b>Otwórz w przeglądarce</b></a> ·
  <a href="https://github.com/MariuszBak/MD-Manufaktura/releases/latest"><b>Pobierz program</b></a>
</p>

![Edytor w ciemnym motywie: drzewo plików, karty i dokument](docs/zrzuty/calosc.png)

## Co go wyróżnia

- **Piszesz w dokumencie albo w kodzie.** Obie strony są edytowalne i zmieniają się razem. Gdy poprawisz akapit w dokumencie, w pliku zmieni się tylko ten akapit.
- **Nadajesz dokumentowi charakter.** Sześć zestawów czcionek i kolorów oraz własne szablony. Wygląd widać na ekranie, na wydruku i w PDF, a plik `.md` pozostaje czysty.
- **Widzisz strony, zanim wydrukujesz.** Podział na kartki A4 i liczba stron są widoczne podczas pisania. Całą treść zmniejszysz lub powiększysz jednym suwakiem.

## A poza tym

- wyszukiwarka plików, nagłówków i poleceń oraz szukanie w całym folderze
- diagramy Mermaid z prostym edytorem do klikania, także bez internetu, na wydruku i w PDF
- przepisy: 17 gotowych sekcji do wstawienia jednym kliknięciem i miejsce na własne
- ramki z uwagą takie jak na GitHubie (`> [!NOTE]`)
- obrazy z dysku, tabele, listy zadań i kolorowanie kodu
- kopie robocze, które wracają po ponownym uruchomieniu
- motyw jasny i ciemny, interfejs po polsku i angielsku

## Uruchomienie

**W przeglądarce:** otwórz [mariuszbak.github.io/MD-Manufaktura](https://mariuszbak.github.io/MD-Manufaktura/). Najlepiej działa w Chrome i Edge. W innych przeglądarkach zapis pobiera nowy plik, zamiast nadpisać otwarty.

**Na komputerze:** [pobierz program](https://github.com/MariuszBak/MD-Manufaktura/releases/latest) dla Windows, macOS lub Linuksa. Przy wydaniu jest opis, który plik wybrać i co zrobić, gdy system ostrzeże przed niepodpisanym programem.

**Bez internetu:** pobierz repozytorium i otwórz `index.html`.

## Dla programistów

Strona nie wymaga budowania: to zwykły HTML, CSS i JavaScript. Program na komputer uruchomisz przez `npm install` i `npm start`, a zbudujesz przez `npm run build`. `node tests/run.mjs` testuje ją w Chrome, a `node tests/desktop.mjs` sprawdza program na komputer. Użyte biblioteki i czcionki wraz z licencjami są w folderze [vendor](vendor/README.md).

## Licencja

[MIT](LICENSE). Biblioteki i czcionki w folderze `vendor` mają własne licencje.

---

## English

<p align="right"><a href="#md-manufaktura">Polski</a> · <b>English</b></p>

**A markdown editor where you write directly in the finished document.** Open a folder, work in tabs, print or save as PDF. No account and no internet needed.

**[Open in the browser](https://mariuszbak.github.io/MD-Manufaktura/)** · **[Download the app](https://github.com/MariuszBak/MD-Manufaktura/releases/latest)**

The interface follows your browser or system language. You can switch it with the **PL** / **EN** button in the bottom right corner.

### What makes it different

- **Write in the document or in the code.** Both sides are editable and change together. When you edit a paragraph in the document, only that paragraph changes in the file.
- **Give your document character.** Six font and colour sets, plus your own templates. The look applies on screen, in print and in PDF, while the `.md` file stays clean.
- **See the pages before you print.** A4 page breaks and the page count are visible as you write. One slider makes all the content smaller or larger.

### Also included

- search for files, headings and commands, and search across a whole folder
- Mermaid diagrams with a simple point-and-click editor, also offline, in print and in PDF
- recipes: 17 ready-made sections to insert with one click, plus your own
- callouts like on GitHub (`> [!NOTE]`)
- images from disk, tables, task lists and code highlighting
- drafts that come back after a restart
- light and dark theme, interface in Polish and English

### Getting started

**In the browser:** open [mariuszbak.github.io/MD-Manufaktura](https://mariuszbak.github.io/MD-Manufaktura/). It works best in Chrome and Edge. In other browsers, saving downloads a new file instead of overwriting the open one.

**On your computer:** [download the app](https://github.com/MariuszBak/MD-Manufaktura/releases/latest) for Windows, macOS or Linux. The app is not signed with a certificate, so your system may warn you the first time you open it. On Windows, choose “More info”, then “Run anyway”. On macOS, go to System Settings › Privacy & Security and choose “Open Anyway”.

**Offline:** download the repository and open `index.html`.

### For developers

The page needs no build step: it is plain HTML, CSS and JavaScript. Run the desktop app with `npm install` and `npm start`, and build it with `npm run build`. `node tests/run.mjs` tests the page in Chrome, and `node tests/desktop.mjs` checks the desktop app. The libraries and fonts used, with their licences, are in the [vendor](vendor/README.md) folder.

### Licence

[MIT](LICENSE). The libraries and fonts in the `vendor` folder have their own licences.
