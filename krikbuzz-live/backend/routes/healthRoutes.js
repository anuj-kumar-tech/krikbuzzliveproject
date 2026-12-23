const express = require('express');
const { getHealth, getHealthDetails } = require('../controllers/healthController');

const router = express.Router();

router.get('/', getHealth);
router.get('/details', getHealthDetails);

module.exports = router;
