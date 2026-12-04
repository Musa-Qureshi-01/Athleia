"""Create local Docker fixture credentials and the dedicated OpenMetadata signing key."""

import base64
import json
from pathlib import Path
import secrets
from uuid import uuid4

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa


def main():
    root = Path("tmp/task14").resolve()
    jwt = root / "jwt"
    root.mkdir(exist_ok=True)
    jwt.mkdir(exist_ok=True)
    env = root / "metadata.env"
    if env.exists() or any(jwt.iterdir()):
        raise SystemExit("Existing metadata fixture configuration retained")
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    (jwt / "private_key.der").write_bytes(key.private_bytes(
        serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption(),
    ))
    (jwt / "public_key.der").write_bytes(key.public_key().public_bytes(
        serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo,
    ))
    tenant = str(uuid4())
    values = {
        "AXIOS_OM_DB_PASSWORD": secrets.token_hex(24),
        "AXIOS_OM_ADMIN_PASSWORD": "Ax!4" + secrets.token_hex(16),
        "AXIOS_OM_FERNET_KEY": base64.urlsafe_b64encode(secrets.token_bytes(32)).decode(),
        "AXIOS_OM_JWT_DIR": jwt.as_posix(),
        "AXIOS_SERVICE_KEY_METADATA": secrets.token_hex(32),
        "AXIOS_METADATA_ORIGINS": "'" + json.dumps({tenant: "http://om-server:8585"}) + "'",
        "AXIOS_METADATA_SERVICE_URL": "http://127.0.0.1:5854",
    }
    env.write_text("".join(f"{name}={value}\n" for name, value in values.items()), encoding="utf-8")
    (root / "tenant-id").write_text(tenant, encoding="utf-8")
    print(f"Prepared ignored local configuration at {env}")


if __name__ == "__main__":
    main()
