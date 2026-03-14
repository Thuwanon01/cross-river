import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// ---------------------------------------------------------------------------
// State (for resize and animation)
// ---------------------------------------------------------------------------
const state = {
  sizes: { width: 0, height: 0 },
  camera: null,
  scene: null,
  renderer: null,
  controls: null,
  animationId: null,
  /** Loaded or placeholder game entities: wolf, sheep, carrot, boat */
  models: null,
  /** River-crossing game state: leftBank, rightBank, boatSide, boatCargo, gameStatus */
  gameState: null,
  /** UI: which entity is selected for next trip (null | 'wolf'|'sheep'|'carrot') */
  selectedEntity: null,
  /** True while boat/cargo crossing animation is running */
  isCrossing: false,
  /** Simple position tweens for entities/camera */
  moveAnimations: [],
  cameraFocusAlpha: 0,
  cameraFocusTargetAlpha: 0,
}

// ---------------------------------------------------------------------------
// Asset paths: GLTF/GLB files in src/assets/ (see src/assets/README.md for how to download free models and add wolf.glb, sheep.glb, carrot.glb, boat.glb)
// ---------------------------------------------------------------------------
const ASSET_BASE = new URL('./assets/', import.meta.url).href.replace(/\/?$/, '/')
const MODEL_PATHS = {
  wolf: new URL('wolf.glb', ASSET_BASE).href,
  sheep: new URL('sheep.glb', ASSET_BASE).href,
  carrot: new URL('carrot.glb', ASSET_BASE).href,
  boat: new URL('boat.glb', ASSET_BASE).href,
}

/** Base target size for model normalization */
const MODEL_TARGET_SIZE = 1.2

/** Per-entity scale targets to better match desired visual proportions */
const ENTITY_TARGET_SIZE = {
  wolf: 2.0,
  sheep: 1.0,
  carrot: 1.0,
  boat: 5.0,
}

// ---------------------------------------------------------------------------
// Game state machine and river-crossing rules
// ---------------------------------------------------------------------------
const ENTITY_KEYS = ['wolf', 'sheep', 'carrot']
const GAME_STATUS = { PLAYING: 'playing', WON: 'won', LOST: 'lost' }

/**
 * Returns the initial game state: all entities on left bank, boat on left, no cargo.
 * @returns {{
 *   leftBank: Set<string>,
 *   rightBank: Set<string>,
 *   boatSide: 'left'|'right',
 *   boatCargo: null|'wolf'|'sheep'|'carrot',
 *   gameStatus: 'playing'|'won'|'lost'
 * }}
 */
function getInitialGameState() {
  return {
    leftBank: new Set(ENTITY_KEYS),
    rightBank: new Set(),
    boatSide: 'left',
    boatCargo: null,
    gameStatus: GAME_STATUS.PLAYING,
  }
}

/**
 * Returns the set of entities left alone on the given bank (without the player/boat).
 * A bank is "alone" only when the boat is on the opposite side.
 * @param {{ leftBank: Set<string>, rightBank: Set<string>, boatSide: string, boatCargo: string|null }} g
 * @param {'left'|'right'} bank
 * @returns {Set<string>}
 */
function getBankWithoutBoat(g, bank) {
  if (g.boatSide === bank) return new Set()
  return bank === 'left' ? new Set(g.leftBank) : new Set(g.rightBank)
}

/**
 * Classic river-crossing rules:
 * - Lose if wolf+sheep are left alone on any bank (without player/boat).
 * - Lose if sheep+carrot are left alone on any bank.
 * - Win when all three entities are on the right bank (and boat is on right).
 * @param {ReturnType<getInitialGameState>} g
 * @returns {'playing'|'won'|'lost'}
 */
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

/**
 * Applies win/loss rules to the given game state and mutates gameStatus.
 * Call after any state transition (move, cross, load/unload).
 * @param {ReturnType<getInitialGameState>} g
 */
function applyRules(g) {
  g.gameStatus = evaluateGameState(g)
}

// ---------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------
function createScene() {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x87ceeb)
  state.scene = scene
  return scene
}

// ---------------------------------------------------------------------------
// Camera
// ---------------------------------------------------------------------------
function createCamera(canvas) {
  const aspect = state.sizes.width / state.sizes.height || 16 / 9
  const camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 100)
  camera.position.set(0, 4, 8)
  camera.lookAt(0, 0, 0)
  state.camera = camera
  return camera
}

