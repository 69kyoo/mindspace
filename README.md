# mindspace

Chat-fórum bejárata: élő 3D „agy” háttér, belépés Discorddal vagy e-mail + jelszóval.

- Élő oldal: https://mindspace.richardatkari.hu
- Kiszolgálás: GitHub Pages (`main` ág, gyökérmappa), build nélkül
- Háttér: Supabase (ingyenes csomag)

## Felépítés

| Fájl | Mit csinál |
|---|---|
| `index.html` | Belépő oldal: 3D háttér + belépő panel |
| `forum.html` | Fórum-előszoba (csak belépve érhető el) |
| `assets/js/brain.js` | A pontfelhő-agy (Three.js) |
| `assets/js/auth.js` | Belépés, regisztráció, Discord |
| `assets/js/config.js` | Supabase cím és **publikus** kulcs |
| `assets/js/lib/` | Tiszta logika (ellenőrzés, hibaüzenetek, agy alakja) – tesztelve |
| `supabase/schema.sql` | Adatbázis: `profiles` tábla, jogosultságok, regisztrációs trigger |

## Helyi futtatás

```powershell
python -m http.server 8080
```

Utána: http://localhost:8080. Tesztek: `npm test` (Node 20+).

## Supabase beállítás (egyszer kell)

1. SQL Editorban futtasd le a `supabase/schema.sql` tartalmát (többször is futtatható).
2. Authentication → Sign In / Providers → **Confirm email: KI** (az ingyenes levélküldő
   csak a csapattagoknak küld levelet, ezért a megerősítés ki van kapcsolva).
3. Authentication → URL Configuration:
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

- A `config.js`-ben lévő kulcs publikus, ez így rendben van: az adatokat a sorszintű
  jogosultságok (RLS) védik. Belépés nélkül senki nem lát profilt, mindenki csak a sajátját
  szerkesztheti.
- Az adatbázis-jelszó legyen erős (Project Settings → Database → Reset database password).
