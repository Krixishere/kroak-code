# Is Kroak Code safe?

[Po polsku](#czy-kroak-code-jest-bezpieczny)

We put no malware in it and know of none. That is easy to write, so this page says how you can check it without trusting anybody's word, and what none of it proves.

## What you can check

**The code is here, all of it.** Everything the app does stands in this repository. You can read it, or [build the app yourself](README.md#build-it) and use that.

**The download was made from this code.** GitHub builds every release on its own machines, not somebody at home. From version 0.2.5 on, GitHub also signs a proof for each file: which commit it was built from, and by which steps. With [GitHub's command line](https://cli.github.com) one command checks it. A file that somebody swapped or changed doesn't pass.

```bash
gh attestation verify Kroak-Code-windows.exe --repo Krixishere/kroak-code
```

**Two virus scanners look at it first.** Before a release comes out, Microsoft Defender and ClamAV go through the very files you download, with the signatures of that day. If one of them finds something, there is no release. Each also has to find a harmless test virus first, so that a broken scanner doesn't count as a clean result. What is out is looked at [again every week](https://github.com/Krixishere/kroak-code/actions/workflows/scan.yml). The result comes with the release, in `safety.json`.

**Your file is the one that was scanned.** `safety.json` names the SHA-256 of each file, and so does the page of the release. Compare it with yours.

On Windows, in PowerShell:

```powershell
Get-FileHash .\Kroak-Code-windows.exe
```

On a Mac:

```bash
shasum -a 256 Kroak-Code-macos.dmg
```

**Ask some seventy scanners more.** Put the file on [VirusTotal](https://www.virustotal.com). One or two of them may raise an alarm only because the installer is new and has no paid signature. If one names something specific, [tell us](SECURITY.md).

## What the app does on your computer

| | |
| --- | --- |
| Installing | Into your own user folder. It never asks for administrator rights |
| Starting | Only when you open it. It isn't added to what starts with the computer |
| Files | Its own folder, the work folder `Kroak Code`, and what you save or let the AI change |
| Commands | None, until you switch that on under **Settings, Computer**. Then it asks before each one, unless you tell it not to |
| Internet | The AI you picked, krixishere.org if you sign in, GitHub for updates, and what you connect yourself. [All of it](PRIVACY.md) |
| Counting you | Never. No analytics, no crash reports |
| Keys | Encrypted on your computer. Each goes only to the service it is for |
| Updates | Only ones signed with the key of this project. You can switch the search for them off |
| Leaving | Uninstall it like any other app |

## What this doesn't prove

- **No scan proves that something is clean.** A scanner finds what it knows. That is why the code is open and the build can be checked too.
- **Windows and macOS warn you, and they are right to.** The app has no certificate paid for at Microsoft or Apple, so neither of them knows who made it. [What is planned](CODE_SIGNING.md).
- **One person runs this project.** Nobody outside has been paid to audit it. Robots read the code for known kinds of holes on every change, and that isn't the same.
- **The app is a beta.** It has mistakes that nobody has found yet.
- **The AI can get things wrong.** If you allow it onto your computer, read a command before you say yes. After "Works on its own" it can do whatever you can, also delete files.
- **The services have their own rules.** What an AI provider does with your questions isn't in our hands.

Found something that contradicts this page? [Tell us privately](SECURITY.md).

---

# Czy Kroak Code jest bezpieczny?

Nie włożyliśmy do niego żadnego malware'u i o żadnym nie wiemy. Łatwo to napisać, więc ta strona mówi, jak to sprawdzić bez wierzenia komukolwiek na słowo, i czego to wszystko nie dowodzi.

## Co możesz sprawdzić

**Cały kod jest tutaj.** Wszystko, co robi aplikacja, jest w tym repozytorium. Możesz go przeczytać albo [zbudować aplikację samodzielnie](README.md#build-it) i używać tej.

**Plik do pobrania powstał z tego kodu.** Każde wydanie buduje GitHub na swoich maszynach, a nie ktoś u siebie w domu. Od wersji 0.2.5 GitHub podpisuje też dowód dla każdego pliku: z którego commita powstał i jakimi krokami. Z [programem gh od GitHuba](https://cli.github.com) sprawdza to jedno polecenie. Plik podmieniony albo zmieniony nie przejdzie.

```bash
gh attestation verify Kroak-Code-windows.exe --repo Krixishere/kroak-code
```

**Najpierw oglądają go dwa antywirusy.** Zanim wydanie wyjdzie, Microsoft Defender i ClamAV sprawdzają dokładnie te pliki, które pobierasz, z sygnaturami z tego dnia. Jeśli któryś coś znajdzie, wydania nie ma. Każdy musi też najpierw znaleźć nieszkodliwego wirusa testowego, żeby zepsuty skaner nie uchodził za czysty wynik. To, co już wyszło, jest sprawdzane [ponownie co tydzień](https://github.com/Krixishere/kroak-code/actions/workflows/scan.yml). Wynik jest przy wydaniu, w pliku `safety.json`.

**Twój plik to ten, który sprawdzono.** `safety.json` podaje SHA-256 każdego pliku, strona wydania też. Porównaj je ze swoim.

W Windowsie, w PowerShellu:

```powershell
Get-FileHash .\Kroak-Code-windows.exe
```

Na Macu:

```bash
shasum -a 256 Kroak-Code-macos.dmg
```

**Zapytaj jeszcze około siedemdziesięciu skanerów.** Wrzuć plik na [VirusTotal](https://www.virustotal.com). Jeden czy dwa mogą podnieść alarm tylko dlatego, że instalator jest nowy i nie ma płatnego podpisu. Jeśli któryś wskaże coś konkretnego, [napisz do nas](SECURITY.md).

## Co aplikacja robi na Twoim komputerze

| | |
| --- | --- |
| Instalacja | W Twoim folderze użytkownika. Nigdy nie prosi o prawa administratora |
| Uruchamianie | Tylko gdy ją otworzysz. Nie dopisuje się do autostartu |
| Pliki | Jej własny folder, folder roboczy `Kroak Code` i to, co zapiszesz albo pozwolisz zmienić AI |
| Polecenia | Żadne, dopóki nie włączysz tego w **Ustawienia, Komputer**. Potem pyta przed każdym, chyba że powiesz inaczej |
| Internet | Wybrane przez Ciebie AI, krixishere.org po zalogowaniu, GitHub w sprawie aktualizacji i to, co podłączysz. [Pełna lista](PRIVACY.md) |
| Śledzenie | Nigdy. Żadnych statystyk ani raportów o błędach |
| Klucze | Zaszyfrowane na Twoim komputerze. Każdy trafia tylko do usługi, do której należy |
| Aktualizacje | Tylko podpisane kluczem tego projektu. Ich szukanie można wyłączyć |
| Odejście | Odinstalujesz ją jak każdą inną aplikację |

## Czego to nie dowodzi

- **Żaden skan nie dowodzi, że coś jest czyste.** Skaner znajduje to, co zna. Dlatego kod jest otwarty, a budowanie też da się sprawdzić.
- **Windows i macOS ostrzegają i mają rację.** Aplikacja nie ma certyfikatu kupionego u Microsoftu ani Apple, więc żadne z nich nie wie, kto ją zrobił. [Co jest w planach](CODE_SIGNING.md).
- **Projekt prowadzi jedna osoba.** Nikt z zewnątrz nie zrobił płatnego audytu. Przy każdej zmianie kod czytają automaty, które szukają znanych rodzajów dziur, a to nie to samo.
- **To wersja beta.** Ma błędy, których nikt jeszcze nie znalazł.
- **AI może się mylić.** Jeśli wpuścisz je na komputer, przeczytaj polecenie, zanim się zgodzisz. Po wybraniu „Działa samo” może zrobić wszystko to, co Ty, także usunąć pliki.
- **Usługi mają własne zasady.** Na to, co dostawca AI robi z Twoimi pytaniami, nie mamy wpływu.

Coś przeczy tej stronie? [Napisz do nas prywatnie](SECURITY.md).
