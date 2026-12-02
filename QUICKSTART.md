# Quick Start

Install Node.js 20.9 or newer. From the repository root, run:

```bash
npm ci
npm run dev
```

Open [NavIndia on localhost](http://localhost:3000). Select **Mumbai** and **Pune**, then choose **Find route**. On phones and smaller tablets, **View map** collapses the planner and **Details** reopens it. With road directions available, choose **Start Navigation** and grant location access. Zoom with the map buttons, mouse wheel, or touch gestures. Drag the map to pause follow, then use the bottom-right crosshair to re-center and resume it.

During live navigation, NavIndia looks for a new route to the same destination after several reliable GPS readings confirm you are off route. It keeps the current route visible while it looks for a replacement.

If the routing service is unavailable, the route remains available as an approximate highway preview. Set `OSRM_URL` in `.env.local` to use your own OSRM driving service.

## Optional Flask Backend

To use the Python travel-time model, create a Python 3.12 virtual environment inside `python-backend`:

```bash
python -m venv venv
```

Activate it with `.\venv\Scripts\Activate.ps1` in PowerShell or `source venv/bin/activate` on macOS and Linux. From `python-backend`, run:

```bash
python -m pip install -r requirements.txt pytest
python app.py
```

The Next.js development server uses the Flask service on port 5000 when available. Set `FLASK_API_URL` in `.env.local` to point to a different Flask service.

## Verify a Release

From the repository root:

```bash
npm run lint
npm run typecheck
npm run build
npm start
```

Run `npm run test:backend` with the Python environment active. Production browser GPS requires HTTPS. See [the deployment guide](README.md#production-deployment) for Vercel and Flask settings.
