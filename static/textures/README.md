# River, Grass & Sky Textures

Put image files here to texture the **river**, **grass banks**, and **sky background** in the game.

## Quick setup

1. **Add image files** in this folder (`static/textures/`):
   - **`river.jpg`** – water texture (e.g. blue, wavy)
   - **`grass.jpg`** – grass texture for both left and right banks
   - **`sky.hdr`** or **`sky.jpg`** – **background scene**: 360° equirectangular panorama (sky / environment). The game loads **sky.hdr** first (better quality); if missing, tries **sky.jpg**. Optional; if both are missing, a solid blue sky is used.

2. **Restart the dev server** if it’s running (`npm run dev`).

3. The game loads them by URL. River and grass use tiling; the sky is drawn once around the camera. No code change needed.

If a file is missing, the game keeps the default (solid blue river, green banks, or blue sky) and prints a short warning in the browser console.

---

## How loading works in code

### Method 1: Static folder (what we use here)

- **Path:** `static/textures/river.jpg` and `static/textures/grass.jpg`
- **URL:** The app uses `(BASE_URL) + 'textures/river.jpg'`, so:
  - Dev: `/textures/river.jpg`
  - Production (e.g. GitHub Pages): `/cross-river/textures/river.jpg`
- **Loader:** Three.js `TextureLoader.load(url, onLoad, onProgress, onError)`.
- **Why:** Files in `static/` are copied as-is to the build. You can add or replace images without touching code.

### Method 2: Import in Vite (bundled)

If you prefer to keep images next to your source and have Vite bundle them:

1. **Put images in** `src/assets/textures/`, e.g.:
   - `src/assets/textures/river.jpg`
   - `src/assets/textures/grass.jpg`

2. **In your script**, import the URLs and pass them to the loader:

```js
// At top of script.js (or a textures module)
import riverUrl from './assets/textures/river.jpg'
import grassUrl from './assets/textures/grass.jpg'

// Then load with Three.js TextureLoader
const textureLoader = new THREE.TextureLoader()
textureLoader.load(riverUrl, (texture) => {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(4, 4)
  texture.colorSpace = THREE.SRGBColorSpace
  riverMaterial.map = texture
  riverMaterial.needsUpdate = true
})
```

- **Why:** Vite turns the import into a final URL and includes the file in the build. Good when the image is required for the app.

---

## Tips

- **Format:** JPG or PNG both work. Use JPG for smaller size if you don’t need transparency.
- **Tiling:** The code uses `RepeatWrapping` and `texture.repeat.set(4, 4)` (or similar) so the image repeats. Use a **tileable** texture (edges match when repeated) for a seamless look.
- **Free textures:** Search for “seamless water texture” and “seamless grass texture” (e.g. [OpenGameArt](https://opengameart.org), [Poly Haven](https://polyhaven.com/textures), or [CC0 Textures](https://cc0textures.com)) and respect their license.

---

## Background scene (sky / environment)

The game can use a **single equirectangular image** as the background: a 360° panorama that wraps around the camera (sky, clouds, mountains, etc.). **.hdr** is preferred (better lighting); **.jpg** is used if **sky.hdr** is not present.

### How it works in code

1. **Try HDR first:** Load `sky.hdr` with Three.js **RGBELoader** from `three/examples/jsm/loaders/RGBELoader.js`.
   ```js
   import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
   const rgbeLoader = new RGBELoader()
   rgbeLoader.load(url, (texture) => {
     texture.mapping = THREE.EquirectangularReflectionMapping
     scene.background = texture
   })
   ```
2. **Fallback to JPG:** If **sky.hdr** is missing, load `sky.jpg` with **TextureLoader**, set `texture.colorSpace = THREE.SRGBColorSpace`, then `scene.background = texture`.
3. **Assign to the scene:** `scene.background = texture`. The renderer draws it behind everything.

So: **sky.hdr → RGBELoader → set mapping → scene.background** (or **sky.jpg → TextureLoader** as fallback).

### What format to use

- **Equirectangular** = one image that looks like a wide, stretched panorama (aspect often 2:1). When used as `scene.background` with `EquirectangularReflectionMapping`, it wraps correctly around the viewer.
- **File:** Put **sky.hdr** (or **sky.jpg**) in `static/textures/`. HDR gives better dynamic range; JPG/PNG is fine as fallback.

### Where to download environment / sky scenes

| Site | What to get | Notes |
|------|-------------|--------|
| **[Poly Haven](https://polyhaven.com/hdris)** | Free HDRIs (sky, outdoor, nature) | Search “sky”, “cloudy”, “outdoor”. Download **Equirectangular** or **2K/4K**; use the JPG or convert HDR to LDR if needed. CC0. |
| **[HDRI Haven](https://hdrihaven.com)** (by Poly Haven) | Same library, HDR environment maps | Pick “Equirectangular”, download. Many are free. |
| **[AmbientCG](https://ambientcg.com)** | Some environment / sky maps | Filter by “Environment” or “Sky”. |
| **[OpenGameArt](https://opengameart.org)** | Search “skybox”, “panorama”, “equirectangular” | Check license (CC0, CC-BY). |
| **[Flickr / Wikimedia](https://commons.wikimedia.org)** | Search “equirectangular panorama” | Use CC-licensed images; download and resize if needed. |

**Best fit for this game:** [Poly Haven HDRI](https://polyhaven.com/hdris) → pick a **sky or outdoor** scene → download the **.hdr** version (e.g. 2K or 4K). Rename or copy it to **sky.hdr** and put it in `static/textures/`. The game uses **RGBELoader** to load it directly. You can also use **sky.jpg** as fallback (download the JPG from Poly Haven if you prefer).
