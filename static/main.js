"use strict";

const loginForm = document.getElementById("loginForm");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const loginButton = document.getElementById("loginButton");
const loginButtonText = document.getElementById("loginButtonText");
const loginMessage = document.getElementById("loginMessage");
const requestStatus = document.getElementById("requestStatus");

const terminalBody = document.getElementById("terminalBody");
const terminalStatus = document.getElementById("terminalStatus");

const stepperLineFill = document.getElementById("stepperLineFill");
const stepperPacket = document.getElementById("stepperPacket");

const ddBriefing = document.getElementById("ddBriefing");
const briefRecap = document.getElementById("briefRecap");
const briefTag = document.getElementById("briefTag");
const briefTitle = document.getElementById("briefTitle");
const briefText = document.getElementById("briefText");

const steps = {
    client: document.getElementById("nodeClient"),
    api: document.getElementById("nodeApi"),
    database: document.getElementById("nodeDatabase"),
    authentication: document.getElementById("nodeAuthentication"),
    token: document.getElementById("nodeToken"),
    access: document.getElementById("nodeAccess")
};

const stageOrder = ["client", "api", "database", "authentication", "token", "access"];

const ddViews = {};
document.querySelectorAll(".dd-view").forEach(el => { ddViews[el.dataset.view] = el; });


function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function getTime() {
    return new Date().toLocaleTimeString("en-GB", { hour12: false });
}

function terminalLog(message, type = "info") {
    const line = document.createElement("div");
    line.className = "terminal-line";

    const time = document.createElement("span");
    time.className = "terminal-time";
    time.textContent = getTime();

    const text = document.createElement("span");
    text.className =
        type === "success" ? "terminal-success" :
        type === "error" ? "terminal-error" :
        type === "warning" ? "terminal-warning" : "terminal-info";
    text.textContent = message;

    line.appendChild(time);
    line.appendChild(text);
    terminalBody.appendChild(line);
    terminalBody.scrollTop = terminalBody.scrollHeight;
}

async function typeInto(el, text, msPerChar = 24) {
    el.textContent = "";
    for (let i = 0; i < text.length; i++) {
        el.textContent += text[i];
        await sleep(msPerChar);
    }
}


function showNote(el, text) {
    if (!el) return;
    el.classList.remove("show");
    el.textContent = text;
    void el.offsetWidth; 
    el.classList.add("show");
}



function resetParts(containerId) {
    document.querySelectorAll(`#${containerId} .part-chip`)
        .forEach(c => c.classList.remove("active", "done"));
}

function activatePart(containerId, idx) {
    document.querySelectorAll(`#${containerId} .part-chip`).forEach((c, i) => {
        c.classList.remove("active");
        if (i < idx) c.classList.add("done");
    });
    const chip = document.querySelector(`#${containerId} .part-chip[data-p="${idx}"]`);
    if (chip) chip.classList.add("active");
}

function finishPart(containerId, idx) {
    const chip = document.querySelector(`#${containerId} .part-chip[data-p="${idx}"]`);
    if (chip) { chip.classList.remove("active"); chip.classList.add("done"); }
}

async function brief({ recap, tag, title, text }) {
    briefRecap.textContent = recap || "";
    briefTag.textContent = tag;
    briefTitle.textContent = title;
    briefText.textContent = text;

    ddBriefing.style.visibility = "visible";
    await new Promise(res => gsap.to(ddBriefing, { opacity: 1, duration: 0.55, ease: "power2.out", onComplete: res }));

    await sleep(2600); // reading time

    await new Promise(res => gsap.to(ddBriefing, {
        opacity: 0, duration: 0.45, ease: "power2.in",
        onComplete: () => { ddBriefing.style.visibility = "hidden"; res(); }
    }));
}

function resetStepper() {
    stageOrder.forEach(stage => {
        const node = steps[stage];
        node.classList.remove("active", "success", "error");
        node.querySelector(".step-status").textContent = "WAITING";
    });
    stepperLineFill.style.width = "0%";
    stepperPacket.classList.remove("active");
    stepperPacket.style.left = "0%";
}

function setStepperProgress(stage) {
    const idx = stageOrder.indexOf(stage);
    const pct = (idx / (stageOrder.length - 1)) * 100;
    gsap.to(stepperLineFill, { width: pct + "%", duration: 0.6, ease: "power2.inOut" });
    stepperPacket.classList.add("active");
    gsap.to(stepperPacket, { left: `calc(${pct}% - 6px)`, duration: 0.6, ease: "power2.inOut" });
}

