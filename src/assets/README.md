# How to Add 3D Models (Wolf, Sheep, Carrot, Boat, Human)

This folder is where the game loads its characters and boat from.  
**Expected files:** `wolf.glb`, `sheep.glb`, `carrot.glb`, `boat.glb`, `human.glb`

- **Human** = the player character standing in the boat (optional; a simple placeholder is used if missing).
- If any other file is missing, the game uses a simple placeholder shape so you can keep playing.

---

## 1. Use GLB or GLTF (recommended)

- **GLB** = single file, best for the web. Three.js loads it directly.
- **GLTF** = same format, sometimes comes as `.gltf` + `.bin` + textures. You can use the `.gltf` file and the loader will find the rest, or convert to one `.glb` (see below).

---

## 2. Where to get free 3D models

### Sketchfab (lots of free models, often with GLB)

1. Go to [sketchfab.com](https://sketchfab.com) and sign in.
2. Search for **wolf**, **sheep**, **carrot**, or **boat**.
3. Open a model → check the license (e.g. CC BY, CC0) and that **Download** is allowed.
4. Click **Download 3D Model**.
5. Choose **glTF** or **GLB** if available.
6. You may get a ZIP with `scene.gltf` + `scene.bin` + `textures/`. To get a single file:
   - Use an online “glTF to GLB” converter, or
   - In **Blender**: File → Import → glTF 2.0 → select `scene.gltf` → File → Export → glTF 2.0 → check “glTF Binary (.glb)” → Export. Then use that `.glb` file.

### Other good sources (often GLB or easy to convert)

- **[GetGLB](https://www.getglb.com/)** – free GLB models for games/AR.
- **[Open Source 3D Assets](https://www.opensource3dassets.com/)** – free GLB for games/VR.
- **[Poly Pizza](https://poly.pizza)** – CC0 models (search “wolf”, “sheep”, “carrot”).
- **[Kenney.nl](https://kenney.nl/assets)** – game assets, many in GLB or OBJ.
- **[OpenGameArt.org](https://opengameart.org)** – e.g. “3D Animals” (may be FBX/Blend; convert to GLB in Blender).

---

## 3. If your model is FBX or Blend (e.g. from OpenGameArt)

Convert to GLB in **Blender** (free):

1. Install [Blender](https://www.blender.org/download/).
2. **File → Import** → choose **FBX** or **Blend** and open the file.
3. Select the model (click it in the Outliner or in the viewport).
4. **File → Export → glTF 2.0 (.glb/.gltf)**.
5. Check **“glTF Binary (.glb)”**.
6. Click **Export glTF 2.0** and save as e.g. `wolf.glb`.

---

## 4. Put the files in this folder and name them

1. Copy your exported/downloaded file into **this folder**:  
   `03-first-threejs-project/src/assets/`
2. Rename them **exactly**:
   - `wolf.glb`
   - `sheep.glb`
   - `carrot.glb`
   - `boat.glb`
3. Restart or refresh your app (Vite will pick up the new files). The game will use the imported models and scale/center them automatically.

---

## 5. Optional: direct links to try (Sketchfab, check license per model)

- **Wolf:** search Sketchfab for “wolf low poly” or “stylized wolf”, filter by “Downloadable”.
- **Sheep:** e.g. [Realistic Sheep 3D Model](https://sketchfab.com/3d-models/realistic-sheep-3d-model-3608817334bd4779bfcfb60a1b9425ab) (check license).
- **Carrot:** e.g. [Carrot](https://sketchfab.com/3d-models/carrot-f45ae9fce1f64b1d98b0cdea2529ebd9) (check license).

Always respect the license (attribution, non-commercial, etc.) shown on the model page.
