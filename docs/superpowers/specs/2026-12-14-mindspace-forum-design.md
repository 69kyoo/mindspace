# Mindspace – élő chat-fórum (tervdokumentum)

Dátum: 2026-12-14 · Állapot: jóváhagyva (a felhasználó: „Igen, mehet”)
Előzmény: `2026-12-14-mindspace-login-design.md` (belépő oldal – kész, élő)

## Cél és miért
A mindspace egy **baráti társaság** zárt, élő chat-fóruma. A belépő oldal mögött
(https://mindspace.richardatkari.hu) most csak egy előszoba van; ennek helyére kerül egy
teljes, kész chat. A felhasználó szavaival: „egy működő fórum rendszer … teljes kész projekt”.
Siker: a barátok meghívóval bejutnak, szobákban élőben beszélgetnek, a jó beszélgetések
szálakban megmaradnak, és az egész ingyenes, telefonon is jól megy.

## Célok
- **Zárt kör meghívókóddal.** Kód nélkül egy fiók semmit nem lát és nem ír – az adatbázis
  szintjén kikényszerítve, nem csak a felületen.
- **Élő chatszobák** (Discord-szerű), olvasatlan-számláló, online lista, „ír…” jelzés.
- **Szálak** bármely üzenetből, **emoji-reakciók**, **@említés**, **képküldés**.
- Saját üzenet szerkesztése/törlése; admin bármit törölhet.
- **Profil**: név és profilkép beállítása, ellenőrzéssel.
- **Admin** (a felhasználó): szoba törlése, tag kitétele, meghívók áttekintése/visszavonása.
- A belépő oldal stílusa (fekete, vékony betűk, halvány agy a háttérben); telefonon is.
- Magyar felület.

## Nem célok
- Privát üzenetek, hang/videó, e-mail-értesítések (az ingyenes levélküldő nem alkalmas).
- Nyilvános regisztráció, moderátori rangok, szabályzat-rendszer.
- Keresés a régi üzenetekben (később).

## Ami kudarcnak számítana
- Kívülálló (kód nélkül) bármit lát vagy ír – akár a háttér-API közvetlen hívásával.
- Valaki más nevében írhat, más üzenetét szerkesztheti, vagy adminnak adhatja ki magát.
- Az üzenetek nem jelennek meg élőben, vagy egy hosszú szoba megfagyasztja a telefont.
- Bármi fizetős kell hozzá.

## Korlátok
- GitHub Pages: statikus fájlok, nincs saját szerver. Minden szerveroldali szabály a
  Supabase-ben él (RLS, triggerek, `security definer` függvények).
- Supabase ingyenes csomag: 500 MB adatbázis, 1 GB tárhely, Realtime benne van.
- Meglévő: `profiles` tábla, `handle_new_user` trigger, `username_available` RPC, a
  profilok közvetlen szerkesztése tiltva (UPDATE grant visszavonva). Ezekre építünk.
- A Supabase projekt „új táblákhoz automatikus API-hozzáférés” nélkül készült: minden
  táblához explicit `grant` kell.

## Megfontolt megközelítések
1. **Build nélkül, sima JavaScripttel.** Illeszkedik, de egy élő chat sok egyszerre változó
   állapotát sima DOM-kezeléssel nehéz hibamentesen tartani.
2. **Build nélkül, Preact + htm CDN-ről (import map), állapot @preact/signals-szal.**
   ← **ez lett** (a felhasználó a javaslatot kérte, ezt javasoltam, jóváhagyta).
   Komponensekre bontott felület, ~10 KB, nincs fordítás, a meglévő oldal és tesztek maradnak.
3. **Vite + React/Svelte + GitHub Actions build.** Kényelmes, de át kell alakítani a meglévő
   oldalt, több hibapont a telepítésben; egy baráti chathez túlzás.

## A felhasználó döntései
- Közönség: baráti társaság.
- Forma: élő chat (A), szálakkal.
- Belépés a körbe: **meghívókóddal**.
- Megvalósítás: a javasolt 2-es út.
- Funkciók a jóváhagyott listából: szobák, élő üzenetek, olvasatlan-szám, online lista,
  „ír…”, szálak, reakciók, @említés, képküldés, szerkesztés/törlés, profil, admin.

## Működés (Claude javaslata, a felhasználó jóváhagyta)

### Meghívókód
- Regisztrációs űrlap új mezője: „Meghívókód”. Discord-belépésnél a kódot belépés után kéri
  egy „Add meg a meghívókódod” képernyő (ha a regisztráció előtt beírta, eltároljuk és
  automatikusan beváltjuk).
- Tagság = egy sor a `members` táblában. Minden adat-hozzáférés (szobák, üzenetek, képek,
  profilok) feltétele: a hívó tag. Kód nélküli fiók létezhet, de semmit nem ér el.
- Bármely tag generálhat kódot; **egyszer használható, 7 napig érvényes**.
- Admin: látja, ki kit hívott meg; kódot visszavonhat; tagot kitehet (tagság törlése).
- Bootstrap: a felhasználó saját fiókja lesz az első tag és admin (SQL-lel jelölve).

### Chat
- Szobák bal oldalt; olvasatlan-szám; bárki nyithat szobát, törölni az admin tud.
- Üzenetek élőben; saját szerkeszthető/törölhető („szerkesztve” jelölés); admin bármit töröl.
- Szál: üzenetre válasz jobb oldali panelben; a fő listában „↳ N válasz”.
- Reakciók emojival; @említés kiemelve a megemlítettnek.
- Kép: feltöltés a Supabase Storage-ba, csak tagok olvashatják.
- Online lista és „ír…” jelzés (Realtime presence/broadcast).
- Hosszú szobák: csak a legutóbbi üzenetek töltődnek, felfelé görgetve a régebbiek.

### Profil
- Név (ugyanazok a szabályok, mint regisztrációnál: 3–20, betű/szám/_/-) és profilkép
  (feltöltött kép a saját tárhelyről, nem tetszőleges URL). Ellenőrzés szerveroldalon is.

### Oldalak
- `index.html`: belépő oldal + meghívókód mező.
- `forum.html`: az előszoba helyett a chat.

## A független olvasó kérdései – döntések

1. **Meglévő fiókok.** Az adatbázisban egyetlen fiók van: „Richard” (e-mail, 2026-12-14) –
   ez a felhasználó. Ő lesz az első tag és az admin. Minden később létrejövő fióknak kód
   kell. *(Tény a valós adatbázisból.)*
2. **Tag kitétele.** *(Claude döntése.)* Kitételkor: a tagság megszűnik, a fiók **tiltott**
   lesz (újabb kóddal sem jöhet vissza, amíg az admin fel nem oldja), a még be nem váltott
   kódjai visszavonódnak, az üzenetei **megmaradnak** (a beszélgetések ne lyukasodjanak ki).
3. **Üzenet törlése.** *(Claude döntése.)* Ha az üzenetre nincs válasz: teljesen eltűnik
   (reakciókkal, a csatolt kép fájljával együtt). Ha van válasza a szálban: „Az üzenetet
   törölték” helyőrző marad, a szöveg és a kép **ténylegesen törlődik** (a fájl is a
   tárhelyről), a válaszok megmaradnak.
4. **Discord-profilképek.** *(Claude döntése.)* Engedélyezett kivétel: a Discord saját
   képszervere (`https://cdn.discordapp.com/`). Egyébként profilkép csak a saját tárhelyről
   jöhet. Szerveroldali ellenőrzés mindkettőre.

## A kivitelezőre bízva
Táblák és függvények pontos nevei, a Realtime használat módja, a komponens-felosztás, az
oldalanként betöltött üzenetszám, a képméret-korlát és tömörítés, a kódformátum, a
pontos felületi szövegek, a mobil szobalista megjelenítése, animációk.
