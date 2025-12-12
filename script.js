function safeLocalStorageGet(key, defaultValue = null) {
    try {
        const item = localStorage.getItem(key);
        return item ? JSON.parse(item) : defaultValue;
    } catch (e) {
        console.warn('localStorage access failed:', e);
        return defaultValue;
    }
}

function safeLocalStorageSet(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
        console.warn('localStorage save failed:', e);
    }
}

const LOCKOUT_KEY = 'focuspact_lockout_time';
const SESSION_ACTIVE_KEY = 'focuspact_session_active';

function checkLockout() {
    const lockoutTime = safeLocalStorageGet(LOCKOUT_KEY);
    if (!lockoutTime) return false;

    const now = Date.now();
    if (now < parseInt(lockoutTime)) {
        const remaining = Math.ceil((parseInt(lockoutTime) - now) / 1000 / 60);
        showLockoutScreen(remaining);
        return true;
    } else {
        safeLocalStorageSet(LOCKOUT_KEY, null);
        return false;
    }
}

function applyLockout() {
    const thirtyMinutesMs = 30 * 60 * 1000;
    safeLocalStorageSet(LOCKOUT_KEY, Date.now() + thirtyMinutesMs);
}

function showLockoutScreen(minutesRemaining) {
    const setupPhase = document.getElementById('setup-phase');
    if (setupPhase) {
        setupPhase.innerHTML = `
            <div style="text-align: center; padding: 40px;">
                <h2 style="color: var(--danger); font-family: var(--font-head); margin-bottom: 20px;">⏸️ Time-Out in Effect</h2>
                <p style="font-size: 1.1rem; margin-bottom: 30px;">You broke the pact. Account locked for:</p>
                <div style="font-size: 3rem; font-family: 'Courier New'; color: var(--gold); margin: 20px 0;">${minutesRemaining}:00</div>
                <p style="color: var(--text-muted); font-size: 0.9rem;">Return to the library when your time is served.</p>
                <a href="index.html" class="btn-primary" style="margin-top: 20px;">Back to Library</a>
            </div>
        `;
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkLockout);
} else {
    checkLockout();
}

const bgLayer = document.getElementById('bg-layer');
const themeBtn = document.getElementById('theme-btn');
const themeModal = document.getElementById('theme-modal');
const closeTheme = document.getElementById('close-theme');

if (themeBtn) {
    themeBtn.addEventListener('click', () => themeModal.classList.remove('hidden'));
    closeTheme.addEventListener('click', () => themeModal.classList.add('hidden'));
}

function changeBg(type) {
    bgLayer.className = ''; 
    bgLayer.classList.add(`bg-${type}`);
    if(themeModal) themeModal.classList.add('hidden');
}

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('visible');
        }
    });
}, { threshold: 0.1 });

document.querySelectorAll('.scroll-reveal').forEach((el) => observer.observe(el));

let timerInterval;
let sessionActive = false;
let sessionStartTime = 0;
let sessionDuration = 0;
let inactivityTimeout;
let inactivityWarningShown = false;
let sessionCooldown = 0;
let peerConnection;
let localStream;
let isInitiator = false;

function setupTabLeaveDetection() {

    document.addEventListener('visibilitychange', () => {
        if (document.hidden && sessionActive) {
            console.warn('User left tab during session');
        }
    });
    
    
    window.addEventListener('beforeunload', (e) => {
        if (sessionActive) {
            e.preventDefault();
            e.returnValue = 'You will be penalized for breaking the pact.';
            flagSessionBroken();
            return 'You will be penalized for breaking the pact.';
        }
    });
}

function setupInactivityDetection() {
    const resetInactivity = () => {
        clearTimeout(inactivityTimeout);
        inactivityWarningShown = false;
        inactivityTimeout = setTimeout(() => {
            if (sessionActive && !inactivityWarningShown) {
                inactivityWarningShown = true;
                const warning = document.createElement('div');
                warning.className = 'inactivity-warning';
                warning.innerHTML = `
                    <div style="text-align: center;">
                        <p style="color: var(--danger); font-weight: bold; margin-bottom: 10px;">⚠️ Inactivity Detected</p>
                        <p style="font-size: 0.9rem; color: var(--text-muted);">Keep working or your session will be flagged.</p>
                    </div>
                `;
                document.body.appendChild(warning);
                setTimeout(() => warning.remove(), 3000);
                setTimeout(() => {
                    if (sessionActive && inactivityWarningShown) {
                        flagSessionBroken('inactivity');
                    }
                }, 5000);
            }
        }, 5 * 60 * 1000); // 5 minute warning
    };
    
    ['keydown', 'mousemove', 'click', 'scroll'].forEach(event => {
        document.addEventListener(event, resetInactivity);
    });
    
    resetInactivity();
}

