/**
 * GLOW BLAST - Modern Block Puzzle Game
 */

// --- FIREBASE CONFIGURATION ---
const firebaseConfig = {
  apiKey: "AIzaSyBRPyjnjSj2MkwaZ4GM9SHVZfFwD-juA2w",
  authDomain: "game-f3bb2.firebaseapp.com",
  projectId: "game-f3bb2",
  storageBucket: "game-f3bb2.firebasestorage.app",
  messagingSenderId: "1013806217690",
  appId: "1:1013806217690:web:7587887cc578ed7153a8e3",
  measurementId: "G-DTQCZT37ZC"
};

// Initialize Firebase (Compat mode for simplicity in single-file)
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.firestore();
// --- END FIREBASE CONFIG ---

const SHAPES = [
    // Single
    { shape: [[1]], color: 'c1' },
    
    // Lines
    { shape: [[1, 1]], color: 'c2' },
    { shape: [[1], [1]], color: 'c2' },
    { shape: [[1, 1, 1]], color: 'c3' },
    { shape: [[1], [1], [1]], color: 'c3' },
    { shape: [[1, 1, 1, 1]], color: 'c4' },
    { shape: [[1], [1], [1], [1]], color: 'c4' },
    { shape: [[1, 1, 1, 1, 1]], color: 'c5' },
    { shape: [[1], [1], [1], [1], [1]], color: 'c5' },

    // Squares
    { shape: [[1, 1], [1, 1]], color: 'c6' },
    { shape: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], color: 'c7' },

    // L Shapes
    { shape: [[1, 0], [1, 0], [1, 1]], color: 'c1' },
    { shape: [[1, 1], [0, 1], [0, 1]], color: 'c1' },
    { shape: [[1, 1], [1, 0], [1, 0]], color: 'c2' },
    { shape: [[0, 1], [0, 1], [1, 1]], color: 'c2' },
    { shape: [[1, 1, 1], [1, 0, 0]], color: 'c3' },
    { shape: [[1, 1, 1], [0, 0, 1]], color: 'c3' },
    { shape: [[1, 0, 0], [1, 1, 1]], color: 'c4' },
    { shape: [[0, 0, 1], [1, 1, 1]], color: 'c4' },

    // T Shapes
    { shape: [[1, 1, 1], [0, 1, 0]], color: 'c5' },
    { shape: [[0, 1, 0], [1, 1, 1]], color: 'c5' },
    { shape: [[1, 0], [1, 1], [1, 0]], color: 'c6' },
    { shape: [[0, 1], [1, 1], [0, 1]], color: 'c6' },

    // Z Shapes
    { shape: [[1, 1, 0], [0, 1, 1]], color: 'c7' },
    { shape: [[0, 1, 1], [1, 1, 0]], color: 'c7' },
    { shape: [[0, 1], [1, 1], [1, 0]], color: 'c1' },
    { shape: [[1, 0], [1, 1], [0, 1]], color: 'c1' }
];

class Game {
    constructor() {
        this.boardSize = 8;
        this.board = Array(this.boardSize).fill().map(() => Array(this.boardSize).fill(null));
        this.score = 0;
        this.bestScore = parseInt(localStorage.getItem('glowBlastBestScore')) || 0;
        this.combo = 0;
        this.stash = [null, null, null];
        this.isGameOver = false;
        this.playerName = localStorage.getItem('glowBlastPlayerName') || '';

        this.initDOM();
        this.initNickname();
        this.initLeaderboard();
        this.generateNewStash();
        this.updateStats();
        this.renderBoard();
        this.setupEvents();
    }

    initDOM() {
        this.boardEl = document.getElementById('game-board');
        this.stashSlots = [
            document.getElementById('slot-0'),
            document.getElementById('slot-1'),
            document.getElementById('slot-2')
        ];
        this.scoreEl = document.getElementById('current-score');
        this.bestScoreEl = document.getElementById('best-score');
        this.comboDisplay = document.getElementById('combo-display');
        this.comboMultiplierEl = document.getElementById('combo-multiplier');
        this.gameOverOverlay = document.getElementById('game-over');
        this.finalScoreEl = document.getElementById('final-score');
        this.newBestEl = document.getElementById('new-best');
        this.dragPreview = document.getElementById('drag-preview');
        this.ghostEl = document.getElementById('placement-ghost');

        // Create board cells
        this.boardEl.innerHTML = '';
        for (let r = 0; r < this.boardSize; r++) {
            for (let c = 0; c < this.boardSize; c++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                cell.dataset.row = r;
                cell.dataset.col = c;
                this.boardEl.appendChild(cell);
            }
        }
        
        // Ghost cells
        this.ghostEl.innerHTML = '';
        for (let i = 0; i < 64; i++) {
            const gb = document.createElement('div');
            gb.className = 'ghost-cell';
            this.ghostEl.appendChild(gb);
        }
    }

