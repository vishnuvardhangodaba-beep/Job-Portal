(function () {
    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    async function apiFetch(url, options = {}) {
        const opts = {
            credentials: 'same-origin',
            ...options
        };

        if (opts.body && !(opts.body instanceof FormData) && typeof opts.body === 'object') {
            opts.headers = {
                'Content-Type': 'application/json',
                ...(opts.headers || {})
            };
            opts.body = JSON.stringify(opts.body);
        }

        const response = await fetch(url, opts);
        let data = {};
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
            data = await response.json();
        }

        if (!response.ok) {
            const err = new Error(data.error || `Request failed (${response.status})`);
            err.status = response.status;
            err.data = data;
            throw err;
        }

        return data;
    }

    function ensureToastContainer() {
        let container = document.getElementById('toastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toastContainer';
            container.className = 'toast-container';
            document.body.appendChild(container);
        }
        return container;
    }

    function showToast(message, type = 'success') {
        const container = ensureToastContainer();
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => {
            toast.remove();
        }, 3600);
    }

    async function getAuthState() {
        return apiFetch('/api/auth/me');
    }

    function getDashboardUrl(role) {
        if (role === 'admin') return '/admin.html';
        if (role === 'recruiter') return '/recruiter.html';
        return '/user.html';
    }

    async function requirePageRole(allowedRoles = []) {
        try {
            const auth = await getAuthState();
            if (!auth.authenticated || !auth.user) {
                const next = encodeURIComponent(window.location.pathname + window.location.search);
                window.location.href = `/login.html?next=${next}`;
                return null;
            }
            if (allowedRoles.length > 0 && !allowedRoles.includes(auth.user.role)) {
                window.location.href = getDashboardUrl(auth.user.role);
                return null;
            }
            return auth;
        } catch (_) {
            window.location.href = '/login.html';
            return null;
        }
    }

    async function logout() {
        try {
            await apiFetch('/api/auth/logout', { method: 'POST' });
        } catch (_) {
            // proceed with redirect even if session already expired
        }
        window.location.href = '/index.html';
    }

    function renderNavbar(activeKey, authState) {
        const header = document.getElementById('siteNavbar');
        if (!header) return;

        const user = authState && authState.authenticated ? authState.user : null;

        let linksHtml = `<a href="/index.html" class="nav-link ${activeKey === 'home' ? 'active' : ''}">Home</a>`;

        if (!user) {
            linksHtml += `
                <a href="/index.html#featured-jobs" class="nav-link">Browse Jobs</a>
                <a href="/index.html#categories" class="nav-link">Categories</a>
                <a href="/index.html#companies" class="nav-link">Companies</a>
            `;
        } else if (user.role === 'seeker') {
            linksHtml += `
                <a href="/user.html" class="nav-link ${activeKey === 'dashboard' ? 'active' : ''}">Find Jobs</a>
                <a href="/saved-jobs.html" class="nav-link ${activeKey === 'saved' ? 'active' : ''}">Saved Jobs</a>
                <a href="/applications.html" class="nav-link ${activeKey === 'applications' ? 'active' : ''}">My Applications</a>
                <a href="/profile.html" class="nav-link ${activeKey === 'profile' ? 'active' : ''}">Profile</a>
            `;
        } else if (user.role === 'recruiter') {
            linksHtml += `
                <a href="/recruiter.html" class="nav-link ${activeKey === 'recruiter' ? 'active' : ''}">Recruiter Dashboard</a>
                <a href="/candidates.html" class="nav-link ${activeKey === 'candidates' ? 'active' : ''}">Candidates</a>
                <a href="/profile.html" class="nav-link ${activeKey === 'profile' ? 'active' : ''}">Profile</a>
            `;
        } else if (user.role === 'admin') {
            linksHtml += `
                <a href="/admin.html" class="nav-link ${activeKey === 'admin' ? 'active' : ''}">Admin Dashboard</a>
                <a href="/profile.html" class="nav-link ${activeKey === 'profile' ? 'active' : ''}">Profile</a>
            `;
        }

        const actionsHtml = user
            ? `
                <span class="nav-user-pill">
                    <span>${escapeHtml(user.full_name)}</span>
                    <span class="role-tag">${escapeHtml(user.role)}</span>
                </span>
                <button type="button" id="logoutBtn" class="btn btn-secondary btn-sm">Logout</button>
              `
            : `
                <a href="/login.html" class="btn btn-outline btn-sm">Log In</a>
                <a href="/register.html" class="btn btn-primary btn-sm">Register</a>
              `;

        header.innerHTML = `
            <nav class="navbar">
                <div class="container navbar-inner">
                    <a href="/index.html" class="brand">
                        <span class="brand-icon">&#128188;</span>
                        <span>CareerBridge</span>
                    </a>
                    <button type="button" class="nav-toggle" id="navToggleBtn" aria-label="Toggle Menu">&#9776;</button>
                    <div class="nav-menu" id="navMenu" style="display:flex;align-items:center;justify-content:space-between;flex:1;gap:16px;">
                        <div class="nav-links">${linksHtml}</div>
                        <div class="nav-actions">${actionsHtml}</div>
                    </div>
                </div>
            </nav>
        `;

        // On mobile CSS hides .nav-menu unless .open, so clear inline display on resize/mobile
        const navMenu = document.getElementById('navMenu');
        const toggleBtn = document.getElementById('navToggleBtn');
        const syncMenuStyle = () => {
            if (window.innerWidth <= 768) {
                navMenu.style.display = '';
            } else {
                navMenu.style.display = 'flex';
                navMenu.classList.remove('open');
            }
        };
        syncMenuStyle();
        window.addEventListener('resize', syncMenuStyle);

        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => {
                navMenu.classList.toggle('open');
            });
        }

        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', logout);
        }
    }

    function renderFooter() {
        const footer = document.getElementById('siteFooter');
        if (!footer) return;
        footer.innerHTML = `
            <footer class="site-footer">
                <div class="container">
                    <div class="footer-grid">
                        <div>
                            <div class="footer-title">&#128188; CareerBridge Job Portal</div>
                            <p style="font-size:0.9rem;color:#94a3b8;max-width:300px;">
                                Connecting talented professionals with verified companies and transparent hiring workflows.
                            </p>
                        </div>
                        <div>
                            <div class="footer-title">Job Seekers</div>
                            <ul class="footer-links">
                                <li><a href="/index.html#featured-jobs">Explore Jobs</a></li>
                                <li><a href="/user.html">Seeker Dashboard</a></li>
                                <li><a href="/saved-jobs.html">Saved Jobs</a></li>
                                <li><a href="/applications.html">Application Tracker</a></li>
                            </ul>
                        </div>
                        <div>
                            <div class="footer-title">Recruiters</div>
                            <ul class="footer-links">
                                <li><a href="/register.html?role=recruiter">Create Recruiter Account</a></li>
                                <li><a href="/recruiter.html">Post a Vacancy</a></li>
                                <li><a href="/candidates.html">Manage Candidates</a></li>
                                <li><a href="/profile.html">Account Settings</a></li>
                            </ul>
                        </div>
                        <div>
                            <div class="footer-title">Platform</div>
                            <ul class="footer-links">
                                <li><a href="/index.html#how-it-works">How It Works</a></li>
                                <li><a href="/index.html#categories">Popular Categories</a></li>
                                <li><a href="/index.html#companies">Top Companies</a></li>
                                <li><a href="/login.html">Sign In</a></li>
                            </ul>
                        </div>
                    </div>
                    <div class="footer-bottom">
                        <span>&copy; 2026 CareerBridge Job Portal Management System. All rights reserved.</span>
                        <span>Built with Node.js, Express &amp; SQLite</span>
                    </div>
                </div>
            </footer>
        `;
    }

    function formatDate(dateStr) {
        if (!dateStr) return 'N/A';
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return escapeHtml(dateStr);
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    function companyInitials(name) {
        const parts = String(name || 'CO').trim().split(/\s+/);
        return parts.slice(0, 2).map((p) => p[0] || '').join('').toUpperCase() || 'CO';
    }

    function statusBadge(status) {
        const s = String(status || 'Pending');
        const cls = s.toLowerCase();
        return `<span class="badge badge-${escapeHtml(cls)}">${escapeHtml(s)}</span>`;
    }

    window.JobPortal = {
        escapeHtml,
        apiFetch,
        showToast,
        getAuthState,
        getDashboardUrl,
        requirePageRole,
        logout,
        renderNavbar,
        renderFooter,
        formatDate,
        companyInitials,
        statusBadge
    };
})();
