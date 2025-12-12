// study-buddy.js - Simple Study Buddy Companion

// Buddy data
let buddyData = {
    level: 1,
    xp: 0,
    xpNeeded: 100,
    mood: 'happy',
    lastFed: 0,
    lastPlayed: 0,
    achievements: []
};

// Load buddy data from localStorage
function loadBuddyData() {
    try {
        let saved = localStorage.getItem('focuspact_buddy');
        if (saved) {
            buddyData = JSON.parse(saved);
        }
    } catch (e) {
        console.warn('Failed to load buddy data:', e);
    }
    updateBuddyDisplay();
    checkAchievements();
}

// Save buddy data to localStorage
function saveBuddyData() {
    try {
        localStorage.setItem('focuspact_buddy', JSON.stringify(buddyData));
    } catch (e) {
        console.warn('Failed to save buddy data:', e);
    }
}

// Update the buddy display
function updateBuddyDisplay() {
    document.getElementById('buddy-level').textContent = buddyData.level;
    document.getElementById('buddy-xp').textContent = buddyData.xp + '/' + buddyData.xpNeeded;
    document.getElementById('buddy-mood').textContent = buddyData.mood.charAt(0).toUpperCase() + buddyData.mood.slice(1);

    // Update progress bar
    let progressPercent = (buddyData.xp / buddyData.xpNeeded) * 100;
    document.getElementById('xp-bar').style.width = progressPercent + '%';

    // Update buddy appearance based on level
    updateBuddyAppearance();
}

// Update buddy appearance based on level
function updateBuddyAppearance() {
    let buddy = document.getElementById('buddy-character');
    let eyes = document.querySelector('.buddy-eyes');
    let mouth = document.querySelector('.buddy-mouth');

    if (buddyData.level >= 5) {
        eyes.textContent = '🤓';
        mouth.textContent = '😎';
    } else if (buddyData.level >= 3) {
        eyes.textContent = '👀';
        mouth.textContent = '🙂';
    } else {
        eyes.textContent = '👀';
        mouth.textContent = '😊';
    }
}

// Show message from buddy
function showBuddyMessage(message) {
    let messageDiv = document.getElementById('buddy-message');
    messageDiv.innerHTML = '<p>' + message + '</p>';

    // Add animation class
    messageDiv.classList.add('message-pop');
    setTimeout(() => {
        messageDiv.classList.remove('message-pop');
    }, 1000);
}

// Click on buddy (pet)
function petBuddy() {
    let messages = [
        'That tickles! 😄',
        'Thanks for the pets! 🐾',
        'I love attention! ❤️',
        'You\'re the best! 🌟',
        'Keep studying, friend! 📚'
    ];

    let randomMessage = messages[Math.floor(Math.random() * messages.length)];
    showBuddyMessage(randomMessage);

    // Add some XP for interaction
    addXP(5);
}

// Feed the buddy
function feedBuddy() {
    let now = Date.now();
    if (now - buddyData.lastFed < 300000) { // 5 minutes cooldown
        showBuddyMessage('I\'m not hungry right now! Maybe later? 🍽️');
        return;
    }

    buddyData.lastFed = now;
    buddyData.mood = 'happy';
    showBuddyMessage('Yummy! Thanks for the food! 🍎');
    addXP(10);
    saveBuddyData();
}

// Play with buddy
function playWithBuddy() {
    let now = Date.now();
    if (now - buddyData.lastPlayed < 600000) { // 10 minutes cooldown
        showBuddyMessage('I\'m tired from playing! Let\'s rest first. 🎾');
        return;
    }

    buddyData.lastPlayed = now;
    buddyData.mood = 'excited';
    showBuddyMessage('Whee! That was fun! Let\'s play again soon! 🎉');
    addXP(15);
    saveBuddyData();
}

// Encourage buddy
function encourageBuddy() {
    let messages = [
        'You got this! I believe in you! 💪',
        'Keep going! You\'re amazing! 🌟',
        'One step at a time! 📈',
        'You\'re my hero! 🦸',
        'Study power activate! ⚡'
    ];

    let randomMessage = messages[Math.floor(Math.random() * messages.length)];
    showBuddyMessage(randomMessage);
    buddyData.mood = 'motivated';
    saveBuddyData();
}

// Rest buddy
function restBuddy() {
    buddyData.mood = 'relaxed';
    showBuddyMessage('Ahh, that feels good! Ready for more studying! 😴');
    saveBuddyData();
}

// Add XP to buddy
function addXP(amount) {
    buddyData.xp += amount;

    // Check for level up
    if (buddyData.xp >= buddyData.xpNeeded) {
        buddyData.level += 1;
        buddyData.xp = buddyData.xp - buddyData.xpNeeded;
        buddyData.xpNeeded = buddyData.level * 100; // Increase XP needed each level

        showBuddyMessage('LEVEL UP! I\'m now level ' + buddyData.level + '! 🎉');
    }

    updateBuddyDisplay();
    checkAchievements();
    saveBuddyData();
}

// Check for achievements
function checkAchievements() {
    // Achievement 1: First Session
    if (buddyData.level >= 1 && !buddyData.achievements.includes('first_session')) {
        buddyData.achievements.push('first_session');
        unlockAchievement(1);
    }

    // Achievement 2: Level 5
    if (buddyData.level >= 5 && !buddyData.achievements.includes('level_5')) {
        buddyData.achievements.push('level_5');
        unlockAchievement(2);
    }

    // Check user data for streak achievements
    let userData = JSON.parse(localStorage.getItem('focuspact_user_data') || '{}');
    if (userData.stats) {
        // Achievement 3: 5 Day Streak
        if (userData.stats.currentStreak >= 5 && !buddyData.achievements.includes('streak_5')) {
            buddyData.achievements.push('streak_5');
            unlockAchievement(3);
        }

        // Achievement 4: Study Master (many sessions)
        if (userData.stats.totalSessions >= 50 && !buddyData.achievements.includes('study_master')) {
            buddyData.achievements.push('study_master');
            unlockAchievement(4);
        }
    }

    saveBuddyData();
}

// Unlock achievement
function unlockAchievement(id) {
    let achievement = document.getElementById('achievement-' + id);
    achievement.classList.remove('locked');
    achievement.classList.add('unlocked');

    showBuddyMessage('Achievement Unlocked! 🏆');
}

// Initialize when page loads
window.onload = function() {
    loadBuddyData();

    // Check for session completion (from other pages)
    let urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('session_complete') === 'true') {
        addXP(25); // Bonus XP for completing a session
        showBuddyMessage('Great job on your study session! You earned 25 XP! 📚');
    }
};

// Make functions global so HTML can call them
window.petBuddy = petBuddy;
window.feedBuddy = feedBuddy;
window.playWithBuddy = playWithBuddy;
window.encourageBuddy = encourageBuddy;
window.restBuddy = restBuddy;