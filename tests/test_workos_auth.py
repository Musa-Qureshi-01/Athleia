"""Provider contract for the replacement of local and guest bearer issuers."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
import sys

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from shared.auth.foundation import provider


@pytest.fixture
def authkit(monkeypatch):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    issuer = "https://fixture.invalid"
    keys = SimpleNamespace(
        get_signing_key_from_jwt=lambda _: SimpleNamespace(key=key.public_key())
    )
    monkeypatch.setattr(provider, "trust", lambda _: (issuer, keys))
    monkeypatch.setenv("WORKOS_EVOLUTION_CLIENT_ID", "client_Personal")
    monkeypatch.setenv("WORKOS_ORGANIZATIONAL_CLIENT_ID", "client_Company")

    def token(**claims):
        data = {
            "iss": issuer,
            "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
            "sub": "subject",
            "sid": "session",
            "client_id": "client_Personal",
        }
        return jwt.encode({**data, **claims}, key, algorithm="RS256")

    return token


def test_authkit_optional_audience(authkit, monkeypatch):
    assert provider.verify(authkit(), "evaluation").subject == "subject"
    monkeypatch.setenv("WORKOS_EVOLUTION_AUDIENCE", "custom")
    assert provider.verify(authkit(aud="custom"), "evaluation").sid == "session"
    for token in (authkit(), authkit(aud="other")):
        with pytest.raises(HTTPException) as err:
            provider.verify(token, "evaluation")
        assert err.value.status_code == 401


@pytest.mark.parametrize(
    "overrides",
    [
        {"client_id": "client_Company"},
        {"iss": "https://other.invalid"},
        {"exp": 1},
        {"sid": ""},
    ],
)
def test_invalid_session_claims(authkit, overrides):
    with pytest.raises(HTTPException) as err:
        provider.verify(authkit(**overrides), "evaluation")
    assert err.value.status_code == 401
