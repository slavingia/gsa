"""A second, independent checker for a sealed-income answer, in plain Python with no packages.

It shares no code with the app. It rebuilds the generators from their labels, checks Login.gov's ES256 signature on
the seal, and verifies the range proof, following expo/SEALED.md. scripts/check_web.py runs it on the code the wallet
puts on screen.

    python3 scripts/sealed_verify.py ANSWER QUESTION KEYS.json [UNIX_TIME]

KEYS.json is what GET /api/sealed_facts/keys returns: {"issuer": "...", "keys": [{"kid", "kty", "crv", "x", "y"}]}.
"""
from __future__ import annotations

import base64
import hashlib
import json
import sys
import time

P = 0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF
Q = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
B = 0x5AC635D8AA3A93E7B3EBBD55769886BC651D06B0CC53B0F63BCE3C3E27D2604B
GX = 0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296
GY = 0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5
BITS = 32
ROUNDS = 5
DOMAIN = "login.gov sealed fact v1"
LIFETIME = 30 * 86400
ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:"
# The statuses Login.gov signs for each fact, then the listed questions: who asks, why, about which fact and year,
# the fixed limit, and whether "yes" means under it. A yes-or-no fact is sealed as 1 or 0 and asked with a limit of 1.
FACTS = {"agi": ("single", "joint"), "ssa_earnings": ("current",), "va_rating": ("current",), "medicare_b": ("current",), "medicaid_ut": ("current",)}
PROGRAMS = [
    ("Marshall White Center", "Marshall White Center scholarship", "agi", 2025, 46772),
    ("Apartment manager", "HOME apartment income review", "ssa_earnings", 2025, 52401),
    ("County office", "Veteran property tax exemption", "va_rating", 2026, 10),
    ("Medigap insurer", "Medigap application", "medicare_b", 2026, 1),
    ("Phone company", "Lifeline phone discount", "medicaid_ut", 2026, 1),
]
YES_UNDER = {"agi": True, "ssa_earnings": True, "va_rating": False, "medicare_b": False, "medicaid_ut": False}
ZERO = (0, 1, 0)


def sha(data: bytes) -> bytes:
    return hashlib.sha256(data).digest()


# Points are Jacobian triples (X, Y, Z) on y² = x³ − 3x + b. Z = 0 is the point at infinity.
def double(point):
    x, y, z = point
    if not z or not y:
        return ZERO
    s = 4 * x * y * y % P
    m = 3 * (x - z * z) * (x + z * z) % P
    nx = (m * m - 2 * s) % P
    return nx, (m * (s - nx) - 8 * pow(y, 4, P)) % P, 2 * y * z % P


def add(a, b):
    if not a[2]:
        return b
    if not b[2]:
        return a
    x1, y1, z1 = a
    x2, y2, z2 = b
    u1, u2 = x1 * z2 * z2 % P, x2 * z1 * z1 % P
    s1, s2 = y1 * pow(z2, 3, P) % P, y2 * pow(z1, 3, P) % P
    if u1 == u2:
        return double(a) if s1 == s2 else ZERO
    h, r = (u2 - u1) % P, (s2 - s1) % P
    nx = (r * r - pow(h, 3, P) - 2 * u1 * h * h) % P
    return nx, (r * (u1 * h * h - nx) - s1 * pow(h, 3, P)) % P, h * z1 * z2 % P


def times(point, scalar):
    scalar %= Q
    out = ZERO
    while scalar:
        if scalar & 1:
            out = add(out, point)
        point = double(point)
        scalar >>= 1
    return out


def total(points, scalars):
    out = ZERO
    for point, scalar in zip(points, scalars, strict=True):
        out = add(out, times(point, scalar))
    return out


def affine(point):
    x, y, z = point
    if not z:
        raise ValueError("the point at infinity has no encoding")
    inverse = pow(z, -1, P)
    return x * inverse * inverse % P, y * pow(inverse, 3, P) % P


def encode(point) -> bytes:
    x, y = affine(point)
    return bytes([2 + (y & 1)]) + x.to_bytes(32, "big")


