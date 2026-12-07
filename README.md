# CareerBridge — Full-Stack Job Portal Management System

A complete, responsive, full-stack Job Portal web application built with **HTML5, CSS3, JavaScript, Node.js, Express.js, and SQLite**.

## Features

### Job Seeker
- Register and log in with bcrypt-hashed passwords and persistent SQLite-backed sessions
- Search jobs by title/skills, company, and location
- Filter simultaneously by category, employment type, experience level, minimum salary, and sort order
- View full job descriptions, required qualifications, deadlines, and company profiles
- Save/bookmark jobs and manage saved listings
- Apply for jobs with resume upload (PDF, DOC, DOCX up to 5 MB) and duplicate-application prevention
- Track real-time application status (`Pending`, `Shortlisted`, `Rejected`, `Accepted`)
- Update personal profile, skills, bio, default resume, and password

### Recruiter
- Register as a recruiter with a linked company profile
- Create and update company profile details
- Post, edit, close, and delete their own job vacancies
- Review applicants per job posting, inspect candidate details, and download uploaded resumes
- Update application statuses (`Pending`, `Shortlisted`, `Rejected`, `Accepted`) with optional candidate notes

### Admin
- Secure role-protected admin dashboard
- View live platform metrics (total users, seekers, recruiters, companies, jobs, applications)
- Manage users and recruiters (search, filter, activate/deactivate, delete non-admin accounts)
- Review and remove inappropriate job postings
- Monitor all applications across the platform

## Architecture & Project Structure

```text
Job-Portal/
├── backend/
│   ├── controllers/         # Route handlers for auth, jobs, applications, saved jobs, companies, users, admin
│   ├── middleware/          # Auth/RBAC guards, Multer resume upload validation, input sanitizers
│   ├── routes/              # Express API route definitions
│   ├── uploads/             # Private resume storage (ignored by git)
│   ├── database.js          # SQLite connection (node:sqlite) & persistent SQLiteSessionStore
│   ├── initDb.js            # Database schema initialization & sample data seeder
│   └── server.js            # Express application entry point & protected HTML page routes
├── database/
│   └── schema.sql           # SQLite tables (users, companies, jobs, applications, saved_jobs, sessions)
├── frontend/
│   ├── css/style.css        # Responsive blue/white/light-grey UI theme
│   ├── js/                  # Modular client-side scripts for every page
│   ├── index.html           # Landing page
│   ├── login.html           # Login page
│   ├── register.html        # Registration page (Seeker & Recruiter)
│   ├── user.html            # Job Seeker dashboard
│   ├── recruiter.html       # Recruiter dashboard
│   ├── admin.html           # Admin dashboard
│   ├── job-details.html     # Complete job description page
│   ├── apply.html           # Job application & resume upload page
│   ├── saved-jobs.html      # Bookmarked jobs page
│   ├── applications.html    # Application history & status tracker
│   ├── candidates.html      # Recruiter candidate management page
│   └── profile.html         # User profile & password settings page
├── tests/
│   └── e2e-test.js          # Automated integration & persistence tests
├── .env.example
├── .gitignore
└── package.json
```

## Prerequisites

- **Node.js v22.5+** (tested on **Node v24.22.1**, which includes built-in `node:sqlite`)
- **npm**

## Installation & Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and customize `SESSION_SECRET` and credentials as needed:
   ```bash
   cp .env.example .env
   ```

3. **Initialize the SQLite database & seed sample data (optional — also runs automatically on first start):**
   ```bash
   npm run db:init
   ```
   To reset and re-seed the database cleanly:
   ```bash
   node backend/initDb.js --reset
   ```

4. **Start the backend server:**
   ```bash
   npm start
   ```
   The application will be available at `http://localhost:3000`.

## Development Test Credentials

> **For local development only.** Change or remove these accounts before deploying to production.

| Role | Email | Username | Password |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@jobportal.local` | `admin` | `Admin@12345` |
| **Recruiter (Google India)** | `priya@google-careers.local` | `priya_google` | `Recruiter@123` |
| **Recruiter (Microsoft)** | `arjun@ms-careers.local` | `arjun_microsoft` | `Recruiter@123` |
| **Recruiter (Adobe)** | `meera@adobe-careers.local` | `meera_adobe` | `Recruiter@123` |
| **Job Seeker** | `alex@example.com` | `alex_seeker` | `Seeker@123` |

## Running Automated Tests

Run the full end-to-end integration test suite (covers registration, auth, RBAC, job CRUD, search/filtering, resume upload, duplicate prevention, status updates, admin stats, `STORAGE_DIR` persistence, and persistence across server restart):

```bash
npm test
```

## Production Deployment on Render

CareerBridge is configured for deployment as a **Render Web Service** with a **Persistent Disk** so your SQLite database and uploaded candidate resumes survive redeploys and restarts.

1. **Create a Render Web Service** connected to your GitHub repository:
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`

2. **Attach a Persistent Disk** (recommended for SQLite and resume uploads):
   - **Mount Path**: `/var/data` (or any path matching `STORAGE_DIR`)
   - *Note:* Render's free tier does not include persistent disks; use a paid Render instance with a Persistent Disk attached if you need data and uploaded resumes to persist across deploys.

3. **Configure Environment Variables** in Render's **Environment** tab:
   - `NODE_ENV` = `production`
   - `SESSION_SECRET` = *(generate a long random secret string, 32+ characters)*
   - `STORAGE_DIR` = `/var/data` *(matches your Render Persistent Disk mount path; stores SQLite in `/var/data/database/job_portal.db` and resumes in `/var/data/uploads/`)*
   - `SEED_ADMIN_EMAIL` = *(your admin email)*
   - `SEED_ADMIN_PASSWORD` = *(set a strong admin password before the first boot)*

   *Note:* Render automatically injects `PORT` and the server binds to `0.0.0.0` (`process.env.HOST || '0.0.0.0'`). Existing SQLite data is never erased on redeploy or restart.

