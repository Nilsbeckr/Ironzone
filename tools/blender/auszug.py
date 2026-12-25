"""Einmaliger Auszug aus dem CC0-Paket „Human Base Meshes“ (Blender Studio, v1.4.1): Kopf und Hals von Mann und Frau.
Blender --background --factory-startup -Y --python tools/blender/auszug.py -- <human_base_meshes_bundle.blend> tools/blender/quelle/kopf.npz
Ergebnis (mm, Ursprung Halsansatz wie tools/formen/figur/kopf.mjs, y oben, -z vorn): Grundnetz (Punkte, Dreiecke, uv je Ecke) und feines Netz (Multires-Stufe 2)."""
import bpy, sys, numpy as np
von, nach = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.open_mainfile(filepath=von, use_scripts=False)
aus = {}
def netz(o, stufe, cx, auge):
    for m in o.modifiers:
        if m.type == 'MULTIRES': m.levels = stufe; m.render_levels = stufe; m.sculpt_levels = stufe; m.show_viewport = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); m.calc_loop_triangles()
    n, l, t = len(m.vertices), len(m.loops), len(m.loop_triangles)
    co = np.empty(n * 3, np.float32); m.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    uv = np.empty(l * 2, np.float32); m.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    tv = np.empty(t * 3, np.int32); m.loop_triangles.foreach_get('vertices', tv); tv = tv.reshape(-1, 3)
    tl = np.empty(t * 3, np.int32); m.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3)
    p = np.stack([(co[:, 0]) * 1000, (co[:, 2] - auge) * 1000 + 146.6, co[:, 1] * 1000 + 49], 1)   # Spiegelbild: das Netz ist symmetrisch, dafür Umlaufsinn drehen
    c = p[tv].mean(1); k = (c[:, 1] > -66) & (np.abs(c[:, 0]) < np.where(c[:, 1] > 20, 130, 190)); tv, tl = tv[k][:, ::-1], tl[k][:, ::-1]
    u, inv = np.unique(tv, return_inverse=True); e.to_mesh_clear()
    return p[u].astype(np.float32), inv.reshape(-1, 3).astype(np.int32), uv[tl].astype(np.float32)
sc = bpy.data.scenes.new('auszug'); bpy.context.window.scene = sc
for art in ('male', 'female'):
    o = bpy.data.objects[f'GEO-body_{art}_realistic']; sc.collection.objects.link(o); o.hide_viewport = False
    a = bpy.data.objects[f'GEO-body_{art}_realistic.eye.L']; b = [a.matrix_world @ __import__('mathutils').Vector(c) for c in a.bound_box]
    mitte = [(min(v[i] for v in b) + max(v[i] for v in b)) / 2 for i in range(3)]; cx = o.matrix_world.translation.x
    print(art, 'Auge', [round(mitte[0] - cx, 4), round(mitte[1], 4), round(mitte[2], 4)], 'r', (max(v.z for v in b) - min(v.z for v in b)) / 2)
    for st, nm in ((0, 'grob'), (2, 'fein')):
        p, t, uv = netz(o, st, cx, mitte[2]); aus[f'{art}_{nm}_p'], aus[f'{art}_{nm}_t'], aus[f'{art}_{nm}_uv'] = p, t, uv; print(art, nm, p.shape, t.shape, p.min(0), p.max(0))
    aus[f'{art}_auge'] = np.array([abs(mitte[0] - cx) * 1000, 146.6, mitte[1] * 1000 + 49], np.float32)
np.savez_compressed(nach, **aus)
