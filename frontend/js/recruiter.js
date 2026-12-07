(function () {
    const {
        escapeHtml,
        apiFetch,
        requirePageRole,
        renderNavbar,
        renderFooter,
        formatDate,
        statusBadge,
        showToast
    } = window.JobPortal;

    let myJobs = [];

    function switchTab(tabId) {
        document.querySelectorAll('.tab-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.tab === tabId);
        });
        document.querySelectorAll('.tab-panel').forEach((panel) => {
            panel.style.display = panel.id === tabId ? 'block' : 'none';
        });
    }

    async function loadMyJobs() {
        const data = await apiFetch('/api/jobs/my/listings');
        myJobs = data.jobs || [];

        const totalApplicants = myJobs.reduce((sum, j) => sum + (j.applicant_count || 0), 0);
        const totalShortlisted = myJobs.reduce((sum, j) => sum + (j.shortlisted_count || 0), 0);
        const totalAccepted = myJobs.reduce((sum, j) => sum + (j.accepted_count || 0), 0);

        document.getElementById('statMyJobs').textContent = myJobs.length;
        document.getElementById('statTotalApplicants').textContent = totalApplicants;
        document.getElementById('statShortlisted').textContent = totalShortlisted;
        document.getElementById('statAccepted').textContent = totalAccepted;

        const wrap = document.getElementById('recruiterJobsWrap');
        if (myJobs.length === 0) {
            wrap.innerHTML = `
                <div class="empty-state">
                    <h3>You haven't posted any jobs yet</h3>
                    <p style="margin-bottom:16px;">Create your first job vacancy to start receiving applications.</p>
                    <button type="button" class="btn btn-primary" id="emptyPostBtn">Post Your First Job</button>
                </div>
            `;
            document.getElementById('emptyPostBtn').addEventListener('click', () => switchTab('postJobTab'));
            return;
        }

        wrap.innerHTML = `
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Job Title</th>
                            <th>Location &amp; Type</th>
                            <th>Salary</th>
                            <th>Applicants</th>
                            <th>Deadline</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${myJobs.map((job) => `
                            <tr>
                                <td>
                                    <a href="/job-details.html?id=${job.id}" style="font-weight:700;">${escapeHtml(job.title)}</a>
                                    <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(job.category)} &bull; ${escapeHtml(job.experience_level)}</div>
                                </td>
                                <td>${escapeHtml(job.location)}<br><span style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(job.employment_type)}</span></td>
                                <td>${escapeHtml(job.salary_display)}</td>
                                <td>
                                    <a href="/candidates.html?jobId=${job.id}" class="btn btn-outline btn-sm">
                                        ${job.applicant_count || 0} Applicants
                                    </a>
                                </td>
                                <td>${formatDate(job.deadline)}</td>
                                <td>${statusBadge(job.status)}</td>
                                <td>
                                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                                        <button type="button" class="btn btn-secondary btn-sm edit-job-btn" data-id="${job.id}">Edit</button>
                                        <button type="button" class="btn btn-danger btn-sm delete-job-btn" data-id="${job.id}">Delete</button>
                                    </div>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;

        wrap.querySelectorAll('.edit-job-btn').forEach((btn) => {
            btn.addEventListener('click', () => openEditModal(Number(btn.dataset.id)));
        });

        wrap.querySelectorAll('.delete-job-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                if (!confirm('Delete this job posting? Existing applications for this job will also be removed.')) {
                    return;
                }
                try {
                    await apiFetch(`/api/jobs/${btn.dataset.id}`, { method: 'DELETE' });
                    showToast('Job posting deleted.', 'info');
                    await loadMyJobs();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    }

    function openEditModal(jobId) {
        const job = myJobs.find((j) => j.id === jobId);
        if (!job) return;
        document.getElementById('editJobId').value = job.id;
        document.getElementById('editTitle').value = job.title;
        document.getElementById('editCategory').value = job.category;
        document.getElementById('editStatus').value = job.status;
        document.getElementById('editType').value = job.employment_type;
        document.getElementById('editExperience').value = job.experience_level;
        document.getElementById('editLocation').value = job.location;
        document.getElementById('editDeadline').value = job.deadline;
        document.getElementById('editSalaryMin').value = job.salary_min;
        document.getElementById('editSalaryMax').value = job.salary_max;
        document.getElementById('editSalaryDisplay').value = job.salary_display;
        document.getElementById('editSkills').value = job.required_skills;
        document.getElementById('editQualifications').value = job.qualifications;
        document.getElementById('editDescription').value = job.description;
        document.getElementById('editJobModal').classList.add('open');
    }

    function closeEditModal() {
        document.getElementById('editJobModal').classList.remove('open');
    }

    async function loadCompanyProfile() {
        const data = await apiFetch('/api/companies/my');
        const c = data.company;
        if (!c) return;
        document.getElementById('compName').value = c.name || '';
        document.getElementById('compIndustry').value = c.industry || '';
        document.getElementById('compLocation').value = c.location || '';
        document.getElementById('compSize').value = c.size || '';
        document.getElementById('compWebsite').value = c.website || '';
        document.getElementById('compLogoUrl').value = c.logo_url || '';
        document.getElementById('compDescription').value = c.description || '';
    }

    async function init() {
        const auth = await requirePageRole(['recruiter']);
        if (!auth) return;

        renderNavbar('recruiter', auth);
        renderFooter();
        document.getElementById('recruiterHeading').textContent = `Recruiter Dashboard — ${auth.user.full_name}`;

        // Default deadline 30 days from today
        const defaultDeadline = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
        document.getElementById('jobDeadline').value = defaultDeadline;

        document.querySelectorAll('.tab-btn').forEach((btn) => {
            btn.addEventListener('click', () => switchTab(btn.dataset.tab));
        });

        document.getElementById('closeEditModal').addEventListener('click', closeEditModal);
        document.getElementById('cancelEditBtn').addEventListener('click', closeEditModal);

        document.getElementById('postJobForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const alertBox = document.getElementById('postJobAlert');
            const btn = document.getElementById('postJobBtn');
            alertBox.innerHTML = '';
            btn.disabled = true;
            btn.textContent = 'Publishing...';

            try {
                const payload = {
                    title: document.getElementById('jobTitle').value.trim(),
                    category: document.getElementById('jobCategory').value,
                    employment_type: document.getElementById('jobType').value,
                    experience_level: document.getElementById('jobExperience').value,
                    location: document.getElementById('jobLocation').value.trim(),
                    salary_min: Number(document.getElementById('jobSalaryMin').value),
                    salary_max: Number(document.getElementById('jobSalaryMax').value),
                    salary_display: document.getElementById('jobSalaryDisplay').value.trim(),
                    deadline: document.getElementById('jobDeadline').value,
                    required_skills: document.getElementById('jobSkills').value.trim(),
                    qualifications: document.getElementById('jobQualifications').value.trim(),
                    description: document.getElementById('jobDescription').value.trim()
                };

                await apiFetch('/api/jobs', { method: 'POST', body: payload });
                document.getElementById('postJobForm').reset();
                document.getElementById('jobDeadline').value = defaultDeadline;
                showToast('Job vacancy published!');
                await loadMyJobs();
                switchTab('jobsTab');
            } catch (err) {
                alertBox.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
            } finally {
                btn.disabled = false;
                btn.textContent = 'Publish Job Vacancy';
            }
        });

        document.getElementById('editJobForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const jobId = document.getElementById('editJobId').value;
            try {
                await apiFetch(`/api/jobs/${jobId}`, {
                    method: 'PUT',
                    body: {
                        title: document.getElementById('editTitle').value.trim(),
                        category: document.getElementById('editCategory').value,
                        status: document.getElementById('editStatus').value,
                        employment_type: document.getElementById('editType').value,
                        experience_level: document.getElementById('editExperience').value,
                        location: document.getElementById('editLocation').value.trim(),
                        deadline: document.getElementById('editDeadline').value,
                        salary_min: Number(document.getElementById('editSalaryMin').value),
                        salary_max: Number(document.getElementById('editSalaryMax').value),
                        salary_display: document.getElementById('editSalaryDisplay').value.trim(),
                        required_skills: document.getElementById('editSkills').value.trim(),
                        qualifications: document.getElementById('editQualifications').value.trim(),
                        description: document.getElementById('editDescription').value.trim()
                    }
                });
                closeEditModal();
                showToast('Job updated!');
                await loadMyJobs();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });

        document.getElementById('companyForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const alertBox = document.getElementById('companyAlert');
            alertBox.innerHTML = '';
            try {
                const res = await apiFetch('/api/companies/my', {
                    method: 'PUT',
                    body: {
                        name: document.getElementById('compName').value.trim(),
                        industry: document.getElementById('compIndustry').value.trim(),
                        location: document.getElementById('compLocation').value.trim(),
                        size: document.getElementById('compSize').value.trim(),
                        website: document.getElementById('compWebsite').value.trim(),
                        logo_url: document.getElementById('compLogoUrl').value.trim(),
                        description: document.getElementById('compDescription').value.trim()
                    }
                });
                showToast('Company profile saved!');
                alertBox.innerHTML = `<div class="alert alert-success">${escapeHtml(res.message)}</div>`;
            } catch (err) {
                alertBox.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
            }
        });

        await Promise.all([loadMyJobs(), loadCompanyProfile()]);
    }

    init().catch((err) => showToast(err.message, 'error'));
})();
