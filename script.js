import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { 
    getFirestore, 
    doc, 
    addDoc, 
    collection, 
    onSnapshot, 
    query, 
    writeBatch,
    getDocs,
    deleteDoc
} from 'firebase/firestore';
import { ArrowRight, Trophy, Users, Swords, Plus, Trash2, Shield, Repeat } from 'lucide-react';

// --- Custom Modal Component ---
const Modal = ({ isOpen, onClose, onConfirm, title, children, confirmText = "Confirm", confirmColor = "bg-red-600 hover:bg-red-700" }) => {
    if (!isOpen) return null;

    return (
        <div 
            className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center p-4 transition-opacity duration-300 font-serif"
            onClick={onClose}
        >
            <div 
                className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md transform transition-all duration-300 scale-95 opacity-0 animate-scale-in"
                onClick={e => e.stopPropagation()}
            >
                <h3 className="text-xl font-bold text-green-900 mb-4">{title}</h3>
                <div className="text-gray-600 mb-6">
                    {children}
                </div>
                <div className="flex justify-end gap-3">
                    <button onClick={onClose} className="px-5 py-2 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 font-semibold transition-colors">
                        {onConfirm ? 'Cancel' : 'Close'}
                    </button>
                    {onConfirm && (
                         <button onClick={onConfirm} className={`px-5 py-2 text-white rounded-lg font-semibold transition-colors ${confirmColor}`}>
                            {confirmText}
                        </button>
                    )}
                </div>
            </div>
            <style>{`
                @keyframes scale-in {
                    from { transform: scale(0.95); opacity: 0; }
                    to { transform: scale(1); opacity: 1; }
                }
                .animate-scale-in {
                    animation: scale-in 0.2s ease-out forwards;
                }
            `}</style>
        </div>
    );
};


// --- Firebase Configuration ---
// These global variables are provided by the environment.
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-round-robin-app';
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;