// ---------------------------------------------------------------------------
// Lights
// ---------------------------------------------------------------------------
function createLights(scene) {
  const ambient = new THREE.AmbientLight(0xffffff, 0.6)
  scene.add(ambient)

  const directional = new THREE.DirectionalLight(0xffffff, 0.8)
  directional.position.set(8, 15, 8)
  directional.castShadow = true
  directional.shadow.mapSize.set(1024, 1024)
  directional.shadow.camera.near = 0.5
  directional.shadow.camera.far = 50
  directional.shadow.camera.left = -15
  directional.shadow.camera.right = 15
  directional.shadow.camera.top = 15
  directional.shadow.camera.bottom = -15
  scene.add(directional)
}

// ---------------------------------------------------------------------------
// Environment: left bank, river, right bank
// ---------------------------------------------------------------------------
const ENV = {
  bankWidth: 6,
  bankDepth: 8,
  riverWidth: 10,
  riverDepth: 8,
  bankElevation: 0.1,
}

// Bank layout: positions for entities and boat (used for sync and placement)
const leftBankCenterX = -(ENV.bankWidth / 2 + ENV.riverWidth / 2)
const rightBankCenterX = ENV.bankWidth / 2 + ENV.riverWidth / 2
const bankY = ENV.bankElevation
const ENTITY_OFFSETS = { wolf: -1.35, sheep: 0.15, carrot: 1.3 }
const ENTITY_Z = -1
const BOAT_Z = 1.5
const BOAT_CARGO_Z = BOAT_Z
const BOAT_CARGO_Y = 0.35

/**
 * Updates 3D positions of all entities and boat from game state.
 * @param {ReturnType<getInitialGameState>} g
 */
function syncPositionsFromGameState(g) {
  if (!state.models) return
  const place = (entity, bankSide, key) => {
    const centerX = bankSide === 'left' ? leftBankCenterX : rightBankCenterX
    const x = centerX + (ENTITY_OFFSETS[key] ?? 0)
    placeEntityOnGround(entity, x, ENTITY_Z, bankY)
  }

  g.leftBank.forEach((key) => {
    const entity = state.models[key]
    if (entity) place(entity, 'left', key)
  })
  g.rightBank.forEach((key) => {
    const entity = state.models[key]
    if (entity) place(entity, 'right', key)
  })

  const boat = state.models.boat
  const boatCenterX = g.boatSide === 'left' ? leftBankCenterX : rightBankCenterX
  placeEntityOnGround(boat, boatCenterX, BOAT_Z, bankY)
  boat.rotation.y = Math.PI * 0.5
}

/**
 * Returns world position where selected cargo should sit on boat.
 * @returns {THREE.Vector3|null}
 */
function getBoatCargoPosition() {
  if (!state.models?.boat) return null
  return new THREE.Vector3(
    state.models.boat.position.x,
    state.models.boat.position.y + BOAT_CARGO_Y,
    BOAT_CARGO_Z
  )
}

/**
 * Creates a short position animation for an object.
 * @param {THREE.Object3D} object
 * @param {THREE.Vector3} targetPosition
 * @param {number} durationMs
 * @param {(() => void)|null} onComplete
 */
function animateObjectPosition(object, targetPosition, durationMs = 320, onComplete = null) {
  if (!object) return
  state.moveAnimations = state.moveAnimations.filter((a) => a.object !== object)
  state.moveAnimations.push({
    object,
    from: object.position.clone(),
    to: targetPosition.clone(),
    startTime: performance.now(),
    durationMs,
    onComplete,
  })
}

/**
 * Moves an entity to its current bank slot.
 * @param {'wolf'|'sheep'|'carrot'} entityType
 */
function animateEntityToBankSlot(entityType) {
  const entity = state.models?.[entityType]
  if (!entity) return
  const side = getEntityBank(entityType)
  if (!side) return
  const centerX = side === 'left' ? leftBankCenterX : rightBankCenterX
  const x = centerX + (ENTITY_OFFSETS[entityType] ?? 0)
  placeEntityOnGround(entity, x, ENTITY_Z, bankY)
}

/**
 * Moves selected entity onto the boat with a short tween.
 * @param {'wolf'|'sheep'|'carrot'} entityType
 */
function animateEntityToBoat(entityType) {
  const entity = state.models?.[entityType]
  const boatCargoPos = getBoatCargoPosition()
  if (!entity || !boatCargoPos) return
  animateObjectPosition(entity, boatCargoPos)
}

