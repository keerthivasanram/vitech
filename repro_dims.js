const { parseDimensions } = require('./backend/services/dimensionExtractor');

const text = ": 2000 m L x 1000 W X 500 mm H ,";
const result = parseDimensions(text);

console.log("Input Text:", text);
console.log("Result:", JSON.stringify(result, null, 2));

if (result && result.dimension_type === '3D') {
    console.log("✅ SUCCESS: 3D Dimension Detected");
} else {
    console.log("❌ FAILURE: 3D Dimension NOT Detected or type is", result?.dimension_type);
}
