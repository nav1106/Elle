"""Tokens signed with a Supabase project's asymmetric key (ES256, checked against its JWKS)."""
from __future__ import annotations

import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app import auth

URL = "https://example-project.supabase.co"


class FakeJwks:
    def __init__(self, key):
        self.key = key

    def get_signing_key_from_jwt(self, _token):
        return type("K", (), {"key": self.key})()


@pytest.fixture
def es256(monkeypatch):
    private = ec.generate_private_key(ec.SECP256R1())
    monkeypatch.setattr(auth, "SUPABASE_URL", URL)
    monkeypatch.setattr(auth, "_jwks", lambda: FakeJwks(private.public_key()))
    return private


def make(private, **extra):
    claims = {"sub": "user-1", "email": "a@example.test", "aud": "authenticated", "role": "authenticated",
              "iss": f"{URL}/auth/v1", "exp": int(time.time()) + 300} | extra
    return jwt.encode(claims, private, algorithm="ES256", headers={"kid": "k1"})


def test_valid_es256_token(es256):
    u = auth.verify(make(es256))
    assert u.id == "user-1" and u.email == "a@example.test"


@pytest.mark.parametrize("bad", [{"iss": "https://other.supabase.co/auth/v1"}, {"aud": "anon"},
                                 {"exp": int(time.time()) - 5}, {"role": "service_role"}])
def test_rejected_es256_tokens(es256, bad):
    with pytest.raises(auth.AuthError):
        auth.verify(make(es256, **bad))


def test_token_from_another_key(es256):
    other = ec.generate_private_key(ec.SECP256R1())
    with pytest.raises(auth.AuthError):
        auth.verify(make(other))
