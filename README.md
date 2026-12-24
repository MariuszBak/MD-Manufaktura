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
