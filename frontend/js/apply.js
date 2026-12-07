(function () {
    const { escapeHtml, apiFetch, requirePageRole, renderNavbar, renderFooter, showToast } = window.JobPortal;

    async function init() {
        const auth = await requirePageRole(['seeker']);
        if (!auth) return;

        renderNavbar('dashboard', auth);
        renderFooter();

        const params = new URLSearchParams(window.location.search);
        const jobId = params.get('jobId');
        const container = document.getElementById('applyContainer');

        if (!jobId) {
            container.innerHTML = `<div class="alert alert-error">No job selected. <a href="/user.html">Browse available jobs</a>.</div>`;
            return;
        }

        try {
            const jobRes = await apiFetch(`/api/jobs/${encodeURIComponent(jobId)}`);
            const job = jobRes.job;

            if (job.has_applied) {
                container.innerHTML = `
                    <div class="alert alert-info">
                        You have already applied for <strong>${escapeHtml(job.title)}</strong> at <strong>${escapeHtml(job.company_name)}</strong>.
                        Current status: <strong>${escapeHtml(job.application_status)}</strong>.
                    </div>
                    <a href="/applications.html" class="btn btn-primary">View My Applications</a>
                `;
                return;
            }

            if (job.status !== 'Open') {
                container.innerHTML = `<div class="alert alert-error">This job posting is currently closed.</div>`;
                return;
            }

            const user = auth.user;
            const profileResumeSection = user.has_resume
                ? `
                    <div style="margin-bottom:12px;padding:10px 12px;background:var(--primary-light);border:1px solid var(--primary-border);border-radius:var(--radius-sm);">
                        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:600;color:var(--primary-deep);">
                            <input type="checkbox" id="useProfileResume">
                            Use saved profile resume (${escapeHtml(user.resume_original_name)})
                        </label>
                    </div>
                  `
                : '';

            container.innerHTML = `
                <div style="border-bottom:1px solid var(--border);padding-bottom:16px;margin-bottom:20px;">
                    <h1 style="font-size:1.55rem;">Apply for ${escapeHtml(job.title)}</h1>
                    <p style="color:var(--text-muted);margin-top:4px;">${escapeHtml(job.company_name)} &bull; ${escapeHtml(job.location)} &bull; ${escapeHtml(job.salary_display)}</p>
                </div>

                <div id="applyAlert"></div>

                <form id="applyForm">
                    <div class="form-grid">
                        <div class="form-group">
                            <label for="applicantName">Full Name *</label>
                            <input type="text" id="applicantName" class="form-control" value="${escapeHtml(user.full_name)}" required>
                        </div>
                        <div class="form-group">
                            <label for="applicantEmail">Email Address *</label>
                            <input type="email" id="applicantEmail" class="form-control" value="${escapeHtml(user.email)}" required>
                        </div>
                    </div>

                    <div class="form-grid">
                        <div class="form-group">
                            <label for="applicantPhone">Phone Number</label>
                            <input type="text" id="applicantPhone" class="form-control" value="${escapeHtml(user.phone)}" placeholder="+91 98765 43210">
                        </div>
                        <div class="form-group">
                            <label for="experienceYears">Relevant Experience</label>
                            <input type="text" id="experienceYears" class="form-control" value="${escapeHtml(user.experience)}" placeholder="e.g. 2 Years">
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="portfolioUrl">Portfolio / LinkedIn / GitHub URL (optional)</label>
                        <input type="url" id="portfolioUrl" class="form-control" placeholder="https://github.com/username">
                    </div>

                    <div class="form-group">
                        <label for="resumeFile">Upload Resume (PDF, DOC, DOCX &mdash; Max 5 MB) *</label>
                        ${profileResumeSection}
                        <input type="file" id="resumeFile" class="form-control" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document">
                    </div>

                    <div class="form-group">
                        <label for="coverLetter">Cover Letter / Why You Are a Great Fit</label>
                        <textarea id="coverLetter" class="form-control" placeholder="Highlight your relevant projects, skills, and achievements..."></textarea>
                    </div>

                    <button type="submit" id="submitApplyBtn" class="btn btn-primary btn-block">Submit Application</button>
                </form>
            `;

            const useProfileCheckbox = document.getElementById('useProfileResume');
            const resumeInput = document.getElementById('resumeFile');
            if (useProfileCheckbox) {
                useProfileCheckbox.addEventListener('change', () => {
                    resumeInput.disabled = useProfileCheckbox.checked;
                    if (useProfileCheckbox.checked) resumeInput.value = '';
                });
            }

            document.getElementById('applyForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const alertBox = document.getElementById('applyAlert');
                const submitBtn = document.getElementById('submitApplyBtn');
                alertBox.innerHTML = '';

                const useProfile = useProfileCheckbox && useProfileCheckbox.checked;
                const file = resumeInput.files[0];

                if (!useProfile && !file) {
                    alertBox.innerHTML = `<div class="alert alert-error">Please upload your resume (PDF, DOC, or DOCX).</div>`;
                    return;
                }

                const formData = new FormData();
                formData.append('job_id', job.id);
                formData.append('applicant_name', document.getElementById('applicantName').value.trim());
                formData.append('applicant_email', document.getElementById('applicantEmail').value.trim());
                formData.append('applicant_phone', document.getElementById('applicantPhone').value.trim());
                formData.append('experience_years', document.getElementById('experienceYears').value.trim());
                formData.append('portfolio_url', document.getElementById('portfolioUrl').value.trim());
                formData.append('cover_letter', document.getElementById('coverLetter').value.trim());

                if (useProfile) {
                    formData.append('use_profile_resume', 'true');
                } else if (file) {
                    formData.append('resume', file);
                }

                submitBtn.disabled = true;
                submitBtn.textContent = 'Submitting Application...';

                try {
                    const res = await apiFetch('/api/applications', {
                        method: 'POST',
                        body: formData
                    });
                    showToast(res.message);
                    container.innerHTML = `
                        <div class="alert alert-success">
                            <strong>Application Confirmed!</strong> Your application for <strong>${escapeHtml(job.title)}</strong> at <strong>${escapeHtml(job.company_name)}</strong> has been received and saved.
                        </div>
                        <p style="color:var(--text-muted);margin-bottom:20px;">Current status: <strong>Pending</strong>. You can track recruiter updates anytime from your applications page.</p>
                        <div style="display:flex;gap:12px;flex-wrap:wrap;">
                            <a href="/applications.html" class="btn btn-primary">View My Applications</a>
                            <a href="/user.html" class="btn btn-outline">Browse More Jobs</a>
                        </div>
                    `;
                } catch (err) {
                    alertBox.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Submit Application';
                }
            });
        } catch (err) {
            container.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
        }
    }

    init();
})();
