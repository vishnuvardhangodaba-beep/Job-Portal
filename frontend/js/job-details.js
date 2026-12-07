(function () {
    const {
        escapeHtml,
        apiFetch,
        getAuthState,
        renderNavbar,
        renderFooter,
        companyInitials,
        formatDate,
        statusBadge,
        showToast
    } = window.JobPortal;

    async function init() {
        const auth = await getAuthState().catch(() => ({ authenticated: false, user: null }));
        renderNavbar('jobs', auth);
        renderFooter();

        const backLink = document.getElementById('backLink');
        if (backLink) {
            if (auth.authenticated && auth.user && auth.user.role === 'seeker') {
                backLink.href = '/user.html';
            }
            backLink.addEventListener('click', (e) => {
                if (document.referrer && document.referrer.startsWith(window.location.origin) && window.history.length > 1) {
                    e.preventDefault();
                    window.history.back();
                }
            });
        }

        const params = new URLSearchParams(window.location.search);
        const jobId = params.get('id');
        const container = document.getElementById('jobDetailsContainer');

        if (!jobId) {
            container.innerHTML = `<div class="alert alert-error">Missing job ID. <a href="/index.html">Return to home</a>.</div>`;
            return;
        }

        try {
            const data = await apiFetch(`/api/jobs/${encodeURIComponent(jobId)}`);
            const job = data.job;
            const skills = String(job.required_skills || '').split(',').map((s) => s.trim()).filter(Boolean);

            const isVisitor = !auth.authenticated;
            const isSeeker = auth.authenticated && auth.user.role === 'seeker';

            let actionButtons = '';
            if (isVisitor) {
                const nextUrl = encodeURIComponent(`/apply.html?jobId=${job.id}`);
                actionButtons = `<a href="/login.html?next=${nextUrl}" class="btn btn-primary">Sign In to Apply</a>`;
            } else if (isSeeker) {
                const saveLabel = job.is_saved ? 'Saved (Remove)' : 'Save Job';
                const applyBtn = job.has_applied
                    ? `<span class="meta-pill">Application Status: ${statusBadge(job.application_status)}</span>`
                    : (job.status === 'Open'
                        ? `<a href="/apply.html?jobId=${job.id}" class="btn btn-primary">Apply Now</a>`
                        : `<button class="btn btn-secondary" disabled>Job Closed</button>`);

                actionButtons = `
                    <button type="button" id="saveJobBtn" class="btn btn-outline" data-saved="${job.is_saved ? '1' : '0'}">${saveLabel}</button>
                    ${applyBtn}
                `;
            }

            container.innerHTML = `
                <div class="grid-2" style="grid-template-columns:2fr 1fr;">
                    <div class="card">
                        <div class="job-card-top" style="margin-bottom:18px;">
                            <div class="company-avatar" style="width:60px;height:60px;font-size:1.25rem;">${escapeHtml(companyInitials(job.company_name))}</div>
                            <div>
                                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                                    <h1 style="font-size:1.65rem;">${escapeHtml(job.title)}</h1>
                                    ${statusBadge(job.status)}
                                </div>
                                <p style="color:var(--text-muted);font-size:1rem;margin-top:4px;">${escapeHtml(job.company_name)} &bull; ${escapeHtml(job.location)}</p>
                            </div>
                        </div>

                        <div class="job-meta" style="margin-bottom:22px;">
                            <span class="meta-pill salary">&#128176; ${escapeHtml(job.salary_display)}</span>
                            <span class="meta-pill">&#128338; ${escapeHtml(job.employment_type)}</span>
                            <span class="meta-pill">&#127891; ${escapeHtml(job.experience_level)}</span>
                            <span class="meta-pill">&#128193; ${escapeHtml(job.category)}</span>
                            <span class="meta-pill">&#128197; Deadline: ${formatDate(job.deadline)}</span>
                        </div>

                        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:26px;">
                            ${actionButtons}
                        </div>

                        <h2 style="font-size:1.2rem;margin-bottom:10px;">Job Description</h2>
                        <p style="color:var(--text-muted);white-space:pre-line;margin-bottom:22px;">${escapeHtml(job.description)}</p>

                        <h2 style="font-size:1.2rem;margin-bottom:10px;">Required Skills</h2>
                        <div class="skills-row" style="margin-bottom:22px;">
                            ${skills.map((s) => `<span class="skill-chip">${escapeHtml(s)}</span>`).join('')}
                        </div>

                        <h2 style="font-size:1.2rem;margin-bottom:10px;">Required Qualifications</h2>
                        <p style="color:var(--text-muted);white-space:pre-line;">${escapeHtml(job.qualifications)}</p>
                    </div>

                    <div style="display:flex;flex-direction:column;gap:20px;">
                        <div class="card">
                            <h3 style="margin-bottom:12px;">Job Overview</h3>
                            <p style="margin:8px 0;font-size:0.92rem;"><strong>Posted Date:</strong> ${formatDate(job.posted_date)}</p>
                            <p style="margin:8px 0;font-size:0.92rem;"><strong>Application Deadline:</strong> ${formatDate(job.deadline)}</p>
                            <p style="margin:8px 0;font-size:0.92rem;"><strong>Employment Type:</strong> ${escapeHtml(job.employment_type)}</p>
                            <p style="margin:8px 0;font-size:0.92rem;"><strong>Experience Level:</strong> ${escapeHtml(job.experience_level)}</p>
                            <p style="margin:8px 0;font-size:0.92rem;"><strong>Salary Range:</strong> ${escapeHtml(job.salary_display)}</p>
                        </div>

                        <div class="card">
                            <h3 style="margin-bottom:10px;">About ${escapeHtml(job.company_name)}</h3>
                            <p style="font-size:0.9rem;color:var(--text-muted);margin-bottom:10px;">${escapeHtml(job.company_description || 'Verified hiring company on CareerBridge.')}</p>
                            ${job.company_industry ? `<p style="font-size:0.88rem;margin:6px 0;"><strong>Industry:</strong> ${escapeHtml(job.company_industry)}</p>` : ''}
                            ${job.company_size ? `<p style="font-size:0.88rem;margin:6px 0;"><strong>Company Size:</strong> ${escapeHtml(job.company_size)}</p>` : ''}
                            ${job.company_website ? `<p style="font-size:0.88rem;margin:6px 0;"><a href="${escapeHtml(job.company_website)}" target="_blank" rel="noopener noreferrer">Visit Company Website &rarr;</a></p>` : ''}
                        </div>
                    </div>
                </div>
            `;

            const saveBtn = document.getElementById('saveJobBtn');
            if (saveBtn) {
                saveBtn.addEventListener('click', async () => {
                    const isSaved = saveBtn.dataset.saved === '1';
                    try {
                        if (isSaved) {
                            await apiFetch(`/api/saved-jobs/${job.id}`, { method: 'DELETE' });
                            saveBtn.dataset.saved = '0';
                            saveBtn.textContent = 'Save Job';
                            showToast('Removed from saved jobs.', 'info');
                        } else {
                            await apiFetch(`/api/saved-jobs/${job.id}`, { method: 'POST' });
                            saveBtn.dataset.saved = '1';
                            saveBtn.textContent = 'Saved (Remove)';
                            showToast('Job saved!');
                        }
                    } catch (err) {
                        showToast(err.message, 'error');
                    }
                });
            }
        } catch (err) {
            container.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
        }
    }

    init();
})();
