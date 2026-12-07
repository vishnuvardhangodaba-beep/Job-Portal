const express = require('express');
const router = express.Router();
const savedJobController = require('../controllers/savedJobController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.get('/', requireAuth, requireRole('seeker'), savedJobController.getSavedJobs);
router.post('/:jobId', requireAuth, requireRole('seeker'), savedJobController.saveJob);
router.delete('/:jobId', requireAuth, requireRole('seeker'), savedJobController.unsaveJob);

module.exports = router;