function createEnvironment(scene) {
  const { bankWidth, bankDepth, riverWidth, riverDepth, bankElevation } = ENV
  const halfRiver = riverWidth / 2
  const halfDepth = riverDepth / 2

  // Left bank (green)
  const leftBankGeo = new THREE.BoxGeometry(bankWidth, bankElevation, bankDepth)
  const leftBankMat = new THREE.MeshStandardMaterial({ color: 0x2d5a27 })
  const leftBank = new THREE.Mesh(leftBankGeo, leftBankMat)
  leftBank.position.set(-(bankWidth / 2 + halfRiver), bankElevation / 2, 0)
  leftBank.receiveShadow = true
  scene.add(leftBank)

  // River (blue, slightly below banks)
  const riverGeo = new THREE.BoxGeometry(riverWidth, bankElevation * 0.5, riverDepth)
  const riverMat = new THREE.MeshStandardMaterial({ color: 0x1e90ff })
  const river = new THREE.Mesh(riverGeo, riverMat)
  river.position.set(0, -bankElevation * 0.25, 0)
  river.receiveShadow = true
  scene.add(river)

  // Right bank (green)
  const rightBankGeo = new THREE.BoxGeometry(bankWidth, bankElevation, bankDepth)
  const rightBankMat = new THREE.MeshStandardMaterial({ color: 0x2d5a27 })
  const rightBank = new THREE.Mesh(rightBankGeo, rightBankMat)
  rightBank.position.set(bankWidth / 2 + halfRiver, bankElevation / 2, 0)
  rightBank.receiveShadow = true
  scene.add(rightBank)

  return { leftBank, river, rightBank }
}

// ---------------------------------------------------------------------------
// Model loading: GLTFLoader + transform normalization + fallback placeholders
// ---------------------------------------------------------------------------
const gltfLoader = new GLTFLoader()

// Three.js removed support for KHR_materials_pbrSpecularGlossiness (spec/gloss PBR).
// Register a no-op plugin so the loader recognizes the extension and does not warn;
// materials will use the loader's default metallic-roughness fallback.
gltfLoader.register(() => ({
  name: 'KHR_materials_pbrSpecularGlossiness',
  extendMaterialParams: () => Promise.resolve(),
}))

/**
 * Creates a placeholder mesh when a GLTF asset is missing or fails to load.
 * @param {'wolf'|'sheep'|'carrot'|'boat'} type
 * @returns {THREE.Group}
 */
function createPlaceholder(type) {
  const group = new THREE.Group()
  group.userData.isPlaceholder = true
  group.userData.entityType = type

  const colors = {
    wolf: 0x333333,
    sheep: 0xf5f5f5,
    carrot: 0xed9121,
    boat: 0x8b4513,
  }
  const color = colors[type] ?? 0x888888

  let geometry
  switch (type) {
    case 'wolf':
      geometry = new THREE.BoxGeometry(0.8, 0.6, 0.5)
      break
    case 'sheep':
      geometry = new THREE.SphereGeometry(0.45, 16, 12)
      break
    case 'carrot':
      geometry = new THREE.ConeGeometry(0.25, 0.7, 8)
      break
    case 'boat':
      geometry = new THREE.BoxGeometry(1.2, 0.25, 0.5)
      break
    default:
      geometry = new THREE.BoxGeometry(0.5, 0.5, 0.5)
  }

  const material = new THREE.MeshStandardMaterial({ color })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  group.add(mesh)
  return group
}

/**
 * Normalizes a loaded model: center at origin, then scale to target size.
 * @param {THREE.Group} group - Root of loaded GLTF scene
 * @param {number} targetSize - Max dimension (default MODEL_TARGET_SIZE)
 */
function normalizeModelTransform(group, targetSize = MODEL_TARGET_SIZE) {
  const box = new THREE.Box3().setFromObject(group)
  const size = new THREE.Vector3()
  const center = new THREE.Vector3()
  box.getSize(size)
  box.getCenter(center)

  group.position.sub(center)
  const maxDim = Math.max(size.x, size.y, size.z)
  if (maxDim <= 0) return
  const scale = targetSize / maxDim
  group.scale.setScalar(scale)
}

/**
 * Forces carrot meshes to a visible orange tone (even if source model is very dark).
 * @param {THREE.Group} group
 */
function applyCarrotColor(group) {
  const carrotColor = new THREE.Color(0xed9121)
  group.traverse((child) => {
    if (!child.isMesh || !child.material) return
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      if (material && material.color) {
        material.color.copy(carrotColor)
        material.needsUpdate = true
      }
    }
  })
}

