# mindspace

Meghívásos, élő chat baráti társaságnak, egy testben, ami a beszélgetésből él. A háttérben
96 000 csillagból álló, valódi anatómiai adatokból készült csontváz, agy, szív és idegrendszer
mozog, és arra reagál, ami a chatben tényleg történik. Belépni e-maillel és jelszóval lehet,
csatlakozni csak meghívókóddal.

## Mit tud

**Chat**

- **Egy fő chat** mindenkinek: az üzenetek azonnal megjelennek, a régebbiek görgetésre töltődnek.
- **Válasz** bármelyik üzenetre, **reakciók**, **@említés**, linkek, **kitűzött üzenetek**, **keresés** (Ctrl+K).
- **Képek**: gombbal, beillesztve vagy ráhúzva; PNG/JPG/GIF/WEBP, legfeljebb 5 MB.
- **Szerkesztés, törlés**: a saját üzeneted; az admin bármelyiket törölheti.
- **Ki van bent**, **„… ír”** jelzés, **olvasatlan** számláló a böngészőfülön.
- **Profilkártya** jelvényekkel, keretekkel és mozgó háttérrel; jelszócsere a profilban.
- **Meghívók**: csak admin készíthet. Egy kód egy embert enged be, nem jár le, visszavonható.
- **Tagok**: mindenki látja egymás kártyáját; az admin kitilthat és visszaengedhet.

**A test**

- Belépéskor az agy csillagai csontvázzá állnak össze, a chat közben már használható.
- A kereséshez az agy, a tagokhoz a szív, a meghívókhoz az idegrendszer tartozik.
- **Felfedezés** (az emberalak gomb a fejlécben): forgatás, közelítés, régiók és egyes csillagok.
  Minden betöltött üzenet egy-egy csillag a csontokon; rákattintva látszik, kié, és oda lehet ugrani.
- Az üzenet, a reakció, a kitűzés, a gépelés, a be- és kilépés és a kapcsolat megszakadása mind
  látszik rajta. Kitalált aktivitás nincs.
- Gyengébb gépen kevesebb csillag, háttérfülön semmi; „kevesebb mozgás” beállításnál áll;
  WebGL nélkül a chat ugyanúgy működik, csak a test marad el.

## Csatlakozás

1. Kérj meghívókódot egy admintól (pl. `ABCD-EFGH`).
2. https://mindspace.richardatkari.hu → **Regisztráció** fül → írd be a kódot, és regisztrálj.
3. Ha már van fiókod, de még nem vagy tag: belépés után a chat kéri a kódot.

## Felépítés

Statikus oldal, build nélkül. Kiszolgálás: GitHub Pages (`main` ág, gyökérmappa). Háttér: Supabase.

| Fájl | Mit csinál |
|---|---|
| `index.html`, `assets/js/main.js` | Belépő oldal; belépés után ugyanebben a dokumentumban nyílik a chat |
| `forum.html`, `assets/js/forum.js` | A chat közvetlenül megnyitva |
| `assets/js/auth.js` | Belépés és regisztráció |
| `assets/js/forum/` | A chat (Preact + htm + signals) |
| `assets/js/forum/api.js` | Minden Supabase-hívás egy helyen |
| `assets/js/forum/fakeApi.js` | Ugyanez memóriában, a `?demo` módhoz és a tesztekhez |
| `assets/js/forum/figureLink.js` | Az egyetlen hely, ahol a chat eseményeiből fény lesz |
| `assets/js/figure/` | A test: motor, árnyalók, kamera, kiválasztás, bemenet (a chatről nem tud) |
| `assets/js/lib/` | Tiszta logika, tesztelve |
| `assets/figure/` | A csillagok (a `tools/bakeFigure.mjs` készíti) |
| `supabase/schema.sql`, `supabase/forum.sql` | Adatbázis: táblák, jogosultságok, függvények |
| `tests/backend/forum.backend.mjs` | Biztonsági tesztsor az élő adatbázis ellen |

## Helyi futtatás