function activateStep(stage) {
    steps[stage].classList.add("active");
    steps[stage].querySelector(".step-status").textContent = "PROCESSING";
    setStepperProgress(stage);
}

function successStep(stage) {
    steps[stage].classList.remove("active");
    steps[stage].classList.add("success");
    steps[stage].querySelector(".step-status").textContent = "DONE";
}

function errorStep(stage) {
    steps[stage].classList.remove("active");
    steps[stage].classList.add("error");
    steps[stage].querySelector(".step-status").textContent = "FAILED";
}

function showDeepDive(view) {
    Object.values(ddViews).forEach(v => v.classList.remove("active"));
    if (ddViews[view]) ddViews[view].classList.add("active");
}


async function sha256Hex(message) {
    const data = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
}


function resetDisplay() {
    resetStepper();
    showDeepDive("idle");
    ddBriefing.style.opacity = 0;
    ddBriefing.style.visibility = "hidden";
    requestStatus.textContent = "IDLE";
    terminalStatus.textContent = "READY";

    ["dbDeepResult", "authDeepResult"].forEach(id => {
        const el = document.getElementById(id);
        el.textContent = ""; el.className = "dd-result";
    });

    ["hashSupplied", "hashStored"].forEach(id => {
        const el = document.getElementById(id);
        el.textContent = "— — — — — — — —"; el.className = "hash-value";
    });

    document.getElementById("tokenDeepValue").textContent = "generating…";
    document.getElementById("entropyGrid").innerHTML = "";

    document.querySelectorAll(".table-scan-row").forEach(r => r.classList.remove("scanning", "matched"));
    document.querySelectorAll(".check-item").forEach(c => c.classList.remove("done"));
    document.querySelectorAll(".part-note").forEach(n => n.classList.remove("show"));

    ["partsClient", "partsApi", "partsDatabase", "partsAuth", "partsToken"].forEach(resetParts);
}


async function clientStage(username, password) {
    await brief({
        recap: "",
        tag: "STEP 01 OF 06",
        title: "Client — packaging your credentials",
        text: "First, the browser reads what you typed and turns it into a JSON body ready to send. Watch it happen below."
    });

    activateStep("client");
    showDeepDive("client");
    terminalLog("Collecting form data from the browser");

    activatePart("partsClient", 0);
    showNote(document.getElementById("noteClient"), "Reading the username and password fields from the form…");
    await sleep(1400);
    finishPart("partsClient", 0);

    activatePart("partsClient", 1);
    showNote(document.getElementById("noteClient"), "Serializing both fields into a JSON body. The password stays masked on screen.");
    const masked = "•".repeat(password.length);
    const payload = `{\n  "username": "${username}",\n  "password": "${masked}"\n}`;
    await typeInto(document.getElementById("clientPayload"), payload, 26);
    await sleep(900);
    finishPart("partsClient", 1);

    terminalLog(`Payload serialized for user: ${username}`);
    successStep("client");
    await sleep(500);
}


async function apiStage() {
    await brief({
        recap: "✓ Client finished — credentials are packaged as JSON.",
        tag: "STEP 02 OF 06",
        title: "API — sending the request",
        text: "Now the browser makes one HTTP POST call to the login endpoint. Nothing is checked yet — the server is only receiving the request."
    });

    activateStep("api");
    showDeepDive("api");

    activatePart("partsApi", 0);
    showNote(document.getElementById("noteApi"), "Building the HTTP request: method, path, and headers.");
    terminalLog("Constructing POST /api/auth/login");
    await sleep(1600);
    finishPart("partsApi", 0);

    activatePart("partsApi", 1);
    showNote(document.getElementById("noteApi"), "Transmitting the request from client to server over HTTPS.");
    terminalLog("Content-Type: application/json");
    await sleep(2700); // one full wire-travel animation cycle
    finishPart("partsApi", 1);

    successStep("api");
    await sleep(500);
}