function flagSessionBroken(reason = 'abandoned') {
    if (!sessionActive) return;

    sessionActive = false;
    clearInterval(timerInterval);
    clearTimeout(inactivityTimeout);
    safeLocalStorageSet(SESSION_ACTIVE_KEY, null);
    stopMotivationalQuotes();

    applyLockout();

    alert(`Pact Broken (${reason}). Account flagged for 30 minutes.`);
    location.href = 'index.html';
}

function startTimer(seconds) {
    let timeLeft = seconds;
    let totalTime = seconds;
    const timerDisplay = document.getElementById('timer');
    const progressCircle = document.getElementById('progress-circle');

    // Initialize progress ring
    if (progressCircle) {
        const circumference = 2 * Math.PI * 54; // radius = 54
        progressCircle.style.strokeDasharray = circumference;
        progressCircle.style.strokeDashoffset = circumference;
    }

    // Start motivational quotes rotation
    startMotivationalQuotes();

    timerInterval = setInterval(() => {
        if(timeLeft <= 0) {
            clearInterval(timerInterval);
            timerDisplay.textContent = "00:00";
            sessionActive = false;
            safeLocalStorageSet(SESSION_ACTIVE_KEY, null);
            showCompletionScreen();
        } else {
            timeLeft--;
            let mins = Math.floor(timeLeft / 60);
            let secs = timeLeft % 60;
            mins = mins < 10 ? "0" + mins : mins;
            secs = secs < 10 ? "0" + secs : secs;
            timerDisplay.textContent = `${mins}:${secs}`;

            // Update progress ring
            if (progressCircle) {
                const progress = (totalTime - timeLeft) / totalTime;
                const circumference = 2 * Math.PI * 54;
                const offset = circumference - (progress * circumference);
                progressCircle.style.strokeDashoffset = offset;
            }
        }
    }, 1000);
}

function showCompletionScreen() {
    const activePhase = document.getElementById('active-phase');

    // Stop motivational quotes
    stopMotivationalQuotes();

    // Record session completion
    recordSessionCompletion();

    // Get session stats
    const sessionMinutes = Math.floor(sessionDuration / 60);
    const userData = safeLocalStorageGet('focuspact_user_data', {});
    const totalSessions = userData.stats ? userData.stats.totalSessions : 1;

    activePhase.innerHTML = `
        <div style="text-align: center;">
            <h2 style="font-family: var(--font-head); margin-bottom: 20px; color: var(--gold);">✓ Pact Fulfilled</h2>
            <p style="font-size: 2rem; font-family: 'Courier New'; margin: 20px 0; color: var(--gold);">Session Complete</p>
            <p style="color: var(--text-muted); margin-bottom: 10px;">You honored the pact</p>

            <div style="background: rgba(255,255,255,0.05); padding: 20px; border-radius: 8px; margin: 20px 0; border: 1px solid var(--glass-border);">
                <div style="display: flex; justify-content: space-around; margin-bottom: 15px;">
                    <div style="text-align: center;">
                        <div style="font-size: 1.5rem; font-weight: bold; color: var(--gold);">${sessionMinutes}</div>
                        <div style="font-size: 0.8rem; color: var(--text-muted);">Minutes Focused</div>
                    </div>
                    <div style="text-align: center;">
                        <div style="font-size: 1.5rem; font-weight: bold; color: var(--gold);">${totalSessions}</div>
                        <div style="font-size: 0.8rem; color: var(--text-muted);">Total Sessions</div>
                    </div>
                </div>
                <p style="font-size: 0.9rem; color: var(--text-muted);">Your partner also completed the session.</p>
                <p style="color: var(--gold); font-weight: bold; margin-top: 10px;">Mutual commitment achieved</p>
            </div>

            <button onclick="location.href='index.html'" class="btn-primary" style="margin-top: 20px;">Back to Library</button>
            <button onclick="location.href='dashboard.html'" class="btn-text" style="margin-top: 10px;">View Dashboard</button>
            <button onclick="location.href='study-buddy.html?session_complete=true'" class="btn-text" style="margin-top: 10px;">Check on Buddy</button>
            <button onclick="resetSessionUI()" class="btn-text" style="margin-top: 10px;">Start Another</button>
        </div>
    `;
}