```powershell
python -m http.server 8080
```

Utána: http://localhost:8080. Tesztek: `npm test` (Node 20+).

**Demó szerver nélkül** – kitalált tagokkal, semmi nem megy ki a gépről:

- http://localhost:8080/index.html?demo – a teljes belépés, bármilyen e-maillel és jelszóval
- http://localhost:8080/forum.html?demo – egyből a chat (te vagy az admin)
- `?demo&guest` – még nem tag, a meghívókód-képernyő; `?demo&nopassword` – fiók jelszó nélkül
- `&nowebgl` – így néz ki, ha a böngésző nem tud WebGL-t

## A csillagok újragenerálása

Csak akkor kell, ha az anatómián változtatsz. A BodyParts3D `isa_BP3D_4.0_obj_99.zip` csomagjának
`.obj` fájljaival:

```powershell
node tools/bakeFigure.mjs <az obj mappa>
```

## Supabase beállítás (egyszer kell)

1. SQL Editorban futtasd le a `supabase/schema.sql`, majd a `supabase/forum.sql` tartalmát
   (mindkettő többször is futtatható). A `forum.sql` végén a tulajdonos fiókja (fix azonosító
   alapján) lesz az első admin, de csak ha még nincs admin.
2. Realtime → Settings → **Allow public access: KI** (így minden élő csatorna csak tagoknak szól).
3. Authentication → Sign In / Providers → **Confirm email: KI** (az ingyenes levélküldő
   csak a csapattagoknak küld levelet, ezért a megerősítés ki van kapcsolva).
4. Authentication → URL Configuration → Site URL: `https://mindspace.richardatkari.hu/`

## A Discord-belépés megszűnt

Az oldalon már csak e-mail + jelszó van. A régi fiókok, üzenetek, szerepek és profilképek
megmaradtak, de aki csak Discorddal regisztrált, annak **nincs jelszava**. Amíg be van lépve, a
chat tetején egy sáv kéri, hogy állítson be egyet (Profilom → Belépés).

1. **Előbb** nézd meg, kit érint (csak olvas):

   ```sql
   select p.username, u.email, u.last_sign_in_at
   from auth.users u join public.profiles p on p.id = u.id
   where coalesce(u.encrypted_password, '') = '';
   ```

2. Várd meg, amíg mindegyikük beállítja a jelszavát (a lista kiürül).
3. Utána kapcsold ki: Supabase → Authentication → Sign In / Providers → **Discord**.
4. Nem kötelező: a regisztrációs függvény (`handle_new_user` a `supabase/forum.sql`-ben) már nem
   olvas Discord-adatot. Élesben akkor változik, ha azt az egy függvényt lefuttatod az SQL
   Editorban; meglévő profilhoz nem nyúl.

## Domain

A `CNAME` fájl tartalma `mindspace.richardatkari.hu`, a DNS-ben egy `CNAME` rekord mutat
a `69kyoo.github.io`-ra. Ha a domain változik: GitHub → Settings → Pages → Custom domain,
majd a Supabase URL Configurationben is írd át.

## Biztonság

- A `config.js`-ben lévő kulcs publikus, ez így rendben van: minden jogosultságot az adatbázis
  ellenőriz (RLS, `security definer` függvények, tárhely- és Realtime-szabályok), nem a böngésző.
  Aki nem tag (vagy ki van tiltva), semmit nem lát.
- Biztonsági tesztsor (nem része az `npm test`-nek, eldobható fiókokat hoz létre):

  ```powershell
  node tests/backend/forum.backend.mjs --bootstrap
  ```

  Ez kiírja, milyen SQL-lel lesz a tesztfiókból admin; utána `node tests/backend/forum.backend.mjs`
  lefuttatja a teszteket, a végén pedig kiírja a takarító SQL-t.
- Az adatbázis-jelszó legyen erős (Project Settings → Database → Reset database password).

## Források

Anatómia: [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html), © The
Database Center for Life Science, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
A modellekből mintavételezett, módosított csillagpontok készültek.
