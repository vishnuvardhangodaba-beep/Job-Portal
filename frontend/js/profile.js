(function () {
    const { escapeHtml, apiFetch, requirePageRole, renderNavbar, renderFooter, showToast } = window.JobPortal;

    function populateForm(user) {
        document.getElementById('profUsername').value = user.username || '';
        document.getElementById('profRole').value = user.role || '';
        document.getElementById('profFullName').value = user.full_name || '';
        document.getElementById('profEmail').value = user.email || '';
        document.getElementById('profPhone').value = user.phone || '';
        document.getElementById('profLocation').value = user.location || '';
        document.getElementById('profHeadline').value = user.headline || '';
        document.getElementById('profExperience').value = user.experience || '';
        document.getElementById('profSkills').value = user.skills || '';
        document.getElementById('profBio').value = user.bio || '';

        const resumeGroup = document.getElementById('resumeUploadGroup');
        if (user.role !== 'seeker') {
            resumeGroup.style.display = 'none';
        } else {
            resumeGroup.style.display = 'block';
            const info = document.getElementById('currentResumeInfo');
            if (user.has_resume) {
                info.innerHTML = `Current resume: <strong>${escapeHtml(user.resume_original_name)}</strong> &mdash; <a href="/api/users/profile/resume">Download</a>`;
            } else {
                info.textContent = 'No default resume uploaded yet.';
            }
        }
    }

    async function init() {
        const auth = await requirePageRole(['seeker', 'recruiter', 'admin']);
        if (!auth) return;

        renderNavbar('profile', auth);
        renderFooter();

        const profData = await apiFetch('/api/users/profile');
        populateForm(profData.user);

        document.getElementById('profileForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const alertBox = document.getElementById('profileAlert');
            const btn = document.getElementById('saveProfileBtn');
            alertBox.innerHTML = '';
            btn.disabled = true;
            btn.textContent = 'Saving...';

            try {
                const formData = new FormData();
                formData.append('full_name', document.getElementById('profFullName').value.trim());
                formData.append('email', document.getElementById('profEmail').value.trim());
                formData.append('phone', document.getElementById('profPhone').value.trim());
                formData.append('location', document.getElementById('profLocation').value.trim());
                formData.append('headline', document.getElementById('profHeadline').value.trim());
                formData.append('experience', document.getElementById('profExperience').value.trim());
                formData.append('skills', document.getElementById('profSkills').value.trim());
                formData.append('bio', document.getElementById('profBio').value.trim());

                const resumeFile = document.getElementById('profResume').files[0];
                if (resumeFile) {
                    formData.append('resume', resumeFile);
                }

                const res = await apiFetch('/api/users/profile', {
                    method: 'PUT',
                    body: formData
                });
                populateForm(res.user);
                document.getElementById('profResume').value = '';
                showToast('Profile updated!');
                alertBox.innerHTML = `<div class="alert alert-success">${escapeHtml(res.message)}</div>`;
            } catch (err) {
                alertBox.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
            } finally {
                btn.disabled = false;
                btn.textContent = 'Save Profile Changes';
            }
        });

        document.getElementById('passwordForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const alertBox = document.getElementById('passwordAlert');
            alertBox.innerHTML = '';

            const current_password = document.getElementById('currentPassword').value;
            const new_password = document.getElementById('newPassword').value;
            const confirm_password = document.getElementById('confirmPassword').value;

            if (new_password !== confirm_password) {
                alertBox.innerHTML = `<div class="alert alert-error">New passwords do not match.</div>`;
                return;
            }

            try {
                const res = await apiFetch('/api/users/password', {
                    method: 'PUT',
                    body: { current_password, new_password }
                });
                document.getElementById('passwordForm').reset();
                showToast('Password updated!');
                alertBox.innerHTML = `<div class="alert alert-success">${escapeHtml(res.message)}</div>`;
            } catch (err) {
                alertBox.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message)}</div>`;
            }
        });
    }

    init().catch((err) => showToast(err.message, 'error'));
})();
