const express = require('express');
const router = express.Router();
const jobController = require('../controllers/jobController');
const { requireAuth, optionalAuth, requireRole } = require('../middleware/auth');

router.get('/', optionalAuth, jobController.listJobs);
router.get('/stats/public', jobController.getPublicStats);
router.get('/my/listings', requireAuth, requireRole('recruiter'), jobController.getRecruiterJobs);
router.get('/:id', optionalAuth, jobController.getJobById);
router.post('/', requireAuth, requireRole('recruiter'), jobController.createJob);
router.put('/:id', requireAuth, requireRole('recruiter', 'admin'), jobController.updateJob);
router.delete('/:id', requireAuth, requireRole('recruiter', 'admin'), jobController.deleteJob);

module.exports = router;
