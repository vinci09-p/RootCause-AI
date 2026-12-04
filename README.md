# RootCause AI — ML-Based Incident Diagnosis System

Full-stack incident observability, ML root cause classification (Random Forest), anomaly detection (Isolation Forest), SHAP explainability, and log/CSV batch diagnostics backed by **MongoDB Atlas** and **FastAPI JWT authentication**.

## Architecture

- **Frontend (`frontend/`)**: React, Vite, TypeScript, Tailwind CSS, Recharts, React Hook Form, Zod.
- **Backend (`backend/` + `api/index.py`)**: Python, FastAPI, Pydantic, PyMongo, Bcrypt, PyJWT, Scikit-learn, SHAP, Joblib.
- **Database (`MongoDB Atlas`)**: Cloud MongoDB collections (`users`, `profiles`, `incidents`, `diagnoses`, `investigation_notes`, `anomaly_events`, `log_uploads`, `audit_logs`) with BSON ObjectId documents, unique email indexes, and per-user data isolation.
- **Deployment**: Full-stack single-project deployment on **Vercel** (Vite static SPA + Python Serverless Function at `/api/index.py`).

## Local Setup

### 1. Environment Variables
- `backend/.env`: set `MONGODB_URI`, `MONGODB_DATABASE=rootcause_ai`, and `JWT_SECRET`.
- `frontend/.env.local`: set `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1`.

### 2. Backend (FastAPI + ML Pipeline)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
python -m app.ml.train
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
- Swagger API Docs: `http://127.0.0.1:8000/docs`
- Health Check: `http://127.0.0.1:8000/api/v1/health`
- Run backend tests:
```bash
pytest -v
```

### 3. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
- App URL: `http://localhost:5173`
- Build & test:
```bash
npm test
npm run build
```

## Full-Stack Vercel Deployment

1. Import the GitHub repository into **Vercel** with **Root Directory** set to `.` (repository root).
2. Root `vercel.json` builds `frontend/dist` and routes `/api/*`, `/docs`, `/openapi.json`, and `/redoc` to `api/index.py` using root `requirements.txt`.
3. Configure these **Environment Variables** in Vercel Project Settings:
   - `APP_ENV=production`
   - `MONGODB_URI=mongodb+srv://...` (allow `0.0.0.0/0` in MongoDB Atlas Network Access for Vercel)
   - `MONGODB_DATABASE=rootcause_ai`
   - `JWT_SECRET=<secure-random-64-char-secret>`
   - `JWT_ALGORITHM=HS256`
   - `ACCESS_TOKEN_EXPIRE_MINUTES=30`
   - `REFRESH_TOKEN_EXPIRE_DAYS=7`
   - `VITE_API_BASE_URL=/api/v1`
