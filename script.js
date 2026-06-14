let savedJobs =
JSON.parse(localStorage.getItem("savedJobs")) || [];

let appliedJobs =
JSON.parse(localStorage.getItem("appliedJobs")) || [];

let jobs =
JSON.parse(localStorage.getItem("jobs")) || [

{
    title:"Frontend Developer",
    jobType:"Full Time",
    postedDate:"14-Jun-2026",
    company:"Google",
    category:"IT",
    location:"Hyderabad",
    salary:"8 LPA",
    description:"Build responsive websites using HTML, CSS and JavaScript."
},

{
    title:"Backend Developer",
    company:"Microsoft",
    postedDate:"14-Jun-2026",
    jobType:"Full Time",
    category:"IT",
    location:"Bangalore",
    salary:"10 LPA",
    description:"Develop APIs and server-side applications."
},

{
    title:"UI Designer",
    jobType:"Full Time",
    postedDate:"14-Jun-2026",
    company:"Adobe",
    category:"Design",
    location:"Mumbai",
    salary:"6 LPA",
    description:"Design attractive and user-friendly interfaces."
}

];

function displayJobs(jobList){

    const container =
    document.getElementById("jobContainer");

    if(!container){
        return;
    }

    container.innerHTML = "";

    jobList.forEach(job => {

        container.innerHTML += `
        <div class="job-card">

            <h3>💼 ${job.title}</h3>

           <p>🏢 <strong>Company:</strong> ${job.company}</p>

            <p>📍 <strong>Location:</strong> ${job.location}</p>
            <p>⏰ <strong>Type:</strong> ${job.jobType}</p>
            <p>💰 <strong>Salary:</strong> ${job.salary}</p>

            <button onclick="showDetails('${job.title}')">
                View Details
            </button>

            <button onclick="saveJob('${job.title}')">
                Save Job
            </button>

            ${window.location.pathname.includes("admin.html")
            ? `<button onclick="deleteJob('${job.title}')">
                Delete
               </button>`
            : ""}

        </div>
        `;
    });
}

function showDetails(title){

    const job = jobs.find(
        j => j.title === title
    );

    if(!job){
        return;
    }

    const modal =
    document.getElementById("modal");

    const modalContent =
    document.getElementById("modalContent");

    if(!modal || !modalContent){
        return;
    }

    modal.style.display = "flex";

    modalContent.innerHTML = `
        <h2>${job.title}</h2>

        <p><b>Company:</b> ${job.company}</p>

        <p><b>Location:</b> ${job.location}</p>

        <p><b>Salary:</b> ${job.salary}</p>

        <p>${job.description}</p>

        <hr>

        <h3>Apply Now</h3>

        <input type="text"
               id="candidateName"
               placeholder="Your Name">

        <input type="email"
               id="candidateEmail"
               placeholder="Your Email">

        <button onclick="applyJob('${job.title}')">
            Submit Application
        </button>
    `;
}

function closeModal(){

    const modal =
    document.getElementById("modal");

    if(modal){
        modal.style.display = "none";
    }
}

function applyJob(jobTitle){

    const name =
    document.getElementById("candidateName").value;

    const email =
    document.getElementById("candidateEmail").value;

    if(name === "" || email === ""){

        alert("Please fill all fields");
        return;
    }

    let applications =
    JSON.parse(
        localStorage.getItem("applications")
    ) || [];

    applications.push({
        name: name,
        job: jobTitle
    });

    localStorage.setItem(
        "applications",
        JSON.stringify(applications)
    );

    appliedJobs.push(jobTitle);

    localStorage.setItem(
        "appliedJobs",
        JSON.stringify(appliedJobs)
    );

    updateCounts();

    alert(
        `${name} applied for ${jobTitle}`
    );

    closeModal();
}