// --- Main App Component ---
const App = () => {
    // Firebase state
    const [db, setDb] = useState(null);
    const [auth, setAuth] = useState(null);
    const [userId, setUserId] = useState(null);
    const [isAuthReady, setIsAuthReady] = useState(false);

    // App state
    const [tournaments, setTournaments] = useState([]);
    const [selectedTournament, setSelectedTournament] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    // --- Firebase Initialization ---
    useEffect(() => {
        try {
            const app = initializeApp(firebaseConfig);
            const firestore = getFirestore(app);
            const authInstance = getAuth(app);
            setDb(firestore);
            setAuth(authInstance);

            const unsubscribe = onAuthStateChanged(authInstance, async (user) => {
                if (user) {
                    setUserId(user.uid);
                } else {
                    try {
                         if (initialAuthToken) {
                            await signInWithCustomToken(authInstance, initialAuthToken);
                        } else {
                            await signInAnonymously(authInstance);
                        }
                    } catch(authError){
                         console.error("Authentication failed:", authError);
                    }
                }
                setIsAuthReady(true);
            });
            return () => unsubscribe();
        } catch (error) {
            console.error("Error initializing Firebase:", error);
            setIsLoading(false);
        }
    }, []);

    // --- Data Fetching: Tournaments ---
    useEffect(() => {
        if (!isAuthReady || !db) return;

        setIsLoading(true);
        const tournamentsCollectionPath = `/artifacts/${appId}/public/data/tournaments`;
        const q = query(collection(db, tournamentsCollectionPath));

        const unsubscribe = onSnapshot(q, (querySnapshot) => {
            const tournamentsData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setTournaments(tournamentsData);
            setIsLoading(false);
        }, (error) => {
            console.error("Error fetching tournaments:", error);
            setIsLoading(false);
        });

        return () => unsubscribe();
    }, [isAuthReady, db]);

    // --- Handlers ---
    const handleCreateTournament = async (name) => {
        if (!db || !name.trim()) return;
        const tournamentsCollectionPath = `/artifacts/${appId}/public/data/tournaments`;
        try {
            await addDoc(collection(db, tournamentsCollectionPath), {
                name: name.trim(),
                createdAt: new Date(),
            });
        } catch (error) {
            console.error("Error creating tournament:", error);
        }
    };

    const handleDeleteTournament = async (tournamentId) => {
        if (!db) return;
        
        try {
            const tournamentDocRef = doc(db, `/artifacts/${appId}/public/data/tournaments`, tournamentId);
            
            // Delete subcollections (players, schedule)
            const playersQuery = query(collection(tournamentDocRef, 'players'));
            const scheduleQuery = query(collection(tournamentDocRef, 'schedule'));
            
            const playersSnapshot = await getDocs(playersQuery);
            const scheduleSnapshot = await getDocs(scheduleQuery);

            const batch = writeBatch(db);
            playersSnapshot.docs.forEach(d => batch.delete(d.ref));
            scheduleSnapshot.docs.forEach(d => batch.delete(d.ref));
            batch.delete(tournamentDocRef);
            
            await batch.commit();
            setSelectedTournament(null);

        } catch (error) {
            console.error("Error deleting tournament:", error);
        }
    }


    if (isLoading) {
        return <div className="min-h-screen bg-stone-100 flex items-center justify-center font-serif"><div className="text-xl font-semibold text-green-900">Loading Tournaments...</div></div>;
    }
    
    if (selectedTournament) {
        return <TournamentManager db={db} tournament={selectedTournament} onBack={() => setSelectedTournament(null)} onDelete={handleDeleteTournament} />;
    }

    return (
        <>
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&display=swap');
                body { font-family: 'Merriweather', serif; }
            `}</style>
            <div className="min-h-screen bg-stone-100 p-4 sm:p-6 md:p-8 font-serif">
                <div className="max-w-4xl mx-auto">
                    <header className="flex items-center space-x-4 mb-8">
                        <Trophy className="w-12 h-12 text-amber-500" />
                        <div>
                            <h1 className="text-4xl font-bold text-green-900">Round Robin Manager</h1>
                            <p className="text-gray-600">A Tradition of Sporting Excellence</p>
                        </div>
                    </header>
                    <TournamentCreator onCreate={handleCreateTournament} />
                    <TournamentList tournaments={tournaments} onSelect={setSelectedTournament} />
                </div>
            </div>
        </>
    );
};

// --- Tournament Creator Component ---
const TournamentCreator = ({ onCreate }) => {
    const [name, setName] = useState('');

    const handleSubmit = (e) => {
        e.preventDefault();
        if (name.trim()) {
            onCreate(name);
            setName('');
        }
    };

    return (
        <div className="bg-white p-6 rounded-lg shadow-lg border-t-4 border-green-800 mb-8">
            <h2 className="text-2xl font-bold text-green-900 mb-4">Create a New Tournament</h2>
            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
                <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., The All England Championships"
                    className="flex-grow p-3 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-green-800 focus:border-green-800 transition"
                />
                <button type="submit" className="flex items-center justify-center gap-2 bg-green-800 text-white font-bold py-3 px-6 rounded-lg hover:bg-green-900 transition shadow-md active:scale-95">
                    <Plus size={20} /> Create
                </button>
            </form>
        </div>
    );
};

// --- Tournament List Component ---
const TournamentList = ({ tournaments, onSelect }) => {
    if (!tournaments.length) {
        return (
            <div className="text-center py-10 px-6 bg-white rounded-lg shadow-lg border-t-4 border-green-800">
                <p className="text-gray-600">No tournaments found. Create one to get started!</p>
            </div>
        );
    }

    return (
        <div className="bg-white p-6 rounded-lg shadow-lg border-t-4 border-green-800">
            <h2 className="text-2xl font-bold text-green-900 mb-4">Existing Tournaments</h2>
            <ul className="space-y-3">
                {tournaments.sort((a,b) => b.createdAt?.seconds - a.createdAt?.seconds).map(t => (
                    <li key={t.id} onClick={() => onSelect(t)} className="flex justify-between items-center p-4 border-2 border-gray-200 rounded-lg hover:bg-green-50/50 hover:border-green-800 cursor-pointer transition-all duration-200">
                        <span className="font-bold text-lg text-green-900">{t.name}</span>
                        <ArrowRight className="w-6 h-6 text-green-800" />
                    </li>
                ))}
            </ul>
        </div>
    );
};

// --- Tournament Manager Component (Main View for a selected tournament) ---
const TournamentManager = ({ db, tournament, onBack, onDelete }) => {
    const [players, setPlayers] = useState([]);
    const [schedule, setSchedule] = useState([]);
    const [activeTab, setActiveTab] = useState('players');
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    
    const tournamentDocPath = `/artifacts/${appId}/public/data/tournaments/${tournament.id}`;

    // --- Data Fetching: Players & Schedule ---
    useEffect(() => {
        if (!db) return;
        const playersQuery = query(collection(db, `${tournamentDocPath}/players`));
        const scheduleQuery = query(collection(db, `${tournamentDocPath}/schedule`));

        const unsubPlayers = onSnapshot(playersQuery, (snapshot) => {
            setPlayers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        });
        const unsubSchedule = onSnapshot(scheduleQuery, (snapshot) => {
            setSchedule(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        });

        return () => {
            unsubPlayers();
            unsubSchedule();
        };
    }, [db, tournament.id]);
    
    const malePlayers = useMemo(() => players.filter(p => p.gender === 'Male'), [players]);
    const femalePlayers = useMemo(() => players.filter(p => p.gender === 'Female'), [players]);

    return (
        <>
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&display=swap');
                body { font-family: 'Merriweather', serif; }
            `}</style>
            <div className="min-h-screen bg-stone-100 p-4 sm:p-6 md:p-8 font-serif">
                <div className="max-w-7xl mx-auto">
                    <header className="mb-6">
                        <button onClick={onBack} className="text-green-800 font-bold hover:underline mb-2">&larr; Back to all tournaments</button>
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center">
                            <div>
                                <h1 className="text-4xl font-bold text-green-900">{tournament.name}</h1>
                            </div>
                            <button onClick={() => setIsDeleteModalOpen(true)} className="mt-2 sm:mt-0 flex items-center justify-center gap-2 bg-purple-800 text-white font-semibold py-2 px-4 rounded-lg hover:bg-purple-900 transition shadow active:scale-95">
                                <Trash2 size={16} /> Delete Tournament
                            </button>
                        </div>
                    </header>

                    <div className="flex border-b-2 border-green-800/20 mb-6">
                        <TabButton name="Players" icon={<Users size={18} />} activeTab={activeTab} setActiveTab={setActiveTab} tabId="players" />
                        <TabButton name="Gentlemen's Singles" icon={<Swords size={18} />} activeTab={activeTab} setActiveTab={setActiveTab} tabId="men" />
                        <TabButton name="Ladies' Singles" icon={<Shield size={18} />} activeTab={activeTab} setActiveTab={setActiveTab} tabId="women" />
                    </div>

                    <div className="transition-all duration-300">
                        {activeTab === 'players' && <PlayerManagement db={db} tournamentDocPath={tournamentDocPath} malePlayers={malePlayers} femalePlayers={femalePlayers} />}
                        {activeTab === 'men' && <ScheduleView db={db} tournamentDocPath={tournamentDocPath} gender="Gentlemen's" players={malePlayers} schedule={schedule.filter(s => s.gender === "Gentlemen's")} />}
                        {activeTab === 'women' && <ScheduleView db={db} tournamentDocPath={tournamentDocPath} gender="Ladies'" players={femalePlayers} schedule={schedule.filter(s => s.gender === "Ladies'")} />}
                    </div>
                </div>
                <Modal
                    isOpen={isDeleteModalOpen}
                    onClose={() => setIsDeleteModalOpen(false)}
                    onConfirm={() => {
                        onDelete(tournament.id);
                        setIsDeleteModalOpen(false);
                    }}
                    title="Confirm Tournament Deletion"
                    confirmText="Delete Forever"
                    confirmColor="bg-purple-800 hover:bg-purple-900"
                >
                    <p>Are you sure you want to delete this entire tournament? All players, schedules, and scores will be permanently removed. This action cannot be undone.</p>
                </Modal>
            </div>
        </>
    );
};

