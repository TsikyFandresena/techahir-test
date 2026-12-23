
const socket = io();

// Input elements
const playerName = document.getElementById("playerName");
const roomCode = document.getElementById("roomCode");

// Buttons
const joinBtn = document.getElementById("joinBtn");
const hostBtn = document.getElementById("hostBtn");
const startBtn = document.getElementById("startBtn");

// Main sections
const joinSection = document.getElementById("joinSection");
const hostSection = document.getElementById("hostSection");
const dashboard = document.getElementById("dashboard");
const quizScreen = document.getElementById("quizScreen");
const resultsScreen = document.getElementById("resultsScreen");
const gameOverScreen = document.getElementById("gameOverScreen");

// Dashboard elements
const displayRoomCode = document.getElementById("displayRoomCode");
const playerCount = document.getElementById("playerCount");
const playerList = document.getElementById("playerList");

// Quiz elements
const questionProgress = document.getElementById("questionProgress");
const questionText = document.getElementById("questionText");
const answerOptions = document.getElementById("answerOptions");
const quizStatus = document.getElementById("quizStatus");
const timerDisplay = document.getElementById("timer");

// Results elements
const correctAnswer = document.getElementById("correctAnswer");
const leaderboard = document.getElementById("leaderboard");
const finalLeaderboard = document.getElementById("finalLeaderboard");

// Application state
let isHost = false;
let hasAnswered = false;
let countdownInterval = null;
let reconnectAttempted = false;

// Browser storage keys
const PLAYER_ID_KEY = "liveQuizPlayerId";
const ROOM_CODE_KEY = "liveQuizRoomCode";

// Connection monitoring
socket.on("connect", () => {
    console.log("Connected to server:", socket.id);

    // Attempt reconnection only once per connection
    if (reconnectAttempted) return;

    const savedPlayerId = localStorage.getItem(PLAYER_ID_KEY);
    const savedRoomCode = localStorage.getItem(ROOM_CODE_KEY);

    if (savedPlayerId && savedRoomCode) {
        reconnectAttempted = true;

        console.log("Attempting player reconnection...");

        socket.emit("reconnectPlayer", {
            playerId: savedPlayerId,
            code: savedRoomCode
        });
    }
});

socket.on("disconnect", (reason) => {
    console.log("Disconnected from server:", reason);

    clearInterval(countdownInterval);

    if (!isHost && localStorage.getItem(PLAYER_ID_KEY)) {
        quizStatus.textContent =
            "Connection lost. Attempting to reconnect...";
    }
});

// Create a quiz room
hostBtn.addEventListener("click", () => {
    socket.emit("createRoom");
});

// Receive room code
socket.on("roomCreated", (code) => {
    isHost = true;

    displayRoomCode.textContent = code;
    roomCode.value = code;

    dashboard.style.display = "block";
    hostSection.style.display = "none";
    joinSection.style.display = "none";

    alert("Your Quiz Room Code is: " + code);
});

// Join an existing room
joinBtn.addEventListener("click", () => {
    const name = playerName.value.trim();
    const code = roomCode.value.trim();

    if (!name || !code) {
        alert("Please enter your name and room code.");
        return;
    }

    socket.emit("joinRoom", {
        name: name,
        code: code
    });
});

// Successful new player join
socket.on("joinedRoom", (data) => {
    if (typeof data === "string") {
        alert(data);
        return;
    }

    localStorage.setItem(PLAYER_ID_KEY, data.playerId);
    localStorage.setItem(ROOM_CODE_KEY, data.roomCode);

    isHost = false;

    joinSection.style.display = "none";
    hostSection.style.display = "none";

    quizStatus.textContent =
        "You joined successfully. Waiting for the host to start the quiz...";

    alert(data.message);
});

// Successful reconnection
socket.on("reconnected", (data) => {
    console.log("Player reconnected:", data.name);

    isHost = false;

    joinSection.style.display = "none";
    hostSection.style.display = "none";
    dashboard.style.display = "none";

    if (data.phase === "waiting") {
        quizScreen.style.display = "none";
        resultsScreen.style.display = "none";
        gameOverScreen.style.display = "none";

        quizStatus.textContent =
            `Welcome back, ${data.name}! Your score is ${data.score}. Waiting for the quiz to start...`;
    }

    if (data.phase === "question") {
        quizStatus.textContent =
            `Welcome back, ${data.name}! Restoring your quiz...`;
    }

    if (data.phase === "result") {
        quizStatus.textContent =
            `Welcome back, ${data.name}! Restoring the results...`;
    }

    if (data.phase === "finished") {
        quizStatus.textContent =
            `Welcome back, ${data.name}! Restoring the final results...`;
    }
});

