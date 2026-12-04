"""Read-only vendor adapters with fixed origins, exact targets and capped responses."""

from dataclasses import dataclass
import base64
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
import os
import re
from time import monotonic
from urllib.parse import quote, urlencode, urlsplit

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException
import httpx

from shared.knowledge import objects

MAX_FILE = 1024 * 1024
TIMEOUT = httpx.Timeout(6.0, connect=3.0)


@dataclass(frozen=True)
class Provider:
    authorization: str
    exchange: str
    scopes: str
    env: str


PROVIDERS = {
    "github": Provider(
        "https://github.com/login/oauth/authorize",
        "https://github.com/login/oauth/access_token",
        "offline_access",
        "AXIOS_CONNECT_GITHUB",
    ),
    "google-drive": Provider(
        "https://accounts.google.com/o/oauth2/v2/auth",
        "https://oauth2.googleapis.com/token",
        "https://www.googleapis.com/auth/drive.readonly",
        "AXIOS_CONNECT_GOOGLE",
    ),
}


def cipher():
    try:
        return Fernet(os.environ["AXIOS_CONNECT_ENCRYPTION_KEY"].encode())
    except (KeyError, ValueError) as exc:
        raise HTTPException(503, "Connector encryption key is unavailable") from exc


def seal(value, context):
    return cipher().encrypt(json.dumps([str(context), value]).encode())


def unseal(value, context):
    try:
        bound, data = json.loads(cipher().decrypt(bytes(value)))
        if bound != str(context):
            raise ValueError()
        return data
    except (InvalidToken, ValueError, TypeError):
        raise HTTPException(503, "Connector credential is unavailable") from None


def configuration(name):
    provider = PROVIDERS[name]
    client = os.getenv(provider.env + "_CLIENT_ID")
    secret = os.getenv(provider.env + "_CLIENT_SECRET")
    redirect = os.getenv(
        "AXIOS_CONNECT_REDIRECT_URI",
        "http://localhost:3000/workspace/integrations/connect",
    )
    parsed = urlsplit(redirect)
    if (
        not client
        or not secret
        or not (
            parsed.scheme == "https"
            or parsed.scheme == "http"
            and parsed.hostname in ("localhost", "127.0.0.1")
        )
    ):
        raise HTTPException(503, "This connector is not configured")
    return provider, client, secret, redirect


def configured(name):
    try:
        configuration(name)
        cipher()
        return True
    except HTTPException:
        return False


def validate_target(provider, target):
    if provider == "google-drive":
        valid = re.fullmatch(r"[A-Za-z0-9_-]{8,180}", target)
    else:
        owner, slash, rest = target.partition("/")
        repo, inner, path = rest.partition("/")
        valid = (
            slash
            and inner
            and re.fullmatch(r"[A-Za-z0-9_.-]{1,100}", owner)
            and re.fullmatch(r"[A-Za-z0-9_.-]{1,100}", repo)
            and all(
                re.fullmatch(r"[A-Za-z0-9_. -]{1,120}", part)
                and part not in (".", "..")
                for part in path.split("/")
            )
            and owner not in (".", "..")
            and repo not in (".", "..")
        )
    if not valid:
        raise HTTPException(422, "Enter a repository file path or a Drive file ID")
    return target


def authorization_url(name, state, verifier):
    provider, client, _, redirect = configuration(name)
    challenge = (
        base64.urlsafe_b64encode(sha256(verifier.encode()).digest())
        .decode()
        .rstrip("=")
    )
    params = {
        "client_id": client,
        "redirect_uri": redirect,
        "state": state,
        "scope": provider.scopes,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    }
    if name == "google-drive":
        params.update(response_type="code", access_type="offline", prompt="consent")
    return provider.authorization + "?" + urlencode(params)


class UpstreamError(Exception):
    def __init__(self, code):
        self.code = code


def fetch(method, url, *, headers=None, params=None, data=None, maximum=MAX_FILE):
    # URLs are composed only from fixed provider origins and validated, escaped IDs.
    try:
        with httpx.Client(
            timeout=TIMEOUT, follow_redirects=False, trust_env=False
        ) as client:
            deadline = monotonic() + 9
            with client.stream(
                method, url, headers=headers, params=params, data=data
            ) as response:
                if not response.is_success:
                    raise UpstreamError(response.status_code)
                result = bytearray()
                for chunk in response.iter_bytes():
                    if monotonic() > deadline:
                        raise UpstreamError(504)
                    if len(result) + len(chunk) > maximum:
                        raise UpstreamError(413)
                    result.extend(chunk)
                return bytes(result)
    except httpx.HTTPError:
        raise UpstreamError(503) from None


def json_object(data):
    try:
        result = json.loads(data)
        if not isinstance(result, dict):
            raise ValueError()
        return result
    except (UnicodeError, ValueError):
        raise UpstreamError(502) from None


