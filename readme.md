# Cross River

A 3D river-crossing puzzle (wolf, sheep, carrot) built with Three.js. Get all three to the right bank without leaving wolf+sheep or sheep+carrot alone.

**Play:** [https://thuwanon01.github.io/cross-river/](https://thuwanon01.github.io/cross-river/) (after enabling GitHub Pages below)

## Setup

Download [Node.js](https://nodejs.org/en/download/). Then:

```bash
# Install dependencies (only the first time)
npm install

# Run the local server
npm run dev

# Build for production
npm run build

# Run game logic tests
npm run verify-mvp
```

## Deploy to GitHub Pages

1. In the repo **[Settings → Pages](https://github.com/Thuwanon01/cross-river/settings/pages)**:
   - **Source:** GitHub Actions
2. Each push to `main` runs the workflow and deploys. The game will be at **https://thuwanon01.github.io/cross-river/**.
