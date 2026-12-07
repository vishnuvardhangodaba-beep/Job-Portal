const express = require('express');
const router = express.Router();
const applicationController = require('../controllers/applicationController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { uploadResume } = require('../middleware/upload');

router.post(
    '/',
    requireAuth,
    requireRole('seeker'),
    uploadResume.single('resume'),
    applicationController.applyForJob
);
router.get('/my', requireAuth, requireRole('seeker'), applicationController.getMyApplications);
router.get('/recruiter', requireAuth, requireRole('recruiter'), applicationController.getRecruiterApplications);
router.patch('/:id/status', requireAuth, requireRole('recruiter', 'admin'), applicationController.updateApplicationStatus);
router.get('/:id/resume', requireAuth, applicationController.downloadResume);

module.exports = router;