    setupEvents() {
        // Drag logic
        let draggedPiece = null;
        let draggedIndex = -1;
        let startX, startY;
        let isDragging = false;

        const handleStart = (e, index) => {
            if (this.isGameOver || !this.stash[index]) return;
            
            draggedPiece = this.stash[index];
            draggedIndex = index;
            isDragging = true;
            
            const clientX = e.type === 'touchstart' ? e.touches[0].clientX : e.clientX;
            const clientY = e.type === 'touchstart' ? e.touches[0].clientY : e.clientY;
            
            startX = clientX;
            startY = clientY;

            // Prepare Drag Preview
            this.dragPreview.innerHTML = '';
            this.dragPreview.appendChild(this.createPieceDOM(draggedPiece, true));
            this.dragPreview.style.display = 'block';
            this.updateDragPreview(clientX, clientY);

            this.stashSlots[index].classList.add('dragging');
            e.preventDefault();
        };

        const handleMove = (e) => {
            if (!isDragging) return;
            const clientX = e.type === 'touchmove' ? e.touches[0].clientX : e.clientX;
            const clientY = e.type === 'touchmove' ? e.touches[0].clientY : e.clientY;
            
            this.updateDragPreview(clientX, clientY);
            this.showGhost(clientX, clientY, draggedPiece);
        };

        const handleEnd = (e) => {
            if (!isDragging) return;
            
            const clientX = e.type === 'touchend' ? e.changedTouches[0].clientX : e.clientX;
            const clientY = e.type === 'touchend' ? e.changedTouches[0].clientY : e.clientY;
            
            const pos = this.getBoardPosition(clientX, clientY, draggedPiece);
            
            if (pos && this.canPlace(draggedPiece.shape, pos.row, pos.col)) {
                this.placePiece(draggedPiece, pos.row, pos.col, draggedIndex);
            }

            // Cleanup
            isDragging = false;
            this.dragPreview.style.display = 'none';
            this.ghostEl.classList.add('hidden');
            if (draggedIndex !== -1) {
                this.stashSlots[draggedIndex].classList.remove('dragging');
            }
            draggedPiece = null;
            draggedIndex = -1;
        };

        this.stashSlots.forEach((slot, i) => {
            slot.addEventListener('mousedown', (e) => handleStart(e, i));
            slot.addEventListener('touchstart', (e) => handleStart(e, i), { passive: false });
        });

        window.addEventListener('mousemove', handleMove);
        window.addEventListener('touchmove', handleMove, { passive: false });
        window.addEventListener('mouseup', handleEnd);
        window.addEventListener('touchend', handleEnd);

        document.getElementById('restart-btn').onclick = () => this.restart();
        document.getElementById('play-again-btn').onclick = () => this.restart();
        
        // Nickname & Settings
        document.getElementById('settings-btn').onclick = () => this.toggleSettings(true);
        document.getElementById('close-settings-btn').onclick = () => this.toggleSettings(false);
        document.getElementById('save-name-btn').onclick = () => this.saveInitialName();
        document.getElementById('update-name-btn').onclick = () => this.updateNickname();
    }

    initNickname() {
        if (!this.playerName) {
            document.getElementById('name-prompt').classList.remove('hidden');
        } else {
            document.getElementById('change-nickname-input').value = this.playerName;
        }
    }

    saveInitialName() {
        const input = document.getElementById('nickname-input');
        const name = this.sanitize(input.value.trim());
        if (name && name.length <= 15) {
            this.playerName = name;
            localStorage.setItem('glowBlastPlayerName', name);
            document.getElementById('name-prompt').classList.add('hidden');
            document.getElementById('change-nickname-input').value = name;
        } else {
            alert("Please enter a nickname (max 15 chars)");
        }
    }

    toggleSettings(show) {
        document.getElementById('settings-menu').classList.toggle('hidden', !show);
    }

    updateNickname() {
        const input = document.getElementById('change-nickname-input');
        const name = this.sanitize(input.value.trim());
        if (name && name.length <= 15) {
            this.playerName = name;
            localStorage.setItem('glowBlastPlayerName', name);
            this.toggleSettings(false);
            this.renderLeaderboard(); // Re-render to highlight new name
        } else {
            alert("Invalid nickname");
        }
    }

