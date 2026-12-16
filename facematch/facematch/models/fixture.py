import math

from . import Face

GRID = 8
FLAT = 6.0


def grid(picture):
    width, height, rgb = picture.width, picture.height, picture.rgb
    cells = []
    for row in range(GRID):
        top, bottom = row * height // GRID, (row + 1) * height // GRID
        for column in range(GRID):
            left, right = column * width // GRID, (column + 1) * width // GRID
            total = 0
            count = 0
            for y in range(top, bottom, 2):
                start = (y * width + left) * 3
                for index in range(start, start + (right - left) * 3, 6):
                    total += rgb[index] + rgb[index + 1] + rgb[index + 2]
                    count += 3
            cells.append(total / count if count else 0.0)
    return cells


class Fixture:
    name = "fixture"
    version = "not-a-face-model"

    def find(self, picture):
        cells = grid(picture)
        mean = sum(cells) / len(cells)
        centred = [cell - mean for cell in cells]
        spread = math.sqrt(sum(value * value for value in centred) / len(centred))
        if spread < FLAT:
            return None
        length = math.sqrt(sum(value * value for value in centred))
        embedding = tuple(value / length for value in centred)
        return Face(embedding=embedding, box=(0, 0, picture.width, picture.height), confidence=None)

    def score(self, reference, probe):
        return sum(a * b for a, b in zip(reference.embedding, probe.embedding))
