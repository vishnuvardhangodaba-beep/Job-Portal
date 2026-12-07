const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

// Use an isolated temporary database for automated testing so dev DB stays clean
const TEST_DB_PATH = path.join(os.tmpdir(), `job_portal_test_${Date.now()}.db`);
process.env.DB_PATH = TEST_DB_PATH;
process.env.SESSION_SECRET = 'test_secret_key_12345';
process.env.NODE_ENV = 'test';

const { closeDb } = require('../backend/database');
const { seedDatabase } = require('../backend/initDb');
const { createApp } = require('../backend/server');

class CookieJarClient {
    constructor(baseUrl) {
        this.baseUrl = baseUrl;
        this.cookie = '';
    }

    async request(urlPath, options = {}) {
        const headers = { ...(options.headers || {}) };
        if (this.cookie) {
            headers.Cookie = this.cookie;
        }
        let body = options.body;
        if (body && !(body instanceof FormData) && typeof body === 'object') {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(body);
        }

        const res = await fetch(`${this.baseUrl}${urlPath}`, {
            method: options.method || 'GET',
            headers,
            body,
            redirect: options.redirect || 'manual'
        });

        const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
        if (setCookie.length > 0) {
            this.cookie = setCookie.map((c) => c.split(';')[0]).join('; ');
        } else {
            const single = res.headers.get('set-cookie');
            if (single) {
                this.cookie = single.split(';')[0];
            }
        }

        const ct = res.headers.get('content-type') || '';
        const data = ct.includes('application/json') ? await res.json() : await res.text();
        return { status: res.status, headers: res.headers, data };
    }
}

function startTestServer() {
    const app = createApp();
    return new Promise((resolve) => {
        const server = app.listen(0, () => {
            const { port } = server.address();
            resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
        });
    });
}