function searchJobs(){

    const input =
    document.getElementById("searchInput");

    if(!input){
        return;
    }

    const keyword =
    input.value.toLowerCase();

    const filtered = jobs.filter(job =>
        job.title.toLowerCase()
        .includes(keyword)
    );

    displayJobs(filtered);
}

function filterJobs(category){

    if(category === "All"){

        displayJobs(jobs);
        return;
    }

    const filteredJobs =
    jobs.filter(
        job => job.category === category
    );

    displayJobs(filteredJobs);
}

function saveJob(title){

    if(!savedJobs.includes(title)){

        savedJobs.push(title);

        localStorage.setItem(
            "savedJobs",
            JSON.stringify(savedJobs)
        );

        updateCounts();

        alert("Job Saved");
    }
    else{

        alert("Already Saved");
    }
}

function updateCounts(){

    const saved =
    document.getElementById("savedCount");

    const applied =
    document.getElementById("appliedCount");

    if(saved){
        saved.innerText =
        savedJobs.length;
    }

    if(applied){
        applied.innerText =
        appliedJobs.length;
    }
}

function updateStats(){

    const total =
    document.getElementById("totalJobs");

    if(total){
        total.innerText =
        jobs.length;
    }
}

function addJob(){

    const title =
    document.getElementById("jobTitle").value;

    const company =
    document.getElementById("jobCompany").value;

    const category =
    document.getElementById("jobCategory").value;

    const location =
    document.getElementById("jobLocation").value;

    const salary =
    document.getElementById("jobSalary").value;

    const description =
    document.getElementById("jobDescription").value;

    if(
        !title ||
        !company ||
        !category ||
        !location ||
        !salary ||
        !description
    ){
        alert("Fill all fields");
        return;
    }

    jobs.push({
        title,
        company,
        category,
        location,
        salary,
        description
    });

    localStorage.setItem(
        "jobs",
        JSON.stringify(jobs)
    );

    displayJobs(jobs);
    updateStats();

    alert("Job Added Successfully");
}

function deleteJob(title){

    if(!confirm("Delete this job?")){
        return;
    }

    jobs = jobs.filter(
        job => job.title !== title
    );

    localStorage.setItem(
        "jobs",
        JSON.stringify(jobs)
    );

    displayJobs(jobs);
    updateStats();
}

function registerUser(){

    const username =
    document.getElementById("regUsername").value;

    const email =
    document.getElementById("regEmail").value;

    const password =
    document.getElementById("regPassword").value;

    if(
        !username ||
        !email ||
        !password
    ){
        alert("Fill all fields");
        return;
    }

    let users =
    JSON.parse(
        localStorage.getItem("users")
    ) || [];

    users.push({
        username,
        email,
        password
    });

    localStorage.setItem(
        "users",
        JSON.stringify(users)
    );

    alert("Registration Successful");

    window.location.href =
    "index.html";
}

function login(){

    const username =
    document.getElementById("username").value;

    const password =
    document.getElementById("password").value;

    if(
        username === "admin" &&
        password === "admin123"
    ){
        window.location.href =
        "admin.html";
        return;
    }

    let users =
    JSON.parse(
        localStorage.getItem("users")
    ) || [];

    const user =
    users.find(
        u =>
        u.username === username &&
        u.password === password
    );

    if(user){

        window.location.href =
        "user.html";
    }
    else{

        alert(
            "Invalid Username or Password"
        );
    }
}

function loadApplications(){

    const applications =
    JSON.parse(
        localStorage.getItem("applications")
    ) || [];

    const container =
    document.getElementById(
        "applicationsList"
    );

    if(!container){
        return;
    }

    container.innerHTML = "";

    applications.forEach(app => {

        container.innerHTML += `
        <p>
            <b>${app.name}</b>
            applied for
            <b>${app.job}</b>
        </p>
        `;
    });
}

displayJobs(jobs);
updateCounts();
updateStats();
loadApplications();

function logout(){

    window.location.href =
    "index.html";
}