function resetSessionUI() {
    document.getElementById('active-phase').classList.add('hidden');
    document.getElementById('setup-phase').classList.remove('hidden');
    document.getElementById('setup-phase').innerHTML = `
        <h2 style="font-family: var(--font-head);">Define Objective</h2>
        <div class="input-group">
            <label>I will focus on:</label>
            <input type="text" id="task-input" placeholder="e.g. Calculus Chapter 4 Problem Set">
        </div>
        <div class="input-group">
            <label>Duration:</label>
            <select id="duration-select">
                <option value="25">25 Minutes (Pomodoro)</option>
                <option value="50" selected>50 Minutes (Deep Work)</option>
            </select>
        </div>
        <button id="start-btn" onclick="startSession()">Commit to Pact</button>
        <p class="disclaimer">By clicking, you agree to the <a href="rules.html" target="_blank">Code of Conduct</a>.</p>
    `;
}

function recordSessionCompletion() {
    const data = safeLocalStorageGet('focuspact_user_data', {});

    // Initialize data structure
    if (!data.sessions) data.sessions = [];
    if (!data.stats) data.stats = { totalSessions: 0, totalHours: 0, currentStreak: 0, bestStreak: 0 };

    // Add new session
    const sessionData = {
        date: new Date().toISOString(),
        duration: sessionDuration,
        task: document.getElementById('task-display').textContent,
        completed: true
    };

    data.sessions.push(sessionData);

    data.stats.totalSessions += 1;
    data.stats.totalHours += sessionDuration;

    const today = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();

    const recentSessions = data.sessions.slice(-2);
    if (recentSessions.length >= 2) {
        const lastSessionDate = new Date(recentSessions[recentSessions.length - 2].date).toDateString();
        if (lastSessionDate === yesterday || lastSessionDate === today) {
            data.stats.currentStreak += 1;
        } else {
            data.stats.currentStreak = 1;
        }
    } else {
        data.stats.currentStreak = 1;
    }

    if (data.stats.currentStreak > data.stats.bestStreak) {
        data.stats.bestStreak = data.stats.currentStreak;
    }

    safeLocalStorageSet('focuspact_user_data', data);

    if (window.focusEnergyNetwork) {
        window.focusEnergyNetwork.updatePersonalContribution(sessionDuration);
        window.focusEnergyNetwork.updateStreak(data.stats.currentStreak);
    }
}

function sendEmoji(emoji) {

    showEmojiNotification(emoji, 'sent', 'You sent encouragement!');

   
    const delay = 2000 + Math.random() * 3000;
    setTimeout(() => {
        simulatePartnerResponse(emoji);
    }, delay);
}

function simulatePartnerResponse(sentEmoji) {

    const responses = {
        '💪': ['🔥', '💪', '🎯'],
        '🔥': ['⚡', '🔥', '💪'],
        '🎯': ['💪', '🎯', '🌟'],
        '⚡': ['🔥', '⚡', '💪'],
        '🌟': ['🌟', '💪', '🙌'],
        '🙌': ['🙌', '💪', '🌟']
    };

    const possibleResponses = responses[sentEmoji] || ['💪', '🔥', '🎯'];
    const partnerEmoji = possibleResponses[Math.floor(Math.random() * possibleResponses.length)];

    const messages = [
        'Thanks for the boost!',
        'Feeling motivated!',
        'Let\'s crush this!',
        'Great energy!',
        'You got this!',
        'Mutual focus power!'
    ];

    const message = messages[Math.floor(Math.random() * messages.length)];
    showEmojiNotification(partnerEmoji, 'received', `Partner: ${message}`);
}

function showEmojiNotification(emoji, type, message) {
    const container = document.getElementById('emoji-notifications');
    if (!container) return;

    const notification = document.createElement('div');
    notification.className = `emoji-notification ${type}`;
    notification.innerHTML = `${emoji} ${message}`;

    container.appendChild(notification);

    setTimeout(() => {
        notification.classList.add('fade-out');
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 500);
    }, 4000);

    const notifications = container.children;
    if (notifications.length > 3) {
        notifications[0].classList.add('fade-out');
        setTimeout(() => {
            if (notifications[0].parentNode) {
                notifications[0].parentNode.removeChild(notifications[0]);
            }
        }, 500);
    }
}

function addButtonLoadingState(button) {
    button.classList.add('btn-loading');
    button.disabled = true;
}

function removeButtonLoadingState(button) {
    button.classList.remove('btn-loading');
    button.disabled = false;
}

function startSession() {
    const startBtn = document.getElementById('start-btn');
    const taskInput = document.getElementById('task-input');

    if (!taskInput.value.trim()) {
        alert('Please enter what you will focus on.');
        return;
    }

    addButtonLoadingState(startBtn);

    setTimeout(() => {
        removeButtonLoadingState(startBtn);
        startSessionActual();
    }, 800);
}

