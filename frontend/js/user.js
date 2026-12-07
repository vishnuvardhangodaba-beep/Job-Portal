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

    let authState = null;

    async function refreshStats() {
        const auth = await apiFetch('/api/auth/me');
        if (auth.stats) {
            document.getElementById('savedCount').textContent = auth.stats.savedCount ?? 0;
            document.getElementById('appliedCount').textContent = auth.stats.appliedCount ?? 0;
            document.getElementById('shortlistedCount').textContent = auth.stats.shortlistedCount ?? 0;
        }
    }

    function renderJobs(jobs) {
        const container = document.getElementById('jobContainer');
        document.getElementById('availableJobsCount').textContent = jobs.length;

        if (!jobs || jobs.length === 0) {
            container.innerHTML = `
                <div class="empty-state" style="grid-column:1/-1;">
                    <h3>No jobs match your filters</h3>
                    <p>Try clearing some filters or searching with broader keywords.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = jobs.map((job) => {
            const skills = String(job.required_skills || '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
                .slice(0, 4);

            const applyCta = job.has_applied
                ? `<span>${statusBadge(job.application_status)}</span>`
                : `<a href="/apply.html?jobId=${job.id}" class="btn btn-primary btn-sm">Apply Now</a>`;

            return `
                <article class="job-card">
                    <div>
                        <div class="job-card-top">
                            <div class="company-avatar">${escapeHtml(companyInitials(job.company_name))}</div>
                            <div>
                                <a href="/job-details.html?id=${job.id}" class="job-title-link">${escapeHtml(job.title)}</a>
                                <div class="job-company-name">${escapeHtml(job.company_name)} &bull; ${escapeHtml(job.category)}</div>
                            </div>
                        </div>

                        <div class="job-meta" style="margin-top:14px;">
                            <span class="meta-pill">&#128205; ${escapeHtml(job.location)}</span>
                            <span class="meta-pill">&#128338; ${escapeHtml(job.employment_type)}</span>
                            <span class="meta-pill">&#127891; ${escapeHtml(job.experience_level)}</span>
                            <span class="meta-pill salary">&#128176; ${escapeHtml(job.salary_display)}</span>
                        </div>

                        <p class="job-excerpt" style="margin-top:12px;">${escapeHtml(job.description)}</p>

                        <div class="skills-row" style="margin-top:12px;">
                            ${skills.map((s) => `<span class="skill-chip">${escapeHtml(s)}</span>`).join('')}
                        </div>
                    </div>

                    <div class="job-card-actions">
                        <span style="font-size:0.8rem;color:var(--text-subtle);">Deadline: ${formatDate(job.deadline)}</span>
                        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                            <button type="button" class="btn btn-outline btn-sm save-btn" data-id="${job.id}" data-saved="${job.is_saved ? '1' : '0'}">
                                ${job.is_saved ? 'Saved' : 'Save'}
                            </button>
                            <a href="/job-details.html?id=${job.id}" class="btn btn-secondary btn-sm">Details</a>
                            ${applyCta}
                        </div>
                    </div>
                </article>
            `;
        }).join('');

        container.querySelectorAll('.save-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const jobId = btn.dataset.id;
                const saved = btn.dataset.saved === '1';
                try {
                    if (saved) {
                        await apiFetch(`/api/saved-jobs/${jobId}`, { method: 'DELETE' });
                        btn.dataset.saved = '0';
                        btn.textContent = 'Save';
                        showToast('Removed from saved jobs.', 'info');
                    } else {
                        await apiFetch(`/api/saved-jobs/${jobId}`, { method: 'POST' });
                        btn.dataset.saved = '1';
                        btn.textContent = 'Saved';
                        showToast('Job saved!');
                    }
                    await refreshStats();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    }

    async function loadJobs() {
        const params = new URLSearchParams();
        const q = document.getElementById('filterQuery').value.trim();
        const company = document.getElementById('filterCompany').value.trim();
        const location = document.getElementById('filterLocation').value.trim();
        const category = document.getElementById('filterCategory').value;
        const employmentType = document.getElementById('filterType').value;
        const experienceLevel = document.getElementById('filterExperience').value;
        const minSalary = document.getElementById('filterSalary').value;
        const sort = document.getElementById('filterSort').value;

        if (q) params.set('q', q);
        if (company) params.set('company', company);
        if (location) params.set('location', location);
        if (category && category !== 'All') params.set('category', category);
        if (employmentType && employmentType !== 'All') params.set('employment_type', employmentType);
        if (experienceLevel && experienceLevel !== 'All') params.set('experience_level', experienceLevel);
        if (minSalary && minSalary !== '0') params.set('min_salary', minSalary);
        if (sort) params.set('sort', sort);

        const data = await apiFetch(`/api/jobs?${params.toString()}`);
        renderJobs(data.jobs);
    }

    async function init() {
        authState = await requirePageRole(['seeker']);
        if (!authState) return;

        renderNavbar('dashboard', authState);
        renderFooter();
        document.getElementById('welcomeHeading').textContent = `Welcome, ${authState.user.full_name}`;

        const form = document.getElementById('jobFilterForm');
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            loadJobs().catch((err) => showToast(err.message, 'error'));
        });

        ['filterCategory', 'filterType', 'filterExperience', 'filterSalary', 'filterSort'].forEach((id) => {
            document.getElementById(id).addEventListener('change', () => {
                loadJobs().catch((err) => showToast(err.message, 'error'));
            });
        });

        document.getElementById('clearFiltersBtn').addEventListener('click', () => {
            form.reset();
            loadJobs().catch((err) => showToast(err.message, 'error'));
        });

        await Promise.all([refreshStats(), loadJobs()]);
    }

    init().catch((err) => showToast(err.message, 'error'));
})();
