const express = require('express');
const { signup, login, me } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { signupSchema, loginSchema, validateBody } = require('../utils/validators');

const router = express.Router();

router.post('/signup', validateBody(signupSchema), signup);
router.post('/login', validateBody(loginSchema), login);
router.get('/me', authenticate, me);

module.exports = router;
