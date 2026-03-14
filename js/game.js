// 坦克大战游戏主逻辑
// 华为 EMUI 兼容性修复版本 v1.0.1

// 全局变量
let canvas, ctx;
let gameRunning = false;
let score = 0;
let lives = 3;
let level = 1;
let enemiesRemaining = 0;

// 游戏配置
const TILE_SIZE = 40;
const GRID_SIZE = 13;
const CANVAS_SIZE = TILE_SIZE * GRID_SIZE;
const TANK_SIZE = 32;
const BULLET_SIZE = 6;
const TANK_SPEED = 3;
const BULLET_SPEED = 6;

// 输入状态
const keys = {};
const touchControls = {
    up: false,
    down: false,
    left: false,
    right: false,
    fire: false
};

// 游戏对象
let player;
let bullets = [];
let enemies = [];
let walls = [];
let base;
let explosions = [];

// 方向常量
const DIR = {
    UP: 0,
    RIGHT: 1,
    DOWN: 2,
    LEFT: 3
};

// 地图元素类型
const TILE = {
    EMPTY: 0,
    BRICK: 1,
    STEEL: 2,
    WATER: 3,
    BASE: 9
};

// 设备检测
const isHuawei = /huawei|emui|hms|harmony/i.test(navigator.userAgent);
const isAndroid = /android/i.test(navigator.userAgent);

// 日志函数（兼容华为 WebView）
function log(msg) {
    try {
        console.log('[TankGame] ' + msg);
    } catch(e) {}
}

// 错误处理
window.onerror = function(msg, url, line, col, error) {
    log('错误：' + msg + ' 行：' + line);
    return false;
};

// 坦克类
class Tank {
    constructor(x, y, isPlayer = false) {
        this.x = x;
        this.y = y;
        this.width = TANK_SIZE;
        this.height = TANK_SIZE;
        this.direction = DIR.UP;
        this.speed = isPlayer ? TANK_SPEED : TANK_SPEED * 0.6;
        this.isPlayer = isPlayer;
        this.alive = true;
        this.reloadTime = 0;
        this.moveCooldown = 0;
        this.aiChangeDirTimer = 0;
        this.aiFireTimer = 0;
    }
    
    update() {
        if (!this.alive) return;
        if (this.reloadTime > 0) this.reloadTime--;
        if (this.moveCooldown > 0) this.moveCooldown--;
        if (!this.isPlayer) this.updateAI();
    }
    
    updateAI() {
        this.aiChangeDirTimer--;
        if (this.aiChangeDirTimer <= 0) {
            this.direction = Math.floor(Math.random() * 4);
            this.aiChangeDirTimer = 30 + Math.random() * 60;
        }
        this.aiFireTimer--;
        if (this.aiFireTimer <= 0 && this.reloadTime <= 0) {
            this.fire();
            this.aiFireTimer = 60 + Math.random() * 60;
        }
        this.move(this.direction);
    }
    
    move(direction) {
        if (this.moveCooldown > 0) return;
        this.direction = direction;
        let newX = this.x;
        let newY = this.y;
        
        switch(direction) {
            case DIR.UP: newY -= this.speed; break;
            case DIR.DOWN: newY += this.speed; break;
            case DIR.LEFT: newX -= this.speed; break;
            case DIR.RIGHT: newX += this.speed; break;
        }
        
        if (newX < 0) newX = 0;
        if (newY < 0) newY = 0;
        if (newX + this.width > CANVAS_SIZE) newX = CANVAS_SIZE - this.width;
        if (newY + this.height > CANVAS_SIZE) newY = CANVAS_SIZE - this.height;
        
        if (!this.checkCollision(newX, newY)) {
            this.x = newX;
            this.y = newY;
        } else if (!this.isPlayer) {
            this.aiChangeDirTimer = 0;
        }
    }
    
