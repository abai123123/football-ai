import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app as app_module  # noqa: E402

FINAL = 3869685          # Argentina 3:3 France, World Cup 2022 final
MESSI = 5503
MBAPPE = 3009


@pytest.fixture(scope="session")
def client():
    app_module.app.config["TESTING"] = True
    return app_module.app.test_client()
