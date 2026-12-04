# Container security and native compatibility

The previous scan detected 53 high package/advisory matches each on Gateway and Voice and two on Console. Review the per-advisory disposition in [Task 13 security](../task13/security.md). The matching Debian source package families include OpenSSL, SQLite, util-linux, systemd, ncurses, file ACL and Perl. Low exposure of unused utilities does not clear the package findings or authorize an exception.

The production-compatible Python build supports a selectable runtime stage through `AXIOS_PYTHON_RUNTIME`. The pinned Docker Hardened Images Python 3.12 candidate uses glibc and matches the existing CPython ABI. Dependencies install in a separate stage, and the runtime does not install a compiler or package manager. The standard images retain the existing updated Debian bases. Keep the hardened candidate explicit until the registry, native tests and security gates pass for the approved artifacts.

The tested Google Distroless Debian 13 Python image runs **Python 3.13.5**. Reusing the current Python 3.12 dependency environments there would cross CPython ABIs. The official 3.12 Alpine image could not resolve the pinned `livekit==1.1.2` binary wheel for musl. Changing Python versions or replacing the native SDK requires a separate compatibility exercise. The Console remains on the selected non-root Node Distroless image. [Distroless Python ABI guidance](https://github.com/GoogleContainerTools/distroless/blob/main/python3/README.md) · [Docker Hardened Image migration](https://docs.docker.com/dhi/migration/migrate-from-doi/)

The first hardened build copied the builder virtualenv. Its executable symlinks pointed to an interpreter location missing in the runtime, producing an import failure. The corrected build copies dependency packages and metadata and launches the selected runtime interpreter. Hardened Gateway then passed native imports and returned HTTP 200 from readiness against restricted PostgreSQL and Redis. Hardened Voice loaded native RTC audio, the Silero ONNX model and the speech provider adapters offline. The separate document and OCR regression passed on the existing isolated parser image. The parser base and permissions are unchanged.

| Scanned image | High | Critical | High with an available fix |
| --- | ---: | ---: | ---: |
| Standard Gateway performance image | 53 | 0 | 0 |
| Hardened Gateway | 22 | 0 | 0 |
| Hardened Voice | 22 | 0 | 0 |
| Distroless Console | 2 | 0 | 0 |

Hardened Python reduced the package matches compared with the previous 53-high images, excluding families of privileged OS utilities. It still reported XML, SQLite, terminal, OpenSSL and related base-library findings. Console retains its two OpenSSL QUIC findings. No selected or alternate image passes the high-severity gate. See [image findings](evidence/image-findings.json) and the CycloneDX inventories for [Gateway](evidence/gateway-hardened.cdx.json), [Voice](evidence/voice-hardened.cdx.json) and [Console](evidence/console.cdx.json).

To reproduce a hardened build, pass the tested runtime value below as `--build-arg AXIOS_PYTHON_RUNTIME=<value>` to `infra/Dockerfile.api` or `services/voice-service/Dockerfile`. Generate a CycloneDX SBOM and full Trivy report for every scanned image. Keep all results, including unfixed packages. [Release scanner](../../infra/release/scan-images.sh)

```text
dhi.io/python:3.12@sha256:f15f781e36b500ea418b45873c1b93327b3adbea5b3e38abbe3987c9fd75ec27
```
