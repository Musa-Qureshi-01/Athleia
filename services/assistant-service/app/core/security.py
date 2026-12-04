from typing import List
from pydantic import BaseModel
from fastapi import Depends, HTTPException, status, Header
import hashlib
from uuid import UUID


class UserIdentity(BaseModel):
    user_id: str
    email: str
    full_name: str
    organization: str = "Axios.ai"
    role: str = "EMPLOYEE"
    permissions: List[str] = []


def parse_user_token(
    x_principal_id: UUID = Header(), x_tenant_id: UUID = Header()
) -> UserIdentity:
    # ServiceBoundary authenticates the gateway before these headers reach the dependency.
    # Preserve the existing 64-character user_id storage contract until the Task 04 migration.
    owner = hashlib.sha256(x_principal_id.bytes + x_tenant_id.bytes).hexdigest()
    return UserIdentity(
        user_id=owner,
        email="",
        full_name="",
        organization=str(x_tenant_id),
        role="member",
        permissions=[],
    )


def require_permission(required_perm: str):
    def check_perm(user: UserIdentity = Depends(parse_user_token)):
        if required_perm not in user.permissions and user.role != "SUPER_ADMIN":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permission denied: Missing required permission '{required_perm}'",
            )
        return user

    return check_perm