/**
 * Places an entity so its lowest point sits on the bank level.
 * @param {THREE.Object3D} entity
 * @param {number} x
 * @param {number} z
 * @param {number} groundY
 * @param {number} extraY
 */
function placeEntityOnGround(entity, x, z, groundY, extraY = 0) {
  entity.position.set(x, 0, z)
  const box = new THREE.Box3().setFromObject(entity)
  const minY = box.min.y
  entity.position.y += groundY - minY + extraY
}

/**
 * Loads a single GLTF model and normalizes its transform. On failure returns a placeholder.
 * @param {string} url
 * @param {'wolf'|'sheep'|'carrot'|'boat'} entityType
 * @returns {Promise<THREE.Group>}
 */
function loadModel(url, entityType) {
  return new Promise((resolve) => {
    gltfLoader.load(
      url,
      (gltf) => {
        const root = gltf.scene
        root.userData.entityType = entityType
        root.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true
            child.receiveShadow = true
          }
        })
        normalizeModelTransform(root, ENTITY_TARGET_SIZE[entityType] ?? MODEL_TARGET_SIZE)
        if (entityType === 'carrot') applyCarrotColor(root)
        resolve(root)
      },
      undefined,
      () => {
        console.warn(`[Models] Failed to load ${entityType} from ${url}, using placeholder.`)
        resolve(createPlaceholder(entityType))
      }
    )
  })
}

/**
 * Loads wolf, sheep, carrot, and boat (GLTF or placeholder). Normalizes transforms for loaded models.
 * @returns {Promise<{ wolf: THREE.Group, sheep: THREE.Group, carrot: THREE.Group, boat: THREE.Group }>}
 */
async function loadAllModels() {
  const [wolf, sheep, carrot, boat] = await Promise.all([
    loadModel(MODEL_PATHS.wolf, 'wolf'),
    loadModel(MODEL_PATHS.sheep, 'sheep'),
    loadModel(MODEL_PATHS.carrot, 'carrot'),
    loadModel(MODEL_PATHS.boat, 'boat'),
  ])
  state.models = { wolf, sheep, carrot, boat }
  return state.models
}

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------
function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setSize(state.sizes.width, state.sizes.height)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  state.renderer = renderer
  return renderer
}

// ---------------------------------------------------------------------------
// Resize
// ---------------------------------------------------------------------------
function setSizesFromCanvas(canvas) {
  state.sizes.width = canvas.clientWidth
  state.sizes.height = canvas.clientHeight
}

function updateCameraForViewport() {
  if (!state.camera) return

  const isPortrait = state.sizes.height > state.sizes.width
  if (isPortrait) {
    state.camera.position.set(0, 14, 20)
  } else {
    state.camera.position.set(0, 8, 10)
  }
  state.camera.lookAt(0, 0, 0)
}

function onResize(canvas) {
  setSizesFromCanvas(canvas)
  if (!state.camera || !state.renderer) return

  updateCameraForViewport()
  state.camera.aspect = state.sizes.width / state.sizes.height
  state.camera.updateProjectionMatrix()
  state.renderer.setSize(state.sizes.width, state.sizes.height)
  state.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
}

/**
 * Returns the default camera pose for current viewport.
 * @returns {{ position: THREE.Vector3, target: THREE.Vector3 }}
 */
function getBaseCameraPose() {
  const isPortrait = state.sizes.height > state.sizes.width
  const position = isPortrait
    ? new THREE.Vector3(0, 14, 20)
    : new THREE.Vector3(0, 11, 12.8)
  const target = new THREE.Vector3(0, 0, 0)
  return { position, target }
}

function updateCameraFocus() {
  if (!state.camera || !state.controls || !state.models?.boat) return

  // Let OrbitControls own camera most of the time. When focus is requested,
  // do a short one-shot move toward the boat, then release control again.
  if (state.cameraFocusTargetAlpha <= 0) return

  const boat = state.models.boat
  const focusTarget = new THREE.Vector3(boat.position.x, boat.position.y + 0.8, BOAT_Z)
  const focusPos = new THREE.Vector3(boat.position.x, 8.5, 9.5)

  state.controls.target.lerp(focusTarget, 0.16)
  state.camera.position.lerp(focusPos, 0.16)

  const targetSettled = state.controls.target.distanceTo(focusTarget) < 0.03
  const positionSettled = state.camera.position.distanceTo(focusPos) < 0.03
  if (targetSettled && positionSettled) {
    state.cameraFocusTargetAlpha = 0
    state.cameraFocusAlpha = 0
  }
}

