"""Reconstruct exact RC8-P5 public showcase from ordered, immutable UTF-8 chunks."""
from pathlib import Path
import hashlib
import sys
ROOT = Path(__file__).resolve().parent
CHUNKS = ROOT / 'chunks'
paths = [CHUNKS / 'header.part', *sorted(CHUNKS.glob('asset-*.part')), *sorted(CHUNKS.glob('script-*.part'))]
assert len(paths) == 24, f'Expected 24 chunks, found {len(paths)}'
data = b''.join(p.read_bytes() for p in paths)
expected = '9c72c521620b42702ea09c5811573f268fd93b37f7a9e61f787c965f5ec0c78e'
actual = hashlib.sha256(data).hexdigest()
assert len(data) == 4534312 and actual == expected, f'Artifact integrity mismatch: {len(data)} bytes, SHA256 {actual}'
dest = Path(sys.argv[1])
dest.parent.mkdir(parents=True, exist_ok=True)
dest.write_bytes(data)
print(f'Verified RC8-P5: {len(data)} bytes; SHA-256 {actual}')
