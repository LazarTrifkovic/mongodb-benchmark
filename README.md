# MongoDB Benchmark - Pretraga po osobini dokumenta (1M+ zapisa)

Benchmark koji testira performanse MongoDB pretrage preko ugnježdenih dokumenata (nested documents) sa 1,000,000+ studenata.

## Struktura dokumenta

```json
{
  "ime": "Marko",
  "prezime": "Petrovic",
  "predmeti": [
    { "naziv": "Matematika", "ocena": 9 },
    { "naziv": "Fizika", "ocena": 7 }
  ]
}
```

## Preduslov

- **Node.js** (v18+) — https://nodejs.org
- **MongoDB** — lokalno ili Atlas (cloud)

## Instalacija

```bash
git clone https://github.com/LazarTrifkovic02/mongodb-benchmark.git
cd mongodb-benchmark
npm install
```

## Konfiguracija

Ako koristis MongoDB Atlas umesto lokalnog, otvori `seed_data.js` i `benchmark.js` i promeni:

```js
const MONGO_URI = "mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/";
```

## Pokretanje

```bash
# 1. Ubaci 1M studenata u bazu
node seed_data.js

# 2. Pokreni benchmark
node benchmark.js
```

## Sta benchmark testira

| Test | Opis |
|------|------|
| BEZ indeksa | COLLSCAN - skenira svih 1M dokumenata |
| SA indeksom | Indeks na `predmeti.ocena` - koristi IXSCAN |
| Compound indeks | Indeks na `(predmeti.naziv, predmeti.ocena)` |

### Upiti

1. `predmeti.ocena > 8` — osnovni upit
2. `predmeti.ocena == 10` — tacna vrednost
3. `$elemMatch(ocena > 8 AND naziv = "Matematika")` — kombinovani uslov
4. `predmeti.ocena > 8` sa projekcijom (vraca samo ime/prezime)

Svaki upit se pokrece **5 puta** i meri se avg/min/max vreme. Na kraju se prikazuje tabela i speedup poredjenje.
