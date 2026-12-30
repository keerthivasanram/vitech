# Vitech · Industrial document search

Engineering and sales teams often know a client name or quotation number but cannot recall the folder containing the related drawing. This project gives them a way to locate documents and associated assets using project context and searchable text.

## Recover a quotation and its drawing

1. Upload a sample text document and a CAD drawing with the same project and quotation number. Include a distinctive phrase inside the text document.
2. The worker selects a processing path by file type. Text goes through extraction, splitting into smaller passages, embedding and storage. CAD files and images are recorded as assets using metadata.
3. Search for the phrase to locate the text document. Use the shared project details to find the related drawing, then open the original file to check its contents and revision.

## Why file type affects results

A drawing can be registered successfully even though words inside it are unavailable to text search. Useful filenames, tags and quotation numbers are therefore especially important for CAD and image assets. The worker can also finish an unsupported job with a skipped phase.

## Suggested demo

Compare two searches using the same sample files. First search for a phrase found only inside the document, then use the shared quotation number. If an asset is missing, inspect its processing phase and metadata before changing the search query.

## Scope and limitations

The local worker uses an in-memory queue. Restart recovery needs separate testing. Metadata indexing does not establish that the system reads CAD geometry or identifies the latest approved revision.

## Explore the implementation

- [Upload handling](backend/routes/upload.js)
- [File type decisions](backend/workers/processWorker.js)
- [Search implementation](backend/routes/search.js)

[Return to the README](README.md)
