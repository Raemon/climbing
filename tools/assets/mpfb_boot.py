# The MakeHuman add-on (MPFB) enabled inside Blender-as-a-module, and its services by name.
# Setup (once per machine): tools/assets/setup.sh
import importlib, os, sys
import bpy, addon_utils

ROOT = os.environ.get('ASSETS_WORK', '/tmp/onsight-assets')
MPFB_SRC = os.path.join(ROOT, 'mpfb2', 'src', 'mpfb')


def boot():
    ext = bpy.utils.user_resource('EXTENSIONS', path='user_default', create=True)
    dst = os.path.join(ext, 'mpfb')
    if not os.path.exists(dst):
        os.symlink(MPFB_SRC, dst)
    addon_utils.enable('bl_ext.user_default.mpfb', default_set=True)


def svc(name, key):
    for m in list(sys.modules):
        if m.endswith(name):
            return getattr(importlib.import_module(m), key)
    raise ImportError(name)


def empty_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
