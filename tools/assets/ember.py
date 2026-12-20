# Ember, built in Blender: a MakeHuman body (CC0) made her own, dressed for the crag, rigged for the game.
#   /tmp/onsight-assets/venv/bin/python tools/assets/ember.py [out.glb]
import os, sys, math, time
sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mpfb_boot import boot, svc, empty_scene

T0 = time.time()
log = lambda *a: print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)
OUT = sys.argv[-1] if sys.argv[-1].endswith('.glb') else os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'ember.glb')

empty_scene()
boot()
HumanService = svc('mpfb.services.humanservice', 'HumanService')
TargetService = svc('mpfb.services.targetservice', 'TargetService')
AssetService = svc('mpfb.services.assetservice', 'AssetService')
HOP = svc('mpfb.entities.objectproperties', 'HumanObjectProperties')

# ---- the body: a woman in her late twenties, lean and strong, a climber's shoulders
body = HumanService.create_human()
for k, v in {'gender': 0.0, 'age': 0.55, 'muscle': 0.68, 'weight': 0.42, 'height': 0.5, 'proportions': 0.75,
             'caucasian': 1.0, 'african': 0.0, 'asian': 0.0}.items():
    HOP.set_value(k, v, entity_reference=body)
TargetService.reapply_macro_details(body)
log('body', len(body.data.vertices))

skin = AssetService.find_asset_absolute_path('young_caucasian_female.mhmat', asset_subdir='skins')
HumanService.set_character_skin(skin, body, skin_type='GAMEENGINE')
# the skeleton before anything is added, so that each asset is weighted to it as it comes
rig = HumanService.add_builtin_rig(body, 'game_engine')
log('rig', rig.name, len(rig.data.bones), 'bones')
for sub, f, kind in [('eyes', 'low-poly.mhclo', 'Eyes'), ('eyebrows', 'eyebrow010.mhclo', 'Eyebrows'),
                     ('eyelashes', 'eyelashes02.mhclo', 'Eyelashes'), ('hair', 'ponytail01.mhclo', 'Hair')]:
    p = AssetService.find_asset_absolute_path(f, asset_subdir=sub)
    if p: HumanService.add_mhclo_asset(p, body, asset_type=kind, material_type='GAMEENGINE')
    log(kind, 'ok' if p else 'MISSING')
# ---- sportswear under it all (MakeHuman's own, CC0): tights and a crop top, and worn trail shoes
for sub, f in [('clothes', 'female_sportsuit01.mhclo'), ('clothes', 'shoes02.mhclo')]:
    p = AssetService.find_asset_absolute_path(f, asset_subdir=sub)
    HumanService.add_mhclo_asset(p, body, asset_type='Clothes', material_type='GAMEENGINE')
    log(f, 'ok')

import bmesh
from mathutils import Vector
# the sportsuit's top would show through the jacket: only its tights are kept
for o in bpy.data.objects:
    if o.type == 'MESH' and 'sportsuit' in o.name:
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > 0.93], context='VERTS')
        bm.to_mesh(o.data); bm.free()
        log('tights only', o.name, len(o.data.vertices))
