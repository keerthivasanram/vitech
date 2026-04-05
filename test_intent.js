const { parseQueryIntent } = require('./backend/utils/queryParser');

const query = "2000 m L x 1000 W X 500 mm H";
const intent = parseQueryIntent(query);

console.log("Query:", query);
console.log("Intent:", JSON.stringify(intent, null, 2));

if (intent.isDimensionOnly) {
    console.log("SUCCESS: isDimensionOnly is true");
} else {
    console.log("FAILURE: isDimensionOnly is false");
}
