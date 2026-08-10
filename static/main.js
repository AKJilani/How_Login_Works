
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

const pauseButton = document.getElementById("pauseButton");
const pauseButtonText = document.getElementById("pauseButtonText");

const steps = {
    client: document.getElementById("nodeClient"),
    api: document.getElementById("nodeApi"),
    database: document.getElementById("nodeDatabase"),
    authentication: document.getElementById("nodeAuthentication"),
    token: document.getElementById("nodeToken"),
    access: document.getElementById("nodeAccess"),
    tokenusage: document.getElementById("nodeTokenUsage")
};

const stageOrder = ["client", "api", "database", "authentication", "token", "access", "tokenusage"];

const ddViews = {};
document.querySelectorAll(".dd-view").forEach(el => { ddViews[el.dataset.view] = el; });

/* ---------------------------------------------------------
   PAUSE / RESUME
   isPaused gates our own sleep() loop; GSAP's global
   timeline is paused/resumed too so tween-driven animation
   (stepper packet, entropy pop, checklist reveal) freezes
   at exactly the same instant.
--------------------------------------------------------- */

let isPaused = false;
let pauseWaiters = [];
let runActive = false;

function togglePause() {
    if (!runActive) return;

    isPaused = !isPaused;

    if (isPaused) {
        gsap.globalTimeline.pause();
        pauseButton.classList.add("is-paused");
        pauseButtonText.textContent = "Resume";
        terminalLog("Playback paused by user", "warning");
    } else {
        gsap.globalTimeline.resume();
        pauseButton.classList.remove("is-paused");
        pauseButtonText.textContent = "Pause";
        terminalLog("Playback resumed");
        const waiters = pauseWaiters;
        pauseWaiters = [];
        waiters.forEach(fn => fn());
    }
}

pauseButton.addEventListener("click", togglePause);

/* ---------------------------------------------------------
   Small utilities
--------------------------------------------------------- */

/* sleep() that checks the pause flag every 60ms so a pause
   mid-wait takes effect almost immediately, and resuming
   continues the remaining wait rather than restarting it */
function sleep(ms) {
    return new Promise(resolve => {
        let remaining = ms;
        function tick() {
            if (isPaused) { pauseWaiters.push(tick); return; }
            if (remaining <= 0) { resolve(); return; }
            const chunk = Math.min(remaining, 60);
            remaining -= chunk;
            setTimeout(tick, chunk);
        }
        tick();
    });
}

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

/* typewriter effect, one character at a time — slow and readable */
async function typeInto(el, text, msPerChar = 34) {
    el.textContent = "";
    for (let i = 0; i < text.length; i++) {
        el.textContent += text[i];
        await sleep(msPerChar);
    }
}

/* fade a short note line in with new text */
function showNote(el, text) {
    if (!el) return;
    el.classList.remove("show");
    el.textContent = text;
    void el.offsetWidth; // restart transition
    el.classList.add("show");
}

/* ---------------------------------------------------------
   Part-chip helpers — marks progress WITHIN a step
--------------------------------------------------------- */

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

/* ---------------------------------------------------------
   Briefing overlay — recap of what just finished +
   preview of what's about to happen, held long enough to
   actually read before the internals start
--------------------------------------------------------- */

async function brief({ recap, tag, title, text }) {
    briefRecap.textContent = recap || "";
    briefTag.textContent = tag;
    briefTitle.textContent = title;
    briefText.textContent = text;

    ddBriefing.style.visibility = "visible";
    await new Promise(res => gsap.to(ddBriefing, { opacity: 1, duration: 0.6, ease: "power2.out", onComplete: res }));

    await sleep(4200); // generous reading time

    await new Promise(res => gsap.to(ddBriefing, {
        opacity: 0, duration: 0.5, ease: "power2.in",
        onComplete: () => { ddBriefing.style.visibility = "hidden"; res(); }
    }));
}

/* ---------------------------------------------------------
   Stepper control
--------------------------------------------------------- */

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
    gsap.to(stepperLineFill, { width: pct + "%", duration: 0.7, ease: "power2.inOut" });
    stepperPacket.classList.add("active");
    gsap.to(stepperPacket, { left: `calc(${pct}% - 6px)`, duration: 0.7, ease: "power2.inOut" });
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

/* ---------------------------------------------------------
   Client-side SHA-256 (Web Crypto) — for the educational
   side-by-side hash comparison only
--------------------------------------------------------- */

async function sha256Hex(message) {
    const data = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
}

