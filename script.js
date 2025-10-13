document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const playerNameInput = document.getElementById('player-name');
    const addPlayerBtn = document.getElementById('add-player-btn');
    const generateScheduleBtn = document.getElementById('generate-schedule-btn');
    const tournamentSelect = document.getElementById('tournament-select');
    const newTournamentNameInput = document.getElementById('new-tournament-name');
    const createTournamentBtn = document.getElementById('create-tournament-btn');
    const appContent = document.getElementById('app-content');

    // --- App State ---
    let allTournaments = {};
    let currentTournamentId = null;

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
        if (typeof firebase === 'undefined') return;
        const db = firebase.database();
        const tournamentsRef = db.ref('tournaments');

        tournamentsRef.on('value', (snapshot) => {
            allTournaments = snapshot.val() || {};
            renderTournamentDropdown();
            renderCurrentTournamentView();
        });
    }

    // --- Tournament Management ---
    const createTournament = () => {
        const name = newTournamentNameInput.value.trim();
        if (name && typeof firebase !== 'undefined') {
            const db = firebase.database();
            const newTournamentRef = db.ref('tournaments').push();
            newTournamentRef.set({
                name: name,
                players: { male: [], female: [] },
                schedules: { male: [], female: [] }
            }).then(() => {
                currentTournamentId = newTournamentRef.key;
                newTournamentNameInput.value = '';
                renderTournamentDropdown();
                renderCurrentTournamentView();
            });
        }
    };

    const switchTournament = (tournamentId) => {
        currentTournamentId = tournamentId;
        renderCurrentTournamentView();
    };

    // --- Rendering ---
    const renderTournamentDropdown = () => {
        tournamentSelect.innerHTML = '<option value="">Select a Tournament...</option>';
        for (const id in allTournaments) {
            const option = document.createElement('option');
            option.value = id;
            option.textContent = allTournaments[id].name;
            if (id === currentTournamentId) {
                option.selected = true;
            }
            tournamentSelect.appendChild(option);
        }
    };

    const renderCurrentTournamentView = () => {
        if (!currentTournamentId || !allTournaments[currentTournamentId]) {
            appContent.classList.add('hidden');
            return;
        }
        appContent.classList.remove('hidden');

        const tournamentData = allTournaments[currentTournamentId];
        const players = tournamentData.players || { male: [], female: [] };
        const schedules = tournamentData.schedules || { male: [], female: [] };

        renderPlayers(players);
        updateGenerateButtonState(players);

        ['male', 'female'].forEach(gender => {
            if (schedules[gender] && schedules[gender].length > 0) {
                ui[gender].tournamentArea.classList.remove('hidden');
                renderSchedule(gender, schedules);
                updateStandings(gender, players, schedules);
            } else {
                ui[gender].tournamentArea.classList.add('hidden');
            }
        });
    };

    const renderPlayers = (players) => {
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

    const updateGenerateButtonState = (players) => {
        const hasMalePlayers = players.male && players.male.length >= 2;
        const hasFemalePlayers = players.female && players.female.length >= 2;
        generateScheduleBtn.disabled = !hasMalePlayers && !hasFemalePlayers;
    };
    
    // --- Data Modification ---
    const removePlayer = (gender, index) => {
        if (!currentTournamentId) return;
        const currentPlayers = allTournaments[currentTournamentId].players[gender] || [];
        const updatedPlayers = currentPlayers.filter((_, i) => i !== index);

        const db = firebase.database();
        db.ref(`tournaments/${currentTournamentId}/players/${gender}`).set(updatedPlayers);
        db.ref(`tournaments/${currentTournamentId}/schedules/${gender}`).remove();
    };

    const addPlayer = () => {
        if (!currentTournamentId) return;
        const name = playerNameInput.value.trim();
        const gender = document.querySelector('input[name="gender"]:checked').value;
        if (name) {
            const currentPlayers = allTournaments[currentTournamentId].players[gender] || [];
            if (currentPlayers.some(p => p.name.toLowerCase() === name.toLowerCase())) return;

            const newPlayer = { name, p: 0, w: 0, l: 0, pd: 0 };
            const updatedPlayers = [...currentPlayers, newPlayer];

            firebase.database().ref(`tournaments/${currentTournamentId}/players/${gender}`).set(updatedPlayers);
            playerNameInput.value = '';
            playerNameInput.focus();
        }
    };

    const generateAllSchedules = () => {
        if (!currentTournamentId) return;
        const players = allTournaments[currentTournamentId].players;
        let newSchedules = { male: [], female: [] };

        ['male', 'female'].forEach(gender => {
            if (players[gender] && players[gender].length > 0) {
                newSchedules[gender] = generateTournament(gender, players);
            }
        });
        firebase.database().ref(`tournaments/${currentTournamentId}/schedules`).set(newSchedules);
    };

    const generateTournament = (gender, players) => {
        let playersForSchedule = [...players[gender].map(p => p.name)];
        if (playersForSchedule.length % 2 !== 0) playersForSchedule.push('BYE');
        
        const numPlayers = playersForSchedule.length;
        const numRounds = numPlayers - 1;
        let schedulesForGender = [];

        for (let round = 0; round < numRounds; round++) {
            const currentRound = [];
            for (let i = 0; i < numPlayers / 2; i++) {
                const p1 = playersForSchedule[i];
                const p2 = playersForSchedule[numPlayers - 1 - i];
                if (p1 !== 'BYE' && p2 !== 'BYE') {
                    currentRound.push({ p1, p2, score1: null, score2: null });
                }
            }
            schedulesForGender.push(currentRound);
            playersForSchedule.splice(1, 0, playersForSchedule.pop());
        }
        return schedulesForGender;
    };

    const renderSchedule = (gender, schedules) => {
        const outputDiv = ui[gender].scheduleOutput;
        outputDiv.innerHTML = '';
        schedules[gender].forEach((round, index) => {
            const roundDiv = document.createElement('div');
            roundDiv.classList.add('round');
            roundDiv.innerHTML = `<h3>Round ${index + 1}</h3>`;
            round.forEach((match, matchIndex) => {
                const matchDiv = document.createElement('div');
                matchDiv.classList.add('match');
                const score1 = match.score1 !== null ? match.score1 : '';
                const score2 = match.score2 !== null ? match.score2 : '';
                matchDiv.innerHTML = `<span class="player-name p1">${match.p1}</span> <input type="number" class="score-input" value="${score1}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="1" placeholder="0"> <span class="vs">-</span> <input type="number" class="score-input" value="${score2}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="2" placeholder="0"> <span class="player-name p2">${match.p2}</span>`;
                roundDiv.appendChild(matchDiv);
            });
            outputDiv.appendChild(roundDiv);
        });
    };

    const updateStandings = (gender, players, schedules) => {
        if (!players[gender] || !schedules[gender]) return;
        
        const playerPool = JSON.parse(JSON.stringify(players[gender]));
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
            row.innerHTML = `<td>${index + 1}</td> <td>${player.name}</td> <td>${player.p}</td> <td>${player.w}</td> <td>${player.l}</td> <td>${player.pd > 0 ? '+' : ''}${player.pd}</td>`;
        });
    };

    // --- Event Listeners ---
    createTournamentBtn.addEventListener('click', createTournament);
    tournamentSelect.addEventListener('change', (e) => switchTournament(e.target.value));
    addPlayerBtn.addEventListener('click', addPlayer);
    playerNameInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addPlayer(); });
    generateScheduleBtn.addEventListener('click', generateAllSchedules);

    document.body.addEventListener('change', (e) => {
        if (e.target.classList.contains('score-input')) {
            if (!currentTournamentId) return;
            const { gender, round, match, player } = e.target.dataset;
            const score = e.target.value === '' ? null : parseInt(e.target.value, 10);
            
            const scoreRef = firebase.database().ref(`tournaments/${currentTournamentId}/schedules/${gender}/${round}/${match}/score${player}`);
            scoreRef.set(score);
        }
    });

    // --- Initial App Load ---
    setupRealtimeListener();
});

