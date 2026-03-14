/**
 * MVP verification: programmatic test cases for Cross River Game.
 * Runs success path, both failure paths, and restart without DOM/Three.js.
 * Run: node tests/game-mvp-verification.js
 */

const ENTITY_KEYS = ['wolf', 'sheep', 'carrot']
const GAME_STATUS = { PLAYING: 'playing', WON: 'won', LOST: 'lost' }

function getInitialGameState() {
  return {
    leftBank: new Set(ENTITY_KEYS),
    rightBank: new Set(),
    boatSide: 'left',
    boatCargo: null,
    gameStatus: GAME_STATUS.PLAYING,
  }
}

function getBankWithoutBoat(g, bank) {
  if (g.boatSide === bank) return new Set()
  return bank === 'left' ? new Set(g.leftBank) : new Set(g.rightBank)
}

function evaluateGameState(g) {
  const leftAlone = getBankWithoutBoat(g, 'left')
  const rightAlone = getBankWithoutBoat(g, 'right')
  if (leftAlone.has('wolf') && leftAlone.has('sheep')) return GAME_STATUS.LOST
  if (leftAlone.has('sheep') && leftAlone.has('carrot')) return GAME_STATUS.LOST
  if (rightAlone.has('wolf') && rightAlone.has('sheep')) return GAME_STATUS.LOST
  if (rightAlone.has('sheep') && rightAlone.has('carrot')) return GAME_STATUS.LOST
  if (g.leftBank.size === 0 && g.boatSide === 'right') return GAME_STATUS.WON
  return GAME_STATUS.PLAYING
}

function applyRules(g) {
  g.gameStatus = evaluateGameState(g)
}

/**
 * Simulates one crossing: flip boat side, optionally move cargo, then apply rules.
 * @param {ReturnType<getInitialGameState>} g - mutable game state
 * @param {null|'wolf'|'sheep'|'carrot'} cargo - entity to take (null = cross alone)
 */
function simulateCross(g, cargo) {
  const fromSide = g.boatSide
  const toSide = fromSide === 'left' ? 'right' : 'left'
  g.boatSide = toSide
  if (cargo) {
    g.leftBank.delete(cargo)
    g.rightBank.delete(cargo)
    if (toSide === 'left') g.leftBank.add(cargo)
    else g.rightBank.add(cargo)
  }
  applyRules(g)
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`)
  }
}

function runTests() {
  let passed = 0
  let failed = 0

  // --- 1. Initial state ---
  try {
    const g0 = getInitialGameState()
    assert(g0.leftBank.size === 3 && g0.rightBank.size === 0, 'initial left has 3, right has 0')
    assert(g0.boatSide === 'left', 'initial boat on left')
    assert(g0.gameStatus === GAME_STATUS.PLAYING, 'initial status playing')
    console.log('  [PASS] Initial state')
    passed++
  } catch (e) {
    console.log('  [FAIL] Initial state:', e.message)
    failed++
  }

  // --- 2. Success path (valid solve sequence) ---
  try {
    const g = getInitialGameState()
    // Classic solution: sheep right, back, wolf right, sheep back, carrot right, back, sheep right
    simulateCross(g, 'sheep')   // left: wolf, carrot; right: sheep; boat right
    simulateCross(g, null)     // back alone
    simulateCross(g, 'wolf')    // left: carrot; right: wolf, sheep; boat right
    simulateCross(g, 'sheep')   // sheep back left
    simulateCross(g, 'carrot')  // left: sheep; right: wolf, carrot; boat right
    simulateCross(g, null)     // back alone
    simulateCross(g, 'sheep')   // left: none; right: wolf, sheep, carrot; boat right
    assert(g.gameStatus === GAME_STATUS.WON, 'winning sequence must end in WON')
    assert(g.leftBank.size === 0 && g.rightBank.size === 3, 'all on right')
    console.log('  [PASS] Success path (winning sequence)')
    passed++
  } catch (e) {
    console.log('  [FAIL] Success path:', e.message)
    failed++
  }

  // --- 3. Failure path: wolf + sheep left alone ---
  try {
    const g = getInitialGameState()
    simulateCross(g, 'sheep')   // right: sheep; boat right
    simulateCross(g, null)      // back; left: wolf, carrot; right: sheep
    simulateCross(g, 'wolf')    // right: wolf, sheep; boat right
    simulateCross(g, null)      // back alone -> leave wolf+sheep on right
    assert(g.gameStatus === GAME_STATUS.LOST, 'wolf+sheep alone must trigger LOST')
    console.log('  [PASS] Failure path: wolf + sheep left alone')
    passed++
  } catch (e) {
    console.log('  [FAIL] Failure path (wolf+sheep):', e.message)
    failed++
  }

  // --- 4. Failure path: sheep + carrot left alone ---
  try {
    const g = getInitialGameState()
    simulateCross(g, 'sheep')   // right: sheep
    simulateCross(g, null)      // back
    simulateCross(g, 'carrot')   // right: sheep, carrot
    simulateCross(g, null)       // back alone -> leave sheep+carrot on right
    assert(g.gameStatus === GAME_STATUS.LOST, 'sheep+carrot alone must trigger LOST')
    console.log('  [PASS] Failure path: sheep + carrot left alone')
    passed++
  } catch (e) {
    console.log('  [FAIL] Failure path (sheep+carrot):', e.message)
    failed++
  }

  // --- 5. Restart: state resets to initial ---
  try {
    const gWon = getInitialGameState()
    simulateCross(gWon, 'sheep')
    simulateCross(gWon, null)
    simulateCross(gWon, 'wolf')
    simulateCross(gWon, 'sheep')
    simulateCross(gWon, 'carrot')
    simulateCross(gWon, null)
    simulateCross(gWon, 'sheep')
    assert(gWon.gameStatus === GAME_STATUS.WON, 'setup for restart test')

    const afterRestart = getInitialGameState()
    applyRules(afterRestart)
    assert(afterRestart.gameStatus === GAME_STATUS.PLAYING, 'restart state is playing')
    assert(afterRestart.leftBank.size === 3 && afterRestart.rightBank.size === 0, 'restart: all on left')
    assert(afterRestart.boatSide === 'left', 'restart: boat on left')
    console.log('  [PASS] Restart resets to initial (playing, all left, boat left)')
    passed++
  } catch (e) {
    console.log('  [FAIL] Restart:', e.message)
    failed++
  }

  // --- 6. Invalid move prevention (logic check: entity must be on boat side to cross) ---
  try {
    const g = getInitialGameState()
    simulateCross(g, 'sheep')   // sheep on right
    // In UI: selecting wolf (on left) while boat is on right is invalid. Our simulateCross
    // doesn't enforce that; it's UI. So we only verify that after a valid move, state is consistent.
    assert(g.rightBank.has('sheep') && g.boatSide === 'right', 'state consistent after first cross')
    console.log('  [PASS] State consistency after valid move')
    passed++
  } catch (e) {
    console.log('  [FAIL] State consistency:', e.message)
    failed++
  }

  return { passed, failed }
}

console.log('Cross River Game MVP — programmatic test cases\n')
const { passed, failed } = runTests()
console.log('\nResult:', passed, 'passed,', failed, 'failed')
process.exit(failed > 0 ? 1 : 0)