    checkCollision(newX, newY) {
        const corners = [
            {x: newX, y: newY},
            {x: newX + this.width, y: newY},
            {x: newX, y: newY + this.height},
            {x: newX + this.width, y: newY + this.height}
        ];
        
        for (let corner of corners) {
            const gridX = Math.floor(corner.x / TILE_SIZE);
            const gridY = Math.floor(corner.y / TILE_SIZE);
            if (gridX >= 0 && gridX < GRID_SIZE && gridY >= 0 && gridY < GRID_SIZE) {
                const tile = walls[gridY] && walls[gridY][gridX];
                if (tile === TILE.BRICK || tile === TILE.STEEL || tile === TILE.WATER) {
                    return true;
                }
            }
        }
        
        if (base && base.alive) {
            if (newX < base.x + base.width && newX + this.width > base.x &&
                newY < base.y + base.height && newY + this.height > base.y) {
                return true;
            }
        }
        
        const allTanks = [player, ...enemies].filter(t => t && t.alive);
        for (let tank of allTanks) {
            if (tank === this) continue;
            if (newX < tank.x + tank.width && newX + this.width > tank.x &&
                newY < tank.y + tank.height && newY + this.height > tank.y) {
                return true;
            }
        }
        return false;
    }
    
    fire() {
        if (this.reloadTime > 0) return;
        const centerX = this.x + this.width / 2;
        const centerY = this.y + this.height / 2;
        let bulletX = centerX - BULLET_SIZE / 2;
        let bulletY = centerY - BULLET_SIZE / 2;
        
        switch(this.direction) {
            case DIR.UP: bulletY = this.y - BULLET_SIZE; break;
            case DIR.DOWN: bulletY = this.y + this.height; break;
            case DIR.LEFT: bulletX = this.x - BULLET_SIZE; break;
            case DIR.RIGHT: bulletX = this.x + this.width; break;
        }
        
        bullets.push(new Bullet(bulletX, bulletY, this.direction, this.isPlayer));
        this.reloadTime = 30;
    }
    
    draw() {
        if (!this.alive) return;
        ctx.save();
        ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
        ctx.rotate(this.direction * 90 * Math.PI / 180);
        ctx.translate(-this.width / 2, -this.height / 2);
        
        ctx.fillStyle = this.isPlayer ? '#0f0' : '#f00';
        ctx.fillRect(4, 4, this.width - 8, this.height - 8);
        
        ctx.fillStyle = '#666';
        ctx.fillRect(0, 0, 8, this.height);
        ctx.fillRect(this.width - 8, 0, 8, this.height);
        
        ctx.fillStyle = '#999';
        ctx.fillRect(this.width / 2 - 4, -8, 8, this.height / 2);
        
        ctx.fillStyle = this.isPlayer ? '#0a0' : '#a00';
        ctx.fillRect(8, 8, this.width - 16, this.height - 16);
        
        ctx.restore();
    }
}

// 子弹类
class Bullet {
    constructor(x, y, direction, isPlayerBullet) {
        this.x = x;
        this.y = y;
        this.width = BULLET_SIZE;
        this.height = BULLET_SIZE;
        this.direction = direction;
        this.isPlayerBullet = isPlayerBullet;
        this.active = true;
    }
    
    update() {
        switch(this.direction) {
            case DIR.UP: this.y -= BULLET_SPEED; break;
            case DIR.DOWN: this.y += BULLET_SPEED; break;
            case DIR.LEFT: this.x -= BULLET_SPEED; break;
            case DIR.RIGHT: this.x += BULLET_SPEED; break;
        }
        
        if (this.x < 0 || this.x > CANVAS_SIZE || this.y < 0 || this.y > CANVAS_SIZE) {
            this.active = false;
            return;
        }
        
        const gridX = Math.floor((this.x + this.width / 2) / TILE_SIZE);
        const gridY = Math.floor((this.y + this.height / 2) / TILE_SIZE);
        
        if (gridX >= 0 && gridX < GRID_SIZE && gridY >= 0 && gridY < GRID_SIZE) {
            const tile = walls[gridY] && walls[gridY][gridX];
            if (tile === TILE.BRICK) {
                this.active = false;
                walls[gridY][gridX] = TILE.EMPTY;
                createExplosion(gridX * TILE_SIZE + TILE_SIZE / 2, gridY * TILE_SIZE + TILE_SIZE / 2, 'orange');
                return;
            } else if (tile === TILE.STEEL) {
                this.active = false;
                createExplosion(this.x, this.y, 'white');
                return;
            } else if (tile === TILE.BASE) {
                this.active = false;
                if (base) base.alive = false;
                createExplosion(base ? base.x + TILE_SIZE / 2 : 0, base ? base.y + TILE_SIZE / 2 : 0, 'red', 50);
                gameOver();
                return;
            }
        }
        
        if (this.isPlayerBullet) {
            for (let enemy of enemies) {
                if (enemy.alive && this.checkHit(enemy)) {
                    enemy.alive = false;
                    this.active = false;
                    score += 100;
                    enemiesRemaining--;
                    createExplosion(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, 'red', 40);
                    if (enemiesRemaining <= 0) setTimeout(nextLevel, 2000);
                    return;
                }
            }
        } else {
            if (player && player.alive && this.checkHit(player)) {
                this.active = false;
                playerHit();
                return;
            }
        }
    }
    
