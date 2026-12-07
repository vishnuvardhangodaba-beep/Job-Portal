const express = require('express');
const router = express.Router();
const companyController = require('../controllers/companyController');
const { requireAuth, requireRole } = require('../middleware/auth');

router.get('/', companyController.listCompanies);
router.get('/my', requireAuth, requireRole('recruiter'), companyController.getMyCompany);
router.put('/my', requireAuth, requireRole('recruiter'), companyController.upsertMyCompany);

module.exports = router;
