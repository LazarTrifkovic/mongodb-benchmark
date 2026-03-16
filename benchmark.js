/**
 * Benchmark za MongoDB pretragu: pronalazenje studenata sa ocenom > 8.
 *
 * Testira:
 * 1. Pretragu BEZ indeksa (COLLSCAN)
 * 2. Pretragu SA indeksom na predmeti.ocena
 * 3. Compound indeks
 * 4. Explain plan za svaki upit
 */

const { MongoClient } = require("mongodb");

// -- Konfiguracija --
const MONGO_URI = "mongodb://localhost:27017";
const DB_NAME = "benchmark_db";
const COLLECTION_NAME = "students";
const NUM_RUNS = 5; // Koliko puta ponavljamo svaki test

async function runQuery(collection, query, projection, label) {
  const times = [];
  let resultCount = 0;

  for (let i = 0; i < NUM_RUNS; i++) {
    const start = performance.now();
    const results = await collection.find(query, { projection }).toArray();
    const elapsed = performance.now() - start;
    times.push(elapsed);
    resultCount = results.length;
  }

  times.sort((a, b) => a - b);
  const avg = times.reduce((s, t) => s + t, 0) / times.length;
  const median = times[Math.floor(times.length / 2)];
  const stdev = Math.sqrt(
    times.reduce((s, t) => s + (t - avg) ** 2, 0) / times.length
  );

  return {
    label,
    count: resultCount,
    min: times[0],
    max: times[times.length - 1],
    avg,
    median,
    stdev,
  };
}

async function getExplain(collection, query) {
  const explain = await collection.find(query).explain("executionStats");
  const winningPlan = explain.queryPlanner?.winningPlan || {};
  const execStats = explain.executionStats || {};

  // stage moze biti na razlicitim mestima zavisno od verzije
  let stage = winningPlan.stage || winningPlan.inputStage?.stage || "N/A";

  return {
    stage,
    docsExamined: execStats.totalDocsExamined ?? "N/A",
    keysExamined: execStats.totalKeysExamined ?? "N/A",
    docsReturned: execStats.nReturned ?? "N/A",
    execTimeMs: execStats.executionTimeMillis ?? "N/A",
  };
}

function printSeparator(title) {
  console.log(`\n${"=".repeat(70)}`);
  console.log(`  ${title}`);
  console.log(`${"=".repeat(70)}\n`);
}

function printTable(headers, rows) {
  // Jednostavan table print
  const colWidths = headers.map((h, i) => {
    const maxData = Math.max(...rows.map((r) => String(r[i]).length));
    return Math.max(h.length, maxData) + 2;
  });

  const sep = colWidths.map((w) => "-".repeat(w)).join("+");
  const formatRow = (row) =>
    row.map((cell, i) => String(cell).padEnd(colWidths[i])).join("|");

  console.log(sep);
  console.log(formatRow(headers));
  console.log(sep);
  rows.forEach((row) => console.log(formatRow(row)));
  console.log(sep);
}

