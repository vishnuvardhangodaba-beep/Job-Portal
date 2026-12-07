const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { requireAuth } = require('../middleware/auth');
const { uploadResume } = require('../middleware/upload');

router.get('/profile', requireAuth, userController.getProfile);
router.put('/profile', requireAuth, uploadResume.single('resume'), userController.updateProfile);
router.put('/password', requireAuth, userController.changePassword);
router.get('/profile/resume', requireAuth, userController.downloadProfileResume);

module.exports = router;
