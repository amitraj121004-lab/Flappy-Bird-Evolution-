# Flappy-Bird-Evolution-

## Ray Tracing Trench Run (mobile web game)

This project now includes a phone-friendly **Star-Wars-inspired trench run game** powered by a real-time ray-marched WebGL fragment shader.

### Features
- Full-screen ray traced/ray marched 3D trench visuals.
- Onscreen touch controls: **left**, **right**, **boost**, and **fire**.
- HUD with distance counter, hull health, status messages, and FPS.
- Keyboard fallback controls for desktop testing.
- Mobile-optimized viewport and responsive controls.

### Controls
- **◀ / ▶**: steer ship
- **BOOST**: increase speed
- **FIRE**: fire dual lasers
- Desktop fallback:
  - Arrow keys = steer
  - Space = boost
  - F = fire

### Run locally
Open `index.html` directly, or serve the directory:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` on your phone or browser.