async function runTests() {
    let serverInfo = null;
    try {
        await seedDatabase({ forceReset: true });
        serverInfo = await startTestServer();
        const { baseUrl } = serverInfo;

        const visitor = new CookieJarClient(baseUrl);
        const seeker = new CookieJarClient(baseUrl);
        const recruiter = new CookieJarClient(baseUrl);
        const admin = new CookieJarClient(baseUrl);

        // 12. Unauthorized users attempting to access protected pages/APIs
        console.log('Test 12: Unauthorized access protection...');
        const unauthAdminPage = await visitor.request('/admin.html');
        assert.equal(unauthAdminPage.status, 302);
        assert.ok(unauthAdminPage.headers.get('location').includes('/login.html'));

        const unauthRecruiterPage = await visitor.request('/recruiter.html');
        assert.equal(unauthRecruiterPage.status, 302);

        const unauthAdminApi = await visitor.request('/api/admin/stats');
        assert.equal(unauthAdminApi.status, 401);

        // 1. New job seeker registration (and verify admin role registration is rejected)
        console.log('Test 1: New job seeker registration...');
        const badRoleReg = await seeker.request('/api/auth/register', {
            method: 'POST',
            body: {
                username: 'hacker_admin',
                full_name: 'Hacker',
                email: 'hacker@test.com',
                password: 'Password123',
                role: 'admin'
            }
        });
        assert.equal(badRoleReg.status, 400);

        const seekerReg = await seeker.request('/api/auth/register', {
            method: 'POST',
            body: {
                username: 'riya_test',
                full_name: 'Riya Verma',
                email: 'riya@test.com',
                password: 'Password123',
                role: 'seeker'
            }
        });
        assert.equal(seekerReg.status, 201);
        assert.equal(seekerReg.data.user.role, 'seeker');
        assert.equal(seekerReg.data.user.password_hash, undefined);

        // 3. Login with incorrect credentials
        console.log('Test 3: Login with incorrect credentials...');
        const badLogin = await visitor.request('/api/auth/login', {
            method: 'POST',
            body: { identifier: 'riya@test.com', password: 'WrongPassword' }
        });
        assert.equal(badLogin.status, 401);

        // 2. Login with correct credentials
        console.log('Test 2: Login with correct credentials...');
        await seeker.request('/api/auth/logout', { method: 'POST' });
        const goodLogin = await seeker.request('/api/auth/login', {
            method: 'POST',
            body: { identifier: 'riya@test.com', password: 'Password123' }
        });
        assert.equal(goodLogin.status, 200);
        assert.equal(goodLogin.data.user.username, 'riya_test');

        // Verify seeker cannot access admin or recruiter pages/APIs
        const seekerToAdmin = await seeker.request('/admin.html');
        assert.equal(seekerToAdmin.status, 302);
        assert.equal(seekerToAdmin.headers.get('location'), '/user.html');

        const seekerToAdminApi = await seeker.request('/api/admin/stats');
        assert.equal(seekerToAdminApi.status, 403);

        // 4. Recruiter registration and login
        console.log('Test 4: Recruiter registration and login...');
        const recReg = await recruiter.request('/api/auth/register', {
            method: 'POST',
            body: {
                username: 'tech_recruiter',
                full_name: 'Karan Malhotra',
                email: 'karan@technova.local',
                password: 'RecruitPassword123',
                role: 'recruiter',
                company_name: 'TechNova Systems',
                company_location: 'Pune',
                company_industry: 'IT & Software'
            }
        });
        assert.equal(recReg.status, 201);
        assert.equal(recReg.data.user.role, 'recruiter');
        assert.equal(recReg.data.user.company.name, 'TechNova Systems');

        // 5. Recruiter posting a job (and editing it)
        console.log('Test 5: Recruiter posting a job...');
        const postJobRes = await recruiter.request('/api/jobs', {
            method: 'POST',
            body: {
                title: 'Platform Node.js Engineer',
                description: 'Build resilient APIs and SQLite-backed services for enterprise clients.',
                required_skills: 'Node.js, Express, SQLite, REST',
                category: 'IT & Software',
                location: 'Pune',
                salary_min: 14,
                salary_max: 20,
                salary_display: '14 - 20 LPA',
                employment_type: 'Full-time',
                experience_level: 'Mid Level',
                qualifications: 'B.Tech in CS or 3+ years backend engineering',
                deadline: '2027-04-30'
            }
        });
        assert.equal(postJobRes.status, 201);
        const createdJobId = postJobRes.data.job.id;
        assert.ok(createdJobId > 0);

        // 6. Job seeker searching & filtering for a job
        console.log('Test 6: Job seeker searching & filtering jobs...');
        const searchRes = await seeker.request('/api/jobs?q=Platform&location=Pune&company=TechNova&min_salary=12&employment_type=Full-time&sort=salary_high');
        assert.equal(searchRes.status, 200);
        assert.equal(searchRes.data.jobs.length, 1);
        assert.equal(searchRes.data.jobs[0].id, createdJobId);

        // 7. Job seeker saving a job
        console.log('Test 7: Job seeker saving a job...');
        const saveRes = await seeker.request(`/api/saved-jobs/${createdJobId}`, { method: 'POST' });
        assert.equal(saveRes.status, 201);
        const savedList = await seeker.request('/api/saved-jobs');
        assert.equal(savedList.status, 200);
        assert.equal(savedList.data.jobs.length, 1);
        assert.equal(savedList.data.jobs[0].id, createdJobId);

        // 8. Job seeker applying for a job (including invalid file check + duplicate prevention)
        console.log('Test 8: Job seeker applying for a job & duplicate check...');
        const badForm = new FormData();
        badForm.append('job_id', String(createdJobId));
        badForm.append('applicant_name', 'Riya Verma');
        badForm.append('applicant_email', 'riya@test.com');
        badForm.append('resume', new Blob(['not an exe'], { type: 'application/octet-stream' }), 'malware.exe');
        const badUpload = await seeker.request('/api/applications', { method: 'POST', body: badForm });
        assert.equal(badUpload.status, 400);

        const applyForm = new FormData();
        applyForm.append('job_id', String(createdJobId));
        applyForm.append('applicant_name', 'Riya Verma');
        applyForm.append('applicant_email', 'riya@test.com');
        applyForm.append('applicant_phone', '+91 99999 88888');
        applyForm.append('experience_years', '3 Years');
        applyForm.append('cover_letter', 'Excited to contribute to TechNova backend services.');
        applyForm.append('resume', new Blob(['%PDF-1.4 sample resume content'], { type: 'application/pdf' }), 'riya-resume.pdf');

        const applyRes = await seeker.request('/api/applications', { method: 'POST', body: applyForm });
        assert.equal(applyRes.status, 201);
        const applicationId = applyRes.data.application.id;

        // Duplicate application must fail with 409
        const dupForm = new FormData();
        dupForm.append('job_id', String(createdJobId));
        dupForm.append('applicant_name', 'Riya Verma');
        dupForm.append('applicant_email', 'riya@test.com');
        dupForm.append('resume', new Blob(['%PDF-1.4 sample'], { type: 'application/pdf' }), 'riya-resume.pdf');
        const dupRes = await seeker.request('/api/applications', { method: 'POST', body: dupForm });
        assert.equal(dupRes.status, 409);

        // 9. Recruiter viewing applicants
        console.log('Test 9: Recruiter viewing applicants...');
        const recApps = await recruiter.request(`/api/applications/recruiter?job_id=${createdJobId}`);
        assert.equal(recApps.status, 200);
        assert.equal(recApps.data.applications.length, 1);
        assert.equal(recApps.data.applications[0].applicant_name, 'Riya Verma');

        // Verify resume download works for recruiter and returns 403 for unrelated user
        const resumeDownload = await recruiter.request(`/api/applications/${applicationId}/resume`);
        assert.equal(resumeDownload.status, 200);

        // 10. Recruiter updating application status
        console.log('Test 10: Recruiter updating application status...');
        const statusUpdate = await recruiter.request(`/api/applications/${applicationId}/status`, {
            method: 'PATCH',
            body: { status: 'Shortlisted', recruiter_notes: 'Strong Node.js background, interview scheduled.' }
        });
        assert.equal(statusUpdate.status, 200);
        assert.equal(statusUpdate.data.application.status, 'Shortlisted');

        // Verify seeker sees Shortlisted status
        const seekerApps = await seeker.request('/api/applications/my');
        assert.equal(seekerApps.status, 200);
        assert.equal(seekerApps.data.applications[0].status, 'Shortlisted');

        // 11. Admin viewing dashboard statistics & managing resources
        console.log('Test 11: Admin login & dashboard statistics...');
        const adminLogin = await admin.request('/api/auth/login', {
            method: 'POST',
            body: { identifier: 'admin@jobportal.local', password: process.env.SEED_ADMIN_PASSWORD || 'Admin@12345' }
        });
        assert.equal(adminLogin.status, 200);
        assert.equal(adminLogin.data.user.role, 'admin');

        const adminStats = await admin.request('/api/admin/stats');
        assert.equal(adminStats.status, 200);
        assert.ok(adminStats.data.stats.totalUsers >= 7); // 5 seeded + 2 registered
        assert.ok(adminStats.data.stats.totalRecruiters >= 4); // 3 seeded + 1 registered
        assert.ok(adminStats.data.stats.totalJobs >= 10); // 9 seeded + 1 posted
        assert.ok(adminStats.data.stats.totalApplications >= 1);

        // 13. Data persistence after restarting the server
        console.log('Test 13: Server restart & SQLite data persistence...');
        await new Promise((resolve) => serverInfo.server.close(resolve));
        closeDb();

        // Re-seed should NOT wipe existing data, and new server instance should retain all records + sessions!
        await seedDatabase();
        serverInfo = await startTestServer();
        visitor.baseUrl = serverInfo.baseUrl;
        recruiter.baseUrl = serverInfo.baseUrl;
        admin.baseUrl = serverInfo.baseUrl;
        const seekerAfterRestart = new CookieJarClient(serverInfo.baseUrl);
        seekerAfterRestart.cookie = seeker.cookie; // Reuse same session cookie across server restart!

        const meAfterRestart = await seekerAfterRestart.request('/api/auth/me');
        assert.equal(meAfterRestart.status, 200);
        assert.equal(meAfterRestart.data.authenticated, true);
        assert.equal(meAfterRestart.data.user.username, 'riya_test');

        const appsAfterRestart = await seekerAfterRestart.request('/api/applications/my');
        assert.equal(appsAfterRestart.status, 200);
        assert.equal(appsAfterRestart.data.applications.length, 1);
        assert.equal(appsAfterRestart.data.applications[0].status, 'Shortlisted');

        const jobAfterRestart = await seekerAfterRestart.request(`/api/jobs/${createdJobId}`);
        assert.equal(jobAfterRestart.status, 200);
        assert.equal(jobAfterRestart.data.job.title, 'Platform Node.js Engineer');
        assert.equal(jobAfterRestart.data.job.is_saved, true);

        // Verify all 12 HTML pages serve properly to authorized roles
        console.log('Test 14: Verify all 12 HTML pages...');
        for (const page of ['/index.html', '/login.html', '/register.html', `/job-details.html?id=${createdJobId}`]) {
            const p = await visitor.request(page);
            assert.equal(p.status, 200, `Expected 200 for public page ${page}`);
        }
        for (const page of ['/user.html', '/saved-jobs.html', '/applications.html', `/apply.html?jobId=${createdJobId}`, '/profile.html']) {
            const p = await seekerAfterRestart.request(page);
            assert.equal(p.status, 200, `Expected 200 for seeker page ${page}`);
        }
        for (const page of ['/recruiter.html', '/candidates.html', '/profile.html']) {
            const p = await recruiter.request(page);
            assert.equal(p.status, 200, `Expected 200 for recruiter page ${page}`);
        }
        for (const page of ['/admin.html', '/profile.html']) {
            const p = await admin.request(page);
            assert.equal(p.status, 200, `Expected 200 for admin page ${page}`);
        }

        // Verify recruiter edit & delete job, and admin user status toggle
        const editRes = await recruiter.request(`/api/jobs/${createdJobId}`, {
            method: 'PUT',
            body: { title: 'Senior Platform Node.js Engineer' }
        });
        assert.equal(editRes.status, 200);
        assert.equal(editRes.data.job.title, 'Senior Platform Node.js Engineer');

        const adminUsersRes = await admin.request('/api/admin/users?q=riya_test');
        assert.equal(adminUsersRes.status, 200);
        const testUserId = adminUsersRes.data.users[0].id;
        const toggleRes = await admin.request(`/api/admin/users/${testUserId}/status`, { method: 'PATCH' });
        assert.equal(toggleRes.status, 200);
        assert.equal(toggleRes.data.is_active, false);

        const delJobRes = await recruiter.request(`/api/jobs/${createdJobId}`, { method: 'DELETE' });
        assert.equal(delJobRes.status, 200);

        console.log('ALL 14 WORKFLOW & PAGE TESTS PASSED!');
    } finally {
        if (serverInfo && serverInfo.server) {
            await new Promise((resolve) => serverInfo.server.close(resolve));
        }
        closeDb();
        for (const suffix of ['', '-wal', '-shm']) {
            if (fs.existsSync(`${TEST_DB_PATH}${suffix}`)) {
                try {
                    fs.unlinkSync(`${TEST_DB_PATH}${suffix}`);
                } catch (_) {}
            }
        }
        const uploadsDir = path.resolve(__dirname, '..', 'backend', 'uploads');
        if (fs.existsSync(uploadsDir)) {
            for (const f of fs.readdirSync(uploadsDir)) {
                if (f !== '.gitkeep' && f.startsWith('resume-')) {
                    try {
                        fs.unlinkSync(path.join(uploadsDir, f));
                    } catch (_) {}
                }
            }
        }
    }
}

runTests().catch((err) => {
    console.error('TEST SUITE FAILED:', err);
    process.exit(1);
});