// --- Tab Button Component ---
const TabButton = ({ name, icon, activeTab, setActiveTab, tabId }) => {
    const isActive = activeTab === tabId;
    return (
        <button
            onClick={() => setActiveTab(tabId)}
            className={`flex items-center gap-2 px-4 py-3 -mb-px text-base font-bold transition-colors duration-200 ${isActive ? 'border-b-4 border-green-800 text-green-800' : 'text-gray-500 hover:text-green-700'}`}
        >
            {icon} {name}
        </button>
    );
};

// --- Player Management Component ---
const PlayerManagement = ({ db, tournamentDocPath, malePlayers, femalePlayers }) => {
    const [name, setName] = useState('');
    const [gender, setGender] = useState("Gentlemen's");
    const [playerToDelete, setPlayerToDelete] = useState(null);

    const handleAddPlayer = async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        try {
            await addDoc(collection(db, `${tournamentDocPath}/players`), {
                name: name.trim(),
                gender,
                wins: 0,
                losses: 0,
                draws: 0,
            });
            setName('');
        } catch (error) {
            console.error("Error adding player:", error);
        }
    };
    
    const handleConfirmDeletePlayer = async () => {
        if (!playerToDelete) return;
        try {
            await deleteDoc(doc(db, `${tournamentDocPath}/players`, playerToDelete.id));
            setPlayerToDelete(null);
        } catch (error) {
            console.error("Error deleting player: ", error);
            setPlayerToDelete(null);
        }
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-1 bg-white p-6 rounded-lg shadow-lg border-t-4 border-green-800">
                <h3 className="text-2xl font-bold text-green-900 mb-4">Add Player</h3>
                <form onSubmit={handleAddPlayer} className="space-y-4">
                    <div>
                        <label htmlFor="playerName" className="block text-sm font-bold text-gray-600 mb-1">Player Name</label>
                        <input id="playerName" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter name" className="w-full p-2 border-2 border-gray-300 rounded-md focus:ring-green-800 focus:border-green-800" />
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-600 mb-1">Division</label>
                        <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full p-2 border-2 border-gray-300 rounded-md bg-white focus:ring-green-800 focus:border-green-800">
                            <option value="Gentlemen's">Gentlemen's</option>
                            <option value="Ladies'">Ladies'</option>
                        </select>
                    </div>
                    <button type="submit" className="w-full flex items-center justify-center gap-2 bg-green-800 text-white font-bold py-3 px-4 rounded-md hover:bg-green-900 transition shadow-md active:scale-95">
                        <Plus size={18} /> Add Player
                    </button>
                </form>
            </div>
            <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-8">
                <PlayerList title="Gentlemen's Roster" players={malePlayers} onDelete={(player) => setPlayerToDelete(player)} />
                <PlayerList title="Ladies' Roster" players={femalePlayers} onDelete={(player) => setPlayerToDelete(player)} />
            </div>
            <Modal
                isOpen={!!playerToDelete}
                onClose={() => setPlayerToDelete(null)}
                onConfirm={handleConfirmDeletePlayer}
                title="Confirm Player Deletion"
                confirmText="Delete"
                confirmColor="bg-purple-800 hover:bg-purple-900"
            >
                <p>Are you sure you want to delete the player <span className="font-bold">{playerToDelete?.name}</span>? This will not update existing schedules, but they will be removed from the roster.</p>
            </Modal>
        </div>
    );
};

