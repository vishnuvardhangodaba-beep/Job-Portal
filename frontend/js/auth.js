(function () {
    const { escapeHtml, apiFetch, getAuthState, getDashboardUrl, renderNavbar, renderFooter } = window.JobPortal;

    function showAlert(message, type = 'error') {
        const box = document.getElementById('authAlert');
        if (!box) return;
        box.innerHTML = `<div class="alert alert-${type}">${escapeHtml(message)}</div>`;
    }

    async function init() {
        const auth = await getAuthState().catch(() => ({ authenticated: false, user: null }));
        if (auth.authenticated && auth.user) {
            window.location.href = getDashboardUrl(auth.user.role);
            return;
        }

        renderNavbar('auth', auth);
        renderFooter();

        const loginForm = document.getElementById('loginForm');
        if (loginForm) {
            document.querySelectorAll('.demo-fill').forEach((btn) => {
                btn.addEventListener('click', () => {
                    document.getElementById('loginIdentifier').value = btn.dataset.user;
                    document.getElementById('loginPassword').value = btn.dataset.pass;
                });
            });

            loginForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const submitBtn = document.getElementById('loginSubmitBtn');
                submitBtn.disabled = true;
                submitBtn.textContent = 'Signing in...';
                try {
                    const identifier = document.getElementById('loginIdentifier').value.trim();
                    const password = document.getElementById('loginPassword').value;
                    const res = await apiFetch('/api/auth/login', {
                        method: 'POST',
                        body: { identifier, password }
                    });
                    const params = new URLSearchParams(window.location.search);
                    const next = params.get('next');
                    if (next && next.startsWith('/') && !next.startsWith('//')) {
                        window.location.href = next;
                    } else {
                        window.location.href = getDashboardUrl(res.user.role);
                    }
                } catch (err) {
                    showAlert(err.message, 'error');
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Sign In';
                }
            });
        }

        const registerForm = document.getElementById('registerForm');
        if (registerForm) {
            const roleInput = document.getElementById('regRole');
            const recruiterFields = document.getElementById('recruiterFields');
            const companyNameInput = document.getElementById('regCompanyName');
            const roleOptions = document.querySelectorAll('.role-option');

            function setRole(role) {
                roleInput.value = role;
                roleOptions.forEach((opt) => {
                    opt.classList.toggle('active', opt.dataset.role === role);
                });
                const isRecruiter = role === 'recruiter';
                recruiterFields.style.display = isRecruiter ? 'block' : 'none';
                companyNameInput.required = isRecruiter;
            }

            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get('role') === 'recruiter') {
                setRole('recruiter');
            }

            roleOptions.forEach((opt) => {
                opt.addEventListener('click', () => setRole(opt.dataset.role));
            });

            registerForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const submitBtn = document.getElementById('registerSubmitBtn');
                submitBtn.disabled = true;
                submitBtn.textContent = 'Creating account...';

                try {
                    const payload = {
                        role: roleInput.value,
                        full_name: document.getElementById('regFullName').value.trim(),
                        username: document.getElementById('regUsername').value.trim(),
                        email: document.getElementById('regEmail').value.trim(),
                        password: document.getElementById('regPassword').value,
                        company_name: document.getElementById('regCompanyName').value.trim(),
                        company_location: document.getElementById('regCompanyLocation').value.trim(),
                        company_industry: document.getElementById('regCompanyIndustry').value
                    };

                    const res = await apiFetch('/api/auth/register', {
                        method: 'POST',
                        body: payload
                    });
                    window.location.href = getDashboardUrl(res.user.role);
                } catch (err) {
                    showAlert(err.message, 'error');
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Create Account';
                }
            });
        }
    }

    init();
})();
