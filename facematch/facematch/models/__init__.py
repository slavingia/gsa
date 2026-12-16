import importlib
from dataclasses import dataclass

from ..config import ConfigError

ADAPTERS = {"sface": ".sface"}
FIXTURE = "fixture"


@dataclass(frozen=True)
class Face:
    embedding: tuple
    box: tuple
    confidence: float | None


def load(config):
    if config.model == FIXTURE:
        if not config.allow_fixture:
            raise ConfigError("the fixture model is for tests and needs FACEMATCH_ALLOW_FIXTURE=1")
        from .fixture import Fixture

        return Fixture()
    if config.model not in ADAPTERS:
        raise ConfigError("FACEMATCH_MODEL must be one of: " + ", ".join(sorted(ADAPTERS)))
    module = importlib.import_module(ADAPTERS[config.model], __name__)
    return module.build(config)
