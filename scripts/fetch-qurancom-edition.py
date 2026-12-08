"""Compatibility entry point for the single-session production comparison."""
from pathlib import Path
import subprocess
subprocess.run(['node', str(Path(__file__).with_name('check-quran-foundation.mjs'))], check=True)
