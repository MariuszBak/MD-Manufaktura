<p align="center"><img src="icon.svg" width="88" alt=""></p>

<h1 align="center">MD Manufaktura</h1>

<p align="center">
  <b>Edytor markdown, w którym piszesz wprost w gotowym dokumencie.</b><br>
  Otwórz folder, pisz w kartach, wydrukuj albo zapisz jako PDF. Bez konta i bez internetu.
</p>

![Edytor z drzewem plików, kartami i dokumentem](docs/zrzuty/calosc.png)

## Co go wyróżnia

### Pisz w dokumencie albo w kodzie

Obie strony są edytowalne i zmieniają się razem. Gdy poprawisz akapit w dokumencie, w pliku zmieni się tylko ten akapit. Reszta zostaje co do znaku taka, jak była.

![Kod markdown i dokument obok siebie](docs/zrzuty/pisanie.png)

### Nadaj dokumentowi charakter

Sześć gotowych zestawów czcionek i kolorów, od książkowego po programisty, oraz własne szablony. Wybrany wygląd widać na ekranie, na wydruku i w PDF, a plik `.md` pozostaje czysty.

![Dokument w zestawie Książkowy i lista zestawów](docs/zrzuty/czcionki.png)

### Zobacz strony, zanim wydrukujesz

Podział na kartki A4 widać podczas pisania, a liczba stron jest zawsze pod ręką. Gdy tekst nie mieści się na stronie, zmniejsz skalę całej treści jednym suwakiem.

![Widok podzielony na strony A4](docs/zrzuty/strony.png)

## A poza tym

- wyszukiwarka plików, nagłówków i poleceń oraz szukanie w całym folderze
- obrazy z dysku, tabele, listy zadań i kolorowanie kodu
- kopie robocze, które wracają po ponownym uruchomieniu
- motyw jasny i ciemny, interfejs po polsku i angielsku

## Pobieranie

**[Pobierz program](https://github.com/MariuszBak/MD-Manufaktura/releases/latest)** dla Windows, macOS lub Linuksa. Przy wydaniu jest opis, który plik wybrać i co zrobić, gdy system ostrzeże przed niepodpisanym programem.

**Bez instalacji:** pobierz repozytorium i otwórz `index.html` w Chrome lub Edge. W innych przeglądarkach zapis pobiera nowy plik, zamiast nadpisać otwarty.

## Dla programistów

Strona nie wymaga budowania: to zwykły HTML, CSS i JavaScript. Program na komputer uruchomisz przez `npm install` i `npm start`, a zbudujesz przez `npm run build`. `node tests/run.mjs` testuje ją w Chrome, a `node tests/desktop.mjs` sprawdza program na komputer. Użyte biblioteki i czcionki wraz z licencjami są w folderze [vendor](vendor/README.md).

## Licencja

[MIT](LICENSE). Biblioteki i czcionki w folderze `vendor` mają własne licencje.