    sanitize(str) {
        const temp = document.createElement('div');
        temp.textContent = str;
        return temp.innerHTML.slice(0, 15);
    }

    initLeaderboard() {
        // Real-time listener for top 10
        db.collection("scores")
            .orderBy("score", "desc")
            .limit(10)
            .onSnapshot((snapshot) => {
                const scores = [];
                snapshot.forEach(doc => scores.push(doc.data()));
                this.latestLeaderboard = scores;
                this.renderLeaderboard();
            });
    }

    renderLeaderboard() {
        const listEl = document.getElementById('leaderboard-list');
        if (!this.latestLeaderboard) return;

        listEl.innerHTML = '';
        this.latestLeaderboard.forEach((entry, i) => {
            const item = document.createElement('div');
            const isMe = entry.name === this.playerName;
            item.className = `rank-item rank-${i + 1} ${isMe ? 'is-current' : ''}`;
            
            item.innerHTML = `
                <div class="rank-num">#${i + 1}</div>
                <div class="rank-name">${entry.name}</div>
                <div class="rank-score">${entry.score.toLocaleString()}</div>
            `;
            listEl.appendChild(item);
        });
    }

    async submitScore() {
        if (this.score <= 0) return;
        try {
            await db.collection("scores").add({
                name: this.playerName,
                score: this.score,
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
        } catch (e) {
            console.error("Score submission failed", e);
        }
    }

    updateDragPreview(x, y) {
        this.dragPreview.style.left = `${x}px`;
        this.dragPreview.style.top = `${y}px`;
    }

    getBoardPosition(x, y, piece) {
        const boardRect = this.boardEl.getBoundingClientRect();
        const cellSize = boardRect.width / this.boardSize;
        
        const pieceRows = piece.shape.length;
        const pieceCols = piece.shape[0].length;
        
        // The cursor (x, y) is at the center of the piece.
        // We calculate the top-left cell that would be occupied.
        // x_rel = x - boardRect.left
        // col_center = x_rel / cellSize
        // top_left_col = round(col_center - pieceCols / 2)
        
        const col = Math.round((x - boardRect.left) / cellSize - (pieceCols / 2));
        const row = Math.round((y - boardRect.top) / cellSize - (pieceRows / 2));
        
        if (row >= 0 && row <= this.boardSize - pieceRows && col >= 0 && col <= this.boardSize - pieceCols) {
            return { row, col };
        }
        return null;
    }

    showGhost(x, y, piece) {
        const pos = this.getBoardPosition(x, y, piece);
        
        // Reset old ghost and board highlights
        for (let i = 0; i < 64; i++) {
            this.ghostEl.children[i].className = 'ghost-cell';
            this.boardEl.children[i].classList.remove('potential-line-highlight', 'multi-clear-highlight');
        }

        if (pos) {
            const isValid = this.canPlace(piece.shape, pos.row, pos.col);
            const clears = isValid ? this.getPotentialClears(piece.shape, pos.row, pos.col) : { rows: [], cols: [] };
            const isMulti = (clears.rows.length + clears.cols.length) >= 2;

            this.ghostEl.classList.remove('hidden');
            
            // Draw piece preview in ghost
            for (let r = 0; r < piece.shape.length; r++) {
                for (let c = 0; c < piece.shape[r].length; c++) {
                    if (piece.shape[r][c]) {
                        const cellRow = pos.row + r;
                        const cellCol = pos.col + c;
                        
                        // Stay within bounds for visual safety
                        if (cellRow >= 0 && cellRow < this.boardSize && cellCol >= 0 && cellCol < this.boardSize) {
                            const index = cellRow * this.boardSize + cellCol;
                            const statusClass = !isValid ? 'ghost-invalid' : 
                                               (clears.rows.length || clears.cols.length) ? 'ghost-potential' : 'ghost-valid';
                            this.ghostEl.children[index].classList.add(statusClass);
                        }
                    }
                }
            }

            // Highlight lines that would clear
            if (isValid) {
                clears.rows.forEach(r => {
                    for (let c = 0; c < this.boardSize; c++) {
                        const index = r * this.boardSize + c;
                        this.boardEl.children[index].classList.add('potential-line-highlight');
                        if (isMulti) this.boardEl.children[index].classList.add('multi-clear-highlight');
                    }
                });
                clears.cols.forEach(c => {
                    for (let r = 0; r < this.boardSize; r++) {
                        const index = r * this.boardSize + c;
                        this.boardEl.children[index].classList.add('potential-line-highlight');
                        if (isMulti) this.boardEl.children[index].classList.add('multi-clear-highlight');
                    }
                });
            }
        } else {
            this.ghostEl.classList.add('hidden');
        }
    }

    getPotentialClears(shape, startRow, startCol) {
        // Create a temporary board state
        const tempBoard = JSON.parse(JSON.stringify(this.board));
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (shape[r][c]) {
                    tempBoard[startRow + r][startCol + c] = 'temp';
                }
            }
        }

        const rows = [];
        const cols = [];

        for (let i = 0; i < this.boardSize; i++) {
            if (tempBoard[i].every(cell => cell !== null)) rows.push(i);
            
            let colFull = true;
            for (let j = 0; j < this.boardSize; j++) {
                if (tempBoard[j][i] === null) {
                    colFull = false;
                    break;
                }
            }
            if (colFull) cols.push(i);
        }

        return { rows, cols };
    }

