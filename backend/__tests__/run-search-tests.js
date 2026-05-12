'use strict';
/**
 * 100 search test cases built from real MongoDB chunk data.
 * Run: node backend/__tests__/run-search-tests.js
 *
 * Calls SearchOrchestrator directly — no HTTP, no auth needed.
 * Each case checks that at least one expectedFile appears in the top results.
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { initDb } = require('../db');
const { parseQueryIntent } = require('../utils/queryParser');
const SearchOrchestrator = require('../services/search/SearchOrchestrator');

// ─── HELPERS ─────────────────────────────────────────────────────────────────

const GREEN  = '\x1b[32m';
const RED    = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN   = '\x1b[36m';
const RESET  = '\x1b[0m';

function pass(id, desc) { console.log(`${GREEN}✓ TC${String(id).padStart(3,'0')}${RESET} ${desc}`); }
function fail(id, desc, got) { console.log(`${RED}✗ TC${String(id).padStart(3,'0')}${RESET} ${desc}\n         Got: ${got}`); }
function skip(id, desc) { console.log(`${YELLOW}~ TC${String(id).padStart(3,'0')}${RESET} ${desc} (SKIP — expectedFiles empty)`); }

// ─── TEST CASES ──────────────────────────────────────────────────────────────
// Fields:
//   id            : 1–100
//   group         : category label
//   query         : raw search string
//   description   : human-readable intent
//   expectedFiles : substring(s) of filename that must appear in top results
//                   (empty array → expect 0 results / edge case)
//   topN          : how deep in result list to check (default 5)
//   expectEmpty   : true → assert results.length === 0

const TEST_CASES = [

  // ══════════════════════════════════════════════════════════════════════════
  // GROUP A — EXACT 3-AXIS mm FORMAT  (TC001–TC015)
  // ══════════════════════════════════════════════════════════════════════════
  { id:1,  group:'A_3D_EXACT_MM', query:'paint booth 5000mm x 1500mm x 4000mm',
    description:'CRI PUMP paint booth exact L×W×H mm',
    expectedFiles:['CRI PUMP PB'] },

  { id:2,  group:'A_3D_EXACT_MM', query:'paint booth 2000mm x 1000mm x 500mm',
    description:'BLIX TOYS paint booth exact L×W×H mm',
    expectedFiles:['BLIX TOYS_PB'] },

  { id:3,  group:'A_3D_EXACT_MM', query:'paint booth 2200mm x 2500mm x 2300mm',
    description:'Baker Hughes paint booth exact L×W×H mm',
    expectedFiles:['Baker Hughes_R3A'] },

  { id:4,  group:'A_3D_EXACT_MM', query:'paint booth 3600mm x 2600mm x 3100mm',
    description:'KOBELCO dry type paint booth exact L×W×H mm',
    expectedFiles:['KOBELCO'] },

  { id:5,  group:'A_3D_EXACT_MM', query:'paint booth 7500mm x 4000mm x 3500mm',
    description:'SynergyFZE paint booth exact L×W×H mm',
    expectedFiles:['SynergyFZE'] },

  { id:6,  group:'A_3D_EXACT_MM', query:'paint booth 8000mm x 4000mm x 3000mm',
    description:'Eco Chimneys blasting+paint system L×W×H mm',
    expectedFiles:['Eco Chimneys'] },

  { id:7,  group:'A_3D_EXACT_MM', query:'paint booth 4000mm x 4000mm x 2500mm',
    description:'SURIN paint booth exact L×W×H mm',
    expectedFiles:['SURIN - R1'] },

  { id:8,  group:'A_3D_EXACT_MM', query:'paint booth 10400mm x 3400mm x 3400mm',
    description:'Techno Gear large paint booth L×W×H mm',
    expectedFiles:['Techno Gear'] },

  { id:9,  group:'A_3D_EXACT_MM', query:'scrubber 1700mm x 700mm x 15300mm',
    description:'C2C tall scrubber exact L×W×H mm',
    expectedFiles:['C2C R1'] },

  { id:10, group:'A_3D_EXACT_MM', query:'dust collector 2400mm x 1700mm x 5500mm',
    description:'MELSS DCS dust collector exact L×W×H mm',
    expectedFiles:['MELSS'] },

  { id:11, group:'A_3D_EXACT_MM', query:'hot air oven 1400mm x 1400mm x 1000mm',
    description:'ZF WABCO batch oven exact L×W×H mm',
    expectedFiles:['ZF WABCO'] },

  { id:12, group:'A_3D_EXACT_MM', query:'hot air oven 1610mm x 1600mm x 1140mm',
    description:'OLG LTD powder coating oven exact L×W×H mm',
    expectedFiles:['OLG LTD'] },

  { id:13, group:'A_3D_EXACT_MM', query:'paint booth 2100mm x 2000mm x 2100mm',
    description:'STM SPA GEARS paint booth exact L×W×H mm',
    expectedFiles:['STM SPA GEARS'] },

  { id:14, group:'A_3D_EXACT_MM', query:'paint booth 3000mm x 2200mm x 2400mm',
    description:'SRINIVASA paint booth exact L×W×H mm',
    expectedFiles:['SRINIVASA'] },

  { id:15, group:'A_3D_EXACT_MM', query:'paint booth 2250mm x 800mm x 2100mm',
    description:'Rabwin paint booth exact L×W×H mm',
    expectedFiles:['Rabwin'] },

  // ══════════════════════════════════════════════════════════════════════════
  // GROUP B — EXACT 3-AXIS m FORMAT  (TC016–TC025)
  // ══════════════════════════════════════════════════════════════════════════
  { id:16, group:'B_3D_EXACT_M', query:'paint booth 5m x 1.5m x 4m',
    description:'CRI PUMP paint booth exact L×W×H in meters',
    expectedFiles:['CRI PUMP PB'] },

  { id:17, group:'B_3D_EXACT_M', query:'paint booth 2m x 1m x 0.5m',
    description:'BLIX TOYS paint booth in meters',
    expectedFiles:['BLIX TOYS_PB'] },

  { id:18, group:'B_3D_EXACT_M', query:'scrubber 1.7m x 0.7m x 15.3m',
    description:'C2C tall scrubber in meters',
    expectedFiles:['C2C R1'] },

  { id:19, group:'B_3D_EXACT_M', query:'paint booth 7.5m x 4m x 3.5m',
    description:'SynergyFZE paint booth in meters',
    expectedFiles:['SynergyFZE'] },

  { id:20, group:'B_3D_EXACT_M', query:'dust collector 2.4m x 1.7m x 5.5m',
    description:'MELSS DCS in meters',
    expectedFiles:['MELSS'] },

  { id:21, group:'B_3D_EXACT_M', query:'paint booth 3m x 2.2m x 2.4m',
    description:'SRINIVASA paint booth in meters',
    expectedFiles:['SRINIVASA'] },

  { id:22, group:'B_3D_EXACT_M', query:'paint booth 4m x 4m x 2.5m',
    description:'SURIN paint booth square base in meters',
    expectedFiles:['SURIN - R1'] },

  { id:23, group:'B_3D_EXACT_M', query:'paint booth 8m x 4m x 3m',
    description:'Eco Chimneys paint system in meters',
    expectedFiles:['Eco Chimneys'] },

  { id:24, group:'B_3D_EXACT_M', query:'hot air oven 1.4m x 1.4m x 1m',
    description:'ZF WABCO batch oven in meters',
    expectedFiles:['ZF WABCO'] },

  { id:25, group:'B_3D_EXACT_M', query:'scrubber 3.9m x 4m x 8.3m',
    description:'MECCANOTECNICA DCS scrubber in meters',
    expectedFiles:['MECCANOTECNICA'] },

  // ══════════════════════════════════════════════════════════════════════════
  // GROUP C — BARE NUMBER FORMULAS — no unit labels  (TC026–TC035)
  // ══════════════════════════════════════════════════════════════════════════
  { id:26, group:'C_BARE_NUMBER', query:'paint booth 5000 x 1500 x 4000',
    description:'CRI PUMP — bare numbers, auto-inferred mm',
    expectedFiles:['CRI PUMP PB'] },

  { id:27, group:'C_BARE_NUMBER', query:'2000 x 1000 x 500',
    description:'BLIX TOYS — dimension-only bare numbers',
    expectedFiles:['BLIX TOYS_PB'] },

  { id:28, group:'C_BARE_NUMBER', query:'paint booth 3600 x 2600 x 3100',
    description:'KOBELCO — bare number formula',
    expectedFiles:['KOBELCO'] },

  { id:29, group:'C_BARE_NUMBER', query:'scrubber 1700 x 700 x 15300',
    description:'C2C tall scrubber — bare numbers',
    expectedFiles:['C2C R1'] },

  { id:30, group:'C_BARE_NUMBER', query:'2400 x 1700 x 5500',
    description:'MELSS DCS — bare numbers, dimension-only',
    expectedFiles:['MELSS'] },

  { id:31, group:'C_BARE_NUMBER', query:'paint booth 7500 x 4000 x 3500',
    description:'SynergyFZE — bare numbers',
    expectedFiles:['SynergyFZE'] },

  { id:32, group:'C_BARE_NUMBER', query:'hot air oven 1400 x 1400 x 1000',
    description:'ZF WABCO batch oven — bare numbers',
    expectedFiles:['ZF WABCO'] },

  { id:33, group:'C_BARE_NUMBER', query:'3000 x 2200 x 2400',
    description:'SRINIVASA — dimension-only bare numbers',
    expectedFiles:['SRINIVASA'] },

  { id:34, group:'C_BARE_NUMBER', query:'paint booth 4000 x 4000 x 2500',
    description:'SURIN — bare number square base',
    expectedFiles:['SURIN - R1'] },

  { id:35, group:'C_BARE_NUMBER', query:'2100 x 2000 x 2100',
    description:'STM SPA GEARS — dimension-only bare numbers',
    expectedFiles:['STM SPA GEARS'] },

  // ══════════════════════════════════════════════════════════════════════════
  // GROUP D — 2-AXIS DIMENSION QUERIES  (TC036–TC045)
  // ══════════════════════════════════════════════════════════════════════════
  { id:36, group:'D_2D_DIMS', query:'paint booth 5000mm x 1500mm',
    description:'CRI PUMP — 2D L×W only',
    expectedFiles:['CRI PUMP PB'] },

  { id:37, group:'D_2D_DIMS', query:'paint booth 600mm x 600mm',
    description:'Square 600mm paint booth (Baker Hughes / Valv Tech / AG)',
    expectedFiles:['Baker Hughes', 'Valv Technologies', 'AG Industries'], topN:8 },

  { id:38, group:'D_2D_DIMS', query:'scrubber 635mm x 635mm',
    description:'C2C Sika Jaipur square scrubber 635mm',
    expectedFiles:['C2C _Sika'] },

  { id:39, group:'D_2D_DIMS', query:'pretreatment 2200mm x 1100mm',
    description:'Ascend pretreatment L×W 2200×1100mm',
    expectedFiles:['Ascend'] },

  { id:40, group:'D_2D_DIMS', query:'dust collector 900mm x 900mm',
    description:'OM ENGG bag filter 900×900mm footprint',
    expectedFiles:['OM ENGG'] },

  { id:41, group:'D_2D_DIMS', query:'paint booth 1000mm x 1100mm',
    description:'GMR AERO TECHNIC 1000×1100mm paint booth',
    expectedFiles:['GMR AERO TECHNIC'] },

  { id:42, group:'D_2D_DIMS', query:'paint booth 1300mm x 1200mm',
    description:'DMN dry paint booth 1300×1200mm footprint',
    expectedFiles:['DMN Paint booth'] },

  { id:43, group:'D_2D_DIMS', query:'pretreatment 600mm x 400mm',
    description:'GROWEL FMS pretreatment 600×400mm',
    expectedFiles:['GROWEL'] },

  { id:44, group:'D_2D_DIMS', query:'scrubber 1700mm x 700mm',
    description:'C2C R1 scrubber 2D footprint',
    expectedFiles:['C2C R1'] },

  { id:45, group:'D_2D_DIMS', query:'paint booth 2250mm x 800mm',
    description:'Rabwin paint booth narrow 2250×800mm',
    expectedFiles:['Rabwin'] },

  // ══════════════════════════════════════════════════════════════════════════
  // GROUP E — SINGLE SIZE HINT + PRODUCT  (TC046–TC055)
  // ══════════════════════════════════════════════════════════════════════════
  { id:46, group:'E_SINGLE_HINT', query:'paint booth 5000mm',
    description:'CRI PUMP — single 5m length hint',
    expectedFiles:['CRI PUMP PB'] },

  { id:47, group:'E_SINGLE_HINT', query:'scrubber 15300mm',
    description:'C2C R1 — extreme 15.3m height hint',
    expectedFiles:['C2C R1'] },

  { id:48, group:'E_SINGLE_HINT', query:'paint booth Yonex',
    description:'Yonex paint booth by company name',
    expectedFiles:['Yonex'] },

  { id:49, group:'E_SINGLE_HINT', query:'dust collector 5500mm',
    description:'MELSS DCS — tall 5.5m height hint',
    expectedFiles:['MELSS'] },

  { id:50, group:'E_SINGLE_HINT', query:'paint booth 12000mm',
    description:'KEY WORDS Surin — 12m length paint booth',
    expectedFiles:['KEY WORDS', 'SURIN'] },

  { id:51, group:'E_SINGLE_HINT', query:'paint booth 10400mm',
    description:'Techno Gear — 10.4m length large booth',
    expectedFiles:['Techno Gear'] },

  { id:52, group:'E_SINGLE_HINT', query:'hot air oven 1400mm',
    description:'ZF WABCO — 1400mm oven dimension hint',
    expectedFiles:['ZF WABCO'] },

  { id:53, group:'E_SINGLE_HINT', query:'paint booth 8000mm',
    description:'Eco Chimneys — 8m length paint system',
    expectedFiles:['Eco Chimneys'] },

  { id:54, group:'E_SINGLE_HINT', query:'scrubber 8300mm',
    description:'MECCANOTECNICA DCS — 8.3m scrubber height',
    expectedFiles:['MECCANOTECNICA'] },

  { id:55, group:'E_SINGLE_HINT', query:'dust collector 2400mm',
    description:'MELSS — 2.4m length hint',
    expectedFiles:['MELSS'] },

  // ══════════════════════════════════════════════════════════════════════════
  // GROUP F — COMPANY + PRODUCT  (TC056–TC065)
  // ══════════════════════════════════════════════════════════════════════════
  { id:56, group:'F_COMPANY_PRODUCT', query:'BLIX paint booth',
    description:'BLIX TOYS paint booth by company name',
    expectedFiles:['BLIX TOYS_PB'] },

  { id:57, group:'F_COMPANY_PRODUCT', query:'Mahindra oven',
    description:'ZF WABCO batch oven for Mahindra',
    expectedFiles:['ZF WABCO'] },

  { id:58, group:'F_COMPANY_PRODUCT', query:'Surin paint booth',
    description:'Surin Automotives paint booth',
    expectedFiles:['SURIN', 'KEY WORDS'] },

  { id:59, group:'F_COMPANY_PRODUCT', query:'Yonex paint booth',
    description:'Yonex compact paint booth',
    expectedFiles:['Yonex'] },

  { id:60, group:'F_COMPANY_PRODUCT', query:'Baker Hughes paint booth',
    description:'Baker Hughes R3A paint booth',
    expectedFiles:['Baker Hughes_R3A'] },

  { id:61, group:'F_COMPANY_PRODUCT', query:'KOBELCO paint booth',
    description:'KOBELCO dry type booth by company',
    expectedFiles:['KOBELCO'] },

  { id:62, group:'F_COMPANY_PRODUCT', query:'CRI PUMP paint booth',
    description:'CRI PUMP paint booth by company',
    expectedFiles:['CRI PUMP PB'] },

  { id:63, group:'F_COMPANY_PRODUCT', query:'GMR AERO paint booth',
    description:'GMR AERO TECHNIC paint booth',
    expectedFiles:['GMR AERO TECHNIC'] },

  { id:64, group:'F_COMPANY_PRODUCT', query:'SynergyFZE paint booth',
    description:'SynergyFZE large outdoor paint booth',
    expectedFiles:['SynergyFZE'] },

  { id:65, group:'F_COMPANY_PRODUCT', query:'Mahindra batch oven 2024',
    description:'Mahindra batch oven with year filter',
    expectedFiles:['ZF WABCO'] },

  // ══════════════════════════════════════════════════════════════════════════
  // GROUP G — PRODUCT + YEAR  (TC066–TC070)
  // ══════════════════════════════════════════════════════════════════════════
  { id:66, group:'G_PRODUCT_YEAR', query:'paint booth 2024',
    description:'All paint booths from 2024',
    expectedFiles:['BLIX TOYS', 'CRI PUMP', 'SURIN', 'Rabwin'], topN:10 },

  { id:67, group:'G_PRODUCT_YEAR', query:'paint booth 2023',
    description:'Paint booths from 2023',
    expectedFiles:['SRINIVASA', 'SynergyFZE', 'STM SPA GEARS'], topN:10 },

  { id:68, group:'G_PRODUCT_YEAR', query:'scrubber 2024',
    description:'Scrubber documents from 2024',
    expectedFiles:['C2C R1'] },

  { id:69, group:'G_PRODUCT_YEAR', query:'dust collector 2023',
    description:'Dust collector from 2023',
    expectedFiles:['OM ENGG'] },

  { id:70, group:'G_PRODUCT_YEAR', query:'hot air oven 2024',
    description:'Hot air oven from 2024',
    expectedFiles:['ZF WABCO'] },

  // ══════════════════════════════════════════════════════════════════════════
  // GROUP H — TOLERANCE QUERIES ±5–15%  (TC071–TC080)
  // ══════════════════════════════════════════════════════════════════════════
  { id:71, group:'H_TOLERANCE', query:'paint booth 5100mm x 1600mm x 4100mm',
    description:'CRI PUMP — within +2% tolerance all axes',
    expectedFiles:['CRI PUMP PB'] },

  { id:72, group:'H_TOLERANCE', query:'paint booth 1950mm x 980mm x 490mm',
    description:'BLIX TOYS — within -2.5% tolerance',
    expectedFiles:['BLIX TOYS_PB'] },

  { id:73, group:'H_TOLERANCE', query:'paint booth 3700mm x 2700mm x 3200mm',
    description:'KOBELCO — within +3% tolerance',
    expectedFiles:['KOBELCO'] },

  { id:74, group:'H_TOLERANCE', query:'scrubber 1800mm x 750mm x 15000mm',
    description:'C2C R1 — within +6%/+7%/-2% tolerance',
    expectedFiles:['C2C R1'] },

  { id:75, group:'H_TOLERANCE', query:'hot air oven 1450mm x 1450mm x 1050mm',
    description:'ZF WABCO — within +3.5% tolerance',
    expectedFiles:['ZF WABCO'] },

  { id:76, group:'H_TOLERANCE', query:'dust collector 2500mm x 1800mm x 5400mm',
    description:'MELSS DCS — within +4%/+6%/-2% tolerance',
    expectedFiles:['MELSS'] },

  { id:77, group:'H_TOLERANCE', query:'paint booth 7800mm x 4100mm x 3600mm',
    description:'SynergyFZE — within +4% tolerance all axes',
    expectedFiles:['SynergyFZE'] },

  { id:78, group:'H_TOLERANCE', query:'paint booth 2200mm x 2100mm x 2100mm',
    description:'STM SPA GEARS — within +5% L, +5% W, exact H',
    expectedFiles:['STM SPA GEARS'] },

  { id:79, group:'H_TOLERANCE', query:'paint booth 3100mm x 2300mm x 2500mm',
    description:'SRINIVASA — within +3%/+5%/+4% tolerance',
    expectedFiles:['SRINIVASA'] },

  { id:80, group:'H_TOLERANCE', query:'paint booth 2300mm x 850mm x 2100mm',
    description:'Rabwin — within +2%/+6%/exact tolerance',
    expectedFiles:['Rabwin'] },

  // ══════════════════════════════════════════════════════════════════════════
  // GROUP I — DOCUMENT TYPE / SPEC KEYWORD QUERIES  (TC081–TC085)
  // ══════════════════════════════════════════════════════════════════════════
  { id:81, group:'I_DOC_TYPE', query:'dry type paint booth',
    description:'Dry type booth — keyword + product match',
    expectedFiles:['KOBELCO', 'DMN Paint booth', 'CRI PUMP'], topN:8 },

  { id:82, group:'I_DOC_TYPE', query:'wet scrubber',
    description:'Wet scrubber spec documents',
    expectedFiles:['MECCANOTECNICA_WET'] },

  { id:83, group:'I_DOC_TYPE', query:'phosphating tank',
    description:'Trident phosphating tank process',
    expectedFiles:['TRIDENT COATING'] },

  { id:84, group:'I_DOC_TYPE', query:'powder coating plant oven',
    description:'OLG powder coating plant with oven',
    expectedFiles:['OLG LTD'] },

  { id:85, group:'I_DOC_TYPE', query:'batch oven',
    description:'Batch oven (ZF WABCO filename explicit)',
    expectedFiles:['ZF WABCO'] },

  // ══════════════════════════════════════════════════════════════════════════
  // GROUP J — COMPOUND QUERIES (company + dims or product + company + size)
  // (TC086–TC095)
  // ══════════════════════════════════════════════════════════════════════════
  { id:86, group:'J_COMPOUND', query:'Surin paint booth 12000mm x 6000mm',
    description:'Surin Automotives 12×6m large paint booth',
    expectedFiles:['KEY WORDS', 'SURIN'] },

  { id:87, group:'J_COMPOUND', query:'BLIX TOYS paint booth 2000mm x 1000mm x 500mm',
    description:'BLIX TOYS exact combined company+dims query',
    expectedFiles:['BLIX TOYS_PB'] },

  { id:88, group:'J_COMPOUND', query:'Mahindra batch oven 1400mm x 1400mm x 1000mm',
    description:'ZF WABCO — company + product + dims combined',
    expectedFiles:['ZF WABCO'] },

  { id:89, group:'J_COMPOUND', query:'ELGI dry type paint booth',
    description:'ELGI project dry type paint booth',
    expectedFiles:['Elgi Equipments', 'ELGI-012'] },

  { id:90, group:'J_COMPOUND', query:'CRI paint booth 5000mm',
    description:'CRI PUMP — company + single size hint',
    expectedFiles:['CRI PUMP PB'] },

  { id:91, group:'J_COMPOUND', query:'fume extraction 600mm x 600mm',
    description:'AG Industries robotic welding fume extraction',
    expectedFiles:['AG Industries'] },

  { id:92, group:'J_COMPOUND', query:'bag filter dust collector 900mm',
    description:'OM ENGG bag filter dust collector 900mm hint',
    expectedFiles:['OM ENGG'] },

  { id:93, group:'J_COMPOUND', query:'MECCANOTECNICA scrubber 3900mm',
    description:'MECCANOTECNICA DCS by company + size hint',
    expectedFiles:['MECCANOTECNICA'] },

  { id:94, group:'J_COMPOUND', query:'Yonex ducting 300mm',
    description:'Yonex ducting work 300mm duct diameter hint',
    expectedFiles:['Yonex _Ducting', 'Yonex 0.9m'] },

  { id:95, group:'J_COMPOUND', query:'powder coating oven 1610mm x 1600mm',
    description:'OLG LTD — powder coating curing oven by size',
    expectedFiles:['OLG LTD'] },

  // ══════════════════════════════════════════════════════════════════════════
  // GROUP K — EDGE CASES & NEGATIVE TESTS  (TC096–TC100)
  // ══════════════════════════════════════════════════════════════════════════
  { id:96, group:'K_EDGE', query:'paint booth 50000mm x 50000mm x 50000mm',
    description:'Out-of-range dimensions — expect 0 results',
    expectedFiles:[], expectEmpty:true },

  { id:97, group:'K_EDGE', query:'paint booth 10mm x 10mm x 10mm',
    description:'Microscopic dimensions — expect 0 results',
    expectedFiles:[], expectEmpty:true },

  { id:98, group:'K_EDGE', query:'nuclear reactor specification',
    description:'Completely unrelated query — expect 0 results',
    expectedFiles:[], expectEmpty:true },

  { id:99, group:'K_EDGE', query:'paint booth 2000mm x 1000mm x 500mm 2024',
    description:'BLIX TOYS — year + exact dims combined',
    expectedFiles:['BLIX TOYS_PB'] },

  { id:100, group:'K_EDGE', query:'pretreatment 316mm x 800mm x 750mm',
    description:'TRIDENT COATING phosphating tank pretreatment size',
    expectedFiles:['TRIDENT COATING'] },
];

// ─── RUNNER ──────────────────────────────────────────────────────────────────

async function runTests() {
  await initDb();
  console.log(`\n${CYAN}══════════════════════════════════════════════════════`);
  console.log(` VITECH SEARCH — 100 Test Cases (real DB data)`);
  console.log(`══════════════════════════════════════════════════════${RESET}\n`);

  const results = { pass:0, fail:0, skip:0 };
  const failures = [];

  // Group header tracking
  let lastGroup = '';

  for (const tc of TEST_CASES) {
    if (tc.group !== lastGroup) {
      console.log(`\n${CYAN}── ${tc.group} ──────────────────────────────────────${RESET}`);
      lastGroup = tc.group;
    }

    const topN = tc.topN || 5;
    let searchResults = [];
    try {
      const intent = parseQueryIntent(tc.query);
      const res = await SearchOrchestrator.executeSearch(
        { query: tc.query, limit: topN + 5, offset: 0 },
        intent
      );
      searchResults = res.results || [];
    } catch (err) {
      fail(tc.id, tc.description, `ERROR: ${err.message}`);
      results.fail++;
      failures.push(tc);
      continue;
    }

    const topFiles = searchResults.slice(0, topN).map(r => r.file_name || r.name || '');

    // Negative / edge case: expect empty
    if (tc.expectEmpty) {
      if (searchResults.length === 0) {
        pass(tc.id, `${tc.description} → ∅ as expected`);
        results.pass++;
      } else {
        fail(tc.id, tc.description, `Expected 0 results, got ${searchResults.length}: ${topFiles.slice(0,3).join(', ')}`);
        results.fail++;
        failures.push(tc);
      }
      continue;
    }

    // Skip cases with no expected files defined
    if (!tc.expectedFiles || tc.expectedFiles.length === 0) {
      skip(tc.id, tc.description);
      results.skip++;
      continue;
    }

    // Check if ANY expectedFile substring matches ANY top-N result filename
    const matched = tc.expectedFiles.some(exp =>
      topFiles.some(f => f.toLowerCase().includes(exp.toLowerCase()))
    );

    if (matched) {
      const hit = topFiles.find(f => tc.expectedFiles.some(e => f.toLowerCase().includes(e.toLowerCase())));
      pass(tc.id, `${tc.description} → ${hit}`);
      results.pass++;
    } else {
      const gotStr = topFiles.slice(0, 3).join(' | ') || '(no results)';
      fail(tc.id, tc.description, `Expected [${tc.expectedFiles.join('|')}], got: ${gotStr}`);
      results.fail++;
      failures.push(tc);
    }
  }

  // Summary
  const total = results.pass + results.fail + results.skip;
  const pct = total > 0 ? Math.round((results.pass / (total - results.skip)) * 100) : 0;
  console.log(`\n${CYAN}══════════════════════════════════════════════════════`);
  console.log(` RESULTS: ${GREEN}${results.pass} passed${RESET} | ${RED}${results.fail} failed${RESET} | ${YELLOW}${results.skip} skipped${RESET} | ${pct}% pass rate`);
  console.log(`${CYAN}══════════════════════════════════════════════════════${RESET}`);

  if (failures.length > 0) {
    console.log(`\n${RED}Failed cases:${RESET}`);
    failures.forEach(f => console.log(`  TC${String(f.id).padStart(3,'0')}: ${f.query} — expected [${(f.expectedFiles||[]).join('|')}]`));
  }

  process.exit(results.fail > 0 ? 1 : 0);
}

runTests().catch(err => { console.error(err); process.exit(1); });