def token(name, **grant):
    provider, client, secret, redirect = configuration(name)
    fields = {"client_id": client, "client_secret": secret, **grant}
    if grant.get("grant_type") == "authorization_code":
        fields["redirect_uri"] = redirect
    data = json_object(
        fetch(
            "POST",
            provider.exchange,
            headers={"Accept": "application/json"},
            data=fields,
            maximum=16000,
        )
    )
    access = data.get("access_token")
    refresh = data.get("refresh_token", grant.get("refresh_token"))
    if (
        not isinstance(access, str)
        or not isinstance(refresh, str)
        or not access
        or not refresh
    ):
        raise UpstreamError(401 if data.get("error") else 422)
    try:
        expires = datetime.now(timezone.utc) + timedelta(
            seconds=min(86400, max(0, int(data.get("expires_in", 3600))))
        )
    except (TypeError, ValueError):
        raise UpstreamError(502) from None
    return {"access_token": access, "refresh_token": refresh}, expires


def revoke(provider, credential):
    if provider == "google-drive":
        fetch(
            "POST",
            "https://oauth2.googleapis.com/revoke",
            data={"token": credential["refresh_token"]},
            maximum=2000,
        )
        return
    _, client, secret, _ = configuration(provider)
    basic = base64.b64encode((client + ":" + secret).encode()).decode()
    fetch(
        "DELETE",
        "https://api.github.com/applications/" + quote(client, safe="") + "/token",
        headers={
            "Authorization": "Basic " + basic,
            "Content-Type": "application/json",
            "X-GitHub-Api-Version": "2022-11-28",
        },
        data=json.dumps({"access_token": credential["access_token"]}),
        maximum=2000,
    )


def source_file(provider, target, access, checkpoint=None):
    headers = {"Authorization": "Bearer " + access, "Accept": "application/json"}
    if provider == "github":
        owner, repo, path = target.split("/", 2)
        url = (
            "https://api.github.com/repos/"
            + quote(owner, safe="")
            + "/"
            + quote(repo, safe="")
            + "/contents/"
            + quote(path, safe="/")
        )
        headers["X-GitHub-Api-Version"] = "2022-11-28"
        metadata = json_object(fetch("GET", url, headers=headers, maximum=1400000))
        if metadata.get("type") != "file" or not re.fullmatch(
            r"[a-f0-9]{40,64}", str(metadata.get("sha", ""))
        ):
            raise UpstreamError(422)
        version = metadata["sha"]
        filename = path.split("/")[-1]
        if version == checkpoint:
            return version, filename, None
        if metadata.get("encoding") != "base64":
            raise UpstreamError(413)
        try:
            data = base64.b64decode("".join(metadata["content"].split()), validate=True)
        except (KeyError, ValueError, AttributeError):
            raise UpstreamError(502) from None
    else:
        url = "https://www.googleapis.com/drive/v3/files/" + quote(target, safe="")
        metadata = json_object(
            fetch(
                "GET",
                url,
                headers=headers,
                params={
                    "fields": "id,name,mimeType,trashed,version,size,capabilities(canDownload)",
                    "supportsAllDrives": "true",
                },
                maximum=32000,
            )
        )
        if (
            metadata.get("id") != target
            or metadata.get("trashed")
            or not isinstance(metadata.get("capabilities"), dict)
            or not metadata.get("capabilities", {}).get("canDownload")
        ):
            raise UpstreamError(404)
        version = str(metadata.get("version", ""))
        filename = metadata.get("name")
        if not version.isdecimal() or not isinstance(filename, str):
            raise UpstreamError(502)
        google_doc = metadata.get("mimeType") == "application/vnd.google-apps.document"
        if google_doc:
            filename = filename[:190] + ".txt"
        if checkpoint == version:
            return version, filename, None
        if google_doc:
            data = fetch(
                "GET",
                url + "/export",
                headers=headers,
                params={"mimeType": "text/plain"},
            )
        else:
            data = fetch(
                "GET",
                url,
                headers=headers,
                params={"alt": "media", "supportsAllDrives": "true"},
            )
        latest = json_object(
            fetch(
                "GET",
                url,
                headers=headers,
                params={
                    "fields": "id,version,trashed,capabilities(canDownload)",
                    "supportsAllDrives": "true",
                },
                maximum=32000,
            )
        )
        if (
            latest.get("id") != target
            or latest.get("trashed")
            or not isinstance(latest.get("capabilities"), dict)
            or not latest["capabilities"].get("canDownload")
        ):
            raise UpstreamError(404)
        if str(latest.get("version")) != version:
            raise UpstreamError(409)
    if not data or len(data) > MAX_FILE:
        raise UpstreamError(413)
    objects.validate_filename(filename)
    return version, filename, data
