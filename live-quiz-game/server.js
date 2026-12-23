
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

const rooms = {};

const QUESTION_TIME = 15;
const RESULT_TIME = 5;
const RECONNECT_TIME = 30;

// Quiz questions
const questions = [
    {
        question: "Which language runs directly in a web browser?",
        options: ["Python", "JavaScript", "C++", "Java"],
        correctIndex: 1
    },
    {
        question: "What does HTML stand for?",
        options: [
            "Hyper Text Markup Language",
            "High Tech Modern Language",
            "Hyper Transfer Main Link",
            "Home Tool Markup Language"
        ],
        correctIndex: 0
    },
    {
        question: "Which protocol is used for secure web communication?",
        options: ["HTTP", "FTP", "HTTPS", "SMTP"],
        correctIndex: 2
    }
];

// Generate room code
function generateRoomCode() {
    return Math.random()
        .toString(36)
        .substring(2, 8)
        .toUpperCase();
}

// Generate a unique player ID
function generatePlayerId() {
    return require("crypto").randomUUID();
}

// Create leaderboard
function getLeaderboard(room) {
    return [...room.players]
        .sort((a, b) => b.score - a.score)
        .map(player => ({
            name: player.name,
            score: player.score
        }));
}

// Update player list
function updatePlayerList(code) {
    const room = rooms[code];

    if (!room) return;

    io.to(code).emit("roomUpdate", {
        players: room.players.map(player => player.name)
    });
}

// Send a question
function sendQuestion(code) {
    const room = rooms[code];

    if (!room) return;

    clearTimeout(room.timer);

    room.phase = "question";

    const currentQuestion = room.questions[room.questionIndex];

    room.players.forEach(player => {
        player.hasAnswered = false;
        player.lastAnswer = null;
    });

    room.questionEndsAt = Date.now() + QUESTION_TIME * 1000;

    io.to(code).emit("newQuestion", {
        question: currentQuestion.question,
        options: currentQuestion.options,
        questionNumber: room.questionIndex + 1,
        totalQuestions: room.questions.length,
        timeLimit: QUESTION_TIME,
        alreadyAnswered: false
    });

    room.timer = setTimeout(() => {
        finishQuestion(code);
    }, QUESTION_TIME * 1000);
}

// Finish current question
function finishQuestion(code) {
    const room = rooms[code];

    if (!room || !room.started || room.phase !== "question") {
        return;
    }

    clearTimeout(room.timer);

    room.phase = "result";

    const currentQuestion = room.questions[room.questionIndex];

    io.to(code).emit("questionResult", {
        correctAnswer: currentQuestion.options[currentQuestion.correctIndex],
        leaderboard: getLeaderboard(room)
    });

    room.resultTimer = setTimeout(() => {
        room.questionIndex++;

        if (room.questionIndex < room.questions.length) {
            sendQuestion(code);
        } else {
            room.started = false;
            room.phase = "finished";

            io.to(code).emit("gameOver", {
                leaderboard: getLeaderboard(room)
            });

            console.log("Quiz finished in room:", code);
        }
    }, RESULT_TIME * 1000);
}

