'use strict';
const { extractDimensions } = require('../services/dimensionExtractor.v2');

const tests = [
    // Cases from the plan
    { text: '4.00 (L) x 4.00 (D) x 2.9 meters (H)', desc: 'labeled L/D/H form' },
    { text: '4m (L) X 4m (D) X 2.5m (H)',           desc: 'SURIN form' },
    { text: 'height 2.9 meter',                     desc: 'reverse-labeled height' },
    { text: 'Ø225mm',                                desc: 'diameter Ø prefix' },
    { text: 'dia 225',                               desc: 'dia keyword' },
    { text: 'thickness 2mm',                         desc: 'reverse-labeled thickness' },
    { text: '2 mm thk',                              desc: 'mm thk specialty' },
    { text: '500 NB',                                desc: 'NB specialty' },
    { text: 'DN200 pipe',                            desc: 'DN specialty' },
    { text: '12" OD',                                desc: 'imperial inches' },
    { text: '500 x 400 duct',                        desc: 'two-axis bare numbers' },
    { text: '4m x 4m x 2.5m',                        desc: 'three-axis clean' },
    { text: 'booth dimensions 4×2×3m; wall thickness 2mm; duct OD 225mm', desc: 'multiple dims one fragment' },
    // Edge cases
    { text: 'no dimensions here',                    desc: 'empty / no match' },
    { text: 'phone +91-9444057133',                  desc: 'numbers in non-dim context' },
    { text: 'Hub 5',                                 desc: 'single-letter not enclosed (should NOT match)' },
    { text: '5 (H)',                                 desc: 'single-letter enclosed (should match)' },
];

for (const t of tests) {
    const r = extractDimensions(t.text);
    console.log('\n-- ' + t.desc + ' --');
    console.log('   "' + t.text + '"');
    if (r.dimensions.length === 0) {
        console.log('   (no dims)');
        continue;
    }
    for (const d of r.dimensions) {
        console.log('   ' + d.role.padEnd(10) + ' = ' + d.value_mm + 'mm (raw "' + d.raw_text + '" conf=' + d.confidence + ')');
    }
}
