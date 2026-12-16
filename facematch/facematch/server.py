import base64
import binascii
import hmac
import json
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from . import config as settings
from . import models
from .compare import compare
from .images import ImageError

STATUS = {
    "malformed": 400,
    "unauthorized": 401,
    "not_found": 404,
    "method_not_allowed": 405,
    "length_required": 411,
    "request_too_large": 413,
    "image_too_large": 413,
    "unsupported_media_type": 415,
    "unsupported_image": 422,
    "image_dimensions": 422,
    "image_undecodable": 422,
    "decode_timeout": 422,
    "busy": 429,
    "internal": 500,
    "not_configured": 503,
}


class Refusal(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def image_bytes(body, name, limit):
    part = body.get(name)
    if not isinstance(part, dict) or not isinstance(part.get("data"), str):
        raise Refusal("malformed")
    text = part["data"]
    if len(text) > limit * 4 // 3 + 4:
        raise Refusal("image_too_large")
    try:
        return base64.b64decode(text, validate=True)
    except (binascii.Error, ValueError):
        raise Refusal("malformed")


def handler(config, model, slots, log):
    class Handler(BaseHTTPRequestHandler):
        server_version = "facematch"
        sys_version = ""
        protocol_version = "HTTP/1.1"

        def log_message(self, *args):
            pass

        def answer(self, status, payload):
            body = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            log(f"{self.command} {self.path.split('?')[0]} {status} {payload.get('error', '')}".rstrip())

        def refuse(self, code):
            self.close_connection = True
            self.answer(STATUS[code], {"error": code})

        def authorised(self):
            sent = self.headers.get("Authorization", "")
            scheme, _, token = sent.partition(" ")
            return scheme == "Bearer" and hmac.compare_digest(token.encode(), config.key)

        def do_GET(self):
            if self.path != "/healthz":
                return self.refuse("not_found")
            self.answer(
                200,
                {
                    "ok": True,
                    "ready": config.ready,
                    "model": model.name,
                    "model_version": model.version,
                },
            )

        def do_POST(self):
            started = time.monotonic()
            try:
                result = self.compare()
            except Refusal as refusal:
                return self.refuse(refusal.code)
            except ImageError as error:
                return self.refuse(error.code)
            except Exception:
                return self.refuse("internal")
            result["milliseconds"] = round((time.monotonic() - started) * 1000)
            self.answer(200, result)

        def compare(self):
            if self.path != "/v1/compare":
                raise Refusal("not_found")
            if not self.authorised():
                raise Refusal("unauthorized")
            if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
                raise Refusal("unsupported_media_type")
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                raise Refusal("length_required")
            if length < 0:
                raise Refusal("length_required")
            if length > config.limits.body_bytes:
                raise Refusal("request_too_large")
            if not config.ready:
                raise Refusal("not_configured")
            raw = self.rfile.read(length)
            try:
                body = json.loads(raw)
            except ValueError:
                raise Refusal("malformed")
            if not isinstance(body, dict):
                raise Refusal("malformed")
            reference = image_bytes(body, "reference", config.limits.image_bytes)
            probe = image_bytes(body, "probe", config.limits.image_bytes)
            if not slots.acquire(blocking=False):
                raise Refusal("busy")
            try:
                return compare(reference, probe, config, model)
            finally:
                slots.release()

        def do_PUT(self):
            self.refuse("method_not_allowed")

        do_DELETE = do_PATCH = do_HEAD = do_OPTIONS = do_PUT

    return Handler


def stderr(line):
    print(line, file=sys.stderr, flush=True)


def build(config, model, log=stderr, workers=2):
    slots = threading.BoundedSemaphore(workers)
    server = ThreadingHTTPServer((config.host, config.port), handler(config, model, slots, log))
    server.daemon_threads = True
    return server


def main():
    try:
        config = settings.load()
        model = models.load(config)
    except settings.ConfigError as error:
        stderr(f"facematch: {error}")
        return 2
    server = build(config, model)
    state = "ready" if config.ready else "refusing comparisons: no threshold and evidence configured"
    stderr(f"facematch: {model.name} {model.version} on {config.host}:{server.server_port}, {state}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0
