(function () {
    const { escapeHtml, apiFetch, getAuthState, renderNavbar, renderFooter, companyInitials, formatDate, showToast } = window.JobPortal;

    let currentAuth = null;

    const categoryIcons = {
        'IT & Software': '&#128187;',
        'Design': '&#127912;',
        'Data Science': '&#128202;',
        'Marketing': '&#128227;',
        'Finance': '&#128176;',
        'Operations': '&#9881;'
    };

    function renderJobCards(jobs) {
        const grid = document.getElementById('featuredJobsGrid');
        if (!jobs || jobs.length === 0) {
            grid.innerHTML = `
                <div class="empty-state" style="grid-column:1/-1;">
                    <h3>No matching jobs found</h3>
                    <p>Try adjusting your search keywords or location.</p>
                </div>
            `;
            return;
        }

        const isSeeker = currentAuth && currentAuth.authenticated && currentAuth.user.role === 'seeker';

        grid.innerHTML = jobs.map((job) => {
            const skills = String(job.required_skills || '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
                .slice(0, 4);

            return `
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
                        <div class="skills-row" style="margin-top:12px;">
                            ${skills.map((sk) => `<span class="skill-chip">${escapeHtml(sk)}</span>`).join('')}
                        </div>
                    </div>
                    <div class="job-card-actions">
                        <span style="font-size:0.8rem;color:var(--text-subtle);">Posted ${formatDate(job.posted_date)}</span>
                        <div style="display:flex;gap:8px;">
                            ${isSeeker ? `<button type="button" class="btn btn-outline btn-sm save-toggle-btn" data-id="${job.id}" data-saved="${job.is_saved ? '1' : '0'}">${job.is_saved ? 'Saved' : 'Save'}</button>` : ''}
                            <a href="/job-details.html?id=${job.id}" class="btn btn-primary btn-sm">View Details</a>
                        </div>
                    </div>
                </article>
            `;
        }).join('');

        grid.querySelectorAll('.save-toggle-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const jobId = btn.dataset.id;
                const isSaved = btn.dataset.saved === '1';
                try {
                    if (isSaved) {
                        await apiFetch(`/api/saved-jobs/${jobId}`, { method: 'DELETE' });
                        btn.dataset.saved = '0';
                        btn.textContent = 'Save';
                        showToast('Removed from saved jobs.', 'info');
                    } else {
                        await apiFetch(`/api/saved-jobs/${jobId}`, { method: 'POST' });
                        btn.dataset.saved = '1';
                        btn.textContent = 'Saved';
                        showToast('Job saved to your dashboard!');
                    }
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });
    }

    async function loadLandingJobs(filters = {}) {
        const params = new URLSearchParams();
        if (filters.q) params.set('q', filters.q);
        if (filters.location) params.set('location', filters.location);
        if (filters.category) params.set('category', filters.category);
        if (filters.company) params.set('company', filters.company);
        if (filters.featured) params.set('featured', '1');

        const data = await apiFetch(`/api/jobs?${params.toString()}`);
        renderJobCards(data.jobs);
    }

    async function loadPublicStats() {
        const data = await apiFetch('/api/jobs/stats/public');
        const { stats, categories, topCompanies } = data;

        document.getElementById('statOpenJobs').textContent = stats.openJobs;
        document.getElementById('statCompanies').textContent = stats.totalCompanies;
        document.getElementById('statSeekers').textContent = stats.totalSeekers;
        document.getElementById('statApplications').textContent = stats.totalApplications;

        const catGrid = document.getElementById('categoriesGrid');
        catGrid.innerHTML = categories.map((cat) => `
            <div class="category-card" data-category="${escapeHtml(cat.category)}">
                <div>
                    <div style="font-weight:700;color:var(--text);">${escapeHtml(cat.category)}</div>
                    <div style="font-size:0.84rem;color:var(--text-muted);">${cat.job_count} open ${cat.job_count === 1 ? 'role' : 'roles'}</div>
                </div>
                <div class="category-icon">${categoryIcons[cat.category] || '&#128188;'}</div>
            </div>
        `).join('');

        catGrid.querySelectorAll('.category-card').forEach((card) => {
            card.addEventListener('click', () => {
                const category = card.dataset.category;
                document.getElementById('jobsSectionHeading').textContent = `${category} Jobs`;
                document.getElementById('jobsSectionSub').textContent = `Showing open positions in ${category}`;
                document.getElementById('resetLandingFilterBtn').style.display = 'inline-flex';
                loadLandingJobs({ category });
                document.getElementById('featured-jobs').scrollIntoView({ behavior: 'smooth' });
            });
        });

        const compGrid = document.getElementById('companiesGrid');
        compGrid.innerHTML = topCompanies.map((c) => `
            <div class="card">
                <div style="display:flex;align-items:center;gap:14px;margin-bottom:12px;">
                    <div class="company-avatar">${escapeHtml(companyInitials(c.name))}</div>
                    <div>
                        <h3 style="font-size:1.08rem;">${escapeHtml(c.name)}</h3>
                        <div style="font-size:0.85rem;color:var(--text-muted);">${escapeHtml(c.industry || 'Technology')} &bull; ${escapeHtml(c.location || 'India')}</div>
                    </div>
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px;">
                    <span class="meta-pill salary">${c.open_jobs_count} Open ${c.open_jobs_count === 1 ? 'Job' : 'Jobs'}</span>
                    <button type="button" class="btn btn-outline btn-sm company-filter-btn" data-company="${escapeHtml(c.name)}">View Roles</button>
                </div>
            </div>
        `).join('');

        compGrid.querySelectorAll('.company-filter-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const company = btn.dataset.company;
                document.getElementById('jobsSectionHeading').textContent = `Jobs at ${company}`;
                document.getElementById('jobsSectionSub').textContent = `Open vacancies posted by ${company}`;
                document.getElementById('resetLandingFilterBtn').style.display = 'inline-flex';
                loadLandingJobs({ company });
                document.getElementById('featured-jobs').scrollIntoView({ behavior: 'smooth' });
            });
        });
    }

    async function init() {
        try {
            currentAuth = await getAuthState();
        } catch (_) {
            currentAuth = { authenticated: false, user: null };
        }
        renderNavbar('home', currentAuth);
        renderFooter();

        const exploreBtn = document.getElementById('exploreAllBtn');
        if (exploreBtn) {
            if (currentAuth && currentAuth.authenticated && currentAuth.user.role !== 'seeker') {
                exploreBtn.href = currentAuth.user.role === 'recruiter' ? '/recruiter.html' : '/admin.html';
                exploreBtn.textContent = 'Go to Dashboard →';
            } else if (!currentAuth || !currentAuth.authenticated) {
                exploreBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    document.getElementById('jobsSectionHeading').textContent = 'All Open Job Listings';
                    document.getElementById('jobsSectionSub').textContent = 'Showing every active vacancy across CareerBridge';
                    document.getElementById('resetLandingFilterBtn').style.display = 'inline-flex';
                    loadLandingJobs({});
                });
            }
        }

        const searchForm = document.getElementById('heroSearchForm');
        const resetBtn = document.getElementById('resetLandingFilterBtn');

        searchForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const q = document.getElementById('heroQuery').value.trim();
            const location = document.getElementById('heroLocation').value.trim();
            document.getElementById('jobsSectionHeading').textContent = q || location ? 'Search Results' : 'All Open Jobs';
            document.getElementById('jobsSectionSub').textContent = `Filtered by ${q || 'all roles'} in ${location || 'all locations'}`;
            resetBtn.style.display = 'inline-flex';
            loadLandingJobs({ q, location });
            document.getElementById('featured-jobs').scrollIntoView({ behavior: 'smooth' });
        });

        resetBtn.addEventListener('click', () => {
            document.getElementById('heroQuery').value = '';
            document.getElementById('heroLocation').value = '';
            document.getElementById('jobsSectionHeading').textContent = 'Featured Job Listings';
            document.getElementById('jobsSectionSub').textContent = 'Hand-picked roles from leading employers';
            resetBtn.style.display = 'none';
            loadLandingJobs({ featured: true });
        });

        await Promise.all([loadPublicStats(), loadLandingJobs({ featured: true })]);
    }

    init().catch((err) => console.error('Landing init error:', err));
})();