// Failed reconnection
socket.on("reconnectFailed", (message) => {
    console.log("Reconnection failed:", message);

    localStorage.removeItem(PLAYER_ID_KEY);
    localStorage.removeItem(ROOM_CODE_KEY);

    joinSection.style.display = "block";
    hostSection.style.display = "block";
    dashboard.style.display = "none";
    quizScreen.style.display = "none";
    resultsScreen.style.display = "none";
    gameOverScreen.style.display = "none";

    alert(message + " Please join a new quiz.");
});

// Update player list
socket.on("roomUpdate", (data) => {
    playerCount.textContent = data.players.length;

    playerList.innerHTML = "";

    if (data.players.length === 0) {
        playerList.innerHTML = "<li>Waiting for players...</li>";
    } else {
        data.players.forEach((name) => {
            const li = document.createElement("li");
            li.textContent = name;
            playerList.appendChild(li);
        });
    }

    startBtn.disabled = data.players.length === 0;
});

// Start quiz
startBtn.addEventListener("click", () => {
    socket.emit("startQuiz");
});

// Quiz started
socket.on("quizStarted", (message) => {
    dashboard.style.display = "none";
    quizScreen.style.display = "block";
    resultsScreen.style.display = "none";
    gameOverScreen.style.display = "none";

    quizStatus.textContent = message;
});

// Countdown display
function startCountdown(seconds) {
    clearInterval(countdownInterval);

    let remaining = seconds;

    timerDisplay.textContent = remaining;

    if (remaining <= 0) return;

    countdownInterval = setInterval(() => {
        remaining--;

        timerDisplay.textContent = Math.max(remaining, 0);

        if (remaining <= 0) {
            clearInterval(countdownInterval);
        }
    }, 1000);
}

// Receive a question
socket.on("newQuestion", (data) => {
    clearInterval(countdownInterval);

    hasAnswered = Boolean(data.alreadyAnswered);

    quizScreen.style.display = "block";
    resultsScreen.style.display = "none";
    gameOverScreen.style.display = "none";

    questionProgress.textContent =
        `Question ${data.questionNumber} of ${data.totalQuestions}`;

    questionText.textContent = data.question;

    answerOptions.innerHTML = "";

    data.options.forEach((option, index) => {
        const button = document.createElement("button");

        button.textContent = option;
        button.classList.add("answer-option");

        button.disabled = isHost || hasAnswered;

        button.addEventListener("click", () => {
            if (hasAnswered || isHost) return;

            hasAnswered = true;

            socket.emit("submitAnswer", index);

            const buttons = answerOptions.querySelectorAll("button");

            buttons.forEach((answerButton) => {
                answerButton.disabled = true;
            });

            button.classList.add("selected-answer");

            quizStatus.textContent = "Submitting your answer...";
        });

        answerOptions.appendChild(button);
    });

    if (isHost) {
        quizStatus.textContent = "Host view: Watch the players answer.";
    } else if (hasAnswered) {
        quizStatus.textContent =
            "Your answer has already been recorded.";
    } else {
        quizStatus.textContent = "Select your answer!";
    }

    startCountdown(data.timeLimit);
});

// Answer confirmation
socket.on("answerReceived", (message) => {
    quizStatus.textContent = message;

    hasAnswered = true;

    const buttons = answerOptions.querySelectorAll("button");

    buttons.forEach((button) => {
        button.disabled = true;
    });
});

// Answer progress
socket.on("answerProgress", (data) => {
    if (isHost) {
        quizStatus.textContent =
            `Players answered: ${data.answered} / ${data.total}`;
    }
});

// Question results
socket.on("questionResult", (data) => {
    clearInterval(countdownInterval);

    quizScreen.style.display = "none";
    resultsScreen.style.display = "block";

    correctAnswer.textContent = data.correctAnswer;

    leaderboard.innerHTML = "";

    data.leaderboard.forEach((player) => {
        const li = document.createElement("li");

        li.textContent = `${player.name} — ${player.score} points`;

        leaderboard.appendChild(li);
    });
});

// Final results
socket.on("gameOver", (data) => {
    clearInterval(countdownInterval);

    quizScreen.style.display = "none";
    resultsScreen.style.display = "none";
    gameOverScreen.style.display = "block";

    finalLeaderboard.innerHTML = "";

    data.leaderboard.forEach((player) => {
        const li = document.createElement("li");

        li.textContent = `${player.name} — ${player.score} points`;

        finalLeaderboard.appendChild(li);
    });
});

// Error handling
socket.on("errorMessage", (message) => {
    alert(message);
});