/* ---------------------------------------------------------
   Reset whole display before a new run
--------------------------------------------------------- */

function resetDisplay() {
    resetStepper();
    showDeepDive("idle");
    ddBriefing.style.opacity = 0;
    ddBriefing.style.visibility = "hidden";
    requestStatus.textContent = "IDLE";
    terminalStatus.textContent = "READY";

    isPaused = false;
    pauseWaiters = [];
    pauseButton.classList.remove("is-paused");
    pauseButtonText.textContent = "Pause";
    pauseButton.disabled = true;

    ["dbDeepResult", "authDeepResult", "tokenUsageResult"].forEach(id => {
        const el = document.getElementById(id);
        el.textContent = ""; el.className = "dd-result";
    });

    ["hashSupplied", "hashStored"].forEach(id => {
        const el = document.getElementById(id);
        el.textContent = "— — — — — — — —"; el.className = "hash-value";
    });

    document.getElementById("tokenDeepValue").textContent = "generating…";
    document.getElementById("entropyGrid").innerHTML = "";
    document.getElementById("reqDemoHeaders").textContent = "Authorization: Bearer …";
    document.getElementById("reqDemoResponse").textContent = "waiting…";

    document.querySelectorAll(".table-scan-row").forEach(r => r.classList.remove("scanning", "matched"));
    document.querySelectorAll(".check-item").forEach(c => c.classList.remove("done"));
    document.querySelectorAll(".part-note").forEach(n => n.classList.remove("show"));
    document.querySelectorAll(".compare-card").forEach(c => c.classList.remove("lit"));

    ["partsClient", "partsApi", "partsDatabase", "partsAuth", "partsToken", "partsTokenUsage"].forEach(resetParts);
}

/* ---------------------------------------------------------
   STAGE 01 — CLIENT
--------------------------------------------------------- */

async function clientStage(username, password) {
    await brief({
        recap: "",
        tag: "STEP 01 OF 07",
        title: "Client — packaging your credentials",
        text: "First, the browser reads what you typed and turns it into a JSON body ready to send. Watch it happen below."
    });

    activateStep("client");
    showDeepDive("client");
    terminalLog("Collecting form data from the browser");

    activatePart("partsClient", 0);
    showNote(document.getElementById("noteClient"), "Reading the username and password fields from the form…");
    await sleep(2200);
    finishPart("partsClient", 0);

    activatePart("partsClient", 1);
    showNote(document.getElementById("noteClient"), "Serializing both fields into a JSON body. The password stays masked on screen.");
    const masked = "•".repeat(password.length);
    const payload = `{\n  "username": "${username}",\n  "password": "${masked}"\n}`;
    await typeInto(document.getElementById("clientPayload"), payload, 40);
    await sleep(1600);
    finishPart("partsClient", 1);

    terminalLog(`Payload serialized for user: ${username}`);
    successStep("client");
    await sleep(800);
}

/* ---------------------------------------------------------
   STAGE 02 — API
--------------------------------------------------------- */

async function apiStage() {
    await brief({
        recap: "✓ Client finished — credentials are packaged as JSON.",
        tag: "STEP 02 OF 07",
        title: "API — sending the request",
        text: "Now the browser makes one HTTP POST call to the login endpoint. Nothing is checked yet — the server is only receiving the request."
    });

    activateStep("api");
    showDeepDive("api");

    activatePart("partsApi", 0);
    showNote(document.getElementById("noteApi"), "Building the HTTP request: method, path, and headers.");
    terminalLog("Constructing POST /api/auth/login");
    await sleep(2400);
    finishPart("partsApi", 0);

    activatePart("partsApi", 1);
    showNote(document.getElementById("noteApi"), "Transmitting the request from client to server over HTTPS.");
    terminalLog("Content-Type: application/json");
    await sleep(3800); // roughly one full wire-travel animation cycle
    finishPart("partsApi", 1);

    successStep("api");
    await sleep(800);
}

/* ---------------------------------------------------------
   STAGE 03 — DATABASE
--------------------------------------------------------- */

