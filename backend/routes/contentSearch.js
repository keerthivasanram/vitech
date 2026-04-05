const express = require('express');
const router = express.Router();
const contentSearchController = require('../controllers/contentSearchController');

router.post('/', contentSearchController.searchContent);

module.exports = router;