function updateMoveAnimations() {
  if (state.moveAnimations.length === 0) return
  const now = performance.now()
  const finished = []
  state.moveAnimations = state.moveAnimations.filter((anim) => {
    const t = (now - anim.startTime) / anim.durationMs
    const clamped = Math.min(Math.max(t, 0), 1)
    anim.object.position.lerpVectors(anim.from, anim.to, clamped)
    const done = clamped >= 1
    if (done) finished.push(anim)
    return !done
  })
  finished.forEach((anim) => {
    if (typeof anim.onComplete === 'function') anim.onComplete()
  })
}

// ---------------------------------------------------------------------------
// Orbit controls (locked for puzzle readability)
// ---------------------------------------------------------------------------
function createControls(camera, canvas) {
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.05
  controls.minDistance = 10
  controls.maxDistance = 30
  controls.maxPolarAngle = Math.PI * 0.4
  controls.minPolarAngle = Math.PI * 0.15
  controls.target.set(0, 0, 0)
  state.controls = controls
  return controls
}

// ---------------------------------------------------------------------------
// Interaction: raycaster, click handling, travel, restart, HUD
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()

/**
 * Traverses up from an object to find the root group with userData.entityType.
 * @param {THREE.Object3D} obj
 * @returns {THREE.Object3D|null}
 */
function getEntityRoot(obj) {
  let current = obj
  while (current) {
    if (current.userData && current.userData.entityType) return current
    current = current.parent
  }
  return null
}

/**
 * Returns which bank an entity is on from game state.
 * @param {string} key - 'wolf'|'sheep'|'carrot'
 * @returns {'left'|'right'|null}
 */
function getEntityBank(key) {
  const g = state.gameState
  if (!g) return null
  if (g.leftBank.has(key)) return 'left'
  if (g.rightBank.has(key)) return 'right'
  return null
}

function showFeedback(message, clearAfterMs = 2500) {
  const el = document.getElementById('feedback-text')
  if (!el) return
  el.textContent = message
  if (clearAfterMs > 0) {
    setTimeout(() => { el.textContent = '' }, clearAfterMs)
  }
}

function updateHUD() {
  const g = state.gameState
  if (!g) return
  const statusEl = document.getElementById('status-text')
  const boatSideEl = document.getElementById('boat-side-text')
  const selectedEl = document.getElementById('selected-text')
  const travelBtn = document.getElementById('travel-btn')
  if (statusEl) {
    statusEl.textContent = g.gameStatus === GAME_STATUS.WON ? 'You won!' : g.gameStatus === GAME_STATUS.LOST ? 'You lost!' : 'Playing'
    statusEl.className = 'status-text' + (g.gameStatus === GAME_STATUS.WON ? ' won' : g.gameStatus === GAME_STATUS.LOST ? ' lost' : '')
  }
  if (boatSideEl) boatSideEl.textContent = `Boat on: ${g.boatSide === 'left' ? 'Left' : 'Right'}`
  if (selectedEl) selectedEl.textContent = state.selectedEntity ? `Selected: ${state.selectedEntity}` : 'Selected: none'
  if (travelBtn) travelBtn.disabled = g.gameStatus !== GAME_STATUS.PLAYING || state.isCrossing
}

function doTravel() {
  const g = state.gameState
  if (!g || g.gameStatus !== GAME_STATUS.PLAYING) {
    if (g && g.gameStatus !== GAME_STATUS.PLAYING) showFeedback('Game over. Use Restart to play again.')
    return
  }
  if (state.isCrossing) return
  const cargo = state.selectedEntity
  if (cargo) {
    const bank = getEntityBank(cargo)
    if (bank !== g.boatSide) {
      showFeedback('Selected entity is not on this bank.')
      return
    }
  }

  state.isCrossing = true
  updateHUD()

  const fromSide = g.boatSide
  const toSide = fromSide === 'left' ? 'right' : 'left'
  const targetBoatX = toSide === 'left' ? leftBankCenterX : rightBankCenterX
  const boatTargetPosition = new THREE.Vector3(
    targetBoatX,
    state.models.boat.position.y,
    BOAT_Z
  )

  const finishCrossing = () => {
    g.boatSide = toSide
    if (cargo) {
      g.leftBank.delete(cargo)
      g.rightBank.delete(cargo)
      if (toSide === 'left') g.leftBank.add(cargo)
      else g.rightBank.add(cargo)
    }
    state.selectedEntity = null
    state.cameraFocusTargetAlpha = 0
    applyRules(g)
    syncPositionsFromGameState(g)
    state.isCrossing = false
    updateHUD()
    if (g.gameStatus === GAME_STATUS.WON) showFeedback('All on the right bank. You won!', 0)
    else if (g.gameStatus === GAME_STATUS.LOST) showFeedback('Wolf ate sheep or sheep ate carrot. You lost!', 0)
  }

  animateObjectPosition(state.models.boat, boatTargetPosition, 900, finishCrossing)
  if (cargo) {
    const cargoTarget = new THREE.Vector3(
      targetBoatX,
      state.models.boat.position.y + BOAT_CARGO_Y,
      BOAT_CARGO_Z
    )
    animateObjectPosition(state.models[cargo], cargoTarget, 900)
  }
}