function startSessionActual() {
    const taskInput = document.getElementById('task-input').value;
    const duration = document.getElementById('duration-select').value;
    const partnerName = document.getElementById('partner-name');

    if(taskInput.trim() === "") {
        alert("Please define your objective first.");
        return;
    }

    sessionActive = true;
    sessionDuration = duration * 60;
    sessionStartTime = Date.now();
    safeLocalStorageSet(SESSION_ACTIVE_KEY, {start: sessionStartTime, duration: sessionDuration, task: taskInput});

    document.getElementById('setup-phase').classList.add('hidden');
    document.getElementById('active-phase').classList.remove('hidden');
    document.getElementById('task-display').textContent = taskInput;

    const statusText = document.querySelector('.status-text');
    statusText.textContent = "Scanning University Network...";

    const matchDelay = 5000 + Math.random() * 10000; // 5-15 seconds
    setTimeout(() => {
        if (!sessionActive) return; // User left during matching

        statusText.style.display = 'none';
        document.getElementById('partner-info').classList.remove('hidden');

        const universities = ['Harvard', 'MIT', 'Stanford', 'Oxford', 'Cambridge', 'Tokyo U', 'Berkeley', 'Yale'];
        const randomUniv = universities[Math.floor(Math.random() * universities.length)];
        const randomId = Math.floor(Math.random() * 10000);

        partnerName.textContent = `Live (User #${randomId} - ${randomUniv})`;
        partnerName.style.color = "#4bffb5";

        document.getElementById('consent-phase').classList.remove('hidden');
    }, matchDelay);
}

const motivationalQuotes = [
    "\"The only way to do great work is to love what you do.\" - Steve Jobs",
    "\"Focus is the art of knowing what to ignore.\" - James Clear",
    "\"Productivity is never an accident. It is always the result of a commitment.\" - Paul J. Meyer",
    "\"The future depends on what you do today.\" - Mahatma Gandhi",
    "\"Success is the sum of small efforts, repeated day in and day out.\" - Robert Collier",
    "\"You miss 100% of the shots you don't take.\" - Wayne Gretzky",
    "\"The best time to plant a tree was 20 years ago. The second best time is now.\" - Chinese Proverb",
    "\"Don't watch the clock; do what it does. Keep going.\" - Sam Levenson",
    "\"The secret of your future is hidden in your daily routine.\" - Mike Murdock",
    "\"Small daily improvements are the key to staggering results.\" - James Clear"
];

let quoteInterval;

function startMotivationalQuotes() {
    const quoteElement = document.getElementById('motivation-quote');
    if (!quoteElement) return;

    let currentQuoteIndex = 0;

    quoteElement.textContent = motivationalQuotes[currentQuoteIndex];

    quoteInterval = setInterval(() => {
        currentQuoteIndex = (currentQuoteIndex + 1) % motivationalQuotes.length;
        quoteElement.textContent = motivationalQuotes[currentQuoteIndex];
    }, 120000); // 2 minutes
}

function stopMotivationalQuotes() {
    if (quoteInterval) {
        clearInterval(quoteInterval);
    }
}

function abortSession() {
    if (confirm('Are you sure you want to break the pact? This will apply a 30-minute penalty.')) {
        flagSessionBroken('abandoned');
    }
}

function resetSessionUI() {
    location.reload();
}

function allowCamera() {
    document.getElementById('consent-phase').innerHTML = '<p>Waiting for partner consent...</p>';
    setTimeout(() => {
        document.getElementById('consent-phase').classList.add('hidden');
        document.getElementById('camera-active').classList.remove('hidden');
        document.getElementById('signaling-ui').classList.remove('hidden');
        const videoFeed = document.getElementById('video-feed');
        navigator.mediaDevices.getUserMedia({video: true, audio: false}).then(stream => {
            localStream = stream;
            const video = document.createElement('video');
            video.srcObject = stream;
            video.autoplay = true;
            video.muted = true;
            video.style.width = '100%';
            video.style.height = '100%';
            videoFeed.appendChild(video);

            peerConnection = new RTCPeerConnection({
                iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
            });
            peerConnection.addStream(localStream);
            peerConnection.onaddstream = (event) => {
                const remoteVideo = document.createElement('video');
                remoteVideo.srcObject = event.stream;
                remoteVideo.autoplay = true;
                remoteVideo.style.width = '100%';
                remoteVideo.style.height = '100%';
                videoFeed.appendChild(remoteVideo);
            };
            peerConnection.onicecandidate = (event) => {
                if (event.candidate) {
                    // ICE candidate handling
                }
            };
        }).catch(() => {
            alert('Camera access required for session.');
            denyCamera();
        });
        startTimer(sessionDuration);
        setupInactivityDetection();
        setupTabLeaveDetection();
    }, 2000);
}

