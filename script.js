document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const playerNameInput = document.getElementById('player-name');
    const addPlayerBtn = document.getElementById('add-player-btn');
    const generateScheduleBtn = document.getElementById('generate-schedule-btn');

    // --- App State (managed by Firebase listener) ---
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

    // --- Firebase: The Single Source of Truth ---
    function setupRealtimeListener() {
        if (typeof firebase === 'undefined') {
            console.error("Firebase is not initialized.");
            return;
        }
        const db = firebase.database();
        const tournamentRef = db.ref('tournament');

        tournamentRef.on('value', (snapshot) => {
            const appState = snapshot.val();
            if (appState) {
                // Ensure local state always reflects the database, even if parts are empty
                players = appState.players || { male: [], female: [] };
                schedules = appState.schedules || { male: [], female: [] };
            } else {
                // If there's nothing in the database, start with a clean slate
                players = { male: [], female: [] };
                schedules = { male: [], female: [] };
            }
            renderAll();
        }, (error) => {
            console.error("Firebase read failed:", error);
        });
    }
    
    // --- Main Logic (Functions now write directly to Firebase) ---
    const addPlayer = () => {
        const name = playerNameInput.value.trim();
        const gender = document.querySelector('input[name="gender"]:checked').value;

        if (name && typeof firebase !== 'undefined') {
            const currentPlayers = players[gender] || [];
            
            if (currentPlayers.some(p => p.name.toLowerCase() === name.toLowerCase())) {
                console.warn("Player already exists.");
                playerNameInput.focus();
                return; // Stop if player exists
            }
            
            const newPlayer = { name, p: 0, w: 0, l: 0, pd: 0 };
            const updatedPlayers = [...currentPlayers, newPlayer];
            
            // Tell the database to update the list for this gender
            const playersRef = firebase.database().ref(`tournament/players/${gender}`);
            playersRef.set(updatedPlayers);

            playerNameInput.value = '';
            playerNameInput.focus();
        }
    };
    
    const removePlayer = (gender, index) => {
        if (players[gender] && players[gender][index]) {
            // Create a new list without the player at the given index
            const updatedPlayers = players[gender].filter((_, i) => i !== index);
            
            // Tell the database to update the player list and remove the schedule
            const playersRef = firebase.database().ref(`tournament/players/${gender}`);
            const scheduleRef = firebase.database().ref(`tournament/schedules/${gender}`);
            
            playersRef.set(updatedPlayers);
            scheduleRef.remove(); // Also remove the corresponding schedule
        }
    };

    const generateAllSchedules = () => {
        // This is a larger update, so we'll calculate schedules locally and save the whole object
        let newSchedules = { male: [], female: [] };
        ['male', 'female'].forEach(gender => {
            if (players[gender] && players[gender].length >= 2) {
                newSchedules[gender] = generateTournament(gender);
            }
        });
        
        const schedulesRef = firebase.database().ref('tournament/schedules');
        schedulesRef.set(newSchedules);
    };

    const generateTournament = (gender) => {
        let playersForSchedule = [...players[gender].map(p => p.name)];
        let newSchedule = [];
        
        if (playersForSchedule.length % 2 !== 0) {
            playersForSchedule.push('BYE');
        }
        
        const numPlayers = playersForSchedule.length;
        const numRounds = numPlayers - 1;

        for (let round = 0; round < numRounds; round++) {
            const currentRound = [];
            for (let i = 0; i < numPlayers / 2; i++) {
                const p1 = playersForSchedule[i];
                const p2 = playersForSchedule[numPlayers - 1 - i];
                if (p1 !== 'BYE' && p2 !== 'BYE') {
                    currentRound.push({ p1, p2, score1: null, score2: null });
                }
            }
            newSchedule.push(currentRound);
            playersForSchedule.splice(1, 0, playersForSchedule.pop());
        }
        return newSchedule;
    };
    
    // --- Rendering (Only reads local state, never writes to it) ---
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

    const renderPlayers = () => {
        ['male', 'female'].forEach(gender => {
            const playerList = ui[gender].list;
            playerList.innerHTML = '';
            if (players[gender]) {
                players[gender].forEach((player, index) => {
                    const li = document.createElement('li');
                    li.textContent = player.name;
                    const deleteBtn = document.createElement('button');
                    deleteBtn.textContent = 'x';
                    deleteBtn.classList.add('delete-btn');
                    deleteBtn.onclick = () => removePlayer(gender, index);
                    li.appendChild(deleteBtn);
                    playerList.appendChild(li);
                });
            }
        });
    };

    const updateGenerateButtonState = () => {
        const hasMalePlayers = players.male && players.male.length >= 2;
        const hasFemalePlayers = players.female && players.female.length >= 2;
        generateScheduleBtn.disabled = !hasMalePlayers && !hasFemalePlayers;
    };

    const renderSchedule = (gender) => {
        const outputDiv = ui[gender].scheduleOutput;
        outputDiv.innerHTML = '';
        if (!schedules[gender]) return;

        schedules[gender].forEach((round, index) => {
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
                    <input type="number" class="score-input" value="${score1}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="1" placeholder="-">
                    <span class="vs">:</span>
                    <input type="number" class="score-input" value="${score2}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="2" placeholder="-">
                    <span class="player-name p2">${match.p2}</span>
                `;
                roundDiv.appendChild(matchDiv);
            });
            outputDiv.appendChild(roundDiv);
        });
    };

    const updateStandings = (gender) => {
        if (!players[gender] || !schedules[gender]) return;
        const playerPool = [...players[gender]];
        
        playerPool.forEach(p => { p.p = 0; p.w = 0; p.l = 0; p.pd = 0; });

        schedules[gender].forEach(round => {
            round.forEach(match => {
                const { p1: p1Name, p2: p2Name, score1, score2 } = match;
                if (score1 !== null && score2 !== null && score1 !== '' && score2 !== '') {
                    const p1 = playerPool.find(p => p.name === p1Name);
                    const p2 = playerPool.find(p => p.name === p2Name);
                    if (!p1 || !p2) return;

                    p1.p++; p2.p++;
                    const s1 = parseInt(score1);
                    const s2 = parseInt(score2);
                    p1.pd += (s1 - s2);
                    p2.pd += (s2 - s1);
                    (s1 > s2) ? (p1.w++, p2.l++) : (p2.w++, p1.l++);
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
            const score = e.target.value === '' ? null : parseInt(e.target.value, 10);
            
            if (typeof firebase !== 'undefined') {
                const scoreRef = firebase.database().ref(`tournament/schedules/${gender}/${round}/${match}/score${player}`);
                scoreRef.set(score);
            }
        }
    });

    // --- Initial App Load ---
    setupRealtimeListener();
});

