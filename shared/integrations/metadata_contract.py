from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, SecretStr, model_validator

Kind = Literal["database", "databaseSchema", "table", "pipeline", "dashboard", "glossaryTerm", "classification", "policy"]
Operation = Literal["search", "entity", "lineage", "quality", "identity", "check"]


class MetadataQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")
    operation: Operation = "search"
    kind: Kind = "table"
    id: UUID | None = None
    query: str = Field(default="", max_length=160)
    offset: int = Field(default=0, ge=0, le=200)
    limit: int = Field(default=12, ge=1, le=12)
    depth: int = Field(default=1, ge=1, le=2)

    @model_validator(mode="after")
    def validate_target(self):
        if self.operation in {"entity", "lineage", "quality"} and self.id is None:
            raise ValueError("Select a metadata resource")
        if self.operation == "quality" and self.kind != "table":
            raise ValueError("Quality inspection requires a table")
        return self


class MetadataCall(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tenant: UUID
    email: str
    token: SecretStr | None = None
    query: MetadataQuery


class MetadataCredential(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: SecretStr

    @model_validator(mode="after")
    def validate_token(self):
        token = self.token.get_secret_value()
        if not 20 <= len(token) <= 7000 or any(c.isspace() for c in token):
            raise ValueError("Provide an OpenMetadata access token")
        return self
