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

    let applications = [];

    function openCandidateModal(appId) {
        const app = applications.find((a) => a.id === appId);
        if (!app) return;

        document.getElementById('candModalName').textContent = app.applicant_name;
        document.getElementById('candModalBody').innerHTML = `
            <p style="margin:6px 0;"><strong>Applied For:</strong> ${escapeHtml(app.job_title)}</p>
            <p style="margin:6px 0;"><strong>Email:</strong> ${escapeHtml(app.applicant_email)}</p>
            <p style="margin:6px 0;"><strong>Phone:</strong> ${escapeHtml(app.applicant_phone || 'Not provided')}</p>
            <p style="margin:6px 0;"><strong>Experience:</strong> ${escapeHtml(app.experience_years || 'Not specified')}</p>
            <p style="margin:6px 0;"><strong>Headline:</strong> ${escapeHtml(app.candidate_headline || '—')}</p>
            <p style="margin:6px 0;"><strong>Skills:</strong> ${escapeHtml(app.candidate_skills || '—')}</p>
            ${app.portfolio_url ? `<p style="margin:6px 0;"><strong>Portfolio:</strong> <a href="${escapeHtml(app.portfolio_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(app.portfolio_url)}</a></p>` : ''}
            <p style="margin:12px 0;"><strong>Cover Letter:</strong></p>
            <div style="background:var(--surface-muted);padding:12px;border-radius:var(--radius-sm);border:1px solid var(--border);white-space:pre-line;font-size:0.9rem;margin-bottom:16px;">
                ${escapeHtml(app.cover_letter || 'No cover letter submitted.')}
            </div>
            <div style="margin-bottom:16px;">
                <a href="/api/applications/${app.id}/resume" class="btn btn-outline btn-sm">Download Resume (${escapeHtml(app.resume_original_name)})</a>
            </div>
            <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;">
            <form id="modalStatusForm">
                <div class="form-group">
                    <label for="modalStatusSelect">Update Application Status</label>
                    <select id="modalStatusSelect" class="form-control">
                        <option value="Pending" ${app.status === 'Pending' ? 'selected' : ''}>Pending</option>
                        <option value="Shortlisted" ${app.status === 'Shortlisted' ? 'selected' : ''}>Shortlisted</option>
                        <option value="Accepted" ${app.status === 'Accepted' ? 'selected' : ''}>Accepted</option>
                        <option value="Rejected" ${app.status === 'Rejected' ? 'selected' : ''}>Rejected</option>
                    </select>
                </div>
                <div class="form-group">
                    <label for="modalRecruiterNotes">Notes for Candidate (optional)</label>
                    <textarea id="modalRecruiterNotes" class="form-control" style="min-height:80px;">${escapeHtml(app.recruiter_notes || '')}</textarea>
                </div>
                <button type="submit" class="btn btn-primary btn-block">Save Status Update</button>
            </form>
        `;

        document.getElementById('modalStatusForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
                const status = document.getElementById('modalStatusSelect').value;
                const recruiter_notes = document.getElementById('modalRecruiterNotes').value.trim();
                await apiFetch(`/api/applications/${app.id}/status`, {
                    method: 'PATCH',
                    body: { status, recruiter_notes }
                });
                showToast(`Updated ${app.applicant_name} to ${status}`);
                document.getElementById('candidateModal').classList.remove('open');
                await loadApplications();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });

        document.getElementById('candidateModal').classList.add('open');
    }

    async function loadApplications() {
        const jobId = document.getElementById('candJobFilter').value;
        const status = document.getElementById('candStatusFilter').value;

        const params = new URLSearchParams();
        if (jobId) params.set('job_id', jobId);
        if (status && status !== 'All') params.set('status', status);

        const data = await apiFetch(`/api/applications/recruiter?${params.toString()}`);
        applications = data.applications || [];

        const container = document.getElementById('candidatesContainer');
        if (applications.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <h3>No applicants found</h3>
                    <p>When candidates apply to your job postings, their profiles and resumes will appear here.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = `
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Candidate</th>
                            <th>Applied Role</th>
                            <th>Applied Date</th>
                            <th>Resume</th>
                            <th>Status</th>
                            <th>Quick Status</th>
                            <th>Details</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${applications.map((app) => `
                            <tr>
                                <td>
                                    <strong>${escapeHtml(app.applicant_name)}</strong>
                                    <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(app.applicant_email)}</div>
                                </td>
                                <td>${escapeHtml(app.job_title)}</td>
                                <td>${formatDate(app.applied_at)}</td>
                                <td>
                                    <a href="/api/applications/${app.id}/resume" class="btn btn-outline btn-sm">Resume</a>
                                </td>
                                <td>${statusBadge(app.status)}</td>
                                <td>
                                    <select class="form-control quick-status-select" data-id="${app.id}" style="padding:6px 10px;font-size:0.85rem;min-width:130px;">
                                        <option value="Pending" ${app.status === 'Pending' ? 'selected' : ''}>Pending</option>
                                        <option value="Shortlisted" ${app.status === 'Shortlisted' ? 'selected' : ''}>Shortlisted</option>
                                        <option value="Accepted" ${app.status === 'Accepted' ? 'selected' : ''}>Accepted</option>
                                        <option value="Rejected" ${app.status === 'Rejected' ? 'selected' : ''}>Rejected</option>
                                    </select>
                                </td>
                                <td>
                                    <button type="button" class="btn btn-secondary btn-sm view-cand-btn" data-id="${app.id}">Inspect</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;

        container.querySelectorAll('.quick-status-select').forEach((sel) => {
            sel.addEventListener('change', async () => {
                try {
                    await apiFetch(`/api/applications/${sel.dataset.id}/status`, {
                        method: 'PATCH',
                        body: { status: sel.value }
                    });
                    showToast(`Status updated to ${sel.value}`);
                    await loadApplications();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        });

        container.querySelectorAll('.view-cand-btn').forEach((btn) => {
            btn.addEventListener('click', () => openCandidateModal(Number(btn.dataset.id)));
        });
    }

    async function init() {
        const auth = await requirePageRole(['recruiter']);
        if (!auth) return;

        renderNavbar('candidates', auth);
        renderFooter();

        const jobsRes = await apiFetch('/api/jobs/my/listings');
        const jobFilter = document.getElementById('candJobFilter');
        (jobsRes.jobs || []).forEach((j) => {
            const opt = document.createElement('option');
            opt.value = j.id;
            opt.textContent = j.title;
            jobFilter.appendChild(opt);
        });

        const urlParams = new URLSearchParams(window.location.search);
        const initialJobId = urlParams.get('jobId');
        if (initialJobId) {
            jobFilter.value = initialJobId;
        }

        jobFilter.addEventListener('change', () => loadApplications().catch((e) => showToast(e.message, 'error')));
        document.getElementById('candStatusFilter').addEventListener('change', () => loadApplications().catch((e) => showToast(e.message, 'error')));
        document.getElementById('closeCandModal').addEventListener('click', () => {
            document.getElementById('candidateModal').classList.remove('open');
        });

        await loadApplications();
    }

    init().catch((err) => showToast(err.message, 'error'));
})();
