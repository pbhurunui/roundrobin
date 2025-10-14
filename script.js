import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { getFirestore, doc, getDoc, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, collection, query, writeBatch, getDocs } from 'firebase/firestore';
import { ArrowRight, Trophy, Users, Swords, Plus, Trash2, Shield, Repeat } from 'lucide-react';

// --- Custom Modal Component ---
const Modal = ({ isOpen, onClose, onConfirm, title, children, confirmText = "Confirm", confirmColor = "bg-red-600 hover:bg-red-700" }) => {
    if (!isOpen) return null;

    return (
        <div 
            className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center p-4 transition-opacity duration-300"
            onClick={onClose}
        >
            <div 
                className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md transform transition-all duration-300 scale-95 opacity-0 animate-scale-in"
                onClick={e => e.stopPropagation()}
                style={{ fontFamily: "'Merriweather', serif", background: '#f8f9fa' }}
            >
                <h3 className="text-xl font-bold text-gray-800 mb-4">{title}</h3>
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
    const [db, setDb] = useState(null);
    const [isAuthReady, setIsAuthReady] = useState(false);
    const [tournaments, setTournaments] = useState([]);
    const [selectedTournament, setSelectedTournament] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isCreating, setIsCreating] = useState(false);
    const [newTournamentName, setNewTournamentName] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        try {
            const app = initializeApp(firebaseConfig);
            const firestore = getFirestore(app);
            setDb(firestore);

            const auth = getAuth(app);
            onAuthStateChanged(auth, async (user) => {
                if (user) {
                    setIsAuthReady(true);
                } else {
                    try {
                        if (initialAuthToken) {
                            await signInWithCustomToken(auth, initialAuthToken);
                        } else {
                            await signInAnonymously(auth);
                        }
                        // onAuthStateChanged will be called again once signed in, which will set isAuthReady
                    } catch (authError) {
                        console.error("Authentication error:", authError);
                        setError("Could not authenticate with the service.");
                    }
                }
            });

        } catch (e) {
            console.error("Firebase initialization error:", e);
            setError("Could not connect to the database. Please refresh the page.");
        }
    }, []);

    useEffect(() => {
        if (!db || !isAuthReady) return;
        
        setIsLoading(true);
        const tournamentsCollectionPath = `/artifacts/${appId}/public/data/tournaments`;
        const q = query(collection(db, tournamentsCollectionPath));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const tournamentsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setTournaments(tournamentsData);
            setIsLoading(false);
        }, (err) => {
            console.error("Error fetching tournaments:", err);
            setError("Failed to fetch tournament data. Check database rules.");
            setIsLoading(false);
        });

        return () => unsubscribe();
    }, [db, isAuthReady]);

    const handleCreateTournament = async (name) => {
        if (!db || !name.trim()) return;
        setIsCreating(true);
        try {
            await addDoc(collection(db, `/artifacts/${appId}/public/data/tournaments`), {
                name: name.trim(),
                createdAt: new Date()
            });
            setNewTournamentName('');
        } catch (error) {
            console.error("Error creating tournament:", error);
            setError("Failed to create tournament.");
        } finally {
            setIsCreating(false);
        }
    };

    const handleDeleteTournament = async (tournamentId) => {
        if (!db) return;
        try {
            const tournamentDocRef = doc(db, `/artifacts/${appId}/public/data/tournaments`, tournamentId);
            
            // Delete subcollections (players, schedule)
            const playersRef = collection(db, `${tournamentDocRef.path}/players`);
            const scheduleRef = collection(db, `${tournamentDocRef.path}/schedule`);
            
            const [playersSnapshot, scheduleSnapshot] = await Promise.all([getDocs(playersRef), getDocs(scheduleRef)]);
            
            const batch = writeBatch(db);
            playersSnapshot.forEach(doc => batch.delete(doc.ref));
            scheduleSnapshot.forEach(doc => batch.delete(doc.ref));
            
            // Delete the tournament doc itself
            batch.delete(tournamentDocRef);
            
            await batch.commit();
            setSelectedTournament(null); // Go back to the main screen

        } catch (error) {
            console.error("Error deleting tournament:", error);
            setError("Failed to delete tournament and its data.");
        }
    };
    
    if (error) {
        return <div className="min-h-screen bg-[#f0f2f5] flex items-center justify-center p-4"><div className="text-red-500 bg-red-100 p-4 rounded-lg">{error}</div></div>
    }

    if (isLoading) {
        return <div className="min-h-screen bg-[#002B11] flex items-center justify-center text-white font-serif">Loading Tournaments...</div>;
    }

    return (
        <div className="min-h-screen bg-gray-100 text-gray-800" style={{ fontFamily: "'Merriweather', serif", background: 'linear-gradient(135deg, #002B11 0%, #004D20 100%)' }}>
            <div className="container mx-auto p-4 sm:p-6 md:p-8">
                {selectedTournament ? (
                    <TournamentManager
                        db={db}
                        tournament={selectedTournament}
                        onBack={() => setSelectedTournament(null)}
                        onDelete={handleDeleteTournament}
                    />
                ) : (
                    <TournamentSelector
                        tournaments={tournaments}
                        onSelect={setSelectedTournament}
                        onCreate={handleCreateTournament}
                        isCreating={isCreating}
                        newName={newTournamentName}
                        setNewName={setNewTournamentName}
                    />
                )}
            </div>
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&display=swap');
            `}</style>
        </div>
    );
};

// --- Tournament Selector Component (Landing Page) ---
const TournamentSelector = ({ tournaments, onSelect, onCreate, isCreating, newName, setNewName }) => {
    const handleSubmit = (e) => {
        e.preventDefault();
        onCreate(newName);
    };

    return (
        <div className="max-w-3xl mx-auto">
            <header className="text-center mb-10 border-b-2 border-[#A07C43] pb-4">
                <h1 className="text-4xl sm:text-5xl font-bold text-white tracking-wider">Bidd-Sports: Round Robin</h1>
                <p className="text-lg text-gray-300 mt-2">Hurunui Edition</p>
            </header>
            
            <div className="bg-white/10 backdrop-blur-sm p-6 sm:p-8 rounded-xl shadow-2xl">
                <h2 className="text-2xl font-semibold text-white mb-6">Select a Tournament</h2>
                <div className="space-y-4 mb-8">
                    {tournaments.length > 0 ? (
                        tournaments.map(t => (
                            <button
                                key={t.id}
                                onClick={() => onSelect(t)}
                                className="w-full text-left flex justify-between items-center bg-[#f8f9fa] p-4 rounded-lg shadow-md hover:shadow-lg hover:bg-white transition-all duration-300 group"
                            >
                                <span className="text-xl font-semibold text-[#002B11]">{t.name}</span>
                                <ArrowRight className="text-[#004D20] opacity-0 group-hover:opacity-100 transition-opacity" />
                            </button>
                        ))
                    ) : (
                        <p className="text-center text-gray-300">No tournaments found. Create one to get started!</p>
                    )}
                </div>

                <div className="border-t border-white/20 pt-6">
                    <h3 className="text-xl font-semibold text-white mb-4">Create New Tournament</h3>
                    <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
                        <input
                            type="text"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder="e.g., Summer Championship 2024"
                            className="flex-grow p-3 rounded-md border border-gray-300 focus:ring-2 focus:ring-[#6B46C1] focus:outline-none transition"
                            required
                        />
                        <button
                            type="submit"
                            disabled={isCreating}
                            className="bg-[#6B46C1] text-white font-bold py-3 px-6 rounded-md hover:bg-[#5a3a9e] transition-colors shadow-lg disabled:bg-gray-400"
                        >
                            {isCreating ? 'Creating...' : 'Create Tournament'}
                        </button>
                    </form>
                </div>
            </div>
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

    useEffect(() => {
        if (!db) return;
        const unsubPlayers = onSnapshot(collection(db, `${tournamentDocPath}/players`), (snapshot) => {
            setPlayers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        });
        const unsubSchedule = onSnapshot(collection(db, `${tournamentDocPath}/schedule`), (snapshot) => {
            setSchedule(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        });
        return () => {
            unsubPlayers();
            unsubSchedule();
        };
    }, [db, tournament.id]);

    const malePlayers = players.filter(p => p.gender === 'Male');
    const femalePlayers = players.filter(p => p.gender === 'Female');

    return (
        <div>
            <div className="mb-6">
                <button onClick={onBack} className="text-white hover:text-gray-200 transition">&larr; Back to Tournaments</button>
            </div>
            <div className="bg-[#f8f9fa] rounded-xl shadow-2xl p-4 sm:p-6 md:p-8">
                <header className="border-b-2 border-gray-200 pb-4 mb-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center">
                        <div>
                            <h1 className="text-3xl font-bold text-[#002B11]">{tournament.name}</h1>
                        </div>
                        <button onClick={() => setIsDeleteModalOpen(true)} className="mt-2 sm:mt-0 flex items-center justify-center gap-2 bg-red-600 text-white font-semibold py-2 px-4 rounded-lg hover:bg-red-700 transition shadow active:scale-95">
                            <Trash2 size={16} /> Delete Tournament
                        </button>
                    </div>
                </header>

                <div className="mb-6 flex flex-wrap gap-2 border-b border-gray-200 pb-2">
                    <TabButton icon={<Users />} label="Players" isActive={activeTab === 'players'} onClick={() => setActiveTab('players')} />
                    <TabButton icon={<Swords />} label="Men's Division" isActive={activeTab === 'men'} onClick={() => setActiveTab('men')} />
                    <TabButton icon={<Swords />} label="Women's Division" isActive={activeTab === 'women'} onClick={() => setActiveTab('women')} />
                </div>

                <div>
                    {activeTab === 'players' && <PlayerManagement db={db} tournamentDocPath={tournamentDocPath} malePlayers={malePlayers} femalePlayers={femalePlayers} />}
                    {activeTab === 'men' && <ScheduleView db={db} tournamentDocPath={tournamentDocPath} gender="Male" players={malePlayers} schedule={schedule.filter(s => s.gender === 'Male')} />}
                    {activeTab === 'women' && <ScheduleView db={db} tournamentDocPath={tournamentDocPath} gender="Female" players={femalePlayers} schedule={schedule.filter(s => s.gender === 'Female')} />}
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
            >
                <p>Are you sure you want to delete this entire tournament? All players, schedules, and scores will be permanently removed. This action cannot be undone.</p>
            </Modal>
        </div>
    );
};

const TabButton = ({ icon, label, isActive, onClick }) => (
    <button
        onClick={onClick}
        className={`flex items-center gap-2 py-2 px-4 rounded-t-lg font-semibold transition-colors ${
            isActive ? 'bg-[#004D20] text-white' : 'bg-transparent text-gray-600 hover:bg-gray-200'
        }`}
    >
        {icon}
        {label}
    </button>
);


// --- Player Management Component ---
const PlayerManagement = ({ db, tournamentDocPath, malePlayers, femalePlayers }) => {
    const [name, setName] = useState('');
    const [gender, setGender] = useState('Male');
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
                draws: 0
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
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-gray-50 p-4 rounded-lg shadow-inner">
                <h3 className="text-xl font-semibold text-gray-700 mb-4">Add New Player</h3>
                <form onSubmit={handleAddPlayer} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-600 mb-1">Name</label>
                        <input type="text" value={name} onChange={e => setName(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md" required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-600 mb-1">Gender</label>
                        <select value={gender} onChange={e => setGender(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md">
                            <option>Male</option>
                            <option>Female</option>
                        </select>
                    </div>
                    <button type="submit" className="w-full flex items-center justify-center gap-2 bg-[#004D20] text-white font-semibold py-2 px-4 rounded-md hover:bg-[#002B11] transition shadow active:scale-95">
                        <Plus size={18} /> Add Player
                    </button>
                </form>
            </div>
            <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6">
                <PlayerList title="Men's Roster" players={malePlayers} onDelete={(player) => setPlayerToDelete(player)} />
                <PlayerList title="Women's Roster" players={femalePlayers} onDelete={(player) => setPlayerToDelete(player)} />
            </div>
            <Modal
                isOpen={!!playerToDelete}
                onClose={() => setPlayerToDelete(null)}
                onConfirm={handleConfirmDeletePlayer}
                title="Confirm Player Deletion"
                confirmText="Delete"
            >
                <p>Are you sure you want to delete the player <span className="font-bold">{playerToDelete?.name}</span>? This will not update existing schedules, but they will be removed from the roster.</p>
            </Modal>
        </div>
    );
};

const PlayerList = ({ title, players, onDelete }) => (
    <div className="bg-gray-50 p-4 rounded-lg shadow-inner">
        <h3 className="text-xl font-semibold text-gray-700 mb-4">{title}</h3>
        {players.length > 0 ? (
            <ul className="space-y-2 max-h-96 overflow-y-auto pr-2">
                {players.map(p => (
                    <li key={p.id} className="flex justify-between items-center bg-white p-2 rounded-md shadow-sm">
                        <span className="text-gray-800">{p.name}</span>
                        <button onClick={() => onDelete(p)} className="text-red-500 hover:text-red-700 p-1 rounded-full hover:bg-red-100 transition">
                            <Trash2 size={16} />
                        </button>
                    </li>
                ))}
            </ul>
        ) : <p className="text-center text-gray-500 pt-4">No players yet.</p>}
    </div>
);


// --- Schedule View Component (for a single gender) ---
const ScheduleView = ({ db, tournamentDocPath, gender, players, schedule }) => {
    const [scores, setScores] = useState({});
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalContent, setModalContent] = useState({ title: '', body: '', onConfirm: null, confirmText: 'Confirm', confirmColor: 'bg-red-600 hover:bg-red-700' });

    useEffect(() => {
        const initialScores = {};
        schedule.forEach(match => {
            initialScores[match.id] = {
                player1: match.score1 ?? '',
                player2: match.score2 ?? ''
            };
        });
        setScores(initialScores);
    }, [schedule]);
    
    const handleGenerateSchedule = () => {
        if (players.length < 2) {
            setModalContent({ 
                title: 'Cannot Generate Schedule', 
                body: `You need at least 2 players in the ${gender}'s division to generate a schedule. Please add more players in the 'Players' tab.`, 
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
            confirmColor: 'bg-green-600 hover:bg-green-700'
        });
        setIsModalOpen(true);
    };

    const generateScheduleLogic = async () => {
        // Round Robin Algorithm
        let playerPool = [...players];
        if (playerPool.length % 2 !== 0) {
            playerPool.push({ name: 'BYE', id: 'BYE' });
        }
        
        const numRounds = playerPool.length - 1;
        const newSchedule = [];

        for (let round = 0; round < numRounds; round++) {
            for (let i = 0; i < playerPool.length / 2; i++) {
                const player1 = playerPool[i];
                const player2 = playerPool[playerPool.length - 1 - i];

                if (player1.id !== 'BYE' && player2.id !== 'BYE') {
                    newSchedule.push({
                        round: round + 1,
                        player1: player1.name,
                        player1Id: player1.id,
                        player2: player2.name,
                        player2Id: player2.id,
                        gender,
                        score1: null,
                        score2: null,
                    });
                }
            }
            // Rotate players for the next round, keeping the first player fixed
            const lastPlayer = playerPool.pop();
            playerPool.splice(1, 0, lastPlayer);
        }
        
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
        setScores(prev => ({
            ...prev,
            [matchId]: {
                ...prev[matchId],
                [player]: value
            }
        }));
    };
    
    const handleUpdateScores = async () => {
        try {
            const batch = writeBatch(db);
            const playerStats = players.reduce((acc, p) => ({ ...acc, [p.id]: { wins: 0, losses: 0, draws: 0 } }), {});

            schedule.forEach(match => {
                const matchScores = scores[match.id];
                const s1 = matchScores && matchScores.player1 !== '' ? parseInt(matchScores.player1, 10) : null;
                const s2 = matchScores && matchScores.player2 !== '' ? parseInt(matchScores.player2, 10) : null;
                
                // Update match doc
                const matchRef = doc(db, `${tournamentDocPath}/schedule`, match.id);
                batch.update(matchRef, { score1: s1, score2: s2 });
                
                // Calculate stats
                if (s1 !== null && s2 !== null) {
                    if (s1 > s2) {
                        playerStats[match.player1Id].wins++;
                        playerStats[match.player2Id].losses++;
                    } else if (s2 > s1) {
                        playerStats[match.player2Id].wins++;
                        playerStats[match.player1Id].losses++;
                    } else {
                        playerStats[match.player1Id].draws++;
                        playerStats[match.player2Id].draws++;
                    }
                }
            });

            // Update player docs
            Object.keys(playerStats).forEach(playerId => {
                const playerRef = doc(db, `${tournamentDocPath}/players`, playerId);
                batch.update(playerRef, playerStats[playerId]);
            });

            await batch.commit();
            setModalContent({ title: 'Success', body: 'Scores and standings have been updated successfully!', onConfirm: null });
            setIsModalOpen(true);

        } catch (error) {
            console.error("Error updating scores: ", error);
            setModalContent({ title: 'Update Failed', body: 'There was an error updating the scores. Please try again.', onConfirm: null });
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
        return [...players].sort((a, b) => {
            if (b.wins !== a.wins) return b.wins - a.wins;
            return a.losses - b.losses;
        });
    }, [players]);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-xl font-semibold text-gray-700">{gender}'s Schedule</h3>
                    <button onClick={handleGenerateSchedule} className="flex items-center gap-2 bg-[#6B46C1] text-white font-semibold py-2 px-4 rounded-md hover:bg-[#5a3a9e] transition shadow active:scale-95">
                        <Repeat size={16} /> {schedule.length > 0 ? 'Regenerate' : 'Generate'} Schedule
                    </button>
                </div>
                {Object.keys(rounds).length > 0 ? (
                    <div className="space-y-6">
                        {Object.entries(rounds).map(([roundNum, matches]) => (
                            <div key={roundNum}>
                                <h4 className="font-bold text-lg mb-2 text-[#004D20]">Round {roundNum}</h4>
                                <div className="space-y-2">
                                    {matches.map(match => (
                                        <div key={match.id} className="bg-white p-3 rounded-lg shadow-sm grid grid-cols-5 items-center gap-2">
                                            <div className="col-span-2 text-right font-medium">{match.player1}</div>
                                            <div className="col-span-1 flex items-center justify-center gap-1">
                                                <input type="number" min="0" value={scores[match.id]?.player1 || ''} onChange={(e) => handleScoreChange(match.id, 'player1', e.target.value)} className="w-10 text-center border-b-2" />
                                                <span>-</span>
                                                <input type="number" min="0" value={scores[match.id]?.player2 || ''} onChange={(e) => handleScoreChange(match.id, 'player2', e.target.value)} className="w-10 text-center border-b-2" />
                                            </div>
                                            <div className="col-span-2 text-left font-medium">{match.player2}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                         <button onClick={handleUpdateScores} className="w-full mt-4 bg-green-600 text-white font-bold py-3 rounded-lg hover:bg-green-700 transition shadow-lg">
                            Update All Scores & Standings
                        </button>
                    </div>
                ) : (
                    <div className="text-center bg-gray-50 p-8 rounded-lg">
                        <p className="text-gray-600">No schedule has been generated for this division.</p>
                        <p className="text-sm text-gray-500 mt-2">Add at least two players and click "Generate Schedule".</p>
                    </div>
                )}
            </div>
            <div className="lg:col-span-2">
                <h3 className="text-xl font-semibold text-gray-700 mb-4">{gender}'s Standings</h3>
                <div className="bg-white p-4 rounded-lg shadow-md overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-gray-100">
                            <tr>
                                <th className="p-2 font-semibold text-gray-600 text-center w-12">Rank</th>
                                <th className="p-2 font-semibold text-gray-600">Player</th>
                                <th className="p-2 font-semibold text-gray-600 text-center">W</th>
                                <th className="p-2 font-semibold text-gray-600 text-center">L</th>
                                <th className="p-2 font-semibold text-gray-600 text-center">D</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sortedStandings.map((p, index) => (
                                <tr key={p.id} className="border-b border-gray-100 hover:bg-gray-50">
                                    <td className="p-2 text-center font-bold text-gray-700">{index + 1}</td>
                                    <td className="p-2 font-medium text-gray-800">{p.name}</td>
                                    <td className="p-2 text-center text-green-600 font-semibold">{p.wins}</td>
                                    <td className="p-2 text-center text-red-600 font-semibold">{p.losses}</td>
                                    <td className="p-2 text-center text-gray-500 font-semibold">{p.draws}</td>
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