def decode(data: bytes):
    if len(data) != 33 or data[0] not in (2, 3):
        raise ValueError("not a compressed point")
    x = int.from_bytes(data[1:], "big")
    if x >= P:
        raise ValueError("x is not a field element")
    square = (pow(x, 3, P) - 3 * x + B) % P
    y = pow(square, (P + 1) // 4, P)
    if y * y % P != square:
        raise ValueError("not on the curve")
    return x, y if y & 1 == data[0] & 1 else P - y, 1


def generator(label: str):
    counter = 0
    while True:
        x = sha(f"{DOMAIN} {label} {counter}".encode())
        counter += 1
        try:
            return decode(b"\x02" + x)
        except ValueError:
            continue


G = (GX, GY, 1)
H = generator("H")
U = generator("U")
GS = [generator(f"G{i}") for i in range(BITS)]
HS = [generator(f"H{i}") for i in range(BITS)]


class Transcript:
    def __init__(self, label: str):
        self.state = sha(label.encode())

    def absorb(self, tag: str, data: bytes):
        name = tag.encode()
        self.state = sha(self.state + len(name).to_bytes(4, "big") + name + len(data).to_bytes(4, "big") + data)

    def challenge(self, tag: str) -> int:
        name = tag.encode()
        wide = sha(self.state + name + b"\x00") + sha(self.state + name + b"\x01")
        self.state = sha(self.state + name + b"\x02")
        value = int.from_bytes(wide, "big") % Q
        if not value:
            raise ValueError("zero challenge")
        return value


def scalar(data: bytes) -> int:
    value = int.from_bytes(data, "big")
    if len(data) != 32 or value >= Q:
        raise ValueError("not a scalar")
    return value


def verify_range(sealed, proof: bytes, context: bytes) -> bool:
    """Whether the proof shows the sealed number is between 0 and 2^32 − 1, for this context."""
    if len(proof) != 33 * (4 + 2 * ROUNDS) + 32 * 5:
        return False
    at = 0

    def take(count):
        nonlocal at
        at += count
        return proof[at - count:at]

    a_point, s_point, t1, t2 = (decode(take(33)) for _ in range(4))
    t_hat, tau_x, mu = (scalar(take(32)) for _ in range(3))
    folds = [(decode(take(33)), decode(take(33))) for _ in range(ROUNDS)]
    a, b = scalar(take(32)), scalar(take(32))

    transcript = Transcript(f"{DOMAIN} range {BITS}")
    transcript.absorb("context", context)
    transcript.absorb("V", encode(sealed))
    transcript.absorb("A", encode(a_point))
    transcript.absorb("S", encode(s_point))
    y, z = transcript.challenge("y"), transcript.challenge("z")
    transcript.absorb("T1", encode(t1))
    transcript.absorb("T2", encode(t2))
    x = transcript.challenge("x")
    for tag, value in (("t", t_hat), ("taux", tau_x), ("mu", mu)):
        transcript.absorb(tag, value.to_bytes(32, "big"))
    w = transcript.challenge("w")
    us = []
    for left, right in folds:
        transcript.absorb("L", encode(left))
        transcript.absorb("R", encode(right))
        us.append(transcript.challenge("u"))

    zz = z * z % Q
    ys = [pow(y, i, Q) for i in range(BITS)]
    twos = [pow(2, i, Q) for i in range(BITS)]
    delta = ((z - zz) * sum(ys) - zz * z * sum(twos)) % Q
    first = total([G, H, sealed, t1, t2], [t_hat - delta, tau_x, -zz, -x, -x * x])
    if first[2]:
        return False

    y_inverse = pow(y, -1, Q)
    points = [a_point, s_point, H, U]
    scalars = [1, x, -mu, w * (t_hat - a * b)]
    for i in range(BITS):
        s = 1
        for round_number, u in enumerate(us):
            s = s * (u if (i >> (ROUNDS - 1 - round_number)) & 1 else pow(u, -1, Q)) % Q
        points += [GS[i], HS[i]]
        scalars += [-z - a * s, z + pow(y_inverse, i, Q) * (zz * twos[i] - b * pow(s, -1, Q))]
    for (left, right), u in zip(folds, us):
        points += [left, right]
        scalars += [u * u, pow(u, -2, Q)]
    return not total(points, scalars)[2]


def verify_es256(key: dict, message: bytes, signature: bytes) -> bool:
    if len(signature) != 64:
        return False
    r, s = int.from_bytes(signature[:32], "big"), int.from_bytes(signature[32:], "big")
    if not 0 < r < Q or not 0 < s < Q:
        return False
    x, y = (int.from_bytes(unb64(key[name], 32), "big") for name in ("x", "y"))
    if (y * y - pow(x, 3, P) + 3 * x - B) % P:
        return False
    inverse = pow(s, -1, Q)
    e = int.from_bytes(sha(message), "big")
    point = total([G, (x, y, 1)], [e * inverse, r * inverse])
    return bool(point[2]) and affine(point)[0] % Q == r


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def unb64(text, length=None) -> bytes:
    if not isinstance(text, str) or any(c not in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_" for c in text):
        raise ValueError("not base64url")
    data = base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))
    if b64(data) != text or (length is not None and len(data) != length):
        raise ValueError("not canonical base64url")
    return data


def decode45(text: str) -> bytes:
    if len(text) % 3 == 1:
        raise ValueError("invalid length")
    digits = [ALPHABET.index(c) for c in text]
    out = bytearray()
    for i in range(0, len(digits), 3):
        group = digits[i:i + 3]
        value = sum(digit * 45 ** place for place, digit in enumerate(group))
        if value > (0xFFFF if len(group) == 3 else 0xFF):
            raise ValueError("invalid group")
        out += value.to_bytes(2 if len(group) == 3 else 1, "big")
    return bytes(out)


def encode45(data: bytes) -> str:
    out = ""
    for i in range(0, len(data), 2):
        pair = data[i:i + 2]
        value = int.from_bytes(pair, "big")
        for _ in range(len(pair) + 1):
            out += ALPHABET[value % 45]
            value //= 45
    return out


