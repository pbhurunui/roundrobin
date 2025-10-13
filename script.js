document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const playerNameInput = document.getElementById('player-name');
    const playerYearInput = document.getElementById('player-year');
    const playerHouseSelect = document.getElementById('player-house');
    const addPlayerBtn = document.getElementById('add-player-btn');
    const generateScheduleBtn = document.getElementById('generate-schedule-btn');
    const playerSetupSection = document.getElementById('player-setup-section');
    const tournamentSetupSection = document.getElementById('tournament-setup-section');
    const resultsHr = document.querySelector('.results-hr');
    const editPlayersBtn = document.getElementById('edit-players-btn');
    const resetTournamentBtn = document.getElementById('reset-tournament-btn');

    // --- App State (managed by Firebase listener) ---
    let players = { male: [], female: [] };
    let schedules = { male: [], female: [] };

    // UI elements mapping
    const ui = {
        male: {
            list: document.getElementById('male-player-list'),
            tournamentArea: document.getElementById('male-tournament-area'),
            scheduleArea: document.getElementById('male-schedule-area'),
            scheduleOutput: document.getElementById('male-schedule-output'),
            standingsBody: document.querySelector('#male-standings-table tbody')
        },
        female: {
            list: document.getElementById('female-player-list'),
            tournamentArea: document.getElementById('female-tournament-area'),
            scheduleArea: document.getElementById('female-schedule-area'),
            scheduleOutput: document.getElementById('female-schedule-output'),
            standingsBody: document.querySelector('#female-standings-table tbody')
        }
    };

    // --- Firebase: The Single Source of Truth ---
    function setupRealtimeListener() {
        if (typeof firebase === 'undefined') return;
        const db = firebase.database();
        const tournamentRef = db.ref('tournament');

        tournamentRef.on('value', (snapshot) => {
            const appState = snapshot.val();
            if (appState) {
                players = appState.players || { male: [], female: [] };
                schedules = appState.schedules || { male: [], female: [] };
            } else {
                players = { male: [], female: [] };
                schedules = { male: [], female: [] };
            }
            renderAll();
        });
    }
    
    // --- Main Logic (Functions now write directly to Firebase) ---
    const addPlayer = () => {
        const name = playerNameInput.value.trim();
        const year = playerYearInput.value.trim();
        const house = playerHouseSelect.value;
        const gender = document.querySelector('input[name="gender"]:checked').value;

        if (name && year && typeof firebase !== 'undefined') {
            const currentPlayers = players[gender] || [];
            if (currentPlayers.some(p => p.name.toLowerCase() === name.toLowerCase())) return;
            
            const newPlayer = { name, year, house, p: 0, w: 0, l: 0, pd: 0 };
            const updatedPlayers = [...currentPlayers, newPlayer];
            
            const playersRef = firebase.database().ref(`tournament/players/${gender}`);
            playersRef.set(updatedPlayers);

            playerNameInput.value = '';
            playerYearInput.value = '';
            playerNameInput.focus();
        }
    };
    
    const removePlayer = (gender, index) => {
        if (players[gender] && players[gender][index]) {
            const updatedPlayers = players[gender].filter((_, i) => i !== index);
            const playersRef = firebase.database().ref(`tournament/players/${gender}`);
            const scheduleRef = firebase.database().ref(`tournament/schedules/${gender}`);
            playersRef.set(updatedPlayers);
            scheduleRef.remove();
        }
    };

    const generateAllSchedules = () => {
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
        
        if (playersForSchedule.length % 2 !== 0) playersForSchedule.push('BYE');
        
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

    const resetTournament = () => {
        if (typeof firebase !== 'undefined') {
            const tournamentRef = firebase.database().ref('tournament');
            tournamentRef.remove();
        }
    };
    
    // --- Rendering and Calculations ---
    function renderAll() {
        const hasSchedules = (schedules.male && schedules.male.length > 0) || (schedules.female && schedules.female.length > 0);

        if (hasSchedules) {
            playerSetupSection.classList.add('hidden');
            generateScheduleBtn.classList.add('hidden');
            editPlayersBtn.classList.remove('hidden');
            resetTournamentBtn.classList.remove('hidden');
            editPlayersBtn.textContent = 'Edit Players';
            resultsHr.classList.remove('hidden');
        } else {
            playerSetupSection.classList.remove('hidden');
            generateScheduleBtn.classList.remove('hidden');
            editPlayersBtn.classList.add('hidden');
            resetTournamentBtn.classList.add('hidden');
            resultsHr.classList.add('hidden');
        }

        renderPlayers();
        ['male', 'female'].forEach(gender => {
            if (schedules[gender] && schedules[gender].length > 0) {
                ui[gender].tournamentArea.classList.remove('hidden');
                ui[gender].scheduleArea.classList.remove('hidden');
                renderSchedule(gender);
                updateStandings(gender);
            } else {
                ui[gender].tournamentArea.classList.add('hidden');
                ui[gender].scheduleArea.classList.add('hidden');
            }
        });
        updateGenerateButtonState();
        calculateHousePoints();
    }

    const renderPlayers = () => {
        ['male', 'female'].forEach(gender => {
            const playerList = ui[gender].list;
            playerList.innerHTML = '';
            if (players[gender]) {
                players[gender].forEach((player, index) => {
                    const li = document.createElement('li');
                    li.textContent = `${player.name} (${player.year}, ${player.house})`;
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
                matchDiv.innerHTML = `<span class="player-name p1">${match.p1}</span> <input type="number" class="score-input" value="${score1}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="1" placeholder="-"> <span class="vs">:</span> <input type="number" class="score-input" value="${score2}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="2" placeholder="-"> <span class="player-name p2">${match.p2}</span>`;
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
            row.innerHTML = `<td>${index + 1}</td> <td>${player.name}</td> <td>${player.year}</td> <td>${player.house}</td> <td>${player.p}</td> <td>${player.w}</td> <td>${player.l}</td> <td>${player.pd > 0 ? '+' : ''}${player.pd}</td>`;
        });
    };

    const isTournamentFinished = (gender) => {
        if (!schedules[gender] || schedules[gender].length === 0) return false;
        // Check if every match in every round has a valid score for both players
        return schedules[gender].every(round => 
            round.every(match => match.score1 !== null && match.score2 !== null)
        );
    };

    const calculateHousePoints = () => {
        const housePoints = { Mason: 0, Sheppard: 0, Sumner: 0, Taylor: 0 };
        const pointsMapping = [5, 3, 1]; // 1st, 2nd, 3rd

        let maleTournamentFinished = isTournamentFinished('male');
        let femaleTournamentFinished = isTournamentFinished('female');
        let hasMaleTournament = players.male && players.male.length > 0;
        let hasFemaleTournament = players.female && players.female.length > 0;

        // Determine the overall state
        let showFinalScores = 
            (!hasMaleTournament || maleTournamentFinished) && 
            (!hasFemaleTournament || femaleTournamentFinished);
        
        let tournamentInProgress = (hasMaleTournament || hasFemaleTournament) && !showFinalScores;

        if (showFinalScores) {
            ['male', 'female'].forEach(gender => {
                if (players[gender] && isTournamentFinished(gender)) {
                    const playerPool = [...players[gender]];
                    playerPool.forEach(p => {
                        if (housePoints[p.house] !== undefined) housePoints[p.house] += 1;
                    });
                    playerPool.sort((a, b) => (b.w - a.w) || (b.pd - a.pd));
                    for (let i = 0; i < 3 && i < playerPool.length; i++) {
                        const player = playerPool[i];
                        if (housePoints[player.house] !== undefined) housePoints[player.house] += pointsMapping[i];
                    }
                }
            });
        }

        // Update the UI based on the state
        for (const house in housePoints) {
            const scoreElement = document.querySelector(`#house-${house.toLowerCase()} .house-score`);
            if (scoreElement) {
                if (tournamentInProgress) {
                    scoreElement.textContent = "-";
                } else {
                    scoreElement.textContent = housePoints[house];
                }
            }
        }
    };

    // --- Event Listeners ---
    addPlayerBtn.addEventListener('click', addPlayer);
    playerNameInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addPlayer(); });
    playerYearInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addPlayer(); });
    generateScheduleBtn.addEventListener('click', generateAllSchedules);
    resetTournamentBtn.addEventListener('click', resetTournament);
    
    editPlayersBtn.addEventListener('click', () => {
        playerSetupSection.classList.toggle('hidden');
        editPlayersBtn.textContent = playerSetupSection.classList.contains('hidden') ? 'Edit Players' : 'Done Editing';
    });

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

