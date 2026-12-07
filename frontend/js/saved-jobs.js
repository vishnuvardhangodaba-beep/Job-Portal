(function () {
    const {
        escapeHtml,
        apiFetch,
        requirePageRole,
        renderNavbar,
        renderFooter,
        companyInitials,
        formatDate,
        statusBadge,
        showToast
    } = window.JobPortal;

    async function loadSavedJobs() {
        const container = document.getElementById('savedJobsContainer');
        const data = await apiFetch('/api/saved-jobs');
        const jobs = data.jobs || [];

        if (jobs.length === 0) {
            container.innerHTML = `
                <div class="empty-state" style="grid-column:1/-1;">
                    <h3>No saved jobs yet</h3>
                    <p style="margin-bottom:16px;">Bookmark jobs while browsing to quickly compare and apply later.</p>
                    <a href="/user.html" class="btn btn-primary">Explore Jobs</a>
                </div>
            `;
            return;
        }

        container.innerHTML = jobs.map((job) => `
            <article class="job-card">
                <div>
                    <div class="job-card-top">
                        <div class="company-avatar">${escapeHtml(companyInitials(job.company_name))}</div>
                        <div>
                            <a href="/job-details.html?id=${job.id}" class="job-title-link">${escapeHtml(job.title)}</a>
                            <div class="job-company-name">${escapeHtml(job.company_name)}</div>
                        </div>
                    </div>
                    <div class="job-meta" style="margin-top:14px;">
                        <span class="meta-pill">&#128205; ${escapeHtml(job.location)}</span>
                        <span class="meta-pill">&#128338; ${escapeHtml(job.employment_type)}</span>
                        <span class="meta-pill salary">&#128176; ${escapeHtml(job.salary_display)}</span>
                    </div>
                    <p class="job-excerpt" style="margin-top:12px;">${escapeHtml(job.description)}</p>
                </div>
                <div class="job-card-actions">
                    <span style="font-size:0.8rem;color:var(--text-subtle);">Saved ${formatDate(job.saved_at)}</span>
                    <div style="display:flex;gap:8px;align-items:center;">
                        <button type="button" class="btn btn-secondary btn-sm remove-saved-btn" data-id="${job.id}">Remove</button>
                        ${job.has_applied
                            ? statusBadge(job.application_status)
                            : `<a href="/apply.html?jobId=${job.id}" class="btn btn-primary btn-sm">Apply Now</a>`}
                    </div>
                </div>
            </article>
        `).join('');

        container.querySelectorAll('.remove-saved-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                try {
                    await apiFetch(`/api/saved-jobs/${btn.dataset.id}`, { method: 'DELETE' });
                    showToast('Removed from saved jobs.', 'info');
                    await loadSavedJobs();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    }

    async function init() {
        const auth = await requirePageRole(['seeker']);
        if (!auth) return;
        renderNavbar('saved', auth);
        renderFooter();
        await loadSavedJobs();
    }

    init().catch((err) => showToast(err.message, 'error'));
})();
