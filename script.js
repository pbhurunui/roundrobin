document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const playerNameInput = document.getElementById('player-name');
    const addPlayerBtn = document.getElementById('add-player-btn');
    const generateScheduleBtn = document.getElementById('generate-schedule-btn');
    const playerSetupSection = document.getElementById('player-setup-section');
    const resultsHr = document.querySelector('.results-hr');
    const editPlayersBtn = document.getElementById('edit-players-btn');
    const finishTournamentBtn = document.getElementById('finish-tournament-btn');
    const historySelect = document.getElementById('history-select');
    const archivedTournamentView = document.getElementById('archived-tournament-view');
    const activeTournamentArea = document.getElementById('active-tournament-area');
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    const confirmationModal = document.getElementById('confirmation-modal');
    const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
    const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
    const tournamentSelect = document.getElementById('tournament-select');
    const newTournamentNameInput = document.getElementById('new-tournament-name');
    const createTournamentBtn = document.getElementById('create-tournament-btn');
    const appContent = document.getElementById('app-content');

    // --- App State ---
    let allTournaments = {};
    let currentTournamentId = null;
    let archivedTournaments = {};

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
    function setupRealtimeListeners() {
        if (typeof firebase === 'undefined') return;
        const db = firebase.database();
        const tournamentsRef = db.ref('tournaments');
        const archivedTournamentsRef = db.ref('archived_tournaments');

        tournamentsRef.on('value', (snapshot) => {
            allTournaments = snapshot.val() || {};
            renderTournamentDropdown();
            renderCurrentTournamentView();
        });

        archivedTournamentsRef.on('value', (snapshot) => {
            archivedTournaments = snapshot.val() || {};
            renderHistoryDropdown();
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
            });
        }
    };

    const switchTournament = (tournamentId) => {
        currentTournamentId = tournamentId;
        archivedTournamentView.classList.add('hidden');
        activeTournamentArea.classList.remove('hidden');
        renderCurrentTournamentView();
    };

    const finishAndStartNewTournament = () => {
        if (!currentTournamentId) return;
        
        const finishedTournamentData = allTournaments[currentTournamentId];
        finishedTournamentData.completedDate = new Date().toLocaleString('en-NZ');
        
        const db = firebase.database();
        const newArchivedRef = db.ref('archived_tournaments').push();
        newArchivedRef.set(finishedTournamentData);
        
        db.ref(`tournaments/${currentTournamentId}`).remove();
        currentTournamentId = null;
    };
    
    const clearHistory = () => {
        if (typeof firebase !== 'undefined') {
            firebase.database().ref('archived_tournaments').remove();
        }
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

    function renderCurrentTournamentView() {
        if (!currentTournamentId || !allTournaments[currentTournamentId]) {
            appContent.classList.add('hidden');
            return;
        }
        appContent.classList.remove('hidden');

        const tournamentData = allTournaments[currentTournamentId];
        const players = tournamentData.players || { male: [], female: [] };
        const schedules = tournamentData.schedules || { male: [], female: [] };
        
        const hasSchedules = (schedules.male && schedules.male.length > 0) || (schedules.female && schedules.female.length > 0);

        if (hasSchedules) {
            playerSetupSection.classList.add('hidden');
            generateScheduleBtn.classList.add('hidden');
            editPlayersBtn.classList.remove('hidden');
            finishTournamentBtn.classList.remove('hidden');
        } else {
            playerSetupSection.classList.remove('hidden');
            generateScheduleBtn.classList.remove('hidden');
            editPlayersBtn.classList.add('hidden');
            finishTournamentBtn.classList.add('hidden');
        }
        editPlayersBtn.textContent = 'Edit Players';
        
        renderPlayers(players);
        updateGenerateButtonState(players);

        ['male', 'female'].forEach(gender => {
            if (schedules[gender] && schedules[gender].length > 0) {
                ui[gender].tournamentArea.classList.remove('hidden');
                ui[gender].scheduleArea.classList.remove('hidden');
                renderSchedule(gender, schedules, false);
                updateStandings(gender, players, schedules);
            } else {
                ui[gender].tournamentArea.classList.add('hidden');
                ui[gender].scheduleArea.classList.add('hidden');
            }
        });
    }

    const renderPlayers = (playersData) => {
        ['male', 'female'].forEach(gender => {
            const playerList = ui[gender].list;
            playerList.innerHTML = '';
            if (playersData[gender]) {
                playersData[gender].forEach((player, index) => {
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

    const renderSchedule = (gender, schedulesData, isArchived) => {
        const outputDiv = isArchived ? document.querySelector(`#archived-view-${gender} #archived-schedule-output`) : ui[gender].scheduleOutput;
        if (!outputDiv) return;

        outputDiv.innerHTML = '';
        if (!schedulesData[gender]) return;

        schedulesData[gender].forEach((round, index) => {
            const roundDiv = document.createElement('div');
            roundDiv.classList.add('round');
            roundDiv.innerHTML = `<h3>Round ${index + 1}</h3>`;
            round.forEach((match, matchIndex) => {
                const matchDiv = document.createElement('div');
                matchDiv.classList.add('match');
                const score1 = match.score1 !== null ? match.score1 : '';
                const score2 = match.score2 !== null ? match.score2 : '';
                
                if (isArchived) {
                    matchDiv.innerHTML = `<span class="player-name p1">${match.p1}</span> <span class="score-display">${score1}</span> <span class="vs">:</span> <span class="score-display">${score2}</span> <span class="player-name p2">${match.p2}</span>`;
                } else {
                    matchDiv.innerHTML = `<span class="player-name p1">${match.p1}</span> <input type="number" class="score-input" value="${score1}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="1" placeholder="-"> <span class="vs">:</span> <input type="number" class="score-input" value="${score2}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="2" placeholder="-"> <span class="player-name p2">${match.p2}</span>`;
                }
                roundDiv.appendChild(matchDiv);
            });
            outputDiv.appendChild(roundDiv);
        });
    };

    const updateStandings = (gender, playersData, schedulesData, isArchived) => {
        const tableBody = isArchived ? document.querySelector(`#archived-view-${gender} #archived-standings-table tbody`) : ui[gender].standingsBody;
        if (!tableBody) return;

        if (!playersData[gender] || !schedulesData[gender]) {
            tableBody.innerHTML = '';
            return;
        };

        const playerPool = JSON.parse(JSON.stringify(playersData[gender]));
        
        playerPool.forEach(p => { p.p = 0; p.w = 0; p.l = 0; p.pd = 0; });

        schedulesData[gender].forEach(round => {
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

        tableBody.innerHTML = '';
        playerPool.forEach((player, index) => {
            const row = tableBody.insertRow();
            row.innerHTML = `<td>${index + 1}</td> <td>${player.name}</td> <td>${player.p}</td> <td>${player.w}</td> <td>${player.l}</td> <td>${player.pd > 0 ? '+' : ''}${player.pd}</td>`;
        });
    };

    const addPlayer = () => {
        if (!currentTournamentId) return;
        const name = playerNameInput.value.trim();
        const gender = document.querySelector('input[name="gender"]:checked').value;
        if (name && typeof firebase !== 'undefined') {
            const currentPlayers = allTournaments[currentTournamentId].players[gender] || [];
            if (currentPlayers.some(p => p.name.toLowerCase() === name.toLowerCase())) return;
            
            const newPlayer = { name, p: 0, w: 0, l: 0, pd: 0 };
            const updatedPlayers = [...currentPlayers, newPlayer];
            
            const playersRef = firebase.database().ref(`tournaments/${currentTournamentId}/players/${gender}`);
            playersRef.set(updatedPlayers);

            playerNameInput.value = '';
            playerNameInput.focus();
        }
    };
    
    const removePlayer = (gender, index) => {
        if (!currentTournamentId) return;
        const currentPlayers = allTournaments[currentTournamentId].players[gender] || [];
        const updatedPlayers = currentPlayers.filter((_, i) => i !== index);
        
        const db = firebase.database();
        db.ref(`tournaments/${currentTournamentId}/players/${gender}`).set(updatedPlayers);
        db.ref(`tournaments/${currentTournamentId}/schedules/${gender}`).remove();
    };

    const generateAllSchedules = () => {
        if (!currentTournamentId) return;
        const players = allTournaments[currentTournamentId].players;
        let newSchedules = { male: [], female: [] };

        ['male', 'female'].forEach(gender => {
            if (players[gender] && players[gender].length >= 2) {
                newSchedules[gender] = generateTournament(gender, players);
            }
        });
        
        firebase.database().ref(`tournaments/${currentTournamentId}/schedules`).set(newSchedules);
    };

    const generateTournament = (gender, playersData) => {
        let playersForSchedule = [...playersData[gender].map(p => p.name)];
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
    
    const renderHistoryDropdown = () => {
        const hasHistory = Object.keys(archivedTournaments).length > 0;
        clearHistoryBtn.classList.toggle('hidden', !hasHistory);

        historySelect.innerHTML = '<option value="">View tournament history...</option>';
        for (const key in archivedTournaments) {
            const option = document.createElement('option');
            option.value = key;
            option.textContent = `Tournament from ${archivedTournaments[key].completedDate}`;
            historySelect.appendChild(option);
        }
    };

    const viewArchivedTournament = (key) => {
        if (!key) {
            archivedTournamentView.classList.add('hidden');
            activeTournamentArea.classList.remove('hidden');
            renderCurrentTournamentView();
            return;
        }

        activeTournamentArea.classList.add('hidden');
        archivedTournamentView.classList.remove('hidden');

        const data = archivedTournaments[key];
        let viewHTML = '';

        ['male', 'female'].forEach(gender => {
            if (data.players[gender] && data.players[gender].length > 0) {
                viewHTML += `
                    <div id="archived-view-${gender}">
                        <h2>🏆 Archived ${gender.charAt(0).toUpperCase() + gender.slice(1)}'s Standings</h2>
                        <table id="archived-standings-table">
                            <thead><tr><th>Rank</th><th>Player</th><th>P</th><th>W</th><th>L</th><th>PD</th></tr></thead>
                            <tbody></tbody>
                        </table>
                        <h2>📅 Archived ${gender.charAt(0).toUpperCase() + gender.slice(1)}'s Schedule</h2>
                        <div id="archived-schedule-output"></div>
                    </div>
                `;
            }
        });
        
        archivedTournamentView.innerHTML = viewHTML;

        ['male', 'female'].forEach(gender => {
            if (data.players[gender] && data.players[gender].length > 0) {
                updateStandings(gender, data.players, data.schedules, true);
                renderSchedule(gender, data.schedules, true);
            }
        });
    };
    
    // --- Event Listeners ---
    addPlayerBtn.addEventListener('click', addPlayer);
    playerNameInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addPlayer(); });
    generateScheduleBtn.addEventListener('click', generateAllSchedules);
    createTournamentBtn.addEventListener('click', createTournament);
    tournamentSelect.addEventListener('change', (e) => switchTournament(e.target.value));
    
    finishTournamentBtn.addEventListener('click', finishAndStartNewTournament);
    
    clearHistoryBtn.addEventListener('click', () => {
        confirmationModal.classList.remove('hidden');
    });
    cancelDeleteBtn.addEventListener('click', () => {
        confirmationModal.classList.add('hidden');
    });
    confirmDeleteBtn.addEventListener('click', () => {
        clearHistory();
        confirmationModal.classList.add('hidden');
    });

    editPlayersBtn.addEventListener('click', () => {
        playerSetupSection.classList.toggle('hidden');
        editPlayersBtn.textContent = playerSetupSection.classList.contains('hidden') ? 'Edit Players' : 'Done Editing';
    });

    historySelect.addEventListener('change', (e) => viewArchivedTournament(e.target.value));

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
    setupRealtimeListeners();
});

document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const playerNameInput = document.getElementById('player-name');
    const addPlayerBtn = document.getElementById('add-player-btn');
    const generateScheduleBtn = document.getElementById('generate-schedule-btn');
    const playerSetupSection = document.getElementById('player-setup-section');
    const resultsHr = document.querySelector('.results-hr');
    const editPlayersBtn = document.getElementById('edit-players-btn');
    const finishTournamentBtn = document.getElementById('finish-tournament-btn');
    const historySelect = document.getElementById('history-select');
    const archivedTournamentView = document.getElementById('archived-tournament-view');
    const activeTournamentArea = document.getElementById('active-tournament-area');
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    const confirmationModal = document.getElementById('confirmation-modal');
    const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
    const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
    const tournamentSelect = document.getElementById('tournament-select');
    const newTournamentNameInput = document.getElementById('new-tournament-name');
    const createTournamentBtn = document.getElementById('create-tournament-btn');
    const appContent = document.getElementById('app-content');

    // --- App State ---
    let allTournaments = {};
    let currentTournamentId = null;
    let archivedTournaments = {};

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
    function setupRealtimeListeners() {
        if (typeof firebase === 'undefined') return;
        const db = firebase.database();
        const tournamentsRef = db.ref('tournaments');
        const archivedTournamentsRef = db.ref('archived_tournaments');

        tournamentsRef.on('value', (snapshot) => {
            allTournaments = snapshot.val() || {};
            renderTournamentDropdown();
            renderCurrentTournamentView();
        });

        archivedTournamentsRef.on('value', (snapshot) => {
            archivedTournaments = snapshot.val() || {};
            renderHistoryDropdown();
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
            });
        }
    };

    const switchTournament = (tournamentId) => {
        currentTournamentId = tournamentId;
        archivedTournamentView.classList.add('hidden');
        activeTournamentArea.classList.remove('hidden');
        renderCurrentTournamentView();
    };

    const finishAndStartNewTournament = () => {
        if (!currentTournamentId) return;
        
        const finishedTournamentData = allTournaments[currentTournamentId];
        finishedTournamentData.completedDate = new Date().toLocaleString('en-NZ');
        
        const db = firebase.database();
        const newArchivedRef = db.ref('archived_tournaments').push();
        newArchivedRef.set(finishedTournamentData);
        
        db.ref(`tournaments/${currentTournamentId}`).remove();
        currentTournamentId = null;
    };
    
    const clearHistory = () => {
        if (typeof firebase !== 'undefined') {
            firebase.database().ref('archived_tournaments').remove();
        }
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

    function renderCurrentTournamentView() {
        if (!currentTournamentId || !allTournaments[currentTournamentId]) {
            appContent.classList.add('hidden');
            return;
        }
        appContent.classList.remove('hidden');

        const tournamentData = allTournaments[currentTournamentId];
        const players = tournamentData.players || { male: [], female: [] };
        const schedules = tournamentData.schedules || { male: [], female: [] };
        
        const hasSchedules = (schedules.male && schedules.male.length > 0) || (schedules.female && schedules.female.length > 0);

        if (hasSchedules) {
            playerSetupSection.classList.add('hidden');
            generateScheduleBtn.classList.add('hidden');
            editPlayersBtn.classList.remove('hidden');
            finishTournamentBtn.classList.remove('hidden');
        } else {
            playerSetupSection.classList.remove('hidden');
            generateScheduleBtn.classList.remove('hidden');
            editPlayersBtn.classList.add('hidden');
            finishTournamentBtn.classList.add('hidden');
        }
        editPlayersBtn.textContent = 'Edit Players';
        
        renderPlayers(players);
        updateGenerateButtonState(players);

        ['male', 'female'].forEach(gender => {
            if (schedules[gender] && schedules[gender].length > 0) {
                ui[gender].tournamentArea.classList.remove('hidden');
                ui[gender].scheduleArea.classList.remove('hidden');
                renderSchedule(gender, schedules, false);
                updateStandings(gender, players, schedules);
            } else {
                ui[gender].tournamentArea.classList.add('hidden');
                ui[gender].scheduleArea.classList.add('hidden');
            }
        });
    }

    const renderPlayers = (playersData) => {
        ['male', 'female'].forEach(gender => {
            const playerList = ui[gender].list;
            playerList.innerHTML = '';
            if (playersData[gender]) {
                playersData[gender].forEach((player, index) => {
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

    const renderSchedule = (gender, schedulesData, isArchived) => {
        const outputDiv = isArchived ? document.querySelector(`#archived-view-${gender} #archived-schedule-output`) : ui[gender].scheduleOutput;
        if (!outputDiv) return;

        outputDiv.innerHTML = '';
        if (!schedulesData[gender]) return;

        schedulesData[gender].forEach((round, index) => {
            const roundDiv = document.createElement('div');
            roundDiv.classList.add('round');
            roundDiv.innerHTML = `<h3>Round ${index + 1}</h3>`;
            round.forEach((match, matchIndex) => {
                const matchDiv = document.createElement('div');
                matchDiv.classList.add('match');
                const score1 = match.score1 !== null ? match.score1 : '';
                const score2 = match.score2 !== null ? match.score2 : '';
                
                if (isArchived) {
                    matchDiv.innerHTML = `<span class="player-name p1">${match.p1}</span> <span class="score-display">${score1}</span> <span class="vs">:</span> <span class="score-display">${score2}</span> <span class="player-name p2">${match.p2}</span>`;
                } else {
                    matchDiv.innerHTML = `<span class="player-name p1">${match.p1}</span> <input type="number" class="score-input" value="${score1}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="1" placeholder="-"> <span class="vs">:</span> <input type="number" class="score-input" value="${score2}" data-gender="${gender}" data-round="${index}" data-match="${matchIndex}" data-player="2" placeholder="-"> <span class="player-name p2">${match.p2}</span>`;
                }
                roundDiv.appendChild(matchDiv);
            });
            outputDiv.appendChild(roundDiv);
        });
    };

    const updateStandings = (gender, playersData, schedulesData, isArchived) => {
        const tableBody = isArchived ? document.querySelector(`#archived-view-${gender} #archived-standings-table tbody`) : ui[gender].standingsBody;
        if (!tableBody) return;

        if (!playersData[gender] || !schedulesData[gender]) {
            tableBody.innerHTML = '';
            return;
        };

        const playerPool = JSON.parse(JSON.stringify(playersData[gender]));
        
        playerPool.forEach(p => { p.p = 0; p.w = 0; p.l = 0; p.pd = 0; });

        schedulesData[gender].forEach(round => {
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

        tableBody.innerHTML = '';
        playerPool.forEach((player, index) => {
            const row = tableBody.insertRow();
            row.innerHTML = `<td>${index + 1}</td> <td>${player.name}</td> <td>${player.p}</td> <td>${player.w}</td> <td>${player.l}</td> <td>${player.pd > 0 ? '+' : ''}${player.pd}</td>`;
        });
    };

    const addPlayer = () => {
        if (!currentTournamentId) return;
        const name = playerNameInput.value.trim();
        const gender = document.querySelector('input[name="gender"]:checked').value;
        if (name && typeof firebase !== 'undefined') {
            const currentPlayers = allTournaments[currentTournamentId].players[gender] || [];
            if (currentPlayers.some(p => p.name.toLowerCase() === name.toLowerCase())) return;
            
            const newPlayer = { name, p: 0, w: 0, l: 0, pd: 0 };
            const updatedPlayers = [...currentPlayers, newPlayer];
            
            const playersRef = firebase.database().ref(`tournaments/${currentTournamentId}/players/${gender}`);
            playersRef.set(updatedPlayers);

            playerNameInput.value = '';
            playerNameInput.focus();
        }
    };
    
    const removePlayer = (gender, index) => {
        if (!currentTournamentId) return;
        const currentPlayers = allTournaments[currentTournamentId].players[gender] || [];
        const updatedPlayers = currentPlayers.filter((_, i) => i !== index);
        
        const db = firebase.database();
        db.ref(`tournaments/${currentTournamentId}/players/${gender}`).set(updatedPlayers);
        db.ref(`tournaments/${currentTournamentId}/schedules/${gender}`).remove();
    };

    const generateAllSchedules = () => {
        if (!currentTournamentId) return;
        const players = allTournaments[currentTournamentId].players;
        let newSchedules = { male: [], female: [] };

        ['male', 'female'].forEach(gender => {
            if (players[gender] && players[gender].length >= 2) {
                newSchedules[gender] = generateTournament(gender, players);
            }
        });
        
        firebase.database().ref(`tournaments/${currentTournamentId}/schedules`).set(newSchedules);
    };

    const generateTournament = (gender, playersData) => {
        let playersForSchedule = [...playersData[gender].map(p => p.name)];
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
    
    const renderHistoryDropdown = () => {
        const hasHistory = Object.keys(archivedTournaments).length > 0;
        clearHistoryBtn.classList.toggle('hidden', !hasHistory);

        historySelect.innerHTML = '<option value="">View tournament history...</option>';
        for (const key in archivedTournaments) {
            const option = document.createElement('option');
            option.value = key;
            option.textContent = `Tournament from ${archivedTournaments[key].completedDate}`;
            historySelect.appendChild(option);
        }
    };

    const viewArchivedTournament = (key) => {
        if (!key) {
            archivedTournamentView.classList.add('hidden');
            activeTournamentArea.classList.remove('hidden');
            renderCurrentTournamentView();
            return;
        }

        activeTournamentArea.classList.add('hidden');
        archivedTournamentView.classList.remove('hidden');

        const data = archivedTournaments[key];
        let viewHTML = '';

        ['male', 'female'].forEach(gender => {
            if (data.players[gender] && data.players[gender].length > 0) {
                viewHTML += `
                    <div id="archived-view-${gender}">
                        <h2>🏆 Archived ${gender.charAt(0).toUpperCase() + gender.slice(1)}'s Standings</h2>
                        <table id="archived-standings-table">
                            <thead><tr><th>Rank</th><th>Player</th><th>P</th><th>W</th><th>L</th><th>PD</th></tr></thead>
                            <tbody></tbody>
                        </table>
                        <h2>📅 Archived ${gender.charAt(0).toUpperCase() + gender.slice(1)}'s Schedule</h2>
                        <div id="archived-schedule-output"></div>
                    </div>
                `;
            }
        });
        
        archivedTournamentView.innerHTML = viewHTML;

        ['male', 'female'].forEach(gender => {
            if (data.players[gender] && data.players[gender].length > 0) {
                updateStandings(gender, data.players, data.schedules, true);
                renderSchedule(gender, data.schedules, true);
            }
        });
    };
    
    // --- Event Listeners ---
    addPlayerBtn.addEventListener('click', addPlayer);
    playerNameInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addPlayer(); });
    generateScheduleBtn.addEventListener('click', generateAllSchedules);
    createTournamentBtn.addEventListener('click', createTournament);
    tournamentSelect.addEventListener('change', (e) => switchTournament(e.target.value));
    
    finishTournamentBtn.addEventListener('click', finishAndStartNewTournament);
    
    clearHistoryBtn.addEventListener('click', () => {
        confirmationModal.classList.remove('hidden');
    });
    cancelDeleteBtn.addEventListener('click', () => {
        confirmationModal.classList.add('hidden');
    });
    confirmDeleteBtn.addEventListener('click', () => {
        clearHistory();
        confirmationModal.classList.add('hidden');
    });

    editPlayersBtn.addEventListener('click', () => {
        playerSetupSection.classList.toggle('hidden');
        editPlayersBtn.textContent = playerSetupSection.classList.contains('hidden') ? 'Edit Players' : 'Done Editing';
    });

    historySelect.addEventListener('change', (e) => viewArchivedTournament(e.target.value));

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
    setupRealtimeListeners();
});