function doRestart() {
  state.gameState = getInitialGameState()
  applyRules(state.gameState)
  state.selectedEntity = null
  state.isCrossing = false
  state.cameraFocusTargetAlpha = 0
  state.moveAnimations = []
  syncPositionsFromGameState(state.gameState)
  updateHUD()
  showFeedback('Game restarted.')
}

function onPointerClick(event, canvas) {
  if (!state.models || !state.scene || !state.camera) return
  const g = state.gameState
  if (!g || g.gameStatus !== GAME_STATUS.PLAYING) return
  if (state.isCrossing) {
    showFeedback('Boat is crossing...')
    return
  }

  const rect = canvas.getBoundingClientRect()
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

  raycaster.setFromCamera(pointer, state.camera)
  const allEntities = [state.models.wolf, state.models.sheep, state.models.carrot, state.models.boat]
  const intersects = raycaster.intersectObjects(allEntities, true)

  if (intersects.length === 0) return
  const hit = intersects[0].object
  const root = getEntityRoot(hit)
  if (!root) return
  const entityType = root.userData.entityType

  if (entityType === 'boat') {
    showFeedback('Use the Travel button to cross the river.')
    return
  }
  if (!ENTITY_KEYS.includes(entityType)) return
  const bank = getEntityBank(entityType)
  if (bank !== g.boatSide) {
    showFeedback('Select an entity on the same bank as the boat.')
    return
  }
  if (state.selectedEntity === entityType) {
    animateEntityToBankSlot(entityType)
    state.selectedEntity = null
    state.cameraFocusTargetAlpha = 0
    showFeedback('Deselected.')
  } else {
    if (state.selectedEntity) animateEntityToBankSlot(state.selectedEntity)
    state.selectedEntity = entityType
    animateEntityToBoat(entityType)
    state.cameraFocusTargetAlpha = 0
    showFeedback(`Selected ${entityType} for the trip.`)
  }
  updateHUD()
}

function setupInteraction(canvas) {
  canvas.addEventListener('pointerdown', (e) => onPointerClick(e, canvas))
  const travelBtn = document.getElementById('travel-btn')
  const restartBtn = document.getElementById('restart-btn')
  if (travelBtn) travelBtn.addEventListener('click', doTravel)
  if (restartBtn) restartBtn.addEventListener('click', doRestart)
}

// ---------------------------------------------------------------------------
// Animation loop
// ---------------------------------------------------------------------------
function tick() {
  updateMoveAnimations()
  updateCameraFocus()
  if (state.controls) state.controls.update()
  if (state.renderer && state.scene && state.camera) {
    state.renderer.render(state.scene, state.camera)
  }
  state.animationId = requestAnimationFrame(tick)
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------
async function init() {
  const canvas = document.querySelector('canvas.webgl')
  if (!canvas) return

  setSizesFromCanvas(canvas)

  const scene = createScene()
  const camera = createCamera(canvas)
  updateCameraForViewport()
  createLights(scene)
  createEnvironment(scene)
  const renderer = createRenderer(canvas)
  createControls(camera, canvas)

  scene.add(camera)

  await loadAllModels()
  state.gameState = getInitialGameState()
  applyRules(state.gameState)
  syncPositionsFromGameState(state.gameState)

  const { wolf, sheep, carrot, boat } = state.models
  scene.add(wolf, sheep, carrot, boat)

  setupInteraction(canvas)
  updateHUD()

  window.addEventListener('resize', () => onResize(canvas))

  tick()
}

init()
