/**
 * Скрипта за генерисање 1M+ студентских докумената у MongoDB.
 *
 * Структура документа:
 * {
 *   ime: "Marko",
 *   prezime: "Petrovic",
 *   predmeti: [
 *     { naziv: "Matematika", ocena: 9 },
 *     { naziv: "Fizika", ocena: 7 },
 *   ]
 * }
 */

const { MongoClient } = require("mongodb");

// -- Konfiguracija --
const MONGO_URI = "mongodb://localhost:27017";
const DB_NAME = "benchmark_db";
const COLLECTION_NAME = "students";
const TOTAL_DOCUMENTS = 1_000_000;
const BATCH_SIZE = 10_000;

// -- Podaci za generisanje --
const IMENA = [
  "Marko", "Stefan", "Nikola", "Luka", "Aleksandar", "Milos", "Petar",
  "Jovan", "Filip", "Uros", "Ana", "Milica", "Jovana", "Teodora",
  "Jelena", "Maja", "Sara", "Katarina", "Ivana", "Tamara",
];

const PREZIMENA = [
  "Jovanovic", "Petrovic", "Nikolic", "Markovic", "Djordjevic",
  "Stojanovic", "Ilic", "Stankovic", "Pavlovic", "Milosevic",
  "Todorovic", "Popovic", "Ristic", "Simic", "Kovacevic",
  "Lazarevic", "Cvetkovic", "Obradovic", "Savic", "Zivkovic",
];

const PREDMETI = [
  "Matematika", "Fizika", "Hemija", "Biologija", "Informatika",
  "Srpski jezik", "Engleski jezik", "Istorija", "Geografija",
  "Muzicko", "Likovno", "Fizicko vaspitanje",
];

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomSample(arr, n) {
  const shuffled = [...arr].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, n);
}

function generateStudent() {
  const numPredmeta = randomInt(3, 8);
  const selected = randomSample(PREDMETI, numPredmeta);
  const predmeti = selected.map((naziv) => ({
    naziv,
    ocena: randomInt(5, 10),
  }));

  return {
    ime: randomChoice(IMENA),
    prezime: randomChoice(PREZIMENA),
    predmeti,
  };
}

async function seed() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();

  const db = client.db(DB_NAME);
  const collection = db.collection(COLLECTION_NAME);

  // Brisemo postojece podatke
  await collection.drop().catch(() => {}); // ignorisi ako ne postoji
  console.log(`Kolekcija '${COLLECTION_NAME}' obrisana.`);
  console.log(`Generisanje ${TOTAL_DOCUMENTS.toLocaleString()} dokumenata...\n`);

  const start = Date.now();
  let inserted = 0;

  while (inserted < TOTAL_DOCUMENTS) {
    const batchSize = Math.min(BATCH_SIZE, TOTAL_DOCUMENTS - inserted);
    const batch = [];
    for (let i = 0; i < batchSize; i++) {
      batch.push(generateStudent());
    }

    await collection.insertMany(batch);
    inserted += batch.length;

    const elapsed = (Date.now() - start) / 1000;
    const rate = Math.round(inserted / elapsed);
    console.log(
      `  ${inserted.toLocaleString().padStart(12)} / ${TOTAL_DOCUMENTS.toLocaleString()}  (${rate.toLocaleString()} doc/s)`
    );
  }

  const elapsed = (Date.now() - start) / 1000;
  console.log(`\nZavrseno! ${TOTAL_DOCUMENTS.toLocaleString()} dokumenata ubaceno za ${elapsed.toFixed(1)}s`);
  console.log(`Prosecna brzina: ${Math.round(TOTAL_DOCUMENTS / elapsed).toLocaleString()} doc/s`);

  const count = await collection.countDocuments({});
  console.log(`Ukupno u kolekciji: ${count.toLocaleString()}`);

  await client.close();
}

seed().catch(console.error);