async function benchmark() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();

  const db = client.db(DB_NAME);
  const collection = db.collection(COLLECTION_NAME);

  const totalDocs = await collection.countDocuments({});
  console.log(`Ukupno dokumenata u kolekciji: ${totalDocs.toLocaleString()}`);

  // Definisemo upite
  const queries = [
    {
      label: "predmeti.ocena > 8 (svi sa bar jednom ocenom > 8)",
      query: { "predmeti.ocena": { $gt: 8 } },
      projection: null,
    },
    {
      label: "predmeti.ocena == 10 (svi sa bar jednom desetkom)",
      query: { "predmeti.ocena": 10 },
      projection: null,
    },
    {
      label: "$elemMatch(ocena > 8 AND naziv = Matematika)",
      query: {
        predmeti: { $elemMatch: { ocena: { $gt: 8 }, naziv: "Matematika" } },
      },
      projection: null,
    },
    {
      label: "predmeti.ocena > 8 (samo ime i prezime - projekcija)",
      query: { "predmeti.ocena": { $gt: 8 } },
      projection: { ime: 1, prezime: 1, _id: 0 },
    },
  ];

  const allResults = [];

  // ========================================
  // TEST 1: BEZ INDEKSA
  // ========================================
  printSeparator("TEST 1: BEZ INDEKSA (COLLSCAN)");

  // Uklanjamo sve indekse osim _id
  await collection.dropIndexes();
  console.log("Svi indeksi uklonjeni (osim _id).\n");

  for (const q of queries) {
    const explain = await getExplain(collection, q.query);
    console.log(`Upit: ${q.label}`);
    console.log(
      `  Explain -> stage: ${explain.stage}, docsExamined: ${explain.docsExamined}, keysExamined: ${explain.keysExamined}, execTimeMs: ${explain.execTimeMs}`
    );

    const result = await runQuery(
      collection,
      q.query,
      q.projection,
      q.label
    );
    result.index = "BEZ indeksa";
    result.explainStage = explain.stage;
    result.explainTimeMs = explain.execTimeMs;
    allResults.push(result);

    console.log(`  Rezultati: ${result.count.toLocaleString()} dokumenata`);
    console.log(
      `  Vreme: avg=${result.avg.toFixed(1)}ms, min=${result.min.toFixed(1)}ms, max=${result.max.toFixed(1)}ms\n`
    );
  }

  // ========================================
  // TEST 2: SA INDEKSOM
  // ========================================
  printSeparator("TEST 2: SA INDEKSOM NA predmeti.ocena");

  console.log("Kreiramo indeks na 'predmeti.ocena'...");
  const idxStart = Date.now();
  await collection.createIndex(
    { "predmeti.ocena": 1 },
    { name: "idx_predmeti_ocena" }
  );
  const idxTime = (Date.now() - idxStart) / 1000;
  console.log(`Indeks kreiran za ${idxTime.toFixed(2)}s\n`);

  for (const q of queries) {
    const explain = await getExplain(collection, q.query);
    console.log(`Upit: ${q.label}`);
    console.log(
      `  Explain -> stage: ${explain.stage}, docsExamined: ${explain.docsExamined}, keysExamined: ${explain.keysExamined}, execTimeMs: ${explain.execTimeMs}`
    );

    const result = await runQuery(
      collection,
      q.query,
      q.projection,
      q.label
    );
    result.index = "SA indeksom (predmeti.ocena)";
    result.explainStage = explain.stage;
    result.explainTimeMs = explain.execTimeMs;
    allResults.push(result);

    console.log(`  Rezultati: ${result.count.toLocaleString()} dokumenata`);
    console.log(
      `  Vreme: avg=${result.avg.toFixed(1)}ms, min=${result.min.toFixed(1)}ms, max=${result.max.toFixed(1)}ms\n`
    );
  }

  // ========================================
  // TEST 3: COMPOUND INDEKS
  // ========================================
  printSeparator("TEST 3: SA COMPOUND INDEKSOM (predmeti.naziv, predmeti.ocena)");

  await collection.createIndex(
    { "predmeti.naziv": 1, "predmeti.ocena": 1 },
    { name: "idx_compound_naziv_ocena" }
  );
  console.log("Compound indeks kreiran.\n");

  // Testiramo samo elemMatch upit jer koristi oba polja
  const q = queries[2];
  const explain = await getExplain(collection, q.query);
  console.log(`Upit: ${q.label}`);
  console.log(
    `  Explain -> stage: ${explain.stage}, docsExamined: ${explain.docsExamined}, keysExamined: ${explain.keysExamined}, execTimeMs: ${explain.execTimeMs}`
  );

  const result = await runQuery(collection, q.query, q.projection, q.label);
  result.index = "COMPOUND indeks";
  result.explainStage = explain.stage;
  result.explainTimeMs = explain.execTimeMs;
  allResults.push(result);

  console.log(`  Rezultati: ${result.count.toLocaleString()} dokumenata`);
  console.log(
    `  Vreme: avg=${result.avg.toFixed(1)}ms, min=${result.min.toFixed(1)}ms, max=${result.max.toFixed(1)}ms\n`
  );

  // ========================================
  // SUMARNA TABELA
  // ========================================
  printSeparator("SUMARNI REZULTATI");

  const tableHeaders = [
    "Indeks",
    "Upit",
    "Rezultata",
    "Stage",
    "Avg(ms)",
    "Min(ms)",
    "Max(ms)",
  ];

  const tableRows = allResults.map((r) => [
    r.index,
    r.label.substring(0, 50),
    r.count.toLocaleString(),
    r.explainStage,
    r.avg.toFixed(1),
    r.min.toFixed(1),
    r.max.toFixed(1),
  ]);

  printTable(tableHeaders, tableRows);

  // Poredjenje: speedup
  printSeparator("POREDJENJE BRZINA (speedup)");

  for (let i = 0; i < queries.length; i++) {
    const noIdx = allResults[i];
    const withIdx = allResults[queries.length + i];
    const speedup =
      withIdx.avg > 0 ? (noIdx.avg / withIdx.avg).toFixed(2) : "Inf";

    console.log(`  ${queries[i].label.substring(0, 60)}`);
    console.log(`    Bez indeksa: ${noIdx.avg.toFixed(1)}ms`);
    console.log(`    Sa indeksom: ${withIdx.avg.toFixed(1)}ms`);
    console.log(`    Speedup:     ${speedup}x\n`);
  }

  await client.close();
}

benchmark().catch(console.error);
