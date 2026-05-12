/**
 * Utility to split text into semantically aware logical chunks.
 */

const cleanText = (text) => {
    return text
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
};
  
const chunkText = (text, metadataHeader = "", maxChunkSize = 2000) => {
    if (!text) return [];

    // Normalize and clean up excessive spaces
    const normalizedText = cleanText(text);
    if (!normalizedText) return [];

    const chunks = [];

    // Split by sections (looking for logical break points like headers, tables, double newlines)
    // Here we split heavily on double newlines to emulate "paragraphs" or "sections"
    const paragraphs = normalizedText.split('\n\n');

    let currentChunk = '';
    const MIN_CHUNK_LENGTH = 150; // Try not to make ultra tiny chunks unless it's a standalone
    const MAX_CHUNK_LENGTH = Math.max(maxChunkSize, 500); // settable via config, minimum 500 chars

    for (let i = 0; i < paragraphs.length; i++) {
        let p = paragraphs[i].trim();
        if (!p) continue;

        // If the current paragraph itself exceeds formatting limits, chunk it mathematically as a fallback
        if (p.length > MAX_CHUNK_LENGTH * 1.5) {
            // Push whatever we had so far
            if (currentChunk.trim()) {
                chunks.push(currentChunk.trim());
                currentChunk = '';
            }

            // Split this huge paragraph by single newlines or periods
            const sentences = p.split(/(?<=\.\s)|\n/);
            let hugeChunk = '';
            for (let s of sentences) {
                if (hugeChunk.length + s.length > MAX_CHUNK_LENGTH) {
                    chunks.push(hugeChunk.trim());
                    hugeChunk = s + ' ';
                } else {
                    hugeChunk += s + ' ';
                }
            }
            if (hugeChunk.trim()) chunks.push(hugeChunk.trim());
            continue;
        }

        // Standard grouping logic
        if (currentChunk.length + p.length > MAX_CHUNK_LENGTH && currentChunk.length >= MIN_CHUNK_LENGTH) {
            chunks.push(currentChunk.trim());
            // Carry last 200 chars as overlap so dimension strings at paragraph
            // boundaries are not split across chunks.
            const overlap = currentChunk.length > 200 ? currentChunk.slice(-200).trimStart() : '';
            currentChunk = (overlap ? overlap + '\n\n' : '') + p + '\n\n';
        } else {
            currentChunk += p + '\n\n';
        }
    }

    if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
    }
  
    // Add metadata header to each chunk
    return chunks.map(chunk => metadataHeader ? `${metadataHeader}\n\n${chunk}` : chunk);
};
  
module.exports = {
   chunkText,
   cleanText
};