rig.data.pose_position = 'REST'
# the whole skin to cut from: the clothes' masks (skin hidden under them) set aside while it is read
masks = [m for m in body.modifiers if m.type == 'MASK' and m.name != 'Hide helpers']
for m in masks:
    m.show_viewport = False
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
skin_me = bpy.data.meshes.new_from_object(body.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
for m in masks:
    m.show_viewport = True
log('skin to cut from', len(skin_me.vertices), 'masks', [m.name for m in masks])
names = {g.index: g.name for g in body.vertex_groups}
def bones_of(v):
    return {names[g.group]: g.weight for g in v.groups if names[g.group] in rig.data.bones}
bone_at = lambda n: rig.matrix_world @ rig.data.bones[n].head_local


from mathutils.bvhtree import BVHTree
skin_tree = BVHTree.FromPolygons([v.co.copy() for v in skin_me.vertices], [tuple(p.vertices) for p in skin_me.polygons])
# the skin as down sees it: small shapes (a nipple, a collarbone) smoothed away, for the stand-off after quilting
_soft = bmesh.new(); _soft.from_mesh(skin_me)
for _ in range(12):
    bmesh.ops.smooth_vert(_soft, verts=_soft.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
soft_tree = BVHTree.FromBMesh(_soft)


def stand_off(bm, least, rounds=6, smooth=0.5):
    """Smooth the garment toward a taut shell, then push every point back out to `least` (metres) off the skin:
    down bridges the hollows a skin-tight cloth would follow."""
    for _ in range(rounds):
        if smooth:
            bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=smooth, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        for v in bm.verts:
            hit, n, _, _ = skin_tree.find_nearest(v.co)
            if hit is None:
                continue
            d = (v.co - hit).dot(n)
            want = least(v)
            if d < want:
                v.co = hit + n * want


def puff_out(bm, least, soften=14, taubin=22):
    """Each point moved straight out along the skin's normal, smoothed over its neighbours so the shell rounds over
    the hollows without folding, then smoothed without shrinking (Taubin: a step in, a step back out)."""
    nb = {v: [e.other_vert(v) for e in v.link_edges] for v in bm.verts}
    n = {v: v.normal.copy() for v in bm.verts}
    for _ in range(soften):
        n = {v: (n[v] + sum((n[u] for u in nb[v]), Vector())).normalized() for v in bm.verts}
    for v in bm.verts:
        v.co += n[v] * least(v)
    for _ in range(taubin):
        for k in (0.5, -0.53):
            mean = {v: sum((u.co for u in nb[v]), Vector()) / len(nb[v]) for v in bm.verts if nb[v] and not v.is_boundary}
            for v, m in mean.items():
                v.co += (m - v.co) * k


def garment(name, keep, least, rounds=6, edge=None):
    """A garment cut from the skin where keep(co, weights) holds, standing least(co, weights) off it."""
    bm = bmesh.new()
    bm.from_mesh(skin_me)
    bm.verts.ensure_lookup_table()
    w = [bones_of(v) for v in skin_me.vertices]
    tag = bm.verts.layers.float.new('arm')
    for v in bm.verts:
        v[tag] = min(1.0, armness(w[v.index]))
    drop = [v for v in bm.verts if not keep(skin_me.vertices[v.index].co, w[v.index])]
    bmesh.ops.delete(bm, geom=drop, context='VERTS')
    if edge:
        # the cut runs along the skin's edges, so it is ragged: each opening laid on its own clean line
        for v in bm.verts:
            if v.is_boundary:
                edge(v)
    bm.normal_update()
    puff_out(bm, lambda v: least(v.co, v[tag]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def dominant(wts):
    return max(wts, key=wts.get) if wts else ''


ARM = ('upperarm', 'lowerarm', 'clavicle')
armness = lambda wts: sum(v for k, v in wts.items() if k.startswith(ARM))
HEM, CUFF = 0.875, 0.05  # the jacket's hem height; how far short of the wrist the cuff ends
wrist = {s: bone_at('hand_' + s) for s in 'lr'}
shoulder = {s: bone_at('upperarm_' + s) for s in 'lr'}
def in_jacket(co, wts):
    d = dominant(wts)
    if d == 'head':
        # the head's weights reach down the neck: the collar takes the neck to below the jaw, not the chin
        return co.z < 1.405 and co.y > -0.075
    if d.startswith(('hand', 'index', 'middle', 'ring', 'pinky', 'thumb', 'thigh', 'calf', 'foot', 'ball')):
        return False
    if d.startswith('lowerarm'):
        return (co - wrist[d[-1]]).length > CUFF
    if d == 'neck_01':
        return co.z < 1.43
    return co.z > HEM
# a down shell: 3.6 cm off the torso, 2.6 off the arms, close at the neck
elbow = {s: bone_at('lowerarm_' + s) for s in 'lr'}
def hem_line(v):
    co = v.co
    s = 'l' if co.x > 0 else 'r'
    if (co - wrist[s]).length < 0.13:
        axis = (wrist[s] - elbow[s]).normalized()
        co -= axis * ((co - wrist[s]).dot(axis) + CUFF)  # the cuff, square to the forearm
    elif co.z < HEM + 0.06:
        co.z = HEM  # the hem, level
    # (the collar is left where the neck ends: lower in front, under the chin)
jacket = garment('jacket', in_jacket, lambda co, arm: (0.036 - 0.01 * arm) * (1 - 0.55 * max(0.0, min(1.0, (co.z - 1.30) / 0.1))), edge=hem_line)
log('jacket cut', len(jacket.data.vertices))


def finish_jacket(ob):
    """Subdivided, quilted in baffles (round the body; round each sleeve), the stitching pulled in, a zip down the
    front, coloured and shaded into its vertices."""
    sub = ob.modifiers.new('sub', 'SUBSURF')
    sub.levels = 2
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier='sub')
    me = ob.data
    arm = me.attributes['arm'].data
    def keep_out(i, co, least):
        # subdividing an open shell draws it in over every rounded place: nothing comes nearer the skin than least
        hit, n, _, _ = soft_tree.find_nearest(co)
        if hit is not None and (co - hit).dot(n) < least:
            return hit + n * least
        return co
    for i, v in enumerate(me.vertices):
        v.co = keep_out(i, v.co, 0.024 - 0.006 * arm[i].value)
    teal, dark = Vector((0.07, 0.25, 0.27)), Vector((0.02, 0.05, 0.06))
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    me.calc_normals_split() if hasattr(me, 'calc_normals_split') else None
    for i, v in enumerate(me.vertices):
        a = arm[i].value
        co = v.co
        # across the baffles: up the body, or along the sleeve from the shoulder
        side = 'l' if co.x > 0 else 'r'
        axis = (wrist[side] - shoulder[side]).normalized()
        along = (co - shoulder[side]).dot(axis)
        u = (co.z - HEM) / 0.072 if a < 0.5 else along / 0.06
        f = u - math.floor(u)
        puff = math.sin(math.pi * f) ** 0.7
        zip_ = max(0.0, 1 - abs(co.x) / 0.008) * (1 if co.y < 0 else 0) * (1 if a < 0.5 else 0)
        v.co = keep_out(i, v.co + v.normal * (0.007 * puff - 0.004 - 0.003 * zip_), 0.012)
        seam = max(0.0, 1 - min(f, 1 - f) / 0.06)
        c = teal * (1 - 0.35 * seam) * (0.92 + 0.08 * puff)
        c = c * (1 - zip_) + dark * zip_
        col.data[i].color = (c.x, c.y, c.z, 1)
    me.update()
    m = bpy.data.materials.new('jacket')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    ca = nt.nodes.new('ShaderNodeVertexColor')
    ca.layer_name = 'Col'
    nt.links.new(ca.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.52
    if 'Sheen Weight' in bsdf.inputs:
        bsdf.inputs['Sheen Weight'].default_value = 0.35
    ob.data.materials.append(m)
    bpy.ops.object.shade_smooth()


finish_jacket(jacket)
log('jacket', len(jacket.data.vertices))


def weigh(ob):
    """The garment's weights copied from the nearest skin, and bound to the rig."""
    dt = ob.modifiers.new('weights', 'DATA_TRANSFER')
    dt.object = body
    dt.use_vert_data = True
    dt.data_types_verts = {'VGROUP_WEIGHTS'}
    dt.vert_mapping = 'POLYINTERP_NEAREST'
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.datalayout_transfer(modifier='weights')
    bpy.ops.object.modifier_apply(modifier='weights')
    for g in list(ob.vertex_groups):
        if g.name not in rig.data.bones:
            ob.vertex_groups.remove(g)
    ob.parent = rig
    am = ob.modifiers.new('rig', 'ARMATURE')
    am.object = rig


weigh(jacket)
log('jacket weighted', len(jacket.vertex_groups), 'groups')

# ---- the harness: a padded waist belt over the jacket's hem, leg loops (higher at the outside), the belay loop that
# joins them, a buckle, gear loops; and a chalk bag on the belt at the back
def ring(name, center, z, offset, height, thick, tilt=0.0, out=0.0, steps=72, skip=None):
    """A strap round the body: at each angle, cast in from outside to the skin and stand off by offset."""
    bm = bmesh.new()
    rows = []
    for i in range(steps):
        a = 2 * math.pi * i / steps
        if skip and skip(a):
            rows.append(None)
            continue
        d = Vector((math.cos(a), math.sin(a), 0))
        zz = z + tilt * math.cos(a - out)
        o = Vector((center.x, center.y, zz)) + d * 0.45
        hit, n, _, _ = skin_tree.ray_cast(o, -d, 0.45)
        r = ((hit - Vector((center.x, center.y, zz))).length if hit else 0.12) + offset
        c = Vector((center.x, center.y, zz))
        rows.append([bm.verts.new(c + d * (r + t) + Vector((0, 0, h))) for t, h in ((0, -height / 2), (thick, -height / 2), (thick, height / 2), (0, height / 2))])
    for i in range(steps):
        a, b = rows[i], rows[(i + 1) % steps]
        if a is None or b is None:
            continue
        for k in range(4):
            bm.faces.new((a[k], b[k], b[(k + 1) % 4], a[(k + 1) % 4]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def material(name, rgb, rough=0.7, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


webbing = material('harness_webbing', (0.32, 0.075, 0.03), 0.72)
padding = material('harness_padding', (0.035, 0.038, 0.042), 0.85)
alloy = material('metal_buckle', (0.62, 0.6, 0.57), 0.32, 1.0)
chalkbag = material('chalkbag', (0.42, 0.06, 0.035), 0.9)
mid = Vector((0, 0))
belt = ring('harness_belt', mid, HEM + 0.012, 0.034, 0.05, 0.011)
belt.data.materials.append(padding)
straps = [belt]
for s, sign in (('l', 1), ('r', -1)):
    th = bone_at('thigh_' + s).lerp(rig.matrix_world @ rig.data.bones['thigh_' + s].tail_local, 0.3)
    loop = ring('harness_leg_' + s, Vector((th.x, th.y)), th.z, 0.012, 0.034, 0.009, tilt=0.035, out=0 if sign > 0 else math.pi)
    loop.data.materials.append(webbing)
    straps.append(loop)
# the belay loop: from the belt's front down to between the leg loops
bl = bpy.data.objects.new('harness_belay', bpy.data.meshes.new('harness_belay'))
bpy.context.collection.objects.link(bl)
bm = bmesh.new()
bmesh.ops.create_circle(bm, cap_ends=False, radius=0.05, segments=24)
bm.to_mesh(bl.data); bm.free()
bl.location = (0, -0.16, HEM - 0.045)
bl.rotation_euler = (0, math.pi / 2, 0)
bl.scale = (1.0, 0.45, 1)
sk = bl.modifiers.new('skin', 'SKIN')
bpy.context.view_layer.objects.active = bl
for v in bl.data.skin_vertices[0].data:
    v.radius = (0.008, 0.004)
bl.select_set(True)
bpy.ops.object.modifier_apply(modifier='skin')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bl.data.materials.append(webbing)
straps.append(bl)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.17, HEM + 0.012))
buckle = bpy.context.active_object
buckle.name = 'harness_buckle'
buckle.scale = (0.05, 0.012, 0.03)
bpy.ops.object.transform_apply(scale=True)
bev = buckle.modifiers.new('bevel', 'BEVEL'); bev.width = 0.004; bev.segments = 2
bpy.ops.object.modifier_apply(modifier='bevel')
buckle.data.materials.append(alloy)
straps.append(buckle)
bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.055, depth=0.12, location=(0, 0.17, HEM - 0.03))
bag = bpy.context.active_object
bag.name = 'chalkbag'
bag.data.materials.append(chalkbag)
bev = bag.modifiers.new('bevel', 'BEVEL'); bev.width = 0.012; bev.segments = 3
bpy.ops.object.modifier_apply(modifier='bevel')
straps.append(bag)
for o in straps:
    bpy.context.view_layer.objects.active = o
    for q in bpy.data.objects: q.select_set(False)
    o.select_set(True)
    bpy.ops.object.shade_smooth()
    weigh(o)
log('harness', len(straps), 'pieces')

# eyes: green
for o in bpy.data.objects:
    if o.type == 'MESH' and 'low-poly' in o.name and o.active_material:
        for n in o.active_material.node_tree.nodes:
            if n.type == 'TEX_IMAGE':
                n.image = bpy.data.images.load('/tmp/onsight-assets/packs/system/eyes/materials/green_eye.png')

# ---- out: everything under the rig, as one glTF with its textures
for o in bpy.data.objects: o.select_set(True)
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(OUT), export_format='GLB', use_selection=True, export_skins=True,
                          export_animations=False, export_apply=True, export_image_format='JPEG', export_jpeg_quality=88)
log('wrote', OUT, os.path.getsize(OUT) // 1024, 'KiB')
