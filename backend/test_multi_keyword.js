const db = require('./db');
const SearchOrchestrator = require('./services/search/SearchOrchestrator');
const { parseQueryIntent } = require('./utils/queryParser');

async function runTest() {
  await db.initDb();
  const database = db.getDb();

  console.log("--- Clearing old test data ---");
  await database.collection('documents').deleteMany({ client: "TEST_ROBOTICS" });
  await database.collection('chunks').deleteMany({ file_name: /TEST_TXT/ });
  await database.collection('assets').deleteMany({ fileName: /TEST_CAD/ });
  await database.collection('doc_metadata').deleteMany({ clientName: "TEST_ROBOTICS" });

  console.log("--- Inserting Mock Data ---");

  // 1. A TEXT chunk with 'hydraulics' in search_blob
  await database.collection('documents').insertOne({
    id: 9991,
    original_id: "test1_orig",
    name: "TEST_TXT_Manual.pdf",
    client: "TEST_ROBOTICS",
    date: new Date()
  });
  await database.collection('chunks').insertOne({
    document_id: 9991,
    file_name: "TEST_TXT_Manual.pdf",
    chunk_text: "This paragraph talks about hydraulics.",
    search_blob: "this paragraph talks about hydraulics",
    metadata: { company: "TEST_ROBOTICS" }
  });

  // 2. A CAD asset with 'valve' in keywords
  await database.collection('assets').insertOne({
    fileName: "TEST_CAD_Design.dwg",
    type: "CAD",
    metadata: {
      client: "TEST_ROBOTICS",
      keywords: ["valve", "pump"],
      uploadedAt: new Date()
    },
    search_blob: "test_cad_design.dwg test_robotics valve pump"
  });

  // 3. A doc_metadata record with '500bar'
  await database.collection('doc_metadata').insertOne({
    originalId: 9992,
    fileName: "TEST_TXT_Spec.pdf",
    clientName: "TEST_ROBOTICS",
    keywords: ["cylinder", "500bar"]
  });
  // And its corresponding chunk
  await database.collection('documents').insertOne({
    id: 9992,
    original_id: "test2_orig",
    name: "TEST_TXT_Spec.pdf",
    client: "TEST_ROBOTICS"
  });
  await database.collection('chunks').insertOne({
    document_id: 9992,
    file_name: "TEST_TXT_Spec.pdf",
    chunk_text: "System operates at 500bar.",
    search_blob: "system operates at 500bar cylinder",
    metadata: { company: "TEST_ROBOTICS" }
  });

  console.log("--- Running Search Orchestrator ---");
  const query = "hydraulics valve 500bar";
  console.log(`Query: "${query}"`);

  const intent = parseQueryIntent(query);
  intent.expandedKeywords = ["hydraulics", "valve", "500bar"];

  const results = await SearchOrchestrator.executeSearch({
    query,
    limit: 10,
    offset: 0
  }, intent);

  console.log("\n--- TEST RESULTS ---");
  console.log(`Hits: ${results.results.length}`);
  results.results.forEach((hit, idx) => {
    console.log(`[${idx + 1}] Name: ${hit.name || hit.fileName}`);
    console.log(`    Source: ${hit.isAsset ? 'assets' : 'chunks/documents'}`);
    console.log(`    Score: ${hit.score}`);
    console.log(`    Matched Text / Blob: ${hit.chunk_text}`);
  });

  process.exit(0);
}

runTest().catch(console.error);