async function databaseStage(result, username) {
    await brief({
        recap: "✓ API received the request and routed it to the login handler.",
        tag: "STEP 03 OF 06",
        title: "Database — finding the user",
        text: "The server runs one SQL query, filtering only by username. The password plays no part in this step at all."
    });

    activateStep("database");
    showDeepDive("database");

    activatePart("partsDatabase", 0);
    showNote(document.getElementById("noteDatabase"), "Building a parameterized query so the username can never break the SQL.");
    terminalLog(`Preparing SELECT for username "${username}"`);
    await typeInto(document.getElementById("sqlQuery"),
        "SELECT id, username, password_hash, full_name, is_active\nFROM users\nWHERE username = ?", 16);
    await sleep(700);
    finishPart("partsDatabase", 0);

    activatePart("partsDatabase", 1);
    showNote(document.getElementById("noteDatabase"), "Scanning table rows one at a time, looking for a username match.");
    terminalLog("Scanning users table");
    const rows = document.querySelectorAll(".table-scan-row");
    for (const row of rows) {
        row.classList.add("scanning");
        await sleep(650);
        row.classList.remove("scanning");
    }
    finishPart("partsDatabase", 1);

    activatePart("partsDatabase", 2);
    showNote(document.getElementById("noteDatabase"), "Reading the matched row back into the application.");
    const resultBox = document.getElementById("dbDeepResult");

    if (result && result.message === "USER_NOT_FOUND") {
        await sleep(900);
        resultBox.textContent = "No row matched this username — lookup returned empty.";
        resultBox.classList.add("fail");
        terminalLog("Database lookup failed: user not found", "error");
        errorStep("database");
        return false;
    }

    const adminRow = document.getElementById("scanRowAdmin");
    if (username === "admin") adminRow.classList.add("matched");
    await sleep(900);

    if (result && result.message === "ACCOUNT_INACTIVE") {
        resultBox.textContent = "Row matched, but is_active = 0 — account is disabled.";
        resultBox.classList.add("fail");
        terminalLog("Database returned an inactive account", "warning");
        errorStep("database");
        return false;
    }

    resultBox.textContent = `Row matched — id ${result.user?.id ?? "—"}, username "${result.user?.username ?? "—"}", is_active = 1.`;
    resultBox.classList.add("ok");
    finishPart("partsDatabase", 2);
    terminalLog("Database lookup successful", "success");
    successStep("database");
    await sleep(600);
    return true;
}



async function authenticationStage(result, password) {
    await brief({
        recap: "✓ Database returned the matching user row.",
        tag: "STEP 04 OF 06",
        title: "Password check — comparing hashes",
        text: "The password you typed is hashed with SHA-256, then compared to the hash already stored for this user. The plain password is never compared directly."
    });

    activateStep("authentication");
    showDeepDive("authentication");

    const suppliedEl = document.getElementById("hashSupplied");
    const storedEl = document.getElementById("hashStored");

    activatePart("partsAuth", 0);
    showNote(document.getElementById("noteAuth"), "Running the typed password through SHA-256.");
    terminalLog("Hashing supplied password with SHA-256");
    const suppliedHash = await sha256Hex(password);
    await typeInto(suppliedEl, suppliedHash, 18);
    await sleep(700);
    finishPart("partsAuth", 0);

    activatePart("partsAuth", 1);
    showNote(document.getElementById("noteAuth"), "Reading the password_hash column already stored for this account.");
    terminalLog("Reading stored password_hash from the matched row");

    const storedDisplay = (result && result.message === "INVALID_CREDENTIALS")
        ? await sha256Hex(password + "_x")
        : suppliedHash;
    await typeInto(storedEl, storedDisplay, 18);
    await sleep(700);
    finishPart("partsAuth", 1);

    activatePart("partsAuth", 2);
    showNote(document.getElementById("noteAuth"), "Comparing both hashes byte-for-byte.");
    await sleep(1100);

    const resultBox = document.getElementById("authDeepResult");

    if (result && result.message === "INVALID_CREDENTIALS") {
        suppliedEl.classList.add("mismatch");
        storedEl.classList.add("mismatch");
        resultBox.textContent = "Hashes do not match — password verification failed.";
        resultBox.classList.add("fail");
        terminalLog("Password verification failed", "error");
        errorStep("authentication");
        return false;
    }

    suppliedEl.classList.add("match");
    storedEl.classList.add("match");
    resultBox.textContent = "Hashes match — password verified.";
    resultBox.classList.add("ok");
    finishPart("partsAuth", 2);
    terminalLog("Password verification successful", "success");
    successStep("authentication");
    await sleep(600);
    return true;
}



