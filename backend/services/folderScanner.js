const fs = require('fs');
const path = require('path');
const db = require('../db');
const { enqueueDocument } = require('./queueService');

/**
 * Recursively scans a folder and adds supported files to the processing queue.
 * @param {string} folderPath - Path to scan
 * @returns {Promise<{total: number, added: number}>}
 */
const scanFolder = async (folderPath, metadata = {}) => {
  const supportedExtensions = ['.pdf', '.docx', '.doc', '.txt', '.csv', '.xlsx', '.xls', '.pptx', '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.tiff', '.tif', '.svg', '.dwg', '.dxf', '.step', '.stp', '.iges', '.igs', '.stl', '.obj'];
  let totalFiles = 0;
  let addedFiles = 0;
  const database = db.getDb();

  const { client, project, department, author, doc_type, confidentiality, qn, tags } = metadata;
  const tagsArray = Array.isArray(tags) ? tags : (tags ? tags.split(',').map(t => t.trim()) : []);

  const traverse = async (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory()) {
        await traverse(fullPath);
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        if (supportedExtensions.includes(ext)) {
          totalFiles++;
          
          // Fast duplicate check before queuing
          const duplicate = await database.collection('documents').findOne({ name: entry.name });
          if (duplicate) {
              console.log(`[SCANNER] Skipped existing document: ${entry.name}`);
              continue;
          }
          
          // Dispatch to fast RAM Queue
          await enqueueDocument(fullPath, {
            fileName: entry.name,
            client: client || 'Bulk Ingest',
            project: project || 'Server Repository',
            qn: qn || 'AUTO',
            tags: tagsArray
          });
          addedFiles++;
        }
      }
    }
  };

  if (!fs.existsSync(folderPath)) {
    throw new Error(`Folder path does not exist: ${folderPath}`);
  }

  await traverse(folderPath);
  return { totalFiles, addedFiles };
};

/**
 * Recursively scans a folder and groups valid files by extension, without modifying DB.
 * @param {string} folderPath - Path to scan
 * @returns {Promise<{total: number, counts: Object}>}
 */
const previewFolder = async (folderPath) => {
  const supportedExtensions = ['.pdf', '.docx', '.doc', '.txt', '.csv', '.xlsx', '.xls', '.pptx', '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.tiff', '.tif', '.svg', '.dwg', '.dxf', '.step', '.stp', '.iges', '.igs', '.stl', '.obj'];
  let totalFiles = 0;
  const counts = {};

  const traverse = async (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory()) {
        await traverse(fullPath);
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        if (supportedExtensions.includes(ext)) {
          totalFiles++;
          // Group by extension (without dot). Treat related extensions as same if needed, or exact ext.
          const type = ext.substring(1);
          counts[type] = (counts[type] || 0) + 1;
        }
      }
    }
  };

  if (!fs.existsSync(folderPath)) {
    throw new Error(`Folder path does not exist: ${folderPath}`);
  }

  await traverse(folderPath);
  return { totalFiles, counts };
};

module.exports = {
  scanFolder,
  previewFolder
};

