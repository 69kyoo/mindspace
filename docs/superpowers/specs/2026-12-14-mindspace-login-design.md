# Mindspace – bejelentkező oldal (tervdokumentum)

Dátum: 2026-12-14 · Állapot: jóváhagyva

## Cél és miért
A „mindspace” chat-fórum bejárati kapuja: itt regisztrálnak és lépnek be a felhasználók.
A kinézet a mellékelt videó (Corpus / mindsight tudástérkép) hangulatát hozza: fekete háttér,
több ezer színes pontból álló agy, vékony, nagybetűs, minimalista kezelőfelület.
A felhasználó kérése: **lenyűgöző** legyen, és **teljesen ingyenes**.

## Célok
- Működő regisztráció és belépés: **Discord** (OAuth) és **e-mail + jelszó**.
- Élő 3D háttér: pontfelhőből összeálló, lassan forgó, izzó agy, ami az egérre reagál.
- Sikeres belépés után „berepülés” animáció, majd átirányítás a fórum-előszobára.
- Fórum-előszoba: „Belépve mint *név*”, kijelentkezés. Erre épül később a fórum.
- Magyar nyelvű felület.

## Nem célok (most)
- Maga a chat/fórum funkció.
- Jelszó-visszaállítás és megerősítő e-mailek (a Supabase ingyenes levélküldője csak a
  csapattagoknak küld, óránként 2 levelet; később egy ingyenes külső SMTP-vel pótolható).
- Saját domain rákötése (csak leírás készül hozzá).

## Ami kudarcnak számítana
- Fizetős szolgáltatás kell hozzá.
- Telefonon akad vagy nem tölt be; a belépés nehezebben megy a látvány miatt.
- Bárki más adatát lehet olvasni vagy módosítani.

## Korlátok
- GitHub Pages: csak statikus fájlok, nincs szerveroldali kód.
- Supabase ingyenes csomag. Az anon kulcs nyilvános, a védelmet a sorszintű jogosultság
  (RLS) adja.
- A fiók-megerősítő e-mail ki van kapcsolva (`mailer_autoconfirm`).

## Megfontolt megközelítések
1. **Statikus oldal build nélkül** (HTML/CSS/JS, könyvtárak CDN-ről, ES modulok importmappel).
   Azonnal fut GitHub Pagesen, nincs build, ami elromolhatna. **← ez lett**
2. Vite + GitHub Actions build. Rendezettebb, de több mozgó alkatrész egy jelenleg kis projekthez.
3. Háttér: 2D vászon helyett **Three.js** valódi 3D pontfelhő. Mivel a felhasználó lenyűgöző
   látványt kért, a háttér Three.js lesz (CDN-ről, az 1. úton belül), a gyenge eszközökre
   szabott tartalékmegoldással.

## A felhasználó döntései
- Mindkét belépési mód legyen (Discord + e-mail/jelszó).
- Teljesen ingyenes megoldás.
- Lenyűgöző látvány.

## Felépítés (Claude döntése)
- `index.html`: login oldal, 3D háttér, panel BELÉPÉS / REGISZTRÁCIÓ fülekkel.
- `forum.html`: fórum-előszoba; belépés nélkül visszaküld a loginra.
- `assets/css/`, `assets/js/` (`config.js` a Supabase URL-lel és anon kulccsal, `auth.js`,
  `brain.js` a 3D jelenettel).
- `supabase/schema.sql`: `profiles` tábla (id → auth.users, egyedi `username`, `avatar_url`,
  `created_at`), RLS (olvasni a belépett felhasználók, írni csak a saját sort), trigger, ami
  regisztrációkor létrehozza a profilt a megadott névből vagy a Discord-névből (ütközés
  esetén számmal kiegészítve).
- `README.md`: magyar leírás a Supabase beállításáról, a Discord-alkalmazás létrehozásáról és
  a saját domain rákötéséről (a Supabase visszairányítási címeivel együtt).
- Teljesítmény: a pontok száma az eszközhöz igazodik; `prefers-reduced-motion` esetén
  az animáció áll; WebGL hiányában statikus háttér.

## A kivitelezőre bízva
Az agy pontfelhőjének előállítása, a színpaletta, a shaderek, a betűtípus, a hibaüzenetek
szövege, az animációk időzítése.
