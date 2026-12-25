"""Fertige Köpfe in Cycles ansehen: Blender --background --factory-startup --python tools/blender/schau.py -- <bild.png> <teil> [winkel …]"""
import bpy, sys, os, json, struct, math, numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from form import *
aus, teil, *wi = sys.argv[sys.argv.index('--') + 1:]; b = open(os.path.join(ZIEL['figur'], 'haupt.bin'), 'rb').read(); l = struct.unpack('<I', b[:4])[0]; k = json.loads(b[4:4 + l])[teil]['hi']; o = 4 + l + k['o']; n = k['n']; v = teil[1:]
P = np.frombuffer(b, '<u2', n * 3, o).reshape(-1, 3) * k['s'] + k['lo']; o += n * 10; T = np.frombuffer(b, '<u2', k['t'] * 3, o).reshape(-1, 3); o += k['t'] * 6 + n; o0 = 4 + l + k['o']; o += -(o - o0) % 4; U = np.frombuffer(b, '<u2', n * 2, o).reshape(-1, 2) / 65535
for x in list(bpy.data.objects): bpy.data.objects.remove(x)
m = bpy.data.meshes.new('k'); m.from_pydata(np.stack([-P[:, 0], P[:, 2], P[:, 1]], 1).tolist(), [], T.tolist()); u = m.uv_layers.new(); u.data.foreach_set('uv', U[T].reshape(-1)); [setattr(p, 'use_smooth', True) for p in m.polygons]; ob = bpy.data.objects.new('k', m); C = bpy.context.scene.collection; C.objects.link(ob)
M = bpy.data.materials.new('h'); M.use_nodes = True; nt = M.node_tree; B = [x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'][0]; m.materials.append(M)
def tex(name, cs):
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(HIER, '..', '..', 'assets', 'figur', name + v + '.webp')); t.image.colorspace_settings.name = cs; return t.outputs[0]
c, h, r = tex('haut', 'sRGB'), tex('haar', 'Non-Color'), tex('relief', 'Non-Color'); s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(h, s.inputs[0]); q = nt.nodes.new('ShaderNodeMath'); q.operation = 'MAXIMUM'; nt.links.new(s.outputs[0], q.inputs[0]); q2 = nt.nodes.new('ShaderNodeMath'); q2.operation = 'MAXIMUM'; nt.links.new(s.outputs[1], q2.inputs[0]); nt.links.new(s.outputs[2], q2.inputs[1]); nt.links.new(q2.outputs[0], q.inputs[1])
mi = nt.nodes.new('ShaderNodeMix'); mi.data_type = 'RGBA'; nt.links.new(q.outputs[0], mi.inputs[0]); nt.links.new(c, mi.inputs[6]); mi.inputs[7].default_value = (.03, .018, .012, 1); nt.links.new(mi.outputs[2], B.inputs['Base Color']); s2 = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(r, s2.inputs[0]); nt.links.new(s2.outputs[2], B.inputs['Roughness'])
W = bpy.data.worlds.new('w'); S = bpy.context.scene; S.world = W; W.use_nodes = True; g = W.node_tree.nodes['Background']; g.inputs[0].default_value = (.5, .58, .7, 1); g.inputs[1].default_value = .7
L = bpy.data.lights.new('l', 'SUN'); L.energy = 3; L.angle = .03; lo = bpy.data.objects.new('l', L); lo.rotation_euler = (.95, .1, -.6); C.objects.link(lo); ca = bpy.data.cameras.new('c'); ca.clip_end = 1e5; co = bpy.data.objects.new('c', ca); C.objects.link(co); S.camera = co; ca.lens = 90
S.render.engine = 'CYCLES'; S.cycles.samples = 20; S.cycles.use_denoising = True; S.render.resolution_x, S.render.resolution_y = 480, 600; S.view_settings.view_transform = 'AgX'
for i, a in enumerate(wi or ['0.5']):
    a = float(a); c = Vector((0, -20, 125)); co.location = c + Vector((math.sin(a) * 950, -math.cos(a) * 950, 10)); co.rotation_euler = (c - co.location).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = aus.replace('.png', f'_{i}.png'); bpy.ops.render.render(write_still=True)
