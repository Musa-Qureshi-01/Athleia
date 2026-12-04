"""Personal WorkOS sign-in and self-service account creation."""

from . import provider

REALM = "evaluation"  # Persisted realm for existing personal accounts.


def sign_in(email, password, create_account, **client):
    if create_account:
        provider.create_password_account(REALM, email, password)
    return provider.authenticate_grant(
        REALM, "password", email=email, password=password, **client
    )
