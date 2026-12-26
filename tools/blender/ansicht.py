"""Schnelle Vorschau von Netzen aus bau.py (Cycles auf dem Prozessor, Tageslicht) aus mehreren Richtungen nebeneinander."""
import bpy, os, math, numpy as np
from mathutils import Vector
from bau import lin, einheit
def objekt(n, name='n', tint=0x6b6d58, glatt=True):
    m = bpy.data.meshes.new(name); m.vertices.add(len(n.P)); m.vertices.foreach_set('co', n.P[:, [0, 2, 1]].astype(np.float32).ravel() * np.tile([1, -1, 1], len(n.P)).astype(np.float32)); T = n.T.astype(np.int32); m.loops.add(len(T) * 3); m.loops.foreach_set('vertex_index', T.ravel()); m.polygons.add(len(T)); m.polygons.foreach_set('loop_start', np.arange(len(T), dtype=np.int32) * 3); m.polygons.foreach_set('loop_total', np.full(len(T), 3, np.int32)); m.update(calc_edges=True)
    m.polygons.foreach_set('use_smooth', [glatt] * len(T)); t = np.array(lin(tint)); c = n.C[:, :3] * (1 - n.C[:, 3:] + n.C[:, 3:] * t); a = m.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([c, n.R[:, None]], 1).astype(np.float32).ravel()); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
def stoffmaterial():
    M = bpy.data.materials.get('vorschau')
    if M: return M
    M = bpy.data.materials.new('vorschau'); M.use_nodes = True; N = M.node_tree; q = [x for x in N.nodes if x.type == 'BSDF_PRINCIPLED'][0]; a = N.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'; N.links.new(a.outputs['Color'], q.inputs['Base Color']); N.links.new(a.outputs['Alpha'], q.inputs['Roughness']); return M
def bild(netze, aus, winkel=(0, 40, 180), mitte=(0, 250, 0), hoch=520, gross=(620, 760), tint=0x6b6d58, proben=10, neig=0.08, sonne=0.9):
    sc = bpy.context.scene; C = sc.collection; obs = []
    for n in netze: o = objekt(n, tint=tint); o.data.materials.append(stoffmaterial()); obs.append(o)
    if not sc.world: W = bpy.data.worlds.new('w'); sc.world = W; W.use_nodes = True; bg = W.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.6, 0.68, 0.8, 1); bg.inputs[1].default_value = 0.6
    L = bpy.data.lights.new('l', 'SUN'); L.energy = 3.6; L.angle = 0.02; L.color = (1, 0.94, 0.84); lo = bpy.data.objects.new('l', L); C.objects.link(lo); ca = bpy.data.cameras.new('c'); ca.clip_end = 1e5; ca.type = 'ORTHO'; ca.ortho_scale = hoch * max(1, gross[0] / gross[1]); co = bpy.data.objects.new('c', ca); C.objects.link(co); sc.camera = co
    r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; r.threads_mode = 'FIXED'; r.threads = 5; sc.cycles.samples = proben; sc.cycles.use_denoising = True; sc.cycles.denoising_use_gpu = False; r.resolution_x, r.resolution_y = gross; sc.view_settings.view_transform = 'AgX'; r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 93; A = []
    for i, a in enumerate(winkel):
        w = math.radians(a); c = Vector((mitte[0], -mitte[2], mitte[1])); co.location = c + Vector((math.sin(w) * 3000, math.cos(w) * 3000, 3000 * neig)); co.rotation_euler = (c - co.location).to_track_quat('-Z', 'Y').to_euler(); lo.rotation_euler = Vector((math.sin(w - sonne), math.cos(w - sonne), 0.95)).to_track_quat('Z', 'Y').to_euler(); r.filepath = f'{aus}.{i}.jpg'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(r.filepath); f = np.empty(gross[0] * gross[1] * 4, np.float32); im.pixels.foreach_get(f); A.append(f.reshape(gross[1], gross[0], 4)); bpy.data.images.remove(im); os.remove(r.filepath)
    A = np.concatenate(A, 1); im = bpy.data.images.new('a', A.shape[1], A.shape[0]); im.pixels.foreach_set(A.ravel()); im.filepath_raw = aus; im.file_format = 'JPEG'; im.save(); bpy.data.images.remove(im); [bpy.data.objects.remove(o) for o in obs + [lo, co]]; print('Bild', aus, flush=True)
