import os
from dataclasses import dataclass


class ConfigError(Exception):
    pass


@dataclass(frozen=True)
class Limits:
    body_bytes: int = 12 * 1024 * 1024
    image_bytes: int = 4 * 1024 * 1024
    min_side: int = 96
    max_side: int = 4096
    max_pixels: int = 8_000_000
    decode_seconds: float = 5.0
    model_side: int = 640


@dataclass(frozen=True)
class Config:
    key: bytes
    host: str
    port: int
    model: str
    model_path: str | None
    detector_path: str | None
    threshold: float | None
    threshold_evidence: str | None
    allow_fixture: bool
    limits: Limits

    @property
    def ready(self):
        return self.threshold is not None and bool(self.threshold_evidence)


def number(env, name, default, kind):
    raw = env.get(name)
    if raw is None or raw == "":
        return default
    try:
        value = kind(raw)
    except ValueError:
        raise ConfigError(f"{name} is not a number")
    if value <= 0:
        raise ConfigError(f"{name} must be above zero")
    return value


def read_key(env):
    path = env.get("FACEMATCH_KEY_FILE")
    if path:
        with open(path, "rb") as handle:
            key = handle.read().strip()
    else:
        key = env.get("FACEMATCH_KEY", "").encode()
    if len(key) < 32:
        raise ConfigError("FACEMATCH_KEY or FACEMATCH_KEY_FILE must hold at least 32 characters")
    return key


def read_threshold(env):
    raw = env.get("FACEMATCH_THRESHOLD")
    if raw is None or raw == "":
        return None
    try:
        return float(raw)
    except ValueError:
        raise ConfigError("FACEMATCH_THRESHOLD is not a number")


def load(env=None, service=True):
    env = os.environ if env is None else env
    defaults = Limits()
    limits = Limits(
        body_bytes=number(env, "FACEMATCH_MAX_BODY_BYTES", defaults.body_bytes, int),
        image_bytes=number(env, "FACEMATCH_MAX_IMAGE_BYTES", defaults.image_bytes, int),
        min_side=number(env, "FACEMATCH_MIN_SIDE", defaults.min_side, int),
        max_side=number(env, "FACEMATCH_MAX_SIDE", defaults.max_side, int),
        max_pixels=number(env, "FACEMATCH_MAX_PIXELS", defaults.max_pixels, int),
        decode_seconds=number(env, "FACEMATCH_DECODE_SECONDS", defaults.decode_seconds, float),
        model_side=number(env, "FACEMATCH_MODEL_SIDE", defaults.model_side, int),
    )
    return Config(
        key=read_key(env) if service else b"",
        host=env.get("FACEMATCH_HOST", "127.0.0.1"),
        port=number(env, "FACEMATCH_PORT", 8795, int),
        model=env.get("FACEMATCH_MODEL", ""),
        model_path=env.get("FACEMATCH_MODEL_PATH") or None,
        detector_path=env.get("FACEMATCH_DETECTOR_PATH") or None,
        threshold=read_threshold(env),
        threshold_evidence=(env.get("FACEMATCH_THRESHOLD_EVIDENCE") or "").strip() or None,
        allow_fixture=env.get("FACEMATCH_ALLOW_FIXTURE") == "1",
        limits=limits,
    )