    canPlace(shape, startRow, startCol) {
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (shape[r][c]) {
                    const targetRow = startRow + r;
                    const targetCol = startCol + c;
                    
                    if (targetRow >= this.boardSize || targetCol >= this.boardSize || 
                        targetRow < 0 || targetCol < 0 ||
                        this.board[targetRow][targetCol] !== null) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    placePiece(piece, row, col, index) {
        const shape = piece.shape;
        let blocksPlaced = 0;
        
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (shape[r][c]) {
                    this.board[row + r][col + c] = piece.color;
                    blocksPlaced++;
                }
            }
        }

        this.score += blocksPlaced;
        this.stash[index] = null;
        
        // Immediate visual update
        this.renderStash();
        this.renderBoard();
        
        // Remove highlights
        for (let i = 0; i < 64; i++) {
            this.boardEl.children[i].classList.remove('potential-line-highlight', 'multi-clear-highlight');
        }

        // Check for line clears
        this.checkLines();

        // Check if stash is empty
        if (this.stash.every(p => p === null)) {
            this.generateNewStash();
        }

        this.updateStats();
        
        // Check Game Over
        if (this.checkGameOver()) {
            this.endGame();
        }
    }

    checkLines() {
        const rowsToClear = [];
        const colsToClear = [];

        // Check rows
        for (let r = 0; r < this.boardSize; r++) {
            if (this.board[r].every(cell => cell !== null)) {
                rowsToClear.push(r);
            }
        }

        // Check columns
        for (let c = 0; c < this.boardSize; c++) {
            let full = true;
            for (let r = 0; r < this.boardSize; r++) {
                if (this.board[r][c] === null) {
                    full = false;
                    break;
                }
            }
            if (full) colsToClear.push(c);
        }

        if (rowsToClear.length > 0 || colsToClear.length > 0) {
            this.combo++;
            const linesCleared = rowsToClear.length + colsToClear.length;
            const comboBonus = (linesCleared * 10) * this.combo;
            this.score += comboBonus;
            
            // Interaction Feedback
            this.showScorePopup(comboBonus);
            this.clearAnimation(rowsToClear, colsToClear);
            
            // Show combo
            if (this.combo > 1) {
                this.comboDisplay.classList.remove('hidden');
                this.comboMultiplierEl.textContent = this.combo;
            }
        } else {
            this.combo = 0;
            this.comboDisplay.classList.add('hidden');
        }
    }

    clearAnimation(rows, cols) {
        const cellsToAnimate = [];
        
        // Flash Effect
        const flash = document.createElement('div');
        flash.className = 'line-flash';
        this.boardEl.appendChild(flash);
        setTimeout(() => flash.remove(), 400);

        rows.forEach(r => {
            for (let c = 0; c < this.boardSize; c++) {
                const index = r * this.boardSize + c;
                cellsToAnimate.push(this.boardEl.children[index]);
                this.board[r][c] = null;
                this.spawnParticles(this.boardEl.children[index]);
            }
        });

        cols.forEach(c => {
            for (let r = 0; r < this.boardSize; r++) {
                const index = r * this.boardSize + c;
                const el = this.boardEl.children[index];
                if (!cellsToAnimate.includes(el)) {
                    cellsToAnimate.push(el);
                    this.board[r][c] = null;
                    this.spawnParticles(el);
                }
            }
        });

        cellsToAnimate.forEach(el => {
            const block = el.querySelector('.block');
            if (block) block.classList.add('clearing');
        });

        setTimeout(() => this.renderBoard(), 400);
    }