// --- Player List Component ---
const PlayerList = ({ title, players, onDelete }) => (
    <div className="bg-white p-6 rounded-lg shadow-lg border-t-4 border-green-800">
        <h3 className="text-2xl font-bold text-green-900 mb-4">{title} ({players.length})</h3>
        {players.length > 0 ? (
            <ul className="space-y-2 max-h-96 overflow-y-auto pr-2">
                {players.map(p => (
                    <li key={p.id} className="flex justify-between items-center bg-gray-50 p-3 rounded-md">
                        <span className="text-gray-800 font-semibold">{p.name}</span>
                        <button onClick={() => onDelete(p)} className="text-purple-700 hover:text-purple-900 p-1 rounded-full hover:bg-purple-100 transition">
                            <Trash2 size={16} />
                        </button>
                    </li>
                ))}
            </ul>
        ) : (
            <p className="text-gray-500 text-sm">No players added yet.</p>
        )}
    </div>
);

// --- Schedule View Component (for a single gender) ---
const ScheduleView = ({ db, tournamentDocPath, gender, players, schedule }) => {
    const [scores, setScores] = useState({});
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalContent, setModalContent] = useState({ title: '', body: '', onConfirm: null, confirmText: 'Confirm', confirmColor: 'bg-green-800 hover:bg-green-900' });

    useEffect(() => {
        const initialScores = {};
        schedule.forEach(match => {
            initialScores[match.id] = {
                score1: match.score1 ?? '',
                score2: match.score2 ?? ''
            };
        });
        setScores(initialScores);
    }, [schedule]);
    
    const handleGenerateSchedule = () => {
        if (players.length < 2) {
            setModalContent({ 
                title: 'Cannot Generate Schedule', 
                body: `You need at least 2 players in the ${gender} division to generate a schedule. Please add more players in the 'Players' tab.`, 
                onConfirm: null 
            });
            setIsModalOpen(true);
            return;
        }

        const confirmMessage = schedule.length > 0
            ? "This will delete the existing schedule and scores for this division. Are you sure you want to proceed?"
            : "This will generate a new schedule for this division. Proceed?";

        setModalContent({
            title: 'Confirm Schedule Generation',
            body: confirmMessage,
            onConfirm: () => {
                generateScheduleLogic();
                setIsModalOpen(false);
            },
            confirmText: 'Yes, Generate',
            confirmColor: 'bg-green-800 hover:bg-green-900'
        });
        setIsModalOpen(true);
    };

    const generateScheduleLogic = async () => {
        // Round Robin Algorithm
        let playerPool = [...players];
        if (playerPool.length % 2 !== 0) {
            playerPool.push({ id: 'bye', name: 'BYE' });
        }
        
        const numRounds = playerPool.length - 1;
        const halfSize = playerPool.length / 2;
        const newSchedule = [];

        for (let round = 0; round < numRounds; round++) {
            for (let i = 0; i < halfSize; i++) {
                const player1 = playerPool[i];
                const player2 = playerPool[playerPool.length - 1 - i];

                if (player1.id !== 'bye' && player2.id !== 'bye') {
                    newSchedule.push({
                        round: round + 1,
                        gender,
                        player1: { id: player1.id, name: player1.name },
                        player2: { id: player2.id, name: player2.name },
                        score1: null,
                        score2: null,
                        winner: null,
                    });
                }
            }
            // Rotate players
            const lastPlayer = playerPool.pop();
            playerPool.splice(1, 0, lastPlayer);
        }

        // Firestore update
        try {
            const batch = writeBatch(db);
            // Delete old schedule for this gender
            const oldScheduleDocs = schedule.filter(s => s.gender === gender);
            oldScheduleDocs.forEach(match => {
                batch.delete(doc(db, `${tournamentDocPath}/schedule`, match.id));
            });

            // Add new schedule
            newSchedule.forEach(match => {
                const newDocRef = doc(collection(db, `${tournamentDocPath}/schedule`));
                batch.set(newDocRef, match);
            });
            
            // Reset player stats
            players.forEach(p => {
                const playerRef = doc(db, `${tournamentDocPath}/players`, p.id);
                batch.update(playerRef, { wins: 0, losses: 0, draws: 0 });
            })

            await batch.commit();
        } catch (error) {
            console.error("Error generating schedule:", error);
            setModalContent({
                title: 'Error',
                body: 'There was an error generating the schedule. Please try again.',
                onConfirm: null
            });
            setIsModalOpen(true);
        }
    };
    
    const handleScoreChange = (matchId, player, value) => {
        const score = value === '' ? '' : parseInt(value, 10);
        setScores(prev => ({
            ...prev,
            [matchId]: { ...prev[matchId], [player]: isNaN(score) ? '' : score }
        }));
    };
    
    const handleUpdateScores = async () => {
        try {
            const batch = writeBatch(db);
            const playerStats = players.reduce((acc, p) => {
                acc[p.id] = { wins: 0, losses: 0, draws: 0 };
                return acc;
            }, {});

            schedule.forEach(match => {
                const currentScores = scores[match.id];
                const s1 = currentScores.score1;
                const s2 = currentScores.score2;
                
                if (s1 !== '' && s2 !== '') {
                    const matchRef = doc(db, `${tournamentDocPath}/schedule`, match.id);
                    let winner = null;
                    if (s1 > s2) {
                        winner = 'player1';
                        playerStats[match.player1.id].wins++;
                        playerStats[match.player2.id].losses++;
                    } else if (s2 > s1) {
                        winner = 'player2';
                        playerStats[match.player2.id].wins++;
                        playerStats[match.player1.id].losses++;
                    } else {
                        winner = 'draw';
                        playerStats[match.player1.id].draws++;
                        playerStats[match.player2.id].draws++;
                    }
                    batch.update(matchRef, { score1: s1, score2: s2, winner });
                } else {
                     const matchRef = doc(db, `${tournamentDocPath}/schedule`, match.id);
                     batch.update(matchRef, { score1: null, score2: null, winner: null });
                }
            });

            Object.entries(playerStats).forEach(([playerId, stats]) => {
                const playerRef = doc(db, `${tournamentDocPath}/players`, playerId);
                batch.update(playerRef, stats);
            });

            await batch.commit();
            setModalContent({ title: 'Success', body: 'Scores and standings have been updated successfully!', onConfirm: null, confirmColor: 'bg-green-800 hover:bg-green-900' });
            setIsModalOpen(true);

        } catch (error) {
            console.error("Error updating scores: ", error);
            setModalContent({ title: 'Update Failed', body: 'There was an error updating the scores. Please try again.', onConfirm: null, confirmColor: 'bg-purple-800 hover:bg-purple-900' });
            setIsModalOpen(true);
        }
    };
    
    const rounds = useMemo(() => {
        return schedule.reduce((acc, match) => {
            (acc[match.round] = acc[match.round] || []).push(match);
            return acc;
        }, {});
    }, [schedule]);
    
    const sortedStandings = useMemo(() => {
        return [...players].sort((a,b) => b.wins - a.wins || a.losses - b.losses || b.name.localeCompare(a.name));
    }, [players]);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
            <div className="lg:col-span-3">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-2xl font-bold text-green-900">{gender} Schedule</h3>
                    <button onClick={handleGenerateSchedule} className="flex items-center gap-2 bg-green-800 text-white font-bold py-2 px-4 rounded-md hover:bg-green-900 transition shadow-md active:scale-95">
                        <Repeat size={16}/> {schedule.length > 0 ? "Regenerate" : "Generate"} Schedule
                    </button>
                </div>

                {schedule.length === 0 ? (
                    <div className="bg-white p-6 rounded-lg shadow-lg border-t-2 border-green-800/50 text-center">
                        <p className="text-gray-600">
                            {players.length < 2 
                                ? "Add at least two players in the 'Players' tab to generate a schedule."
                                : "No schedule generated yet. Click 'Generate Schedule' to begin."}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {Object.entries(rounds).sort((a,b) => a[0] - b[0]).map(([roundNum, matches]) => (
                            <div key={roundNum} className="bg-white p-4 rounded-lg shadow-lg border-t-2 border-green-800/50">
                                <h4 className="font-bold text-xl text-green-900 mb-3">Round {roundNum}</h4>
                                <div className="space-y-2">
                                    {matches.map(match => (
                                        <div key={match.id} className="grid grid-cols-12 items-center gap-2 p-2 rounded-md bg-stone-100">
                                            <div className="col-span-5 text-right font-bold text-gray-700">{match.player1.name}</div>
                                            <div className="col-span-1">
                                                <input type="number" min="0" value={scores[match.id]?.score1 ?? ''} onChange={e => handleScoreChange(match.id, 'score1', e.target.value)} className="w-full text-center p-1 border-2 rounded-md"/>
                                            </div>
                                            <div className="col-span-1 text-center text-gray-400 font-bold">-</div>
                                            <div className="col-span-1">
                                                <input type="number" min="0" value={scores[match.id]?.score2 ?? ''} onChange={e => handleScoreChange(match.id, 'score2', e.target.value)} className="w-full text-center p-1 border-2 rounded-md"/>
                                            </div>
                                            <div className="col-span-4 font-bold text-gray-700">{match.player2.name}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                        <button onClick={handleUpdateScores} className="w-full bg-green-800 text-white font-bold py-3 rounded-lg hover:bg-green-900 shadow-lg transition active:scale-95">Update All Scores & Standings</button>
                    </div>
                )}
            </div>
            <div className="lg:col-span-2">
                <h3 className="text-2xl font-bold text-green-900 mb-4">{gender} Standings</h3>
                <div className="bg-white p-4 rounded-lg shadow-lg border-t-4 border-green-800 overflow-x-auto">
                    <table className="w-full text-base text-left">
                        <thead className="bg-green-800 text-white">
                            <tr>
                                <th className="p-3 font-bold text-center w-12">Rank</th>
                                <th className="p-3 font-bold">Player</th>
                                <th className="p-3 font-bold text-center">W</th>
                                <th className="p-3 font-bold text-center">L</th>
                                <th className="p-3 font-bold text-center">D</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sortedStandings.map((p, index) => (
                                <tr key={p.id} className="border-b border-gray-200 hover:bg-green-50/50">
                                    <td className="p-2 text-center font-bold text-green-900">{index + 1}</td>
                                    <td className="p-2 font-bold text-gray-800">{p.name}</td>
                                    <td className="p-2 text-center text-green-700 font-bold">{p.wins}</td>
                                    <td className="p-2 text-center text-purple-700 font-bold">{p.losses}</td>
                                    <td className="p-2 text-center text-gray-500 font-bold">{p.draws}</td>
                                </tr>
                            ))}
                            {sortedStandings.length === 0 && (
                                <tr>
                                    <td colSpan="5" className="text-center p-4 text-gray-500">No players in this division.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onConfirm={modalContent.onConfirm}
                title={modalContent.title}
                confirmText={modalContent.confirmText}
                confirmColor={modalContent.confirmColor}
            >
                <p>{modalContent.body}</p>
            </Modal>
        </div>
    );
};


export default App;