async function databaseStage(result, username) {
    await brief({
        recap: "✓ API received the request and routed it to the login handler.",
        tag: "STEP 03 OF 07",
        title: "Database — finding the user",
        text: "The server runs one SQL query, filtering only by username. The password plays no part in this step at all."
    });

    activateStep("database");
    showDeepDive("database");

    activatePart("partsDatabase", 0);
    showNote(document.getElementById("noteDatabase"), "Building a parameterized query so the username can never break the SQL.");
    terminalLog(`Preparing SELECT for username "${username}"`);
    await typeInto(document.getElementById("sqlQuery"),
        "SELECT id, username, password_hash, full_name, is_active\nFROM users\nWHERE username = ?", 22);
    await sleep(1200);
    finishPart("partsDatabase", 0);

    activatePart("partsDatabase", 1);
    showNote(document.getElementById("noteDatabase"), "Scanning table rows one at a time, looking for a username match.");
    terminalLog("Scanning users table");
    const rows = document.querySelectorAll(".table-scan-row");
    for (const row of rows) {
        row.classList.add("scanning");
        await sleep(950);
        row.classList.remove("scanning");
    }
    finishPart("partsDatabase", 1);

    activatePart("partsDatabase", 2);
    showNote(document.getElementById("noteDatabase"), "Reading the matched row back into the application.");
    const resultBox = document.getElementById("dbDeepResult");

    if (result && result.message === "USER_NOT_FOUND") {
        await sleep(1400);
        resultBox.textContent = "No row matched this username — lookup returned empty.";
        resultBox.classList.add("fail");
        terminalLog("Database lookup failed: user not found", "error");
        errorStep("database");
        return false;
    }

    const adminRow = document.getElementById("scanRowAdmin");
    if (username === "admin") adminRow.classList.add("matched");
    await sleep(1400);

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
    await sleep(900);
    return true;
}

/* ---------------------------------------------------------
   STAGE 04 — AUTHENTICATION (password hash compare)
--------------------------------------------------------- */

async function authenticationStage(result, password) {
    await brief({
        recap: "✓ Database returned the matching user row.",
        tag: "STEP 04 OF 07",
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
    await typeInto(suppliedEl, suppliedHash, 26);
    await sleep(1200);
    finishPart("partsAuth", 0);

    activatePart("partsAuth", 1);
    showNote(document.getElementById("noteAuth"), "Reading the password_hash column already stored for this account.");
    terminalLog("Reading stored password_hash from the matched row");
    // Stored hash text is only known server-side; illustrate with the same
    // computed hash on success, and a deliberately different one on failure.
    const storedDisplay = (result && result.message === "INVALID_CREDENTIALS")
        ? await sha256Hex(password + "_x")
        : suppliedHash;
    await typeInto(storedEl, storedDisplay, 26);
    await sleep(1200);
    finishPart("partsAuth", 1);

    activatePart("partsAuth", 2);
    showNote(document.getElementById("noteAuth"), "Comparing both hashes byte-for-byte.");
    await sleep(1700);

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
    await sleep(900);
    return true;
}

/* ---------------------------------------------------------
   STAGE 05 — TOKEN
--------------------------------------------------------- */

async function tokenStage(result) {
    await brief({
        recap: "✓ Password hash verified successfully.",
        tag: "STEP 05 OF 07",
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
            opacity: 1, scale: 1, duration: 0.4, ease: "back.out(2)",
            stagger: 0.075,
            onStart: () => cells.forEach(c => c.classList.add("pop")),
            onComplete: res
        });
    });
    await sleep(1000);
    finishPart("partsToken", 0);

    activatePart("partsToken", 1);
    showNote(document.getElementById("noteToken"), "Encoding those bytes as a URL-safe base64 string.");
    terminalLog("Encoding bytes as a URL-safe token");
    await typeInto(document.getElementById("tokenDeepValue"), result.token, 24);
    await sleep(1200);
    finishPart("partsToken", 1);

    activatePart("partsToken", 2);
    showNote(document.getElementById("noteToken"), "Attaching the token to the response so the client can store it.");
    await sleep(1700);
    finishPart("partsToken", 2);

    terminalLog("Secure authentication token generated", "success");
    successStep("token");
    await sleep(800);
    return true;
}

/* ---------------------------------------------------------
   STAGE 06 — ACCESS
--------------------------------------------------------- */

async function accessStage(result) {
    await brief({
        recap: "✓ Session token issued.",
        tag: "STEP 06 OF 07",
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
            opacity: 1, duration: 0.6, ease: "power2.out",
            onStart: () => item.classList.add("done"),
            onComplete: res
        }));
        await sleep(700);
    }

    successStep("access");
    requestStatus.textContent = "AUTHENTICATED";
    terminalStatus.textContent = "SUCCESS";
    terminalLog("Authentication successful", "success");
    terminalLog(`Access granted to ${result.user.full_name}`, "success");
    await sleep(900);
}