def compact(value) -> str:
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False)


def whole(value) -> bool:
    return type(value) is int and abs(value) <= 2 ** 53 - 1


def read_ask(question: str) -> dict:
    if not question.startswith("LGR1:"):
        raise ValueError("not a question")
    given = json.loads(decode45(question[5:]).decode("utf-8", "strict"))
    ask = {name: given.get(name) for name in ("v", "verifier", "purpose", "fact", "year", "limit", "nonce", "iat")}
    if question != "LGR1:" + encode45(compact(ask).encode()) or type(ask["v"]) is not int or ask["v"] != 1 or ask["fact"] not in FACTS:
        raise ValueError("not a canonical question")
    if not whole(ask["iat"]) or len(unb64(ask["nonce"], 16)) != 16:
        raise ValueError("not a canonical question")
    if (ask["verifier"], ask["purpose"], ask["fact"], ask["year"], ask["limit"]) not in PROGRAMS:
        raise ValueError("not a listed question")
    return ask


def check(answer: str, question: str, trust: dict, now: int | None = None):
    """Returns what the checker learns, or the name of the refusal: invalid, mismatch, untrusted or expired."""
    now = int(time.time()) if now is None else now
    try:
        ask = read_ask(question)
        if not answer.startswith("LGP1:") or len(answer) > 2400:
            return "invalid"
        data = decode45(answer[5:])
        if data[0] != 1 or data[1] > 1:
            return "invalid"
        under = data[1] == 1
        if b64(data[2:18]) != ask["nonce"]:
            return "mismatch"
        at = 19 + data[18]
        kid = data[19:at].decode("utf-8", "strict")
        length = int.from_bytes(data[at:at + 2], "big")
        body, signature, proof = data[at + 2:at + 2 + length], data[at + 2 + length:at + 66 + length], data[at + 66 + length:]
        if len(body) != length or len(signature) != 64 or len(proof) != 622:
            return "invalid"
        given = json.loads(body.decode("utf-8", "strict"))
        claims = {name: given.get(name) for name in ("iss", "fact", "year", "status", "seal", "iat", "exp")}
        if body.decode() != compact(claims) or not isinstance(claims["iss"], str) or claims["fact"] not in FACTS:
            return "invalid"
        if claims["status"] not in FACTS[claims["fact"]] or not all(whole(claims[name]) for name in ("year", "iat", "exp")):
            return "invalid"
        if claims["iat"] < 0 or claims["iat"] % 86400 or claims["exp"] != claims["iat"] + LIFETIME:
            return "invalid"
        sealed = decode(unb64(claims["seal"], 33))
        header = b64(compact({"alg": "ES256", "typ": "sealed-fact+jwt", "kid": kid}).encode())
        signing_input = header + "." + b64(body)
        key = next((k for k in trust["keys"] if k.get("kid") == kid and k.get("kty") == "EC" and k.get("crv") == "P-256"), None)
        if not key or not verify_es256(key, signing_input.encode(), signature) or claims["iss"] != trust["issuer"]:
            return "untrusted"
        if claims["fact"] != ask["fact"] or claims["year"] != ask["year"]:
            return "mismatch"
        if claims["iat"] > now:
            return "invalid"
        if claims["exp"] <= now:
            return "expired"
        if under:
            gap = total([G, sealed], [ask["limit"] - 1, -1])
        else:
            gap = total([sealed, G], [1, -ask["limit"]])
        q, t = question.encode(), signing_input.encode()
        context = b"LGP1:" + len(q).to_bytes(4, "big") + q + len(t).to_bytes(4, "big") + t + bytes([1 if under else 0])
        if not verify_range(gap, proof, context):
            return "invalid"
        return {
            "under": under, "yes": under == YES_UNDER[ask["fact"]], "fact": ask["fact"], "verifier": ask["verifier"], "purpose": ask["purpose"], "limit": ask["limit"],
            "year": claims["year"], "status": claims["status"], "iat": claims["iat"], "exp": claims["exp"],
        }
    except (ValueError, KeyError, IndexError, TypeError):
        return "invalid"


GENERATORS = {
    "H": "02616810cc97fa3092580e6b565f04d553da4cce08a39a60c37a7be9c0ee7bf95a",
    "U": "02804087e9d43dcb7572c97558ba6f0127f151f57c5ca0a705d81910319a97005a",
    "G0": "02dfc62af7f35a08ae91a5a49192e75220c37f629b8cf888d36fecd8ae7c5f12e9",
    "H31": "02030109ef683dc39809d93a86c9cad5854fe67526faae57a7a0fbd952bcaa80c4",
}
for _label, _expected in GENERATORS.items():
    assert encode(generator(_label)).hex() == _expected, _label


if __name__ == "__main__":
    if len(sys.argv) not in (4, 5):
        sys.exit(__doc__)
    with open(sys.argv[3], encoding="utf-8") as file:
        result = check(sys.argv[1], sys.argv[2], json.load(file), int(sys.argv[4]) if len(sys.argv) == 5 else None)
    print(json.dumps(result))
    sys.exit(0 if isinstance(result, dict) else 1)
