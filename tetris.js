(() => {
  const COLS = 10, ROWS = 20, BLOCK = 40;
  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  canvas.width = COLS * BLOCK;
  canvas.height = ROWS * BLOCK;

  const nextCanvas = document.getElementById('next');
  const nextCtx = nextCanvas.getContext('2d');
  const holdCanvas = document.getElementById('hold');
  const holdCtx = holdCanvas.getContext('2d');

  const scoreEl = document.getElementById('score');
  const levelEl = document.getElementById('level');
  const linesEl = document.getElementById('lines');
  const startBtn = document.getElementById('startBtn');
  const titleStart = document.getElementById('titleStart');

  const TETROMINOS = { I:{color:'#79d1d1ff',matrix:[[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]]}, J:{color:'#8080daff',matrix:[[1,0,0],[1,1,1],[0,0,0]]}, L:{color:'#d6b471ff',matrix:[[0,0,1],[1,1,1],[0,0,0]]}, O:{color:'#d3d376ff',matrix:[[1,1],[1,1]]}, S:{color:'#6fce6fff',matrix:[[0,1,1],[1,1,0],[0,0,0]]}, T:{color:'#bc85d8ff',matrix:[[0,1,0],[1,1,1],[0,0,0]]}, Z:{color:'#c06868ff',matrix:[[1,1,0],[0,1,1],[0,0,0]]} };

  function BAG(){
    const keys = Object.keys(TETROMINOS);
    let bag = [];
    while(bag.length < 7){
      const k = keys[Math.floor(Math.random()*keys.length)];
      if(!bag.includes(k)) bag.push(k);
    }
    return bag;
  }

  let grid, current, nextQueue, hold = null, canHold = true;
  let score = 0, level = 1, lines = 0;
  let highScore = localStorage.getItem('tetrisHighScore') || 0;
  if(document.getElementById('highScore')) document.getElementById('highScore').textContent = highScore;

  let dropInterval = 800, dropCounter = 0, lastTime = 0, running = false, animationId;
  const keysObj = {};

  function addScore(points){
    score += points;
    scoreEl.textContent = score;
    if(score > highScore){
      highScore = score;
      localStorage.setItem('tetrisHighScore', highScore);
      if(document.getElementById('highScore')) document.getElementById('highScore').textContent = highScore;
    }
  }

  function createGrid(){
    grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function drawCell(ctx, x, y, color){
    const px = x * BLOCK, py = y * BLOCK;
    ctx.fillStyle = color || '#696969';
    ctx.fillRect(px, py, BLOCK, BLOCK);
    ctx.strokeStyle = '#07161a';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, BLOCK - 1, BLOCK - 1);
  }

  function drawGrid(){
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for(let r = 0; r < ROWS; r++){
      for(let c = 0; c < COLS; c++){
        drawCell(ctx, c, r, grid[r][c] || '#2a2b52ff');
      }
    }
  }

  function rotate(matrix){
    const N = matrix.length;
    const res = Array.from({ length: N }, () => Array(N).fill(0));
    for(let y = 0; y < N; y++){
      for(let x = 0; x < matrix[y].length; x++){
        res[x][N - 1 - y] = matrix[y][x];
      }
    }
    return res.map(row => row.slice());
  }

  function createPiece(type){
    const base = TETROMINOS[type];
    const size = Math.max(base.matrix.length, base.matrix[0].length);
    const mat = Array.from(
      { length: size },
      (_, r) => Array.from({ length: size }, (_, c) => (base.matrix[r] && base.matrix[r][c]) ? 1 : 0)
    );
    return {
      type,
      matrix: mat,
      color: base.color,
      x: Math.floor((COLS - mat[0].length) / 2),
      y: -Math.max(0, mat.length - 2)
    };
  }

  function valid(posMatrix, offsetX, offsetY){
    for(let y = 0; y < posMatrix.length; y++){
      for(let x = 0; x < posMatrix[y].length; x++){
        if(!posMatrix[y][x]) continue;
        const nx = x + offsetX, ny = y + offsetY;
        if(nx < 0 || nx >= COLS || ny >= ROWS) return false;
        if(ny >= 0 && grid[ny][nx]) return false;
      }
    }
    return true;
  }

  function spawnFromQueue(){
    if(!nextQueue || nextQueue.length < 3) nextQueue = BAG().concat(BAG());
    const t = nextQueue.shift();
    current = createPiece(t);
    if(!valid(current.matrix, current.x, current.y)) gameOver();
  }

  function clearLines(){
    let cleared = 0;
    for(let r = ROWS - 1; r >= 0; r--){
      if(grid[r].every(cell => cell !== null)){
        grid.splice(r, 1);
        grid.unshift(Array(COLS).fill(null));
        cleared++;
        r++;
      }
    }
    if(cleared > 0){
      lines += cleared;
      const pts = {1:100,2:300,3:500,4:800};
      addScore((pts[cleared] || cleared*100) * level);
      const newLevel = Math.floor(lines / 10) + 1;
      if(newLevel !== level){
        level = newLevel;
        dropInterval = Math.max(80, 800 - (level - 1) * 60);
      }
      updateHud();
    }
  }

  function placePiece(){
    const m = current.matrix;
    for(let y = 0; y < m.length; y++){
      for(let x = 0; x < m[y].length; x++){
        if(m[y][x]){
          const gx = current.x + x, gy = current.y + y;
          if(gy >= 0) grid[gy][gx] = current.color;
        }
      }
    }
    clearLines();
    spawnFromQueue();
    canHold = true;
  }

  function hardDrop(){
    while(valid(current.matrix, current.x, current.y + 1)){
      current.y++;
    }
    placePiece();
  }

  function holdPiece(){
    if(!canHold) return;
    if(!hold){
      hold = current.type;
      spawnFromQueue();
    } else {
      const tmp = hold;
      hold = current.type;
      current = createPiece(tmp);
      if(!valid(current.matrix, current.x, current.y)) gameOver();
    }
    canHold = false;
  }

  function getGhostPiece(){
    const ghost = { matrix: current.matrix, x: current.x, y: current.y, color: current.color };
    while(valid(ghost.matrix, ghost.x, ghost.y + 1)) ghost.y++;
    return ghost;
  }

  function drawAll(){
    drawGrid();
    drawGhost(getGhostPiece());
    current.matrix.forEach((row,y) => row.forEach((v,x) => { if(v) drawCell(ctx, current.x + x, current.y + y, current.color); }));
    nextCtx.clearRect(0,0,nextCanvas.width,nextCanvas.height);
    drawPiece(nextCtx, createPiece(nextQueue[0]), 1, 1, 30);
    holdCtx.clearRect(0,0,holdCanvas.width,holdCanvas.height);
    if(hold) drawPiece(holdCtx, createPiece(hold), 1, 1, 30);
  }

  function drawPiece(ctxObj, piece, offsetX = 0, offsetY = 0, scale = BLOCK){
    if(!piece) { ctxObj.clearRect(0,0,scale*4,scale*4); return; }
    piece.matrix.forEach((row,y) => row.forEach((v,x) => {
      if(v){
        ctxObj.fillStyle = piece.color;
        ctxObj.fillRect((x+offsetX)*scale,(y+offsetY)*scale,scale,scale);
        ctxObj.strokeStyle = '#07161a';
        ctxObj.strokeRect((x+offsetX)*scale+0.5,(y+offsetY)*scale+0.5,scale-1,scale-1);
      }
    }));
  }

  function drawGhost(piece){
    ctx.save();
    ctx.globalAlpha = 0.45;
    piece.matrix.forEach((row,y) => row.forEach((v,x) => {
      if(v) drawCell(ctx, piece.x + x, piece.y + y, piece.color);
    }));
    ctx.restore();
  }

  function updateHud(){
    scoreEl.textContent = score;
    levelEl.textContent = level;
    linesEl.textContent = lines;
  }

  function step(time = 0){
    if(!running || !current) return;
    const delta = time - lastTime;
    lastTime = time;
    dropCounter += delta;

    if(keysObj['s'] || keysObj['S']){
      if(valid(current.matrix, current.x, current.y + 1)){
        current.y++;
        updateHud();
      }
    }

    if(dropCounter > dropInterval){
      if(valid(current.matrix, current.x, current.y + 1)) current.y++;
      else placePiece();
      dropCounter = 0;
    }

    drawAll();
    animationId = requestAnimationFrame(step);
  }

  function startGame(){
    document.getElementById('titleScreen').style.display = 'none';
    cancelAnimationFrame(animationId);
    createGrid();
    nextQueue = BAG().concat(BAG());
    hold = null;
    canHold = true;
    score = 0; level = 1; lines = 0;
    dropInterval = 800;
    spawnFromQueue();
    updateHud();
    running = true;
    lastTime = 0;
    animationId = requestAnimationFrame(step);
  }

  function gameOver(){
    running = false;
    current = null;
    cancelAnimationFrame(animationId);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = '#fff';
    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Game Over', canvas.width/2, canvas.height/2 - 10);
    ctx.font = '14px sans-serif';
    ctx.fillText('Startで再開', canvas.width/2, canvas.height/2 + 18);
  }
  
  function rotateCurrent(){
    if(!current) return; 
    const rotated = rotate(current.matrix);
    const kicks = [0,-1,1,-2,2];
    for(const k of kicks){
        if(valid(rotated,current.x+k,current.y)){
            current.matrix=rotated;
            current.x+=k;
            return;
        }
    }
} 

  window.addEventListener('keydown', e => {
    if(e.repeat) return;
    keysObj[e.key] = true;
    if(!running) return;
    switch(e.key){
      case 'a': case 'A':
        if(valid(current.matrix, current.x - 1, current.y)) current.x--;
        break;
      case 'd': case 'D':
        if(valid(current.matrix, current.x + 1, current.y)) current.x++;
        break;
      case 'w': case 'W':
        rotateCurrent();
        break;
      case 'x': 
        hardDrop();
        break;
      case 'c': case 'C':
        holdPiece();
        break;
    }
    drawAll();
  });
  window.addEventListener('keyup', e => {
    keysObj[e.key] = false;
  });

  startBtn.addEventListener('click', startGame);
  titleStart.addEventListener('click', startGame);

  
  createGrid();
  nextQueue = BAG().concat(BAG());
  spawnFromQueue();
  drawAll();
})();
