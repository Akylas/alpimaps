# Native copies of the Phosphor icons the system draws itself (app bar buttons, menus, bottom bars): an Android vector
# drawable and an iOS template image, so they follow the theme tint and stay sharp. Not needed for an icon in a label.
# The icons are the ones the code names `res://ph_name` (regular), `res://phf_name` (fill) or `res://phx_name` (extra):
# write the name in the code, then run
#   python3 scripts/native-icons/build.py
# (needs fontTools; the generated files are committed, the build does not run this)
import json
import os
import re
import shutil

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
PHOSPHOR = os.path.join(ROOT, 'node_modules', '@phosphor-icons', 'web', 'src')
ANDROID_OUT = os.path.join(ROOT, 'App_Resources', 'Android', 'src', 'main', 'res', 'drawable')
IOS_OUT = os.path.join(ROOT, 'App_Resources', 'iOS', 'Assets.xcassets')
# the glyphs are drawn y up on a 1024 em, the icon box starting 960 above the baseline
EM = 1024
ASCENT = 960
# Android system drawables the app bar and its search draw: replaced by the Phosphor ones, so the bar is one weight
ANDROID_OVERRIDES = {
    'abc_ic_search_api_material': ('ph', 'magnifying_glass'),
    'abc_ic_ab_back_material': ('ph', 'arrow_left'),
    'abc_ic_clear_material': ('ph', 'x'),
    'abc_ic_menu_overflow_material': ('ph', 'dots_three_vertical'),
}
USE = re.compile(r"res://(phf|phx|ph)_([a-z0-9_]+)")
PREFIX = 'ph_'


def codepoints(style, selector):
    css = open(os.path.join(PHOSPHOR, style, 'style.css')).read()
    pattern = r'%s\.ph-([a-z0-9-]+):before\s*\{\s*content:\s*"\\([0-9a-f]+)"' % selector
    return {name: int(code, 16) for name, code in re.findall(pattern, css)}


SOURCES = {
    'ph': (os.path.join(PHOSPHOR, 'regular', 'Phosphor.ttf'), codepoints('regular', r'\.ph')),
    'phf': (os.path.join(PHOSPHOR, 'fill', 'Phosphor-Fill.ttf'), codepoints('fill', r'\.ph-fill')),
    'phx': (
        os.path.join(ROOT, 'app', 'fonts', 'PhosphorExtra.ttf'),
        {name: ord(char) for name, char in json.load(open(os.path.join(ROOT, 'css', 'phosphor-extra.json'))).items()},
    ),
}


def used_icons():
    found = set()
    for folder in ('app', 'tools/app'):
        for base, _, files in os.walk(os.path.join(ROOT, folder)):
            for name in files:
                if name.endswith(('.ts', '.svelte', '.js')):
                    found.update(USE.findall(open(os.path.join(base, name), errors='ignore').read()))
    return sorted(found)


def glyph_path(family, name):
    path, names = SOURCES[family]
    code = names.get(name.replace('_', '-'))
    if code is None:
        raise SystemExit('no icon %s_%s' % (family, name))
    font = TTFont(path)
    glyphs = font.getGlyphSet()
    pen = SVGPathPen(glyphs)
    glyphs[font.getBestCmap()[code]].draw(pen)
    return pen.getCommands()


def android(resource, data):
    xml = f'''<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:tint="?attr/colorControlNormal"
    android:viewportWidth="{EM}"
    android:viewportHeight="{EM}">
    <group android:scaleY="-1" android:translateY="{ASCENT}">
        <path android:fillColor="#FF000000" android:pathData="{data}" />
    </group>
</vector>
'''
    open(os.path.join(ANDROID_OUT, resource + '.xml'), 'w').write(xml)


def ios(resource, data):
    folder = os.path.join(IOS_OUT, resource + '.imageset')
    shutil.rmtree(folder, ignore_errors=True)
    os.makedirs(folder)
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 {EM} {EM}"><g transform="translate(0 {ASCENT}) scale(1 -1)"><path fill="#000" d="{data}"/></g></svg>
'''
    open(os.path.join(folder, resource + '.svg'), 'w').write(svg)
    contents = {
        'images': [{'filename': resource + '.svg', 'idiom': 'universal'}],
        'info': {'author': 'xcode', 'version': 1},
        'properties': {'preserves-vector-representation': True, 'template-rendering-intent': 'template'},
    }
    json.dump(contents, open(os.path.join(folder, 'Contents.json'), 'w'), indent=2)


def clean(directory, suffix):
    for name in os.listdir(directory):
        if (name.startswith(PREFIX) or name[: -len(suffix)] in ANDROID_OVERRIDES) and name.endswith(suffix):
            path = os.path.join(directory, name)
            shutil.rmtree(path) if os.path.isdir(path) else os.remove(path)


if __name__ == '__main__':
    icons = used_icons()
    clean(ANDROID_OUT, '.xml')
    clean(IOS_OUT, '.imageset')
    for family, name in icons:
        # one resource name: ph_share_network, phf_heart, phx_zzz
        resource = '%s_%s' % (family, name)
        data = glyph_path(family, name)
        android(resource, data)
        ios(resource, data)
    for resource, (family, name) in ANDROID_OVERRIDES.items():
        android(resource, glyph_path(family, name))
    print('%d icons: %s' % (len(icons), ', '.join('%s_%s' % icon for icon in icons)))