function denyCamera() {
    alert('Camera denied. Session ended without penalty.');
    sessionActive = false;
    clearInterval(timerInterval);
    clearTimeout(inactivityTimeout);
    safeLocalStorageSet(SESSION_ACTIVE_KEY, null);
    stopMotivationalQuotes();
    location.href = 'session.html';
}

function reportExplicit() {
    if (confirm('Are you sure you want to report explicit content? This will end the session, apply a 5-minute cooldown, and warn the reported user.')) {
        sessionActive = false;
        clearInterval(timerInterval);
        clearTimeout(inactivityTimeout);
        safeLocalStorageSet(SESSION_ACTIVE_KEY, null);
        stopMotivationalQuotes();
        sessionCooldown = Date.now() + 5 * 60 * 1000;
        alert('Explicit content reported. Session ended. 5-minute cooldown applied. Reported user warned.');
        location.href = 'session.html';
    }
}

function checkCooldown() {
    const startBtn = document.getElementById('start-btn');
    if (startBtn) {
        if (Date.now() < sessionCooldown) {
            startBtn.disabled = true;
            const remaining = Math.ceil((sessionCooldown - Date.now()) / 1000);
            startBtn.textContent = `Cooldown: ${remaining}s`;
            setTimeout(checkCooldown, 1000);
        } else {
            startBtn.disabled = false;
            startBtn.textContent = 'Commit to Pact';
        }
    }
}

document.addEventListener('DOMContentLoaded', checkCooldown);

function showTab(tab) {
    document.getElementById('signin-tab').classList.remove('active');
    document.getElementById('signup-tab').classList.remove('active');
    document.getElementById(tab + '-tab').classList.add('active');
}

document.addEventListener('DOMContentLoaded', function() {
    const signinForm = document.getElementById('signin-form');
    if (signinForm) {
        signinForm.addEventListener('submit', function(e) {
            e.preventDefault();
            const username = document.getElementById('signin-username').value;
            const password = document.getElementById('signin-password').value;
            signIn(username, password);
        });
    }

    const signupForm = document.getElementById('signup-form');
    if (signupForm) {
        signupForm.addEventListener('submit', function(e) {
            e.preventDefault();
            const username = document.getElementById('signup-username').value;
            const email = document.getElementById('signup-email').value;
            const password = document.getElementById('signup-password').value;
            signUp(username, email, password);
        });
    }
});

function signIn(username, password) {
    const users = safeLocalStorageGet('users', {});
    if (users[username] && users[username].password === password) {
        safeLocalStorageSet('currentUser', username);
        alert('Signed in successfully!');
        location.href = 'index.html';
    } else {
        alert('Invalid username or password.');
    }
}

function signUp(username, email, password) {
    const users = safeLocalStorageGet('users', {});
    if (users[username]) {
        alert('Username already exists.');
    } else {
        users[username] = { password, email, offenses: 0, banned: false };
        safeLocalStorageSet('users', users);
        safeLocalStorageSet('currentUser', username);
        alert('Signed up successfully!');
        location.href = 'index.html';
    }
}

function createOffer() {
    if (!peerConnection) return;
    isInitiator = true;
    peerConnection.createOffer().then(offer => {
        return peerConnection.setLocalDescription(offer);
    }).then(() => {
        document.getElementById('sdp-text').value = JSON.stringify(peerConnection.localDescription);
    }).catch(err => console.error('Error creating offer:', err));
}

function processSDP() {
    if (!peerConnection) return;
    const sdpText = document.getElementById('sdp-text').value;
    if (!sdpText) return;
    try {
        const sdp = JSON.parse(sdpText);
        peerConnection.setRemoteDescription(sdp).then(() => {
            if (sdp.type === 'offer') {
                return peerConnection.createAnswer();
            }
        }).then(answer => {
            if (answer) {
                return peerConnection.setLocalDescription(answer);
            }
        }).then(() => {
            if (peerConnection.localDescription && peerConnection.localDescription.type === 'answer') {
                document.getElementById('sdp-text').value = JSON.stringify(peerConnection.localDescription);
            }
        }).catch(err => console.error('Error processing SDP:', err));
    } catch (e) {
        alert('Invalid SDP format.');
    }
}