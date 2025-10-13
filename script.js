document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const playerNameInput = document.getElementById('player-name');
    const addPlayerBtn = document.getElementById('add-player-btn');
    const generateScheduleBtn = document.getElementById('generate-schedule-btn');

    // --- App State ---
    let players = { male: [], female: [] };
    let schedules = { male: [], female: [] };

    // UI elements mapping
    const ui = {
        male: {
            list: document.getElementById('male-player-list'),
            tournamentArea: document.getElementById('male-tournament-area'),
            scheduleOutput: document.getElementById('male-schedule-output'),
            standingsBody: document.querySelector('#male-standings-table tbody')
        },
        female: {
            list: document.getElementById('female-player-list'),
            tournamentArea: document.getElementById('female-tournament-area'),
            scheduleOutput: document.getElementById('female-schedule-output'),
            standingsBody: document.querySelector('#female-standings-table tbody')
        }
    };

    // --- Firebase Data Persistence ---
    function saveState() {
        if (typeof firebase === 'undefined') {
            console.error("Firebase is not initialized. Cannot save state.");
            return;
        }
        const appState = {
            players: players,
            schedules: schedules
        };
        const db = firebase.database();
        db.ref('tournament').set(appState).catch(error => {
            console.error("Error saving data to Firebase:", error);
        });
    }

    // NEW: This function sets up a real-time listener
    function setupRealtimeListener() {
        if (typeof firebase === 'undefined' || !firebase.apps.length) {
            console.error("Firebase is not initialized. Cannot set up listener.");
            setTimeout(setupRealtimeListener, 500);
            return;
        }
        
        const db = firebase.database();
        const tournamentRef = db.ref('tournament');

        // The .on() method listens for any changes to the data
        tournamentRef.on('value', (snapshot) => {
            if (snapshot.exists()) {
                const appState = snapshot.val();
                if (appState && appState.players) {
                    players = {
                        male: appState.players.male || [],
                        female: appState.players.female || []
                    };
                    schedules = {
                        male: appState.schedules ? appState.schedules.male || [] : [],
                        female: appState.schedules ? appState.schedules.female || [] : []
                    };
                } else {
                    console.warn("Database data was malformed. Starting fresh.");
                }
            } else {
                // If there's nothing in the database, ensure the app state is fresh
                console.log("No data in database. Initializing fresh state.");
                players = { male: [], female: [] };
                schedules = { male: [], female: [] };
            }
            // Re-render the entire UI with the new data from the database
            renderAll();
        }, (error) => {
            console.error("Error listening to Firebase data:", error);
        });
    }
    
    // --- Rendering ---
    function renderAll() {
        renderPlayers();
        ['male', 'female'].forEach(gender => {
            if (schedules[gender] && schedules[gender].length > 0) {
                ui[gender].tournamentArea.classList.remove('hidden');
                renderSchedule(gender);
                updateStandings(gender);
            } else {
                ui[gender].tournamentArea.classList.add('hidden');
            }
        });
        updateGenerateButtonState();
    }

    // --- Player Management ---
    const renderPlayers = () => {
        ['male', 'female'].forEach(gender => {
            const playerList = ui[gender].list;
            playerList.innerHTML = '';
            (players[gender] || []).forEach((player, index) => {
                const li = document.createElement('li');
                li.textContent = player.name;
                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = 'x';
                deleteBtn.classList.add('delete-btn');
                deleteBtn.onclick = () => removePlayer(gender, index);
                li.appendChild(deleteBtn);
                playerList.appendChild(li);
            });
        });
    };
    
    const addPlayer = () => {
        const name = playerNameInput.value.trim();
        const gender = document.querySelector('input[name="gender"]:checked').value;
        if (!players[gender]) players[gender] = [];
        if (name && !players[gender].some(p => p.name === name)) {
            players[gender].push({ name, p: 0, w: 0, l: 0, pd: 0 });
            playerNameInput.value = '';
            // We no longer need to call render here because the listener will do it
            saveState(); // Just save, the listener will handle the UI update
        }
        playerNameInput.focus();
    };

    const removePlayer = (gender, index) => {
        players[gender].splice(index, 1);
        schedules[gender] = [];
        // Just save, the listener will handle the UI update
        saveState();
    };

    const updateGenerateButtonState = () => {
        const malePlayers = players.male ? players.male.length : 0;
        const femalePlayers = players.female ? players.female.length : 0;
        generateScheduleBtn.disabled = malePlayers < 2 && femalePlayers < 2;
    };

    // --- Tournament Logic ---
    const generateAllSchedules = () => {
        ['male', 'female'].forEach(gender => {
            if (players[gender] && players[gender].length >= 2) {
                generateTournament(gender);
            }
        });
        saveState();
    };

    const generateTournament = (gender) => {
        let playersForSchedule = [...players[gender].map(p => p.name)];
        if (playersForSchedule.length % 2 !== 0) {
            playersForSchedule.push('BYE');
        }
        const numPlayers = playersForSchedule.length;
        const numRounds = numPlayers - 1;
        schedules[gender] = [];

        for (let round = 0; round < numRounds; round++) {
            const currentRound = [];
            for (let i = 0; i < numPlayers / 2; i++) {
                const p1 = playersForSchedule[i];
                const p2 = playersForSchedule[numPlayers - 1 - i];
                if (p1 !== 'BYE' && p2 !== 'BYE') {
                    currentRound.push({ p1, p2, score1: null, score2: null });
                }
            }
            schedules[gender].push(currentRound);
            playersForSchedule.splice(1, 0, playersForSchedule.pop());
        }
        // No need to call renderAll, saveState will trigger the listener
    };

    const renderSchedule = (gender) => {
        const outputDiv = ui[gender].scheduleOutput;
        outputDiv.innerHTML = '';
        (schedules[gender] || []).forEach((round, index) => {
            const roundDiv = document.createElement('div');
            roundDiv.classList.add('round');
            roundDiv.innerHTML = `<h3>Round ${index + 1}</h3>`;
            round.forEach((match, matchIndex) => {
                const matchDiv = document.createElement('div');
                matchDiv.classList.add('match');
                const score1 = match.score1 !== null ? match.score1 : '';
                const score2 = match.score2 !== null ? match.score2 : '';

                matchDiv.innerHTML = `
                    <span class="player-name p1">${match.p1}</span>
                    <input type="number" class="score-input" value="${score1}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="1" placeholder="0">
                    <span class="vs">-</span>
                    <input type="number" class="score-input" value="${score2}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="2" placeholder="0">
                    <span class="player-name p2">${match.p2}</span>
                `;
                roundDiv.appendChild(matchDiv);
            });
            outputDiv.appendChild(roundDiv);
        });
    };

    const updateStandings = (gender) => {
        const playerPool = players[gender] || [];
        const schedule = schedules[gender] || [];
        
        playerPool.forEach(p => { p.p = 0; p.w = 0; p.l = 0; p.pd = 0; });

        schedule.forEach(round => {
            round.forEach(match => {
                const { p1: p1Name, p2: p2Name, score1, score2 } = match;
                if (score1 !== null && score2 !== null && score1 !== '' && score2 !== '') {
                    const p1 = playerPool.find(p => p.name === p1Name);
                    const p2 = playerPool.find(p => p.name === p2Name);
                    if (!p1 || !p2) return;

                    p1.p++; p2.p++;
                    p1.pd += (parseInt(score1) - parseInt(score2));
                    p2.pd += (parseInt(score2) - parseInt(score1));
                    (parseInt(score1) > parseInt(score2)) ? (p1.w++, p2.l++) : (p2.w++, p1.l++);
                }
            });
        });

        playerPool.sort((a, b) => (b.w - a.w) || (b.pd - a.pd));

        const tableBody = ui[gender].standingsBody;
        tableBody.innerHTML = '';
        playerPool.forEach((player, index) => {
            const row = tableBody.insertRow();
            row.innerHTML = `
                <td>${index + 1}</td>
                <td>${player.name}</td>
                <td>${player.p}</td>
                <td>${player.w}</td>
                <td>${player.l}</td>
                <td>${player.pd > 0 ? '+' : ''}${player.pd}</td>
            `;
        });
    };

    // --- Event Listeners ---
    addPlayerBtn.addEventListener('click', addPlayer);
    playerNameInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') addPlayer();
    });
    generateScheduleBtn.addEventListener('click', generateAllSchedules);

    document.body.addEventListener('change', (e) => {
        if (e.target.classList.contains('score-input')) {
            const { gender, round, match, player } = e.target.dataset;
            // Create a temporary copy of the schedules to modify
            let tempSchedules = JSON.parse(JSON.stringify(schedules));
            const score = e.target.value === '' ? null : parseInt(e.target.value, 10);
            
            if (tempSchedules[gender] && tempSchedules[gender][round] && tempSchedules[gender][round][match]) {
                const matchData = tempSchedules[gender][round][match];
                player === '1' ? matchData.score1 = score : matchData.score2 = score;
                
                // Update the main schedules object and save it
                schedules = tempSchedules;
                saveState();
            }
        }
    });

    // --- Initial App Load ---
    // Start listening for real-time updates from Firebase
    setupRealtimeListener();
});

