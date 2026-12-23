"""Reads the text of a QR code from its squares, with nothing but Python.

The check uses it to read a code straight off the page, square by square, so what it then verifies is what a camera
would have been shown. It reads undamaged codes at error correction level L whose text is in alphanumeric mode: the
codes this app draws. It corrects no errors, because squares read from the page have none.

    rows = [[True, False, ...], ...]   # the code alone, without its quiet border
    text = read(rows)
"""
from __future__ import annotations

from math import ceil

ALPHANUMERIC = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:"
# Error correction codewords in each block, and the number of blocks, at level L for versions 1 to 40 (ISO/IEC 18004).
ECC_L = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28,
         28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
BLOCKS_L = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8,
            8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25]
MASKS = [
    lambda x, y: (x + y) % 2 == 0,
    lambda x, y: y % 2 == 0,
    lambda x, y: x % 3 == 0,
    lambda x, y: (x + y) % 3 == 0,
    lambda x, y: (x // 3 + y // 2) % 2 == 0,
    lambda x, y: x * y % 2 + x * y % 3 == 0,
    lambda x, y: (x * y % 2 + x * y % 3) % 2 == 0,
    lambda x, y: ((x + y) % 2 + x * y % 3) % 2 == 0,
]


def _format(rows):
    """The fifteen format bits beside the top left corner: the error correction level and the mask."""
    size = len(rows)
    places = [(8, i) for i in range(6)] + [(8, 7), (8, 8), (7, 8)] + [(14 - i, 8) for i in range(9, 15)]
    bits = sum(rows[y][x] << i for i, (x, y) in enumerate(places)) ^ 0x5412
    data = bits >> 10
    remainder = data
    for _ in range(10):
        remainder = (remainder << 1) ^ ((remainder >> 9) * 0x537)
    if (data << 10 | remainder) != bits:
        raise ValueError("The format bits do not check out")
    # The second copy must agree, or these are not the squares of one code.
    again = [(size - 1 - i, 8) for i in range(8)] + [(8, size - 15 + i) for i in range(8, 15)]
    if sum(rows[y][x] << i for i, (x, y) in enumerate(again)) ^ 0x5412 != bits:
        raise ValueError("The two copies of the format bits differ")
    return data >> 3, data & 7


def _alignment(version, size):
    if version == 1:
        return []
    count = version // 7 + 2
    step = 26 if version == 32 else ceil((version * 4 + 4) / (count * 2 - 2)) * 2
    places = [6]
    at = size - 7
    while len(places) < count:
        places.insert(1, at)
        at -= step
    return places


def _fixed(version, size):
    """True for every square that is part of the code's furniture and carries no data."""
    fixed = [[False] * size for _ in range(size)]

    def mark(x0, y0, x1, y1):
        for y in range(max(0, y0), min(size, y1 + 1)):
            for x in range(max(0, x0), min(size, x1 + 1)):
                fixed[y][x] = True

    mark(0, 6, size - 1, 6)
    mark(6, 0, 6, size - 1)
    for x, y in ((3, 3), (size - 4, 3), (3, size - 4)):
        mark(x - 4, y - 4, x + 4, y + 4)
    places = _alignment(version, size)
    last = len(places) - 1
    for i, x in enumerate(places):
        for j, y in enumerate(places):
            if (i, j) not in ((0, 0), (0, last), (last, 0)):
                mark(x - 2, y - 2, x + 2, y + 2)
    mark(0, 8, 8, 8)
    mark(8, 0, 8, 8)
    mark(size - 8, 8, size - 1, 8)
    mark(8, size - 8, 8, size - 1)
    if version >= 7:
        mark(size - 11, 0, size - 9, 5)
        mark(0, size - 11, 5, size - 9)
    return fixed


def read(rows) -> str:
    size = len(rows)
    version = (size - 17) // 4
    if size != version * 4 + 17 or not 1 <= version <= 40 or any(len(row) != size for row in rows):
        raise ValueError("Not the squares of a QR code")
    level, mask = _format(rows)
    if level != 1:
        raise ValueError("Only level L codes are read here")
    fixed = _fixed(version, size)
    masked = MASKS[mask]

    bits = []
    right = size - 1
    while right >= 1:
        if right == 6:
            right = 5
        upward = ((right + 1) & 2) == 0
        for vertical in range(size):
            y = size - 1 - vertical if upward else vertical
            for x in (right, right - 1):
                if not fixed[y][x]:
                    bits.append(bool(rows[y][x]) != masked(x, y))
        right -= 2
    codewords = [sum(bit << (7 - i) for i, bit in enumerate(bits[at:at + 8])) for at in range(0, len(bits) - 7, 8)]

    blocks, ecc = BLOCKS_L[version - 1], ECC_L[version - 1]
    short = len(codewords) // blocks
    shorter = blocks - len(codewords) % blocks
    held = [[] for _ in range(blocks)]
    taken = iter(codewords)
    for i in range(short - ecc + 1):
        for j in range(blocks):
            if i < short - ecc or j >= shorter:
                held[j].append(next(taken))
    stream = "".join(format(codeword, "08b") for block in held for codeword in block)

    at = 0

    def take(count):
        nonlocal at
        if at + count > len(stream):
            raise ValueError("The code ends early")
        at += count
        return int(stream[at - count:at], 2)

    text = ""
    while len(stream) - at >= 4:
        mode = take(4)
        if mode == 0:
            break
        if mode != 2:
            raise ValueError("Only alphanumeric text is read here")
        left = take(9 if version <= 9 else 11 if version <= 26 else 13)
        while left >= 2:
            pair = take(11)
            if pair >= 45 * 45:
                raise ValueError("Not alphanumeric text")
            text += ALPHANUMERIC[pair // 45] + ALPHANUMERIC[pair % 45]
            left -= 2
        if left:
            single = take(6)
            if single >= 45:
                raise ValueError("Not alphanumeric text")
            text += ALPHANUMERIC[single]
    return text
