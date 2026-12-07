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

    function switchTab(tabId) {
        document.querySelectorAll('.tab-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.tab === tabId);
        });
        document.querySelectorAll('.tab-panel').forEach((panel) => {
            panel.style.display = panel.id === tabId ? 'block' : 'none';
        });
    }

    async function loadStats() {
        const data = await apiFetch('/api/admin/stats');
        const s = data.stats;
        document.getElementById('adminTotalUsers').textContent = s.totalUsers;
        document.getElementById('adminSeekersSub').textContent = `${s.totalSeekers} Job Seekers`;
        document.getElementById('adminTotalRecruiters').textContent = s.totalRecruiters;
        document.getElementById('adminCompaniesSub').textContent = `${s.totalCompanies} Registered Companies`;
        document.getElementById('adminTotalJobs').textContent = s.totalJobs;
        document.getElementById('adminOpenJobsSub').textContent = `${s.openJobs} Open Vacancies`;
        document.getElementById('adminTotalApps').textContent = s.totalApplications;
        document.getElementById('adminAppsSub').textContent = `${s.acceptedApplications} Accepted / ${s.shortlistedApplications} Shortlisted`;
    }

    async function loadUsers() {
        const q = document.getElementById('adminUserSearch').value.trim();
        const role = document.getElementById('adminUserRole').value;
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (role && role !== 'All') params.set('role', role);

        const data = await apiFetch(`/api/admin/users?${params.toString()}`);
        const users = data.users || [];
        const wrap = document.getElementById('adminUsersWrap');

        if (users.length === 0) {
            wrap.innerHTML = `<div class="empty-state"><h3>No users match your filter</h3></div>`;
            return;
        }

        wrap.innerHTML = `
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>User</th>
                            <th>Email</th>
                            <th>Role</th>
                            <th>Company / Location</th>
                            <th>Status</th>
                            <th>Joined</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${users.map((u) => `
                            <tr>
                                <td>
                                    <strong>${escapeHtml(u.full_name)}</strong>
                                    <div style="font-size:0.82rem;color:var(--text-muted);">@${escapeHtml(u.username)}</div>
                                </td>
                                <td>${escapeHtml(u.email)}</td>
                                <td><span class="role-tag">${escapeHtml(u.role)}</span></td>
                                <td>${escapeHtml(u.company_name || u.location || '—')}</td>
                                <td>${statusBadge(u.is_active ? 'Active' : 'Inactive')}</td>
                                <td>${formatDate(u.created_at)}</td>
                                <td>
                                    ${u.role === 'admin'
                                        ? '<span style="color:var(--text-subtle);font-size:0.82rem;">Protected</span>'
                                        : `
                                            <div style="display:flex;gap:6px;">
                                                <button type="button" class="btn btn-secondary btn-sm toggle-user-btn" data-id="${u.id}">
                                                    ${u.is_active ? 'Deactivate' : 'Activate'}
                                                </button>
                                                <button type="button" class="btn btn-danger btn-sm delete-user-btn" data-id="${u.id}">Delete</button>
                                            </div>
                                          `}
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;

        wrap.querySelectorAll('.toggle-user-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                try {
                    const res = await apiFetch(`/api/admin/users/${btn.dataset.id}/status`, { method: 'PATCH' });
                    showToast(res.message);
                    await Promise.all([loadUsers(), loadStats()]);
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });

        wrap.querySelectorAll('.delete-user-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                if (!confirm('Permanently delete this user and their associated records?')) return;
                try {
                    await apiFetch(`/api/admin/users/${btn.dataset.id}`, { method: 'DELETE' });
                    showToast('User deleted.', 'info');
                    await Promise.all([loadUsers(), loadStats(), loadAllJobs(), loadAllApplications()]);
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    }

    async function loadAllJobs() {
        const data = await apiFetch('/api/admin/jobs');
        const jobs = data.jobs || [];
        const wrap = document.getElementById('adminJobsWrap');

        if (jobs.length === 0) {
            wrap.innerHTML = `<div class="empty-state"><h3>No job postings found</h3></div>`;
            return;
        }

        wrap.innerHTML = `
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Job Title</th>
                            <th>Company</th>
                            <th>Recruiter</th>
                            <th>Applicants</th>
                            <th>Status</th>
                            <th>Posted</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${jobs.map((j) => `
                            <tr>
                                <td>
                                    <a href="/job-details.html?id=${j.id}" style="font-weight:700;">${escapeHtml(j.title)}</a>
                                    <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(j.category)} &bull; ${escapeHtml(j.location)}</div>
                                </td>
                                <td>${escapeHtml(j.company_name)}</td>
                                <td>${escapeHtml(j.recruiter_name)}<br><span style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(j.recruiter_email)}</span></td>
                                <td>${j.applicant_count || 0}</td>
                                <td>${statusBadge(j.status)}</td>
                                <td>${formatDate(j.posted_date)}</td>
                                <td>
                                    <button type="button" class="btn btn-danger btn-sm remove-job-btn" data-id="${j.id}">Remove</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;

        wrap.querySelectorAll('.remove-job-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                if (!confirm('Remove this job posting from the platform?')) return;
                try {
                    await apiFetch(`/api/admin/jobs/${btn.dataset.id}`, { method: 'DELETE' });
                    showToast('Job posting removed.', 'info');
                    await Promise.all([loadAllJobs(), loadStats(), loadAllApplications()]);
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    }

    async function loadAllApplications() {
        const data = await apiFetch('/api/admin/applications');
        const apps = data.applications || [];
        const wrap = document.getElementById('adminAppsWrap');

        if (apps.length === 0) {
            wrap.innerHTML = `<div class="empty-state"><h3>No applications recorded yet</h3></div>`;
            return;
        }

        wrap.innerHTML = `
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Applicant</th>
                            <th>Job Title</th>
                            <th>Company</th>
                            <th>Applied Date</th>
                            <th>Status</th>
                            <th>Resume</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${apps.map((a) => `
                            <tr>
                                <td>
                                    <strong>${escapeHtml(a.applicant_name)}</strong>
                                    <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(a.applicant_email)}</div>
                                </td>
                                <td><a href="/job-details.html?id=${a.job_id}">${escapeHtml(a.job_title)}</a></td>
                                <td>${escapeHtml(a.company_name)}</td>
                                <td>${formatDate(a.applied_at)}</td>
                                <td>${statusBadge(a.status)}</td>
                                <td><a href="/api/applications/${a.id}/resume" class="btn btn-outline btn-sm">Resume</a></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    async function init() {
        const auth = await requirePageRole(['admin']);
        if (!auth) return;

        renderNavbar('admin', auth);
        renderFooter();

        document.querySelectorAll('.tab-btn').forEach((btn) => {
            btn.addEventListener('click', () => switchTab(btn.dataset.tab));
        });

        document.getElementById('adminUserSearch').addEventListener('input', () => {
            loadUsers().catch((e) => showToast(e.message, 'error'));
        });
        document.getElementById('adminUserRole').addEventListener('change', () => {
            loadUsers().catch((e) => showToast(e.message, 'error'));
        });

        await Promise.all([loadStats(), loadUsers(), loadAllJobs(), loadAllApplications()]);
    }

    init().catch((err) => showToast(err.message, 'error'));
})();
