
# Live Quiz Game

A real-time multiplayer quiz application built using Node.js, Express.js, and Socket.IO.

## Features

- Create quiz rooms with unique room codes.
- Allow multiple players to join a room.
- Display connected players in real time.
- Broadcast quiz questions simultaneously.
- 15-second countdown timer per question.
- Multiple-choice answer submission.
- Server-side answer validation.
- Automatic scoring (10 points per correct answer).
- Live leaderboard and final results.
- Player reconnection with a 30-second recovery window.

## Technology Stack

| Technology | Purpose |
|---|---|
| HTML | Application structure |
| CSS | User interface |
| JavaScript | Client-side logic |
| Node.js | Backend runtime |
| Express.js | HTTP server |
| Socket.IO | Real-time communication |
| In-memory storage | Temporary room and player data |

## Installation

1. Clone the repository:

   ```bash
   git clone YOUR_GITHUB_REPOSITORY_URL
   ```

2. Navigate to the project directory:

   ```bash
   cd live-quiz-game
   ```

3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the server:

   ```bash
   node server.js
   ```

5. Open:

   http://localhost:3000

## Architecture

The application uses a client-server architecture.

1. The host creates a quiz room.
2. Players join using a unique room code.
3. Socket.IO manages real-time communication.
4. The server broadcasts questions to connected clients.
5. Players submit answers to the server.
6. The server validates answers and calculates scores.
7. Updated results and leaderboards are broadcast to the room.

## Scalability Considerations

The current implementation is a local prototype using in-memory storage. It has not been load-tested for 100,000 concurrent players.

For a production deployment supporting 100,000 players, the following architecture is proposed:

- Horizontal scaling with multiple Node.js server instances.
- Load balancing to distribute incoming connections.
- Redis for shared room state and player information.
- Socket.IO Redis Adapter for cross-instance event broadcasting.
- Separate services for quiz management, scoring, and leaderboard processing.
- Persistent database storage for users, quizzes, and results.
- Monitoring, rate limiting, and fault recovery.

## Current Limitations

- Room and player data are stored in server memory.
- Host reconnection is not implemented.
- Player reconnection works within the temporary session window while the server remains running.
- The application has not been benchmarked for production-scale traffic.

## Project Status

Functional local multiplayer prototype.