    checkHit(tank) {
        return this.x < tank.x + tank.width && this.x + this.width > tank.x &&
               this.y < tank.y + tank.height && this.y + this.height > tank.y;
    }
    
    draw() {
        if (!this.active) return;
        ctx.fillStyle = '#fff';
        ctx.fillRect(this.x, this.y, this.width, this.height);
    }
}

// 爆炸效果
function createExplosion(x, y, color, size = 20) {
    explosions.push({
        x: x, y: y, radius: 5, maxRadius: size, color: color, alpha: 1
    });
}

function updateExplosions() {
    for (let i = explosions.length - 1; i >= 0; i--) {
        const exp = explosions[i];
        exp.radius += 2;
        exp.alpha -= 0.05;
        if (exp.alpha <= 0) explosions.splice(i, 1);
    }
}

function drawExplosions() {
    for (let exp of explosions) {
        ctx.save();
        ctx.globalAlpha = exp.alpha;
        ctx.fillStyle = exp.color;
        ctx.beginPath();
        ctx.arc(exp.x, exp.y, exp.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

function playerHit() {
    if (!player) return;
    createExplosion(player.x + player.width / 2, player.y + player.height / 2, 'green', 30);
    lives--;
    if (lives <= 0) {
        player.alive = false;
        gameOver();
    } else {
        player.x = 4 * TILE_SIZE;
        player.y = 12 * TILE_SIZE;
        player.direction = DIR.UP;
    }
}

function gameOver() {
    gameRunning = false;
    const finalScoreEl = document.getElementById('finalScore');
    const gameOverScreen = document.getElementById('gameOverScreen');
    if (finalScoreEl) finalScoreEl.textContent = `最终分数：${score}`;
    if (gameOverScreen) gameOverScreen.style.display = 'flex';
}

function nextLevel() {
    level++;
    initLevel();
}

function initLevel() {
    bullets = [];
    enemies = [];
    explosions = [];
    player = new Tank(4 * TILE_SIZE, 12 * TILE_SIZE, true);
    base = { x: 6 * TILE_SIZE, y: 12 * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, alive: true };
    createMap();
    spawnEnemies();
    updateUI();
}

function createMap() {
    walls = [];
    for (let y = 0; y < GRID_SIZE; y++) {
        walls[y] = [];
        for (let x = 0; x < GRID_SIZE; x++) {
            walls[y][x] = TILE.EMPTY;
        }
    }
    
    const baseProtect = [[5, 11], [6, 11], [7, 11], [5, 12], [7, 12], [4, 11], [8, 11]];
    for (let [x, y] of baseProtect) {
        if (y >= 0 && y < GRID_SIZE && x >= 0 && x < GRID_SIZE) {
            walls[y][x] = TILE.BRICK;
        }
    }
    
    const numBricks = 30 + level * 5;
    for (let i = 0; i < numBricks; i++) {
        const x = Math.floor(Math.random() * GRID_SIZE);
        const y = Math.floor(Math.random() * (GRID_SIZE - 3));
        if (walls[y] && walls[y][x] === TILE.EMPTY && !(x === 4 && y === 12)) {
            walls[y][x] = Math.random() > 0.8 ? TILE.STEEL : TILE.BRICK;
        }
    }
    
    const numWaters = 3 + level;
    for (let i = 0; i < numWaters; i++) {
        const x = Math.floor(Math.random() * GRID_SIZE);
        const y = Math.floor(Math.random() * (GRID_SIZE - 3));
        if (walls[y] && walls[y][x] === TILE.EMPTY) {
            walls[y][x] = TILE.WATER;
        }
    }
}

function spawnEnemies() {
    const numEnemies = 3 + level * 2;
    enemiesRemaining = numEnemies;
    const spawnPoints = [{x: 0, y: 0}, {x: 6 * TILE_SIZE, y: 0}, {x: 12 * TILE_SIZE, y: 0}];
    
    for (let i = 0; i < numEnemies; i++) {
        setTimeout(() => {
            if (gameRunning) {
                const spawn = spawnPoints[i % spawnPoints.length];
                const enemy = new Tank(spawn.x, spawn.y, false);
                enemies.push(enemy);
            }
        }, i * 2000);
    }
}

function updateUI() {
    const scoreEl = document.getElementById('score');
    const livesEl = document.getElementById('lives');
    const levelEl = document.getElementById('level');
    const enemiesEl = document.getElementById('enemies');
    if (scoreEl) scoreEl.textContent = `分数：${score}`;
    if (livesEl) livesEl.textContent = `生命：${lives}`;
    if (levelEl) levelEl.textContent = `关卡：${level}`;
    if (enemiesEl) enemiesEl.textContent = `敌人：${enemiesRemaining}`;
}

function drawMap() {
    for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
            const tile = walls[y] && walls[y][x];
            const posX = x * TILE_SIZE;
            const posY = y * TILE_SIZE;
            
            switch(tile) {
                case TILE.BRICK:
                    ctx.fillStyle = '#b74';
                    ctx.fillRect(posX + 2, posY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
                    ctx.fillStyle = '#a63';
                    ctx.fillRect(posX + 4, posY + 8, TILE_SIZE - 8, 4);
                    ctx.fillRect(posX + 4, posY + 20, TILE_SIZE - 8, 4);
                    break;
                case TILE.STEEL:
                    ctx.fillStyle = '#ccc';
                    ctx.fillRect(posX + 4, posY + 4, TILE_SIZE - 8, TILE_SIZE - 8);
                    ctx.fillStyle = '#fff';
                    ctx.fillRect(posX + 8, posY + 8, TILE_SIZE - 16, TILE_SIZE - 16);
                    break;
                case TILE.WATER:
                    ctx.fillStyle = '#44f';
                    ctx.fillRect(posX, posY, TILE_SIZE, TILE_SIZE);
                    break;
                case TILE.BASE:
                    if (base && base.alive) {
                        ctx.fillStyle = '#ff0';
                        ctx.beginPath();
                        ctx.moveTo(posX + TILE_SIZE / 2, posY);
                        ctx.lineTo(posX + TILE_SIZE, posY + TILE_SIZE);
                        ctx.lineTo(posX, posY + TILE_SIZE);
                        ctx.closePath();
                        ctx.fill();
                        ctx.fillStyle = '#f0f';
                        ctx.fillRect(posX + TILE_SIZE / 2 - 8, posY + TILE_SIZE / 2 - 8, 16, 16);
                    }
                    break;
            }
        }
    }
}

function gameLoop() {
    try {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        
        if (gameRunning) {
            drawMap();
            if (base && base.alive) walls[12][6] = TILE.BASE;
            
            if (player && player.alive) {
                handleInput();
                player.update();
                player.draw();
            }
            
            for (let enemy of enemies) {
                enemy.update();
                enemy.draw();
            }
            
            bullets = bullets.filter(b => b.active);
            for (let bullet of bullets) {
                bullet.update();
                bullet.draw();
            }
            
            updateExplosions();
            drawExplosions();
            updateUI();
        }
    } catch(e) {
        log('游戏循环错误：' + e.message);
    }
    requestAnimationFrame(gameLoop);
}

function handleInput() {
    if (!player || !player.alive) return;
    
    if (keys['ArrowUp'] || keys['w'] || keys['W'] || touchControls.up) {
        player.move(DIR.UP);
    } else if (keys['ArrowDown'] || keys['s'] || keys['S'] || touchControls.down) {
        player.move(DIR.DOWN);
    } else if (keys['ArrowLeft'] || keys['a'] || keys['A'] || touchControls.left) {
        player.move(DIR.LEFT);
    } else if (keys['ArrowRight'] || keys['d'] || keys['D'] || touchControls.right) {
        player.move(DIR.RIGHT);
    }
    
    if (keys[' '] || keys['j'] || keys['J'] || touchControls.fire) {
        player.fire();
        touchControls.fire = false;
    }
}

function startGame() {
    score = 0;
    lives = 3;
    level = 1;
    gameRunning = true;
    
    const startScreen = document.getElementById('startScreen');
    const gameOverScreen = document.getElementById('gameOverScreen');
    if (startScreen) startScreen.style.display = 'none';
    if (gameOverScreen) gameOverScreen.style.display = 'none';
    
    initLevel();
    log('游戏开始');
}

// 初始化游戏
function initGame() {
    try {
        canvas = document.getElementById('gameCanvas');
        if (!canvas) {
            log('错误：Canvas 元素未找到');
            return;
        }
        
        // 华为设备优化
        if (isHuawei) {
            log('华为设备检测到，启用兼容性优化');
            canvas.style.transform = 'translateZ(0)';
        }
        
        ctx = canvas.getContext('2d', { alpha: true });
        if (!ctx) {
            log('错误：无法获取 2D 上下文');
            return;
        }
        
        log('游戏初始化成功');
        
        // 绑定按钮事件
        const startBtn = document.getElementById('startBtn');
        const restartBtn = document.getElementById('restartBtn');
        if (startBtn) startBtn.addEventListener('click', startGame);
        if (restartBtn) restartBtn.addEventListener('click', startGame);
        
        // 键盘事件
        window.addEventListener('keydown', (e) => {
            keys[e.key] = true;
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
                e.preventDefault();
            }
        });
        
        window.addEventListener('keyup', (e) => {
            keys[e.key] = false;
        });
        
        // 触摸控制
        setupTouchControls();
        
        // 启动游戏循环
        gameLoop();
    } catch(e) {
        log('初始化错误：' + e.message);
    }
}

function setupTouchControls() {
    const btnUp = document.getElementById('btnUp');
    const btnDown = document.getElementById('btnDown');
    const btnLeft = document.getElementById('btnLeft');
    const btnRight = document.getElementById('btnRight');
    const btnFire = document.getElementById('btnFire');
    
    if (btnUp) {
        btnUp.addEventListener('touchstart', (e) => { e.preventDefault(); touchControls.up = true; });
        btnUp.addEventListener('touchend', (e) => { e.preventDefault(); touchControls.up = false; });
        btnUp.addEventListener('mousedown', () => touchControls.up = true);
        btnUp.addEventListener('mouseup', () => touchControls.up = false);
    }
    if (btnDown) {
        btnDown.addEventListener('touchstart', (e) => { e.preventDefault(); touchControls.down = true; });
        btnDown.addEventListener('touchend', (e) => { e.preventDefault(); touchControls.down = false; });
        btnDown.addEventListener('mousedown', () => touchControls.down = true);
        btnDown.addEventListener('mouseup', () => touchControls.down = false);
    }
    if (btnLeft) {
        btnLeft.addEventListener('touchstart', (e) => { e.preventDefault(); touchControls.left = true; });
        btnLeft.addEventListener('touchend', (e) => { e.preventDefault(); touchControls.left = false; });
        btnLeft.addEventListener('mousedown', () => touchControls.left = true);
        btnLeft.addEventListener('mouseup', () => touchControls.left = false);
    }
    if (btnRight) {
        btnRight.addEventListener('touchstart', (e) => { e.preventDefault(); touchControls.right = true; });
        btnRight.addEventListener('touchend', (e) => { e.preventDefault(); touchControls.right = false; });
        btnRight.addEventListener('mousedown', () => touchControls.right = true);
        btnRight.addEventListener('mouseup', () => touchControls.right = false);
    }
    if (btnFire) {
        btnFire.addEventListener('touchstart', (e) => { e.preventDefault(); touchControls.fire = true; });
        btnFire.addEventListener('touchend', (e) => { e.preventDefault(); touchControls.fire = false; });
        btnFire.addEventListener('mousedown', () => touchControls.fire = true);
        btnFire.addEventListener('mouseup', () => touchControls.fire = false);
    }
}

// 页面加载完成后初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGame);
} else {
    initGame();
}
