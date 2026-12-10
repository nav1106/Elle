"""Sign-in, saved documents, versions, history and deletion, against a throwaway SQLite file."""
from __future__ import annotations

import os
import tempfile
import time
from pathlib import Path

import jwt
import pytest

SECRET = "test-secret-for-elle-tests-only-0123456789"
TMP = Path(tempfile.mkdtemp())
# ELLE_TEST_DATABASE_URL runs the same tests against Postgres (an empty, throwaway database)
os.environ.update(DATABASE_URL=os.getenv("ELLE_TEST_DATABASE_URL") or f"sqlite:///{(TMP / 'test.db').as_posix()}", SUPABASE_JWT_SECRET=SECRET,
                  SUPABASE_URL="", ELLE_SEMANTIC="off", ELLE_CACHE="off", ELLE_USER_QUOTA_MB="1")

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
V1 = (ROOT / "app" / "demo" / "msa_v1.txt").read_bytes()
V2 = (ROOT / "app" / "demo" / "msa_v2.txt").read_bytes()
PDF1 = (ROOT / "eval" / "contracts" / "pdf" / "pricing_v1.pdf").read_bytes()
PDF2 = (ROOT / "eval" / "contracts" / "pdf" / "pricing_v2.pdf").read_bytes()


def token(sub: str, **extra) -> dict:
    claims = {"sub": sub, "email": f"{sub}@example.test", "aud": "authenticated", "role": "authenticated",
              "exp": int(time.time()) + 600} | extra
    return {"Authorization": f"Bearer {jwt.encode(claims, SECRET, algorithm='HS256')}"}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_anonymous_compare_is_not_saved(client):
    r = client.post("/api/compare", files={"v1": ("a.txt", V1), "v2": ("b.txt", V2)})
    assert r.status_code == 200 and "saved" not in r.json()
    assert client.get("/api/comparisons").status_code == 401


def test_bad_tokens_are_refused(client):
    assert client.get("/api/me", headers={"Authorization": "Bearer nonsense"}).status_code == 401
    expired = token("u1", exp=int(time.time()) - 10)
    assert client.get("/api/me", headers=expired).status_code == 401
    forged = {"Authorization": "Bearer " + jwt.encode({"sub": "u1", "aud": "authenticated", "role": "authenticated",
                                                       "exp": int(time.time()) + 60}, "a-different-secret-that-is-long-enough!", algorithm="HS256")}
    assert client.get("/api/me", headers=forged).status_code == 401
    anon_role = token("u1", role="anon")
    assert client.get("/api/me", headers=anon_role).status_code == 401


def test_signed_in_pair_is_saved_with_history(client):
    h = token("alice")
    r = client.post("/api/compare", headers=h, files={"v1": ("acme_msa_v1.txt", V1), "v2": ("acme_msa_v2.txt", V2)})
    assert r.status_code == 200, r.text
    saved = r.json()["saved"]
    assert saved["document_title"] == "acme_msa" and saved["v1"]["number"] == 1 and saved["v2"]["number"] == 2
    hist = client.get("/api/comparisons", headers=h).json()
    assert [c["id"] for c in hist] == [saved["comparison_id"]]
    full = client.get(f"/api/comparisons/{saved['comparison_id']}", headers=h).json()
    assert full["docs"]["v1"]["text"].startswith("MASTER SERVICES") and full["changes"] == r.json()["changes"]


def test_versions_over_time_and_any_pair(client):
    h = token("bob")
    doc = client.post("/api/documents", headers=h, data={"title": "Supply agreement"},
                      files={"file": ("pricing_v1.pdf", PDF1, "application/pdf")}).json()
    assert [v["number"] for v in doc["versions"]] == [1] and doc["versions"][0]["pdf"]
    r = client.post(f"/api/documents/{doc['id']}/versions", headers=h,
                    files={"file": ("pricing_v2.pdf", PDF2, "application/pdf")}).json()
    comp = r["comparison"]
    assert r["version"]["number"] == 2 and comp["saved"]["v1"]["number"] == 1
    real = [c for c in comp["changes"] if not c.get("minor")]
    assert len(real) == 4 and all(c["v1"] is None or c["v1"].get("rects") for c in real)
    r3 = client.post(f"/api/documents/{doc['id']}/versions", headers=h, files={"file": ("third.txt", V2)}).json()
    assert r3["version"]["number"] == 3 and r3["comparison"]["saved"]["v1"]["number"] == 2
    ids = [v["id"] for v in client.get(f"/api/documents/{doc['id']}", headers=h).json()["versions"]]
    any_pair = client.post(f"/api/documents/{doc['id']}/compare", headers=h, json={"v1": ids[0], "v2": ids[2]})
    assert any_pair.status_code == 200
    again = client.post(f"/api/documents/{doc['id']}/compare", headers=h, json={"v1": ids[0], "v2": ids[2]}).json()
    assert again["saved"]["comparison_id"] == any_pair.json()["saved"]["comparison_id"]  # reused, not redone
    pdf = client.get(f"/api/versions/{ids[0]}/file", headers=h)
    assert pdf.status_code == 200 and pdf.content == PDF1
    assert len(client.get(f"/api/documents/{doc['id']}", headers=h).json()["comparisons"]) == 3


def test_users_cannot_see_each_other(client):
    a, b = token("carol"), token("dave")
    doc = client.post("/api/documents", headers=a, data={"title": "Carol's NDA"}, files={"file": ("n.txt", V1)}).json()
    vid = doc["versions"][0]["id"]
    assert client.get(f"/api/documents/{doc['id']}", headers=b).status_code == 404
    assert client.get(f"/api/versions/{vid}/file", headers=b).status_code == 404
    assert client.delete(f"/api/documents/{doc['id']}", headers=b).status_code == 404
    assert client.post(f"/api/documents/{doc['id']}/versions", headers=b, files={"file": ("x.txt", V2)}).status_code == 404
    assert client.get("/api/documents", headers=b).json() == []


def test_delete_version_document_and_account(client):
    h = token("erin")
    r = client.post("/api/compare", headers=h, files={"v1": ("x_v1.txt", V1), "v2": ("x_v2.txt", V2)}).json()
    doc_id, cid = r["saved"]["document_id"], r["saved"]["comparison_id"]
    assert client.delete(f"/api/versions/{r['saved']['v1']['id']}", headers=h).status_code == 200
    assert client.get(f"/api/comparisons/{cid}", headers=h).status_code == 404  # went with its version
    assert client.delete(f"/api/documents/{doc_id}", headers=h).status_code == 200
    assert client.get("/api/documents", headers=h).json() == []
    client.post("/api/compare", headers=h, files={"v1": ("y.txt", V1), "v2": ("z.txt", V2)})
    assert client.delete("/api/me", headers=h).json()["deleted"]
    assert client.get("/api/comparisons", headers=h).json() == []
    assert client.get("/api/me", headers=h).json()["used_bytes"] == 0


def test_quota(client):
    h = token("frank")  # quota is 1 MB in these tests
    doc = client.post("/api/documents", headers=h, data={"title": "Big"}).json()
    codes = [client.post(f"/api/documents/{doc['id']}/versions", headers=h,
                         files={"file": ("p.pdf", PDF1, "application/pdf")}).status_code for _ in range(8)]
    assert 413 in codes and codes[0] == 200
