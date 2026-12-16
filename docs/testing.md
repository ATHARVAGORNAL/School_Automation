# Testing

Backend smoke tests use pytest and FastAPI TestClient. Run `cd backend; python -m pip install -r requirements.txt; python -m pytest`. Frontend production compilation is checked with `cd frontend; npm install; npm run build`. Compose services can be checked with `docker compose config` and started locally with `docker compose up --build`.
