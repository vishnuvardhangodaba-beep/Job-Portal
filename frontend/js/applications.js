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

    let allApplications = [];
    let currentFilter = 'All';

    function renderApplications() {
        const wrap = document.getElementById('applicationsTableWrap');
        const filtered = currentFilter === 'All'
            ? allApplications
            : allApplications.filter((a) => a.status === currentFilter);

        if (filtered.length === 0) {
            wrap.innerHTML = `
                <div class="empty-state">
                    <h3>No applications ${currentFilter !== 'All' ? `with status "${escapeHtml(currentFilter)}"` : 'submitted yet'}</h3>
                    <p style="margin-bottom:16px;">Apply to open positions and track every update here.</p>
                    <a href="/user.html" class="btn btn-primary">Browse Open Jobs</a>
                </div>
            `;
            return;
        }

        wrap.innerHTML = `
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Job Role</th>
                            <th>Company</th>
                            <th>Applied Date</th>
                            <th>Resume</th>
                            <th>Status</th>
                            <th>Recruiter Notes</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${filtered.map((app) => `
                            <tr>
                                <td>
                                    <a href="/job-details.html?id=${app.job_id}" style="font-weight:700;">${escapeHtml(app.job_title)}</a>
                                    <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(app.job_location)} &bull; ${escapeHtml(app.salary_display)}</div>
                                </td>
                                <td>${escapeHtml(app.company_name)}</td>
                                <td>${formatDate(app.applied_at)}</td>
                                <td>
                                    <a href="/api/applications/${app.id}/resume" class="btn btn-outline btn-sm">Download Resume</a>
                                </td>
                                <td>${statusBadge(app.status)}</td>
                                <td style="max-width:240px;color:var(--text-muted);font-size:0.86rem;">
                                    ${escapeHtml(app.recruiter_notes || '—')}
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    async function init() {
        const auth = await requirePageRole(['seeker']);
        if (!auth) return;
        renderNavbar('applications', auth);
        renderFooter();

        const data = await apiFetch('/api/applications/my');
        allApplications = data.applications || [];
        renderApplications();

        document.querySelectorAll('.status-filter').forEach((btn) => {
            btn.addEventListener('click', () => {
                currentFilter = btn.dataset.status;
                document.querySelectorAll('.status-filter').forEach((b) => {
                    b.className = b === btn ? 'btn btn-primary btn-sm status-filter' : 'btn btn-secondary btn-sm status-filter';
                });
                renderApplications();
            });
        });
    }

    init().catch((err) => showToast(err.message, 'error'));
})();