/* ---------------------------------------------------------
   STAGE 07 — TOKEN IN ACTION
   Demonstrates (client-side simulation, no live backend
   route exists for this yet) how the token is used on a
   future request, and why it blocks an attacker who
   doesn't have it.
--------------------------------------------------------- */

async function tokenUsageStage(result) {
    await brief({
        recap: "✓ Login complete — you're holding a session token.",
        tag: "STEP 07 OF 07",
        title: "Token in action — what happens next",
        text: "This step is a simulation: it shows how the token you just received would be used on a real future request, and what happens if someone doesn't have it."
    });

    activateStep("tokenusage");
    showDeepDive("tokenusage");

    const shortToken = result.token.slice(0, 18) + "…";

    /* PART 1 — an authorized request using the token */
    activatePart("partsTokenUsage", 0);
    showNote(document.getElementById("noteTokenUsage"), "Simulating a future request that carries the token instead of the password.");
    terminalLog("Simulating GET /api/profile with Authorization header");

    document.getElementById("reqDemoHead").textContent = "GET /api/profile";
    await typeInto(document.getElementById("reqDemoHeaders"), `Authorization: Bearer ${shortToken}`, 20);
    await sleep(1200);

    document.getElementById("reqDemoResponse").textContent = "sending…";
    await sleep(1400);
    await typeInto(document.getElementById("reqDemoResponse"),
        `200 OK\n{\n  "username": "${result.user.username}",\n  "full_name": "${result.user.full_name}"\n}`, 18);
    await sleep(1600);
    finishPart("partsTokenUsage", 0);

    /* PART 2 — why the token is safer to carry than the password */
    activatePart("partsTokenUsage", 1);
    showNote(document.getElementById("noteTokenUsage"), "Here's what makes handing out this token different from handing out your password.");
    terminalLog("Reviewing token security properties");
    const cards = [...document.querySelectorAll(".compare-card")];
    for (const card of cards) {
        card.classList.add("lit");
        await sleep(1100);
    }
    await sleep(800);
    finishPart("partsTokenUsage", 1);

    /* PART 3 — a request WITHOUT the token gets rejected */
    activatePart("partsTokenUsage", 2);
    showNote(document.getElementById("noteTokenUsage"), "Now the same request, but without a valid token — this is what an attacker without it would see.");
    terminalLog("Simulating GET /api/profile with no Authorization header", "warning");

    document.getElementById("reqDemoHead").textContent = "GET /api/profile";
    await typeInto(document.getElementById("reqDemoHeaders"), "Authorization: (missing)", 30);
    await sleep(1200);

    document.getElementById("reqDemoResponse").textContent = "sending…";
    await sleep(1400);
    await typeInto(document.getElementById("reqDemoResponse"), "401 Unauthorized\n{\n  \"detail\": \"No valid token supplied\"\n}", 24);

    const resultBox = document.getElementById("tokenUsageResult");
    resultBox.textContent = "Without the correct token, the server refuses the request — even though it never asks for the password again, an attacker still can't get in without stealing this exact token.";
    resultBox.classList.add("ok");

    terminalLog("Request without a token was rejected (401)", "success");
    finishPart("partsTokenUsage", 2);

    successStep("tokenusage");
    await sleep(600);
}

/* ---------------------------------------------------------
   FAILURE
--------------------------------------------------------- */

function handleFailure(result) {
    requestStatus.textContent = "FAILED";
    terminalStatus.textContent = "FAILED";
    loginMessage.style.color = "#ff5f6d";
    loginMessage.textContent = result.detail || result.message || "Authentication failed.";
}

/* ---------------------------------------------------------
   Clicking a completed step re-opens its deep-dive view
--------------------------------------------------------- */

stageOrder.forEach(stage => {
    steps[stage].addEventListener("click", () => {
        if (steps[stage].classList.contains("success") || steps[stage].classList.contains("error")) {
            showDeepDive(stage);
        }
    });
});

/* ---------------------------------------------------------
   MAIN LOGIN FLOW
--------------------------------------------------------- */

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

    runActive = true;
    pauseButton.disabled = false;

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
        await tokenUsageStage(result);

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
        runActive = false;
        isPaused = false;
        gsap.globalTimeline.resume();
        pauseButton.disabled = true;
        pauseButton.classList.remove("is-paused");
        pauseButtonText.textContent = "Pause";
    }
});

/* ---------------------------------------------------------
   INITIAL STATE
--------------------------------------------------------- */

resetDisplay();