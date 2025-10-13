document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const playerNameInput = document.getElementById('player-name');
    const playerYearInput = document.getElementById('player-year');
    const playerHouseSelect = document.getElementById('player-house');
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

    // --- App State (managed by Firebase listener) ---
    let activePlayers = { male: [], female: [] };
    let activeSchedules = { male: [], female: [] };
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
        const activeTournamentRef = db.ref('active_tournament');
        const archivedTournamentsRef = db.ref('archived_tournaments');

        activeTournamentRef.on('value', (snapshot) => {
            const appState = snapshot.val();
            if (appState) {
                activePlayers = appState.players || { male: [], female: [] };
                activeSchedules = appState.schedules || { male: [], female: [] };
            } else {
                activePlayers = { male: [], female: [] };
                activeSchedules = { male: [], female: [] };
            }
            renderAllActive();
        });

        archivedTournamentsRef.on('value', (snapshot) => {
            archivedTournaments = snapshot.val() || {};
            renderHistoryDropdown();
        });
    }
    
    // --- Main Logic (Functions now write directly to Firebase) ---
    const addPlayer = () => {
        const name = playerNameInput.value.trim();
        const year = playerYearInput.value.trim();
        const house = playerHouseSelect.value;
        const gender = document.querySelector('input[name="gender"]:checked').value;

        if (name && year && typeof firebase !== 'undefined') {
            const currentPlayers = activePlayers[gender] || [];
            if (currentPlayers.some(p => p.name.toLowerCase() === name.toLowerCase())) return;
            
            const newPlayer = { name, year, house, p: 0, w: 0, l: 0, pd: 0 };
            const updatedPlayers = [...currentPlayers, newPlayer];
            
            const playersRef = firebase.database().ref(`active_tournament/players/${gender}`);
            playersRef.set(updatedPlayers);

            playerNameInput.value = '';
            playerYearInput.value = '';
            playerNameInput.focus();
        }
    };
    
    const removePlayer = (gender, index) => {
        if (activePlayers[gender] && activePlayers[gender][index]) {
            const updatedPlayers = activePlayers[gender].filter((_, i) => i !== index);
            const playersRef = firebase.database().ref(`active_tournament/players/${gender}`);
            const scheduleRef = firebase.database().ref(`active_tournament/schedules/${gender}`);
            
            playersRef.set(updatedPlayers);
            scheduleRef.remove();
        }
    };

    const generateAllSchedules = () => {
        let newSchedules = { male: [], female: [] };
        ['male', 'female'].forEach(gender => {
            if (activePlayers[gender] && activePlayers[gender].length >= 2) {
                newSchedules[gender] = generateTournament(gender, activePlayers);
            }
        });
        
        const schedulesRef = firebase.database().ref('active_tournament/schedules');
        schedulesRef.set(newSchedules);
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

    const finishAndStartNewTournament = () => {
        if (typeof firebase !== 'undefined') {
            const activeTournamentRef = firebase.database().ref('active_tournament');
            activeTournamentRef.get().then((snapshot) => {
                if(snapshot.exists()) {
                    const completedTournament = snapshot.val();
                    completedTournament.completedDate = new Date().toLocaleString('en-NZ');
                    
                    const archivedTournamentsRef = firebase.database().ref('archived_tournaments');
                    archivedTournamentsRef.push(completedTournament); 
                    
                    activeTournamentRef.remove(); 
                }
            });
        }
    };
    
    const clearHistory = () => {
        if (typeof firebase !== 'undefined') {
            const archivedTournamentsRef = firebase.database().ref('archived_tournaments');
            archivedTournamentsRef.remove();
        }
    };

    // --- Rendering and Calculations ---
    function renderAllActive() {
        const hasSchedules = (activeSchedules.male && activeSchedules.male.length > 0) || (activeSchedules.female && activeSchedules.female.length > 0);

        if (hasSchedules) {
            playerSetupSection.classList.add('hidden');
            generateScheduleBtn.classList.add('hidden');
            editPlayersBtn.classList.remove('hidden');
            finishTournamentBtn.classList.remove('hidden');
            editPlayersBtn.textContent = 'Edit Players';
            resultsHr.classList.remove('hidden');
        } else {
            playerSetupSection.classList.remove('hidden');
            generateScheduleBtn.classList.remove('hidden');
            editPlayersBtn.classList.add('hidden');
            finishTournamentBtn.classList.add('hidden');
            resultsHr.classList.add('hidden');
        }

        renderPlayers(activePlayers);
        
        const calculatedStandings = {}; // Object to hold the correctly calculated standings

        ['male', 'female'].forEach(gender => {
            if (activeSchedules[gender] && activeSchedules[gender].length > 0) {
                ui[gender].tournamentArea.classList.remove('hidden');
                ui[gender].scheduleArea.classList.remove('hidden');
                renderSchedule(gender, activeSchedules, false);
                // **FIX:** Store the result of updateStandings
                calculatedStandings[gender] = updateStandings(gender, activePlayers, activeSchedules);
            } else {
                ui[gender].tournamentArea.classList.add('hidden');
                ui[gender].scheduleArea.classList.add('hidden');
            }
        });

        updateGenerateButtonState();
        // **FIX:** Pass the fresh standings data to the points calculation
        calculateHousePoints(activePlayers, activeSchedules, calculatedStandings);
    }

    const renderPlayers = (playersData) => {
        ['male', 'female'].forEach(gender => {
            const playerList = ui[gender].list;
            playerList.innerHTML = '';
            if (playersData[gender]) {
                playersData[gender].forEach((player, index) => {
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
        const hasMalePlayers = activePlayers.male && activePlayers.male.length >= 2;
        const hasFemalePlayers = activePlayers.female && activePlayers.female.length >= 2;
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
            return []; // Return empty array if no data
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
            row.innerHTML = `<td>${index + 1}</td> <td>${player.name}</td> <td>${player.year}</td> <td>${player.house}</td> <td>${player.p}</td> <td>${player.w}</td> <td>${player.l}</td> <td>${player.pd > 0 ? '+' : ''}${player.pd}</td>`;
        });

        return playerPool; // **FIX:** Return the sorted, calculated standings
    };

    const isTournamentFinished = (gender, schedulesData) => {
        if (!schedulesData[gender] || schedulesData[gender].length === 0) return false;
        return schedulesData[gender].every(round => 
            round.every(match => match.score1 !== null && match.score2 !== null)
        );
    };

    const calculateHousePoints = (playersData, schedulesData, calculatedStandings) => {
        const housePoints = { Mason: 0, Sheppard: 0, Sumner: 0, Taylor: 0 };
        const pointsMapping = [5, 3, 1];

        const activeTournamentGenders = [];
        if (playersData.male && playersData.male.length > 0 && schedulesData.male && schedulesData.male.length > 0) {
            activeTournamentGenders.push('male');
        }
        if (playersData.female && playersData.female.length > 0 && schedulesData.female && schedulesData.female.length > 0) {
            activeTournamentGenders.push('female');
        }

        if (activeTournamentGenders.length === 0) {
            for (const house in housePoints) {
                document.querySelector(`#house-${house.toLowerCase()} .house-score`).textContent = 0;
            }
            return;
        }

        const allFinished = activeTournamentGenders.every(gender => isTournamentFinished(gender, schedulesData));

        if (allFinished) {
            activeTournamentGenders.forEach(gender => {
                // **FIX:** Use the freshly calculated standings, not the old player data
                const finalStandings = calculatedStandings[gender];
                if (!finalStandings) return;

                finalStandings.forEach((player, index) => {
                    if (housePoints[player.house] !== undefined) {
                        if (index < pointsMapping.length) {
                            housePoints[player.house] += pointsMapping[index];
                        } else {
                            housePoints[player.house] += 1;
                        }
                    }
                });
            });
        }

        for (const house in housePoints) {
            const scoreElement = document.querySelector(`#house-${house.toLowerCase()} .house-score`);
            if (scoreElement) {
                scoreElement.textContent = allFinished ? housePoints[house] : "-";
            }
        }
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
                            <thead><tr><th>Rank</th><th>Player</th><th>Year</th><th>House</th><th>P</th><th>W</th><th>L</th><th>PD</th></tr></thead>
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
    playerYearInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addPlayer(); });
    generateScheduleBtn.addEventListener('click', generateAllSchedules);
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
            const { gender, round, match, player } = e.target.dataset;
            const score = e.target.value === '' ? null : parseInt(e.target.value, 10);
            if (typeof firebase !== 'undefined') {
                const scoreRef = firebase.database().ref(`active_tournament/schedules/${gender}/${round}/${match}/score${player}`);
                scoreRef.set(score);
            }
        }
    });

    // --- Initial App Load ---
    setupRealtimeListeners();
});

