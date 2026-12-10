"""Who is calling: verify the Supabase access token sent as "Authorization: Bearer ...".

Supabase signs access tokens either with the project's asymmetric signing keys
(published at SUPABASE_URL/auth/v1/.well-known/jwks.json, the default for new
projects) or with the legacy shared secret (SUPABASE_JWT_SECRET). Both are accepted.
Without SUPABASE_URL or SUPABASE_JWT_SECRET, sign-in is off and every caller is anonymous.
"""
from __future__ import annotations

import json
import os
import urllib.request
from dataclasses import dataclass
from functools import lru_cache

import jwt

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")


def _secret() -> str:
    return os.getenv("SUPABASE_JWT_SECRET", "")


@dataclass
class User:
    id: str
    email: str | None


class AuthError(Exception):
    pass


def enabled() -> bool:
    return bool(SUPABASE_URL or _secret())


@lru_cache(maxsize=1)
def _jwks() -> jwt.PyJWKClient:
    return jwt.PyJWKClient(f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json", cache_keys=True, lifespan=3600)


def verify(token: str) -> User:
    try:
        alg = jwt.get_unverified_header(token).get("alg")
        if alg == "HS256":
            key, algs = _secret(), ["HS256"]
            if not key:
                raise AuthError("This server has no shared secret for HS256 tokens.")
        elif SUPABASE_URL:
            key, algs = _jwks().get_signing_key_from_jwt(token).key, ["ES256", "RS256"]  # never HMAC with a public key
        else:
            raise AuthError("Sign-in is not configured on this server.")
        claims = jwt.decode(token, key, algorithms=algs, audience="authenticated",
                            options={"require": ["exp", "sub"]},
                            **({"issuer": f"{SUPABASE_URL}/auth/v1"} if SUPABASE_URL else {}))
    except AuthError:
        raise
    except jwt.PyJWTError as exc:
        raise AuthError(f"The sign-in token was rejected ({exc.__class__.__name__}).") from exc
    if claims.get("role") != "authenticated":
        raise AuthError("The sign-in token is not for a signed-in user.")
    return User(id=str(claims["sub"]), email=claims.get("email"))


def delete_account(user_id: str) -> bool:
    """Remove the sign-in account itself (needs the service role key). Returns False when not configured."""
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    if not (SUPABASE_URL and service_key):
        return False
    headers = {"apikey": service_key}
    if not service_key.startswith("sb_secret_"):  # legacy service_role JWT; new secret keys aren't JWTs
        headers["Authorization"] = f"Bearer {service_key}"
    req = urllib.request.Request(f"{SUPABASE_URL}/auth/v1/admin/users/{user_id}", method="DELETE", headers=headers)
    with urllib.request.urlopen(req, timeout=15) as res:
        json.loads(res.read() or b"{}")
    return True
