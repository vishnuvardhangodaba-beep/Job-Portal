if (process.env.NODE_ENV !== 'test') {
    require('dotenv').config();
}
const bcrypt = require('bcrypt');
const { getDb, closeDb } = require('./database');

const SALT_ROUNDS = 10;

async function seedDatabase({ forceReset = false } = {}) {
    const db = getDb();

    if (forceReset) {
        db.exec('DELETE FROM saved_jobs; DELETE FROM applications; DELETE FROM jobs; DELETE FROM companies; DELETE FROM users;');
    }

    const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
    if (userCount > 0) {
        return { seeded: false, message: 'Database already contains data.' };
    }

    const adminUsername = process.env.SEED_ADMIN_USERNAME || 'admin';
    const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@jobportal.local';
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';

    const adminHash = await bcrypt.hash(adminPassword, SALT_ROUNDS);
    const recruiterHash = await bcrypt.hash('Recruiter@123', SALT_ROUNDS);
    const seekerHash = await bcrypt.hash('Seeker@123', SALT_ROUNDS);

    const insertUser = db.prepare(`
        INSERT INTO users (username, full_name, email, password_hash, role, phone, location, headline, skills, experience, bio)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertCompany = db.prepare(`
        INSERT INTO companies (recruiter_id, name, logo_url, industry, website, location, size, description)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertJob = db.prepare(`
        INSERT INTO jobs (
            recruiter_id, company_id, title, description, required_skills, category,
            location, salary_min, salary_max, salary_display, employment_type,
            experience_level, qualifications, deadline, is_featured, status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec('BEGIN;');
    try {
        // 1. Seed Admin
        insertUser.run(
            adminUsername,
            'System Administrator',
            adminEmail,
            adminHash,
            'admin',
            '+91 90000 00001',
            'Remote',
            'Platform Administrator',
            'Platform Governance, Moderation, Operations',
            '8+ Years',
            'Responsible for platform health, user verification, and job quality.'
        );

        // 2. Seed Recruiters & Companies
        const rec1 = insertUser.run(
            'priya_google',
            'Priya Nair',
            'priya@google-careers.local',
            recruiterHash,
            'recruiter',
            '+91 98765 11111',
            'Hyderabad',
            'Technical Recruiter at Google India',
            'Talent Acquisition, Engineering Hiring',
            '6 Years',
            'Hiring frontend, backend, and cloud engineers across India.'
        );
        const comp1 = insertCompany.run(
            rec1.lastInsertRowid,
            'Google India',
            '',
            'IT & Software',
            'https://careers.google.com',
            'Hyderabad',
            '10,000+ Employees',
            'Building products and platforms that organize the world’s information and make it universally accessible and useful.'
        );

        const rec2 = insertUser.run(
            'arjun_microsoft',
            'Arjun Mehta',
            'arjun@ms-careers.local',
            recruiterHash,
            'recruiter',
            '+91 98765 22222',
            'Bangalore',
            'Lead Recruiter at Microsoft',
            'Cloud Hiring, AI Recruitment',
            '7 Years',
            'Connecting top software and data engineering talent with Microsoft India Development Center.'
        );
        const comp2 = insertCompany.run(
            rec2.lastInsertRowid,
            'Microsoft',
            '',
            'IT & Software',
            'https://careers.microsoft.com',
            'Bangalore',
            '10,000+ Employees',
            'Empowering every person and every organization on the planet to achieve more through cloud, AI, and productivity software.'
        );

        const rec3 = insertUser.run(
            'meera_adobe',
            'Meera Kapoor',
            'meera@adobe-careers.local',
            recruiterHash,
            'recruiter',
            '+91 98765 33333',
            'Mumbai',
            'Design & Product Recruiter at Adobe',
            'UX Hiring, Product Marketing',
            '5 Years',
            'Partnering with Adobe design and creative cloud teams to hire exceptional designers and strategists.'
        );
        const comp3 = insertCompany.run(
            rec3.lastInsertRowid,
            'Adobe Systems',
            '',
            'Design',
            'https://www.adobe.com/careers.html',
            'Mumbai',
            '5,000+ Employees',
            'Changing the world through digital experiences, creative tools, and customer experience management.'
        );

        // 3. Seed Sample Job Seeker
        const seeker1 = insertUser.run(
            'alex_seeker',
            'Alex Sharma',
            'alex@example.com',
            seekerHash,
            'seeker',
            '+91 98111 44556',
            'Bangalore',
            'Full-Stack JavaScript Developer',
            'HTML5, CSS3, JavaScript, Node.js, Express, SQLite',
            '2 Years',
            'Passionate web developer experienced in building responsive interfaces and RESTful APIs.'
        );

        // 4. Seed Sample Jobs
        const sampleJobs = [
            {
                recruiter_id: rec1.lastInsertRowid,
                company_id: comp1.lastInsertRowid,
                title: 'Frontend Developer',
                description: 'Build responsive, accessible, high-performance web applications using modern HTML5, CSS3, and JavaScript. Collaborate closely with UX designers and backend engineers to ship user-facing features.',
                required_skills: 'HTML5, CSS3, JavaScript, TypeScript, Accessibility, REST APIs',
                category: 'IT & Software',
                location: 'Hyderabad',
                salary_min: 8,
                salary_max: 12,
                salary_display: '8 - 12 LPA',
                employment_type: 'Full-time',
                experience_level: 'Mid Level',
                qualifications: 'B.Tech / B.E. in Computer Science or equivalent practical experience.',
                deadline: '2027-02-28',
                is_featured: 1
            },
            {
                recruiter_id: rec2.lastInsertRowid,
                company_id: comp2.lastInsertRowid,
                title: 'Backend Developer (Node.js)',
                description: 'Design and build scalable REST APIs, authentication systems, and database-backed services. Ensure reliability, low latency, and clean security practices across microservices.',
                required_skills: 'Node.js, Express, SQLite, PostgreSQL, REST APIs, Security',
                category: 'IT & Software',
                location: 'Bangalore',
                salary_min: 10,
                salary_max: 16,
                salary_display: '10 - 16 LPA',
                employment_type: 'Full-time',
                experience_level: 'Mid Level',
                qualifications: 'Bachelor degree in CS/IT with 2+ years of backend API engineering.',
                deadline: '2027-03-15',
                is_featured: 1
            },
            {
                recruiter_id: rec3.lastInsertRowid,
                company_id: comp3.lastInsertRowid,
                title: 'UI/UX Product Designer',
                description: 'Craft intuitive user flows, wireframes, and polished design systems for enterprise and consumer web platforms. Conduct usability testing and partner with engineering teams.',
                required_skills: 'Figma, Design Systems, Prototyping, User Research, HTML/CSS',
                category: 'Design',
                location: 'Mumbai',
                salary_min: 6,
                salary_max: 10,
                salary_display: '6 - 10 LPA',
                employment_type: 'Full-time',
                experience_level: 'Entry Level',
                qualifications: 'Degree in Design, HCI, or strong portfolio showcasing web/mobile products.',
                deadline: '2027-02-20',
                is_featured: 1
            },
            {
                recruiter_id: rec2.lastInsertRowid,
                company_id: comp2.lastInsertRowid,
                title: 'Data Analyst',
                description: 'Analyze product usage metrics, build interactive executive dashboards, and partner with product managers to uncover actionable customer insights.',
                required_skills: 'SQL, Python, Power BI, Data Visualization, Statistics',
                category: 'Data Science',
                location: 'Bangalore',
                salary_min: 7,
                salary_max: 11,
                salary_display: '7 - 11 LPA',
                employment_type: 'Full-time',
                experience_level: 'Entry Level',
                qualifications: 'B.Sc / B.Tech in Mathematics, Statistics, or Computer Science.',
                deadline: '2027-03-01',
                is_featured: 1
            },
            {
                recruiter_id: rec1.lastInsertRowid,
                company_id: comp1.lastInsertRowid,
                title: 'Senior Cloud Engineer',
                description: 'Architect resilient cloud infrastructure, automate CI/CD pipelines, and optimize observability and security across distributed production workloads.',
                required_skills: 'Kubernetes, Docker, Terraform, Linux, Cloud Security',
                category: 'IT & Software',
                location: 'Hyderabad',
                salary_min: 18,
                salary_max: 26,
                salary_display: '18 - 26 LPA',
                employment_type: 'Full-time',
                experience_level: 'Senior Level',
                qualifications: '5+ years in cloud infrastructure, DevOps, or site reliability engineering.',
                deadline: '2027-03-30',
                is_featured: 1
            },
            {
                recruiter_id: rec3.lastInsertRowid,
                company_id: comp3.lastInsertRowid,
                title: 'Digital Marketing Intern',
                description: 'Support social media campaigns, SEO audits, content performance tracking, and email marketing experiments alongside senior growth marketers.',
                required_skills: 'SEO, Google Analytics, Content Writing, Social Media',
                category: 'Marketing',
                location: 'Mumbai',
                salary_min: 3,
                salary_max: 4,
                salary_display: '3 - 4 LPA',
                employment_type: 'Internship',
                experience_level: 'Entry Level',
                qualifications: 'Final-year undergraduate or recent graduate in Marketing or Communications.',
                deadline: '2027-02-15',
                is_featured: 0
            },
            {
                recruiter_id: rec1.lastInsertRowid,
                company_id: comp1.lastInsertRowid,
                title: 'Software Engineering Intern',
                description: 'Work alongside Google mentors on real production web tooling, write automated tests, and ship features during a structured 6-month internship.',
                required_skills: 'JavaScript, Data Structures, Git, Web Fundamentals',
                category: 'IT & Software',
                location: 'Remote',
                salary_min: 4,
                salary_max: 6,
                salary_display: '4 - 6 LPA',
                employment_type: 'Internship',
                experience_level: 'Entry Level',
                qualifications: 'Pursuing B.Tech/M.Tech/MCA in Computer Science or related field.',
                deadline: '2027-02-10',
                is_featured: 1
            },
            {
                recruiter_id: rec2.lastInsertRowid,
                company_id: comp2.lastInsertRowid,
                title: 'Financial Operations Specialist',
                description: 'Manage vendor billing reconciliations, quarterly forecasting models, and compliance reporting for regional enterprise accounts.',
                required_skills: 'Financial Modeling, Excel, SQL, Compliance Reporting',
                category: 'Finance',
                location: 'Delhi NCR',
                salary_min: 9,
                salary_max: 13,
                salary_display: '9 - 13 LPA',
                employment_type: 'Full-time',
                experience_level: 'Mid Level',
                qualifications: 'MBA Finance, CA Inter, or B.Com with 2+ years in corporate finance.',
                deadline: '2027-03-20',
                is_featured: 0
            },
            {
                recruiter_id: rec3.lastInsertRowid,
                company_id: comp3.lastInsertRowid,
                title: 'Technical Content Writer (Part-time)',
                description: 'Author developer tutorials, product release guides, and UX microcopy for creative software APIs on a flexible part-time schedule.',
                required_skills: 'Technical Writing, Markdown, API Documentation, UX Writing',
                category: 'Operations',
                location: 'Remote',
                salary_min: 5,
                salary_max: 7,
                salary_display: '5 - 7 LPA',
                employment_type: 'Part-time',
                experience_level: 'Mid Level',
                qualifications: '2+ years writing developer documentation or SaaS product guides.',
                deadline: '2027-03-10',
                is_featured: 0
            }
        ];

        const jobIds = [];
        for (const job of sampleJobs) {
            const res = insertJob.run(
                job.recruiter_id,
                job.company_id,
                job.title,
                job.description,
                job.required_skills,
                job.category,
                job.location,
                job.salary_min,
                job.salary_max,
                job.salary_display,
                job.employment_type,
                job.experience_level,
                job.qualifications,
                job.deadline,
                job.is_featured,
                'Open'
            );
            jobIds.push(res.lastInsertRowid);
        }

        // 5. Seed one saved job for the sample seeker so their dashboard looks helpful immediately
        db.prepare('INSERT INTO saved_jobs (user_id, job_id) VALUES (?, ?)').run(
            seeker1.lastInsertRowid,
            jobIds[0]
        );

        db.exec('COMMIT;');
        return { seeded: true, message: 'Database initialized with sample accounts and 9 jobs.' };
    } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
    }
}

if (require.main === module) {
    const forceReset = process.argv.includes('--reset');
    seedDatabase({ forceReset })
        .then((result) => {
            console.log(result.message);
            closeDb();
            process.exit(0);
        })
        .catch((err) => {
            console.error('Database initialization failed:', err);
            closeDb();
            process.exit(1);
        });
}

module.exports = { seedDatabase };
