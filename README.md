# mindspace

Meghívásos, élő chat-fórum baráti társaságnak. A háttérben a 3D pontfelhő-„agy” él, belépni
Discorddal vagy e-mail + jelszóval lehet, csatlakozni csak meghívókóddal.

## Mit tud

- **Szobák** – bárki nyithat újat, törölni csak az admin tud. Szobánként saját szín az agyból.
- **Élő üzenetek** – azonnal megjelennek mindenkinél; régebbiek görgetésre töltődnek.
- **Szálak** – bármelyik üzenetre lehet szálban válaszolni (jobb oldali panel).
- **Reakciók** (👍 ❤️ 😂 😮 😢 🔥), **@említés** (kiemelve, ha neked szól), linkek.
- **Képek** – 📎-gomb, beillesztés vagy ráhúzás; PNG/JPG/GIF/WEBP, legfeljebb 5 MB.
- **Szerkesztés, törlés** – a saját üzeneted; az admin bármelyiket törölheti. Ha egy
  üzenetre már válaszoltak, a helyén „Az üzenetet törölték” marad, a válaszok megmaradnak.
- **Ki van bent**, **„… ír”** jelzés, **olvasatlan** számláló szobánként és a böngészőfülön.
- **Profil** – név és profilkép (a Discordos kép is maradhat).
- **Meghívók** – bármelyik tag készíthet kódot: egyszer használható, 7 napig érvényes,
  visszavonható. Az „Üzenet másolása” gomb kész szöveget ad a küldéshez.
- **Tagok (admin)** – ki hívta meg kit; kitiltás (a kódjai is érvénytelenek lesznek,
  az üzenetei maradnak) és visszaengedés.

## Csatlakozás

1. A meglévő tagtól kérj meghívókódot (pl. `ABCD-EFGH`).
2. https://mindspace.richardatkari.hu → **Regisztráció** fül → írd be a kódot, majd
   regisztrálj e-maillel vagy Discorddal. Discordnál a kód megmarad a visszatérésig.
3. Ha már van fiókod, de még nem vagy tag: belépés után a fórum kéri a kódot.

- Élő oldal: https://mindspace.richardatkari.hu
- Kiszolgálás: GitHub Pages (`main` ág, gyökérmappa), build nélkül
- Háttér: Supabase (ingyenes csomag)

## Felépítés

| Fájl | Mit csinál |
|---|---|
| `index.html` | Belépő oldal: 3D háttér + belépő panel |
| `forum.html` | A fórum (csak belépve érhető el) |
| `assets/js/forum/` | A fórum-alkalmazás (Preact + htm + signals, build nélkül) |
| `assets/js/forum/api.js` | Minden Supabase-hívás egy helyen |
| `assets/js/forum/fakeApi.js` | Ugyanez memóriában, a `?demo` módhoz és a tesztekhez |
| `assets/css/chat.css` | A fórum kinézete |
| `assets/js/brain.js` | A pontfelhő-agy (Three.js) |
| `assets/js/auth.js` | Belépés, regisztráció, Discord |
| `assets/js/config.js` | Supabase cím és **publikus** kulcs |
| `assets/js/lib/` | Tiszta logika (ellenőrzés, hibaüzenetek, agy alakja) – tesztelve |
| `supabase/schema.sql` | Adatbázis: `profiles` tábla, jogosultságok, regisztrációs trigger |
| `supabase/forum.sql` | Fórum: tagok, meghívók, szobák, üzenetek, reakciók, tárhely, élő csatornák, RLS |
| `tests/backend/forum.backend.mjs` | Biztonsági tesztsor az élő adatbázis ellen |

## Helyi futtatás

```powershell
python -m http.server 8080
```

Utána: http://localhost:8080. Tesztek: `npm test` (Node 20+).

**Demó belépés nélkül:** http://localhost:8080/forum.html?demo – kitalált tagokkal és
üzenetekkel, semmi nem megy a szerverre (te vagy az admin). `?demo&guest`: még nem tag,
a meghívókód-képernyőt mutatja.

## Supabase beállítás (egyszer kell)

1. SQL Editorban futtasd le a `supabase/schema.sql`, majd a `supabase/forum.sql` tartalmát
   (mindkettő többször is futtatható). A `forum.sql` végén a tulajdonos fiókja (fix azonosító
   alapján, nem név szerint) lesz az első admin – de csak ha még nincs admin –, és létrejön az
   `általános` szoba.
2. Realtime → Settings → **Allow public access: KI** (így minden élő csatorna csak tagoknak szól).
3. Authentication → Sign In / Providers → **Confirm email: KI** (az ingyenes levélküldő
   csak a csapattagoknak küld levelet, ezért a megerősítés ki van kapcsolva).
4. Authentication → URL Configuration:
   - Site URL: `https://mindspace.richardatkari.hu/`
   - Redirect URLs: `https://mindspace.richardatkari.hu/**` és `http://localhost:8080/**`

## Discord-belépés bekapcsolása

1. Nyisd meg: https://discord.com/developers/applications → **New Application** → név: `mindspace`.
2. Bal oldalt **OAuth2** → **Redirects** → **Add Redirect**:
   `https://snckdlmlojhizgzsvbkk.supabase.co/auth/v1/callback` → **Save Changes**.
3. Ugyanott másold ki a **Client ID**-t, és a **Reset Secret** gombbal kérj egy **Client Secret**-et.
4. Supabase → Authentication → Sign In / Providers → **Discord** → kapcsold be, illeszd be a
   Client ID-t és a Client Secretet → **Save**.

A Client Secretet soha ne tedd a repóba – csak a Supabase felületére kell.

## Domain

A `CNAME` fájl tartalma `mindspace.richardatkari.hu`, a DNS-ben egy `CNAME` rekord mutat
a `69kyoo.github.io`-ra. Ha a domain változik: GitHub → Settings → Pages → Custom domain,
majd a Supabase URL Configurationben is írd át.

## Biztonság

- A `config.js`-ben lévő kulcs publikus, ez így rendben van: minden jogosultságot az adatbázis
  ellenőriz (RLS, `security definer` függvények, tárhely- és Realtime-szabályok), nem a böngésző.
  Aki nem tag (vagy ki van tiltva), semmit nem lát: se szobát, se üzenetet, se képet, se más profilját.
- Biztonsági tesztsor (nem része az `npm test`-nek, eldobható fiókokat hoz létre):

  ```powershell
  node tests/backend/forum.backend.mjs --bootstrap
  ```

  Ez kiírja, milyen SQL-lel lesz a tesztfiókból admin; utána `node tests/backend/forum.backend.mjs`
  lefuttatja a teszteket, a végén pedig kiírja a takarító SQL-t.
- Az adatbázis-jelszó legyen erős (Project Settings → Database → Reset database password).
