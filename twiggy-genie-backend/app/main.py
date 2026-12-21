from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Twiggy Genie API")

# Allow your Vite React frontend to talk to this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"message": "Hello World from Twiggy Genie API"}


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "twiggy-genie"}