# AI Navigation System

An intelligent route planning application built with **Next.js 16**, **Python Flask**, **NetworkX**, and **scikit-learn** that finds optimal routes across 105 Indian cities and 161 national highway connections using Dijkstra pathfinding and Random Forest machine learning travel time prediction.

![Next.js](https://img.shields.io/badge/Next.js-16.4.6-black)
![React](https://img.shields.io/badge/React-19-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![Python](https://img.shields.io/badge/Python-3.10%20--%203.12-blue)
![Flask](https://img.shields.io/badge/Flask-3.1.3-green)
![scikit-learn](https://img.shields.io/badge/scikit--learn-1.7.1-orange)
![NetworkX](https://img.shields.io/badge/NetworkX-3.2.1-red)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## User Interface

### 🛣️ Highway Route Planning & Corridor Overview
Full route planning across 105 Indian cities and 161 highway connections, with alternative routes and estimates for tolls, fuel, and charging.

![NavIndia Route Planning UI](UI-img/navindia-route-planning.png)

### 🧭 Live Turn-by-Turn GPS Navigation Mode
Live turn-by-turn guidance with GPS progress, vehicle heading, speed, and voice prompts. Use the map controls, mouse wheel, or touch gestures to zoom during navigation. Drag the map to pause vehicle follow and use Recenter to resume.

![NavIndia Live Turn-by-Turn Navigation UI](UI-img/navindia-live-turn-by-turn-navigation.png)

---

## Table of Contents

1. [User Interface](#user-interface)
2. [Features](#features)
3. [Architecture](#architecture)
4. [Technology Stack](#technology-stack)
5. [Prerequisites](#prerequisites)
6. [Installation & Setup](#installation--setup)
7. [Running the Application](#running-the-application)
8. [Environment Variables](#environment-variables)
9. [API Documentation](#api-documentation)
10. [Machine Learning Model & Evaluation](#machine-learning-model--evaluation)
11. [Road Network](#road-network)
12. [Testing Strategy](#testing-strategy)
13. [Troubleshooting Guide](#troubleshooting-guide)
14. [Current Limitations](#current-limitations)
15. [Production Deployment](#production-deployment)

---

## Features

- **Optimal Shortest Path Calculation**: Uses Dijkstra's algorithm implemented in NetworkX over a verified 105-city, 161-highway road network graph weighted by real driving distances.
- **Random Forest Travel Time Prediction**: Machine learning regression model estimating travel time based on distance, highway classification, traffic level, and time of day.
- **Live Turn-by-Turn GPS Navigation**: Road-level map, adjustable zoom, automatic maneuver progression, and real-time device GPS position tracking.
- **Real-Time GPS Speedometer**: Digital speed tracking in km/h directly from device GPS with Doppler and delta-distance fallbacks.
- **Mobile-Friendly Bottom Drawer Layout**: Fully responsive mobile UI with collapsible route summary card, details drawer, and view toggle.
- **Alternative Route Suggestions & Comparison**: Discovers genuinely distinct alternative paths, calculates their distances and travel times, and allows one-click switching directly on the map.
- **NHAI Toll Plazas & Highway Amenities**: Estimated toll costs and illustrative fuel, CNG, and charging locations along the corridor.
- **Interactive Leaflet Map**: Interactive OpenStreetMap visualization with start/via/destination markers, auto-fitting bounds, real road polyline geometry, and live map legend.
- **Doorstep GPS Origin & Quick Select**: Real-time GPS location detection starting navigation directly from the user's exact coordinates.
- **Transparent Fallback & Offline Resilience**: When external routing services (OSRM) are unavailable, the system transparently falls back to local road graph distances and local ML predictions.
- **Comprehensive Error Handling**: Validates request payloads, same-city selections, unknown locations, and network disconnections gracefully with user-friendly notices.

---

## Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Frontend: Next.js 16 App Router                 │
│  ┌───────────────────────┐  ┌───────────────────┐  ┌────────────────┐  │
│  │ NavigationForm (Input)│  │ MapView (Leaflet) │  │  RouteDetails  │  │
│  └───────────────────────┘  └───────────────────┘  └────────────────┘  │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ HTTP / JSON
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│              Next.js API Gateway (/api/shortest-path)                  │
│              - Input validation & schema enforcement                   │
│              - Error forwarding & timeout protection                   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ HTTP POST
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   Python Backend (Flask REST API :5000)                │
│  ┌──────────────────────┐  ┌───────────────────┐  ┌─────────────────┐  │
│  │  NetworkX Graph      │  │ scikit-learn RF   │  │  OSRM Highway   │  │
│  │  (Dijkstra Path)     │  │ Travel Time Model │  │  Geometry Poly  │  │
│  └──────────────────────┘  └───────────────────┘  └─────────────────┘  │
└────────────────────────────────────────────────────────────────────────┘
```

---

## Technology Stack

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| **Frontend Framework** | Next.js (App Router) | `16.4.6` | React Server Components & API routes |
| **UI Library** | React | `^19.3.1` | Declarative user interface |
| **Language** | TypeScript | `^5.0.0` | Strict static type checking |
| **Styling** | Tailwind CSS | `^3.4.3` | Utility-first CSS styling |
| **Mapping** | Leaflet.js | `^1.9.4` | OpenStreetMap visualization |
| **Icons** | Lucide React | `^0.378.0` | Vector UI icons |
| **Backend API** | Python Flask & Flask-CORS | `3.1.3` / `6.0.5` | REST API service |
| **Pathfinding** | NetworkX | `3.2.1` | Graph representation & Dijkstra |
| **Machine Learning** | scikit-learn | `1.7.1` | Random Forest travel time regressor |
| **Data Processing** | pandas & numpy | `3.1.0` / `2.5.4` | Data structures & numerical routines |
| **Testing** | pytest | `9.1.1` | Automated unit & integration testing |

---

## Prerequisites

- **Node.js**: `v20.9+` (production uses Node 24)
- **npm**: `v9+` (verified on npm `11.19.0`)
- **Python**: `3.10`, `3.11`, or `3.12` (verified on Python `3.12.15`)
- **Git**: `2.30+`

---

## Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/DigarSingh/AI-Navigation-System.git
cd AI-Navigation-System
```

### 2. Frontend Dependencies & Environment

```bash
# Install Node dependencies
npm ci

# Create local environment file from template
cp .env.example .env.local
```

### 3. Optional Flask Backend

#### Windows (PowerShell):

```powershell
cd python-backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
.\venv\Scripts\Activate.ps1

# Install required packages
pip install -r requirements.txt pytest
```

#### Linux / macOS:

```bash
cd python-backend

# Create virtual environment
python3 -m venv venv

# Activate virtual environment
source venv/bin/activate

# Install required packages
pip install -r requirements.txt pytest
```

---

## Running the Application

Run `npm run dev` for the standalone Next.js app. To use the optional Flask backend and its travel-time model, run both services as shown below.

#### Terminal 1 — Start the Python Flask Server:

```bash
# From python-backend/ directory (with virtual environment active):
python app.py
```
*The Flask API starts on `http://localhost:5000`.*

#### Terminal 2 — Start the Next.js Frontend:

```bash
# From project root:
npm run dev
```
*The Next.js web application starts on `http://localhost:3000`.*

Open your browser and navigate to **`http://localhost:3000`**.

---

## Environment Variables

Copy `.env.example` to `.env.local` for Next.js overrides.

| Variable | Where it is read | Purpose |
|---|---|---|
| `FLASK_API_URL` | Next.js | Optional Flask service base URL. Development tries the local Flask service by default. |
| `OSRM_URL` | Next.js and Flask | Driving router base URL. Set it in each service environment when running both. |
| `MODEL_PATH` | Flask | Optional local path for a joblib model file. |
| `FLASK_DEBUG` | Flask | Enables Flask debugging for local development. |

---

## API Documentation

### 1. Route Prediction Endpoint

- **Endpoint**: `POST /predict` (Flask) & `POST /api/shortest-path` (Next.js proxy)
- **Content-Type**: `application/json`

#### Example Request:

```json
{
  "source": "Delhi",
  "destination": "Mumbai"
}
```

#### Example Response (`200 OK`):

```json
{
  "source": "Delhi",
  "destination": "Mumbai",
  "path": ["Delhi", "Jaipur", "Udaipur", "Ahmedabad", "Mumbai"],
  "distance": 1454.0,
  "time": "36 hr 25 min",
  "geometry_is_approximate": false,
  "prediction_method": "ml_random_forest",
  "predicted_hours": 36.42,
  "ml_estimated_time": "36 hr 25 min",
  "osrm_estimated_time": "17 hr 35 min",
  "coordinates": [
    [28.6139, 77.2090],
    [26.9124, 75.7873],
    [24.5854, 73.7125],
    [23.0225, 72.5714],
    [19.0760, 72.8777]
  ],
  "geometry": [
    [28.6139, 77.2090],
    [28.6140, 77.2075],
    [19.0760, 72.8777]
  ],
  "alternate_routes": [
    ["Delhi", "Jaipur", "Ahmedabad", "Mumbai"],
    ["Delhi", "Jaipur", "Udaipur", "Ahmedabad", "Vadodara", "Surat", "Mumbai"]
  ],
  "alternate_route_details": [
    {
      "path": ["Delhi", "Jaipur", "Ahmedabad", "Mumbai"],
      "distance": 1466.0,
      "time": "36 hr 32 min",
      "hours": 36.53,
      "method": "ml_random_forest"
    },
    {
      "path": ["Delhi", "Jaipur", "Udaipur", "Ahmedabad", "Vadodara", "Surat", "Mumbai"],
      "distance": 1470.0,
      "time": "36 hr 32 min",
      "hours": 36.53,
      "method": "ml_random_forest"
    }
  ]
}
```

GPS routes use the source or destination name "Your Location" and coordinate pairs in latitude, longitude order. For a single GPS endpoint, send `userCoord` to Next.js or `user_coord` to Flask. For distinct GPS endpoints, send `sourceCoord` and `destinationCoord` to Next.js or `source_coord` and `destination_coord` to Flask. Endpoint-specific values take precedence over the shared coordinate.

Each route includes its own steps with maneuver locations in latitude, longitude order. When `geometry_is_approximate` is true, the polyline connects city and GPS waypoints, and the steps describe those waypoints. Live turn-by-turn navigation uses road geometry from OSRM.

#### Error Responses:

- `400 Bad Request`: Missing body, empty city names, non-string types, or identical origin and destination (`{"error": "Source and destination cannot be the same"}`).
- `404 Not Found`: Unknown city (`{"error": "Source city 'Gotham' not found in network"}`) or unreachable destination.
- `503 Service Unavailable`: The direct Flask API has no loaded road graph. The Next.js API uses its built-in router when Flask is unavailable.

---

### 2. Health Endpoint

- **Endpoint**: `GET /health`
- **Response**:

```json
{
  "status": "healthy",
  "graph_loaded": true,
  "model_loaded": true,
  "nodes_count": 105,
  "edges_count": 161,
  "cities_available": ["Agartala", "Agra", "Ahmedabad", "...", "Varanasi", "Vijayawada", "Visakhapatnam"]
}
```

---

### 3. Cities Endpoint

- **Endpoint**: `GET /cities`
- **Response**: Returns list of all 105 indexed Indian cities.

---

## Machine Learning Model & Evaluation

### Model Architecture

- **Algorithm**: `RandomForestRegressor(n_estimators=100, max_depth=10, random_state=42)`
- **Input Features**:
  1. `distance_km` (float): Driving distance in kilometers.
  2. `road_type` (int): 1 = Expressway/Highway, 2 = National Highway, 3 = State Highway.
  3. `traffic_level` (float): Traffic density multiplier (0.5 = light, 1.0 = normal, 1.5 = heavy).
  4. `time_of_day` (int): 0 = Morning, 1 = Afternoon, 2 = Night.
- **Target Variable**: `travel_time_hours` (non-negative float).
- **Data Preprocessing & Splitting**: 80/20 train/test split with deterministic seed (`random_state=42`).

### Verified Evaluation Results

The trained Random Forest model was evaluated on the held-out test split and compared against two baseline models:

| Model / Baseline | MAE (Hours) | MAE (Minutes) | RMSE (Hours) | R² Score |
|---|---|---|---|---|
| **Random Forest Regressor** | **0.6302 hr** | **37.81 min** | **0.8621 hr** | **0.9942** |
| Baseline 2: Fixed 60 km/h Rule | 5.5213 hr | 331.28 min | 7.9800 hr | - |
| Baseline 1: Dummy Mean Predictor | 8.9832 hr | 538.99 min | 11.2904 hr | 0.0000 |

*Note on Data Source: The model was trained on simulated highway trip data reflecting realistic highway speeds, congestion modifiers, and route types. While achieving high internal consistency (R² = 0.9942), actual driving times may vary with live traffic conditions. The application provides OSRM live routing duration alongside the ML model prediction.*

---

## Road Network

- **Nodes**: 105 major Indian metropolitan areas, state capitals, and strategic transit cities.
- **Edges**: 161 verified real-world highway connections with road distances in kilometers.
- **Graph Topology**: Single fully connected component (`nx.is_connected(G) == True`), ensuring every city can be routed to every other city.
- **Initialization**: Each server worker builds the graph from checked-in city coordinates and highway distances.
- **Large Download Safeguard**: Predefined highway network prevents downloading multi-gigabyte OpenStreetMap graphs at runtime.

---

## Testing Strategy

### 1. Backend Automated Tests (pytest)

Run the backend test suite:

```bash
cd python-backend
pytest -v tests/test_navigation.py
```

Covered test scenarios:
- `/health` and `/cities` endpoints.
- Dijkstra shortest path correctness on deterministic test graphs.
- Connectivity across all 105 cities.
- Valid route prediction and coordinate latitude/longitude order.
- Case-insensitive city lookup.
- Long-distance cross-country routing (Srinagar to Thiruvananthapuram).
- Error handling: missing body, non-string fields, identical cities, unknown cities.
- Unreachable destinations (`nx.NetworkXNoPath`).
- Alternative route validity and uniqueness.
- Random Forest ML prediction validity, positive numbers, and finite values.
- Zero-distance handling.
- Graceful transparent fallback when ML model is detached.
- CORS headers.

*Core tests mock external OSRM calls (`mock_osrm` fixture), running 100% offline in ~7 seconds.*

### 2. Frontend Checks

```bash
# TypeScript verification
npm run typecheck

# ESLint check
npm run lint

# Production build test
npm run build
```

---

## Troubleshooting Guide

| Issue | Root Cause | Solution |
|---|---|---|
| `No Python at '"C:\Users\...\anaconda3\python.exe'` | Stale virtual environment paths | Create a fresh Python 3.12 venv: `python -m venv venv` and install requirements. |
| `AttributeError: module 'app' has no attribute 'road_network'` | Importing `app` from root loads `app/` folder instead of `app.py` | Run commands from `python-backend/` or specify module path in `sys.path`. |
| `Leaflet map window is not defined` | Leaflet accessed during SSR | MapView uses dynamic imports (`import('leaflet')`) inside `useEffect`. |
| Flask estimates unavailable | Flask server stopped or `FLASK_API_URL` is unavailable | The Next.js API still computes routes. Start Flask to enable optional model support. |

---

## Current Limitations

1. **Static Graph Edges**: Highway connections represent major arterial routes. Intermediate unlisted villages and local bypasses route through the nearest transit node.
2. **Road geometry** depends on OSRM. When road directions are unavailable, the app draws segments between waypoints and uses the highway graph to estimate distance and travel time.

---

## Production Deployment

### Next.js on Vercel

The `ai-navigation-system` Vercel project builds the `main` branch with Node.js 24. Run `npm ci`, `npm run lint`, `npm run typecheck`, and `npm run build` before releasing. Vercel provides the HTTPS origin required for browser GPS.

The Next.js API uses OSRM for road geometry and maneuvers. Set `OSRM_URL` to a routing service provisioned for your traffic. The default public OSRM endpoint is a shared demo for reasonable non-commercial use. If OSRM is unavailable, the app returns an approximate highway route with a preview and marks it as approximate.

### Optional Flask service

For ML-based travel-time estimates, run Flask on a separate Python service and set the Vercel production `FLASK_API_URL` to its reachable HTTPS address. Set `OSRM_URL` on the Flask service too. A production WSGI command from `python-backend` on Linux is:

```bash
python -m pip install -r requirements.txt gunicorn
gunicorn --bind "0.0.0.0:${PORT:-5000}" --workers 2 app:app
```

---

## License

This project is licensed under the MIT License.