    spawnParticles(cellEl) {
        const rect = cellEl.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const color = cellEl.querySelector('.block')?.classList[1]; // Get color class

        for (let i = 0; i < 6; i++) {
            const p = document.createElement('div');
            p.className = `particle ${color || 'c1'}`;
            document.body.appendChild(p);

            const angle = Math.random() * Math.PI * 2;
            const velocity = 2 + Math.random() * 4;
            const vx = Math.cos(angle) * velocity;
            const vy = Math.sin(angle) * velocity;
            
            let posX = centerX;
            let posY = centerY;
            let life = 1.0;

            const animate = () => {
                life -= 0.02;
                posX += vx;
                posY += vy;
                p.style.left = `${posX}px`;
                p.style.top = `${posY}px`;
                p.style.opacity = life;
                p.style.transform = `scale(${life})`;

                if (life > 0) {
                    requestAnimationFrame(animate);
                } else {
                    p.remove();
                }
            };
            requestAnimationFrame(animate);
        }
    }

    showScorePopup(score) {
        const popup = document.createElement('div');
        popup.className = 'score-popup';
        popup.textContent = `+${score}`;
        
        // Position in center of board
        const boardRect = this.boardEl.getBoundingClientRect();
        popup.style.left = `${boardRect.left + boardRect.width / 2}px`;
        popup.style.top = `${boardRect.top + boardRect.height / 2}px`;
        
        document.body.appendChild(popup);
        setTimeout(() => popup.remove(), 1000);
    }

    generateNewStash() {
        for (let i = 0; i < 3; i++) {
            const randomShape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
            this.stash[i] = JSON.parse(JSON.stringify(randomShape));
        }
        this.renderStash();
    }

    renderBoard() {
        for (let r = 0; r < this.boardSize; r++) {
            for (let c = 0; c < this.boardSize; c++) {
                const cell = this.boardEl.children[r * this.boardSize + c];
                cell.innerHTML = '';
                if (this.board[r][c]) {
                    const block = document.createElement('div');
                    block.className = `block ${this.board[r][c]}`;
                    cell.appendChild(block);
                }
            }
        }
    }

    renderStash() {
        this.stashSlots.forEach((slot, i) => {
            slot.innerHTML = '';
            if (this.stash[i]) {
                slot.classList.remove('empty');
                slot.appendChild(this.createPieceDOM(this.stash[i]));
            } else {
                slot.classList.add('empty');
            }
        });
    }

    createPieceDOM(piece, isLarge = false) {
        const container = document.createElement('div');
        container.className = 'piece';
        container.style.gridTemplateColumns = `repeat(${piece.shape[0].length}, 1fr)`;
        
        piece.shape.forEach(row => {
            row.forEach(cell => {
                const blockCell = document.createElement('div');
                if (cell) {
                    const mb = document.createElement('div');
                    mb.className = `block ${piece.color}`;
                    blockCell.appendChild(mb);
                }
                container.appendChild(blockCell);
            });
        });
        return container;
    }

    updateStats() {
        this.scoreEl.textContent = this.score;
        if (this.score > this.bestScore) {
            this.bestScore = this.score;
            localStorage.setItem('glowBlastBestScore', this.bestScore);
        }
        this.bestScoreEl.textContent = this.bestScore;
    }

    checkGameOver() {
        // For each piece in stash, check if it can fit anywhere on the board
        return this.stash.every(piece => {
            if (!piece) return true; // Empty slot doesn't prevent game over
            
            for (let r = 0; r <= this.boardSize - piece.shape.length; r++) {
                for (let c = 0; c <= this.boardSize - piece.shape[0].length; c++) {
                    if (this.canPlace(piece.shape, r, c)) {
                        return false; // Found a spot for at least one piece
                    }
                }
            }
            return true;
        });
    }

    endGame() {
        this.isGameOver = true;
        this.finalScoreEl.textContent = this.score;
        if (this.score >= this.bestScore && this.score > 0) {
            this.newBestEl.classList.remove('hidden');
        } else {
            this.newBestEl.classList.add('hidden');
        }
        this.gameOverOverlay.classList.remove('hidden');
        
        // Auto-submit to Firebase
        this.submitScore();
    }

    restart() {
        this.board = Array(this.boardSize).fill().map(() => Array(this.boardSize).fill(null));
        this.score = 0;
        this.combo = 0;
        this.isGameOver = false;
        this.gameOverOverlay.classList.add('hidden');
        this.comboDisplay.classList.add('hidden');
        this.generateNewStash();
        this.updateStats();
        this.renderBoard();
    }
}

// Initialize game on load
window.addEventListener('DOMContentLoaded', () => {
    new Game();
});