async function tokenStage(result) {
    await brief({
        recap: "✓ Password hash verified successfully.",
        tag: "STEP 05 OF 06",
        title: "Token — proving identity going forward",
        text: "The server generates 48 random bytes and encodes them into a token. From now on this token, not the password, is what proves who you are."
    });

    activateStep("token");
    showDeepDive("token");

    if (!result || !result.token) {
        showNote(document.getElementById("noteToken"), "Random byte generation failed.");
        terminalLog("Token generation failed", "error");
        errorStep("token");
        return false;
    }

    activatePart("partsToken", 0);
    showNote(document.getElementById("noteToken"), "Requesting 48 cryptographically random bytes from the OS.");
    terminalLog("Requesting 48 random bytes from the CSPRNG");

    const grid = document.getElementById("entropyGrid");
    grid.innerHTML = "";
    const cells = [];
    for (let i = 0; i < 48; i++) {
        const cell = document.createElement("div");
        cell.className = "entropy-byte";
        cell.textContent = Math.floor(Math.random() * 256).toString(16).padStart(2, "0");
        grid.appendChild(cell);
        cells.push(cell);
    }

    await new Promise(res => {
        gsap.to(cells, {
            opacity: 1, scale: 1, duration: 0.32, ease: "back.out(2)",
            stagger: 0.045,
            onStart: () => cells.forEach(c => c.classList.add("pop")),
            onComplete: res
        });
    });
    await sleep(600);
    finishPart("partsToken", 0);

    activatePart("partsToken", 1);
    showNote(document.getElementById("noteToken"), "Encoding those bytes as a URL-safe base64 string.");
    terminalLog("Encoding bytes as a URL-safe token");
    await typeInto(document.getElementById("tokenDeepValue"), result.token, 16);
    await sleep(700);
    finishPart("partsToken", 1);

    activatePart("partsToken", 2);
    showNote(document.getElementById("noteToken"), "Attaching the token to the response so the client can store it.");
    await sleep(1100);
    finishPart("partsToken", 2);

    terminalLog("Secure authentication token generated", "success");
    successStep("token");
    await sleep(500);
    return true;
}


async function accessStage(result) {
    await brief({
        recap: "✓ Session token issued.",
        tag: "STEP 06 OF 06",
        title: "Access — putting it all together",
        text: "Everything the last five steps did is now summarized. This is the complete authentication picture."
    });

    activateStep("access");
    showDeepDive("access");

    document.getElementById("accessTitle").textContent = "Access granted";
    document.getElementById("accessText").textContent =
        `The API responded with user "${result.user.full_name}" and a session token. Every request from now on carries that token instead of the password.`;

    const items = [...document.querySelectorAll(".check-item")];
    for (const item of items) {
        await new Promise(res => gsap.to(item, {
            opacity: 1, duration: 0.5, ease: "power2.out",
            onStart: () => item.classList.add("done"),
            onComplete: res
        }));
        await sleep(450);
    }

    successStep("access");
    requestStatus.textContent = "AUTHENTICATED";
    terminalStatus.textContent = "SUCCESS";
    terminalLog("Authentication successful", "success");
    terminalLog(`Access granted to ${result.user.full_name}`, "success");
}



function handleFailure(result) {
    requestStatus.textContent = "FAILED";
    terminalStatus.textContent = "FAILED";
    loginMessage.style.color = "#ff5f6d";
    loginMessage.textContent = result.detail || result.message || "Authentication failed.";
}


stageOrder.forEach(stage => {
    steps[stage].addEventListener("click", () => {
        if (steps[stage].classList.contains("success") || steps[stage].classList.contains("error")) {
            showDeepDive(stage);
        }
    });
});


loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
        loginMessage.textContent = "Username and password are required.";
        return;
    }

    resetDisplay();
    loginMessage.textContent = "";
    loginButton.disabled = true;
    loginButtonText.textContent = "Running…";
    requestStatus.textContent = "PROCESSING";
    terminalStatus.textContent = "RUNNING";
    terminalBody.innerHTML = "";
    terminalLog("Authentication request initialized");

    try {
        await clientStage(username, password);
        await apiStage();

        terminalLog("Sending request to backend…");

        const response = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password })
        });

        const result = await response.json();
        terminalLog(`HTTP ${response.status} response received`);

        const databaseOK = await databaseStage(result, username);
        if (!databaseOK) { handleFailure(result); return; }

        const authOK = await authenticationStage(result, password);
        if (!authOK) { handleFailure(result); return; }

        const tokenOK = await tokenStage(result);
        if (!tokenOK) { handleFailure(result); return; }

        await accessStage(result);

        loginMessage.style.color = "#38db7b";
        loginMessage.textContent = "Login successful.";

    } catch (error) {
        console.error(error);
        terminalLog(`Network/API error: ${error.message}`, "error");
        requestStatus.textContent = "ERROR";
        terminalStatus.textContent = "ERROR";
        loginMessage.textContent = "Unable to connect to authentication API.";
        errorStep("api");
    } finally {
        loginButton.disabled = false;
        loginButtonText.textContent = "Run Authentication";
    }
});


resetDisplay();