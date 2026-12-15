# The icons Phosphor has not got, drawn in its style (16 stroke on a 256 grid, round caps and joins), as a small font
# next to it: app/fonts/PhosphorExtra.ttf. Names are used as `phx-name`.
#   fontforge -lang=py -script scripts/icons-extra/build.py
import json
import math
import os
import fontforge

UPM = 1024
SCALE = UPM / 256
ASCENT = 960
STROKE = 16
FIRST_CODEPOINT = 0xF800
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'app', 'fonts', 'PhosphorExtra.ttf')
MAP_OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'css', 'phosphor-extra.json')


def pt(x, y):
    return (x * SCALE, ASCENT - y * SCALE)


class Path:
    """An open or closed line in svg coordinates (y down)."""

    def __init__(self):
        self.contours = []
        self.current = None

    def move(self, x, y):
        self.current = [('M', x, y)]
        self.contours.append(self.current)
        return self

    def line(self, x, y):
        self.current.append(('L', x, y))
        return self

    def arc(self, cx, cy, radius, start, end):
        """Counter clockwise on the screen is negative: angles in degrees, svg style (y down)."""
        steps = max(2, int(abs(end - start) / 15))
        for step in range(1, steps + 1):
            angle = math.radians(start + (end - start) * step / steps)
            self.current.append(('L', cx + radius * math.cos(angle), cy + radius * math.sin(angle)))
        return self

    def close(self):
        self.current.append(('Z',))
        return self


def rounded_rect(path, left, top, right, bottom, radius):
    path.move(left + radius, top).line(right - radius, top).arc(right - radius, top + radius, radius, -90, 0)
    path.line(right, bottom - radius).arc(right - radius, bottom - radius, radius, 0, 90)
    path.line(left + radius, bottom).arc(left + radius, bottom - radius, radius, 90, 180)
    path.line(left, top + radius).arc(left + radius, top + radius, radius, 180, 270).close()


def z_letter(path, x, y, size):
    path.move(x, y).line(x + size, y).line(x, y + size).line(x + size, y + size)


def sleep(path):
    z_letter(path, 28, 184, 28)
    z_letter(path, 92, 116, 44)
    z_letter(path, 160, 28, 64)


def slash(path):
    path.move(40, 40).line(216, 216)


def phone(path, lock_corner=True):
    # the bottom right corner is left to the lock
    path.move(160, 120).line(160, 48).arc(136, 48, 24, 0, -90).line(72, 24).arc(72, 48, 24, -90, -180)
    path.line(48, 208).arc(72, 208, 24, 180, 90).line(112, 232)


def lock(path, opened):
    rounded_rect(path, 144, 176, 224, 224, 8)
    if opened:
        path.move(160, 176).line(160, 160).arc(184, 160, 24, 180, 270)
    else:
        path.move(160, 176).line(160, 160).arc(184, 160, 24, 180, 360).line(208, 176)


GLYPHS = {
    'zzz': [sleep],
    'zzz-slash': [sleep, slash],
    'device-mobile-lock': [phone, lambda path: lock(path, False)],
    'device-mobile-lock-open': [phone, lambda path: lock(path, True)],
}

font = fontforge.font()
font.encoding = 'UnicodeFull'
font.familyname = font.fullname = font.fontname = 'PhosphorExtra'
font.em = UPM
font.ascent = ASCENT
font.descent = UPM - ASCENT
names = {}
for index, (name, parts) in enumerate(GLYPHS.items()):
    codepoint = FIRST_CODEPOINT + index
    glyph = font.createChar(codepoint, name.replace('-', '_'))
    glyph.width = UPM
    for build in parts:
        path = Path()
        build(path)
        pen = glyph.glyphPen(replace=False)
        for contour in path.contours:
            closed = contour[-1] == ('Z',)
            points = [step for step in contour if step[0] != 'Z']
            pen.moveTo(pt(points[0][1], points[0][2]))
            for step in points[1:]:
                pen.lineTo(pt(step[1], step[2]))
            if closed:
                pen.closePath()
            else:
                pen.endPath()
        pen = None
    glyph.stroke('circular', STROKE * SCALE, 'round', 'round')
    glyph.removeOverlap()
    glyph.correctDirection()
    names[name] = chr(codepoint)
font.generate(OUT)
with open(MAP_OUT, 'w') as handle:
    json.dump(names, handle, indent=4, ensure_ascii=False)
    handle.write('\n')
print('built', list(names))
