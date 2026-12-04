"""Publish independently measured fixture assertions through the pinned OM SDK."""

import json
from pathlib import Path
from time import time

from metadata.generated.schema.entity.services.connections.metadata.openMetadataConnection import (
    AuthProvider,
    OpenMetadataConnection,
)
from metadata.generated.schema.security.client.openMetadataJWTClientConfig import OpenMetadataJWTClientConfig
from metadata.ingestion.ometa.ometa_api import OpenMetadata
from metadata.ingestion.ometa.mixins.tests_mixin import TestCaseResult

root = Path("/fixture")
token = (root / "om-admin-token").read_text().strip()
rows = json.loads((root / "native-annotation.json").read_text())["measured_postgres_rows"]
metadata = OpenMetadata(OpenMetadataConnection(
    hostPort="http://om-server:8585/api",
    authProvider=AuthProvider.openmetadata,
    securityConfig=OpenMetadataJWTClientConfig(jwtToken=token),
))

for name, expected in (("fixture_expected_rows", 3), ("fixture_failure_example", 999)):
    identifier = "axios_plant.plant_fixture.public.pump_readings." + name
    result = TestCaseResult(
        timestamp=int(time() * 1000),
        testCaseStatus="Success" if rows == expected else "Failed",
        result=f"Observed {rows} rows in the fixture. Expected {expected}.",
        testResultValue=[{"name": "rowCount", "value": str(rows)}],
    )
    metadata.add_test_case_results(result, identifier)
    print(f"{name}: {result.testCaseStatus.value}")