// Handle connections
io.on("connection", (socket) => {
    console.log("Connected:", socket.id);

    // Create room
    socket.on("createRoom", () => {
        let code = generateRoomCode();

        while (rooms[code]) {
            code = generateRoomCode();
        }

        rooms[code] = {
            host: socket.id,
            players: [],
            questions: questions,
            questionIndex: 0,
            started: false,
            phase: "waiting",
            questionEndsAt: null,
            timer: null,
            resultTimer: null
        };

        socket.join(code);
        socket.data.roomCode = code;

        console.log("Room created:", code);

        socket.emit("roomCreated", code);

        updatePlayerList(code);
    });

    // Join room as a new player
    socket.on("joinRoom", (data) => {
        if (!data || typeof data !== "object") {
            socket.emit("errorMessage", "Invalid join request.");
            return;
        }

        const name = typeof data.name === "string"
            ? data.name.trim()
            : "";

        const code = typeof data.code === "string"
            ? data.code.trim().toUpperCase()
            : "";

        if (!name || !code) {
            socket.emit("errorMessage", "Enter your name and room code.");
            return;
        }

        if (name.length > 30) {
            socket.emit("errorMessage", "Name must be 30 characters or less.");
            return;
        }

        const room = rooms[code];

        if (!room) {
            socket.emit("errorMessage", "Room not found!");
            return;
        }

        if (room.started) {
            socket.emit("errorMessage", "This quiz has already started.");
            return;
        }

        if (room.players.some(player => player.socketId === socket.id)) {
            socket.emit("joinedRoom", "You are already in this room.");
            return;
        }

        const playerId = generatePlayerId();

        room.players.push({
            id: playerId,
            socketId: socket.id,
            name: name,
            score: 0,
            hasAnswered: false,
            lastAnswer: null,
            connected: true,
            reconnectTimer: null
        });

        socket.join(code);
        socket.data.roomCode = code;
        socket.data.playerId = playerId;

        console.log(name + " joined room " + code);

        socket.emit("joinedRoom", {
            message: "Successfully joined the quiz!",
            playerId: playerId,
            roomCode: code
        });

        updatePlayerList(code);
    });

    // Reconnect an existing player
    socket.on("reconnectPlayer", (data) => {
        if (!data || typeof data !== "object") {
            socket.emit("errorMessage", "Invalid reconnection request.");
            return;
        }

        const code = typeof data.code === "string"
            ? data.code.trim().toUpperCase()
            : "";

        const playerId = typeof data.playerId === "string"
            ? data.playerId
            : "";

        const room = rooms[code];

        if (!room || !playerId) {
            socket.emit("reconnectFailed", "Room or player session not found.");
            return;
        }

        const player = room.players.find(
            item => item.id === playerId
        );

        if (!player) {
            socket.emit("reconnectFailed", "Your player session has expired.");
            return;
        }

        // Cancel removal timer
        clearTimeout(player.reconnectTimer);

        // Restore the player's connection
        player.socketId = socket.id;
        player.connected = true;
        player.reconnectTimer = null;

        socket.join(code);
        socket.data.roomCode = code;
        socket.data.playerId = playerId;

        console.log(player.name + " reconnected to room " + code);

        socket.emit("reconnected", {
            name: player.name,
            score: player.score,
            roomCode: code,
            phase: room.phase
        });

        updatePlayerList(code);

        // Restore the current question
        if (room.started && room.phase === "question") {
            const currentQuestion = room.questions[room.questionIndex];

            const remainingTime = Math.max(
                0,
                Math.ceil((room.questionEndsAt - Date.now()) / 1000)
            );

            socket.emit("newQuestion", {
                question: currentQuestion.question,
                options: currentQuestion.options,
                questionNumber: room.questionIndex + 1,
                totalQuestions: room.questions.length,
                timeLimit: remainingTime,
                alreadyAnswered: player.hasAnswered
            });

            if (player.hasAnswered) {
                socket.emit(
                    "answerReceived",
                    "Your previous answer is already recorded."
                );
            }
        }

        // Restore results if the question has already ended
        if (room.phase === "result") {
            const currentQuestion = room.questions[room.questionIndex];

            socket.emit("questionResult", {
                correctAnswer: currentQuestion.options[currentQuestion.correctIndex],
                leaderboard: getLeaderboard(room)
            });
        }

        // Restore final leaderboard
        if (room.phase === "finished") {
            socket.emit("gameOver", {
                leaderboard: getLeaderboard(room)
            });
        }
    });

    // Start quiz
    socket.on("startQuiz", () => {
        const code = socket.data.roomCode;
        const room = rooms[code];

        if (!room) {
            socket.emit("errorMessage", "Create a room first.");
            return;
        }

        if (room.host !== socket.id) {
            socket.emit("errorMessage", "Only the host can start the quiz.");
            return;
        }

        if (room.players.length === 0) {
            socket.emit("errorMessage", "Wait for at least one player to join.");
            return;
        }

        if (room.started) {
            socket.emit("errorMessage", "The quiz has already started.");
            return;
        }

        room.started = true;
        room.questionIndex = 0;

        room.players.forEach(player => {
            player.score = 0;
        });

        console.log("Quiz started in room:", code);

        io.to(code).emit("quizStarted", "The quiz has started!");

        sendQuestion(code);
    });

    // Submit answer
    socket.on("submitAnswer", (selectedIndex) => {
        const code = socket.data.roomCode;
        const room = rooms[code];

        if (!room || !room.started || room.phase !== "question") {
            return;
        }

        const player = room.players.find(
            item => item.socketId === socket.id && item.connected
        );

        if (!player) {
            socket.emit("errorMessage", "You are not a connected player.");
            return;
        }

        if (player.hasAnswered) {
            socket.emit("errorMessage", "You have already answered this question.");
            return;
        }

        if (
            !Number.isInteger(selectedIndex) ||
            selectedIndex < 0 ||
            selectedIndex >= room.questions[room.questionIndex].options.length
        ) {
            socket.emit("errorMessage", "Invalid answer.");
            return;
        }

        if (Date.now() >= room.questionEndsAt) {
            socket.emit("errorMessage", "Time is up!");
            return;
        }

        player.hasAnswered = true;
        player.lastAnswer = selectedIndex;

        const currentQuestion = room.questions[room.questionIndex];

        if (selectedIndex === currentQuestion.correctIndex) {
            player.score += 10;
        }

        socket.emit("answerReceived", "Your answer has been submitted!");

        const answeredPlayers = room.players.filter(
            player => player.hasAnswered && player.connected
        ).length;

        const connectedPlayers = room.players.filter(
            player => player.connected
        ).length;

        io.to(code).emit("answerProgress", {
            answered: answeredPlayers,
            total: connectedPlayers
        });

        if (
            connectedPlayers > 0 &&
            answeredPlayers === connectedPlayers
        ) {
            finishQuestion(code);
        }
    });

    // Handle disconnection
    socket.on("disconnect", () => {
        const code = socket.data.roomCode;

        if (!code || !rooms[code]) return;

        const room = rooms[code];

        console.log("Disconnected:", socket.id);

        // Host disconnects: close the room
        if (room.host === socket.id) {
            clearTimeout(room.timer);
            clearTimeout(room.resultTimer);

            room.players.forEach(player => {
                clearTimeout(player.reconnectTimer);
            });

            delete rooms[code];

            console.log("Room deleted:", code);
            return;
        }

        // Find disconnected player
        const player = room.players.find(
            item => item.socketId === socket.id
        );

        if (!player) return;

        player.connected = false;

        console.log(
            player.name + " disconnected. Waiting " +
            RECONNECT_TIME + " seconds for reconnection."
        );

        updatePlayerList(code);

        // Remove player if they do not reconnect in time
        player.reconnectTimer = setTimeout(() => {
            const currentRoom = rooms[code];

            if (!currentRoom) return;

            currentRoom.players = currentRoom.players.filter(
                item => item.id !== player.id
            );

            console.log(player.name + " reconnection period expired.");

            updatePlayerList(code);

            // Finish question if every remaining connected player answered
            if (currentRoom.started && currentRoom.phase === "question") {
                const connectedPlayers = currentRoom.players.filter(
                    item => item.connected
                );

                const allAnswered = connectedPlayers.length > 0 &&
                    connectedPlayers.every(item => item.hasAnswered);

                if (allAnswered) {
                    finishQuestion(code);
                }
            }
        }, RECONNECT_TIME * 1000);
    });
});

const PORT = 3000;

server.listen(PORT, () => {
    console.log(`Quiz server running at http://localhost:${PORT}`);
});
