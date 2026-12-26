"""Formen der Figuren in der Bindehaltung ansehen (Ton, Tageslicht), ohne das Spiel zu starten.
bash tools/blender/rechne.sh figurschau.py <bild.jpg> <winkel,winkel…> <Form[:rrggbb[:rauheit]]> …      Form = datei/teil (aus src/actors/forms) oder Pfad einer .npz (hi0 Punkte, hi1 Normalen, hi2 Dreiecke)
Umgebung: MITTE="0,250,0" (mm), HOCH=1000 (Bildhöhe in mm), FERN=1 (ferne Form), GROSS=560x760"""
import bpy, sys, os, json, struct, math, numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from form import ZIEL
aus, winkel, *formen = sys.argv[sys.argv.index('--') + 1:]; E = os.environ; st = 'lo' if E.get('FERN') else 'hi'; MI = [float(v) for v in E.get('MITTE', '0,250,0').split(',')]; HO = float(E.get('HOCH', 1000)); GR = [int(v) for v in E.get('GROSS', '560x760').split('x')]
# Lage der Baugruppen in der Bindehaltung wie in src/actors/bindung.js
D = math.pi / 180; rx = lambda a: np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); rz = lambda a: np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]); an = lambda P, t, R: (P[0] @ R, P[0] @ np.array(t, float) + P[1])
B = {'hips': (np.eye(3), np.zeros(3))}; B['chest'] = an(B['hips'], [0, 80, 0], np.eye(3)); B['head'] = an(B['chest'], [0, 525, 0], np.eye(3))
for s, S in ((-1, 'L'), (1, 'R')):
    a = B['arm' + S] = an(B['chest'], [s * 205, 440, 20], rz(s * 34 * D) @ rx(18 * D)); B['fore' + S] = an(a, [0, -290, 0], rx(38 * D)); t = B['thigh' + S] = an(B['hips'], [s * 100, -20, 0], rz(s * 3.5 * D) @ rx(8 * D)); k = B['shin' + S] = an(t, [0, -450, 0], rx(-16 * D)); B['foot' + S] = an(k, [0, -440, 0], rx(8 * D))
ORT = {'rumpf': 'chest', 'kopf': 'head', 'haupt': 'head'}
def lies(datei, teil):
    b = open(os.path.join(ZIEL['figur'], datei + '.bin'), 'rb').read(); l = struct.unpack('<I', b[:4])[0]; k = json.loads(b[4:4 + l])[teil]; k = k.get(st) or k['hi']; o = 4 + l + k['o']; n = k['n']; P = np.frombuffer(b, '<u2', n * 3, o).reshape(-1, 3) * k['s'] + k['lo']; o += n * 10; T = np.frombuffer(b, '<u4' if n > 65535 else '<u2', k['t'] * 3, o).reshape(-1, 3); return P, T
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; C = sc.collection
for f in formen:
    n, *r = f.split(':'); farbe = r[0] if r else 'b0aa9c'; rau = float(r[1]) if len(r) > 1 else 0.9
    if n.endswith('.npz'): d = np.load(n); P, T = d[st + '0'], d[st + '2']; g = r[2] if len(r) > 2 else None
    else: datei, teil = n.split('/'); P, T = lies(datei, teil); g = r[2] if len(r) > 2 else ORT.get(datei)
    if g: P = P @ B[g][0].T + B[g][1]
    m = bpy.data.meshes.new('f'); m.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).tolist(), [], T.tolist()); m.polygons.foreach_set('use_smooth', [True] * len(m.polygons)); o = bpy.data.objects.new('f', m); C.objects.link(o)
    M = bpy.data.materials.new('m'); M.use_nodes = True; q = [x for x in M.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'][0]; c = [((int(farbe[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)]; q.inputs['Base Color'].default_value = (*c, 1); q.inputs['Roughness'].default_value = rau; m.materials.append(M)
W = bpy.data.worlds.new('w'); sc.world = W; W.use_nodes = True; bg = W.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.55, 0.65, 0.8, 1); bg.inputs[1].default_value = 0.55
L = bpy.data.lights.new('l', 'SUN'); L.energy = 3.4; L.angle = 0.01; L.color = (1, 0.93, 0.82); lo = bpy.data.objects.new('l', L); C.objects.link(lo); ca = bpy.data.cameras.new('c'); ca.clip_end = 1e5; ca.type = 'ORTHO'; ca.ortho_scale = HO * max(1, GR[0] / GR[1]); co = bpy.data.objects.new('c', ca); C.objects.link(co); sc.camera = co
r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; r.threads_mode = 'FIXED'; r.threads = 5; sc.cycles.samples = int(E.get('PROBEN', 14)); sc.cycles.use_denoising = True; sc.cycles.denoising_use_gpu = False; r.resolution_x, r.resolution_y = GR; sc.view_settings.view_transform = 'AgX'; r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 92; r.film_transparent = False
W2 = [float(a) for a in winkel.split(',')]; tmp = []
for i, a in enumerate(W2):
    c = Vector((MI[0], -MI[2], MI[1])); w = a * D; co.location = c + Vector((math.sin(w) * 3000, math.cos(w) * 3000, 250)); co.rotation_euler = (c - co.location).to_track_quat('-Z', 'Y').to_euler(); lo.rotation_euler = Vector((math.sin(w - 0.9), math.cos(w - 0.9), 1.0)).to_track_quat('Z', 'Y').to_euler(); r.filepath = f'{aus}.{i}.jpg'; bpy.ops.render.render(write_still=True); tmp.append(r.filepath)
B2 = [bpy.data.images.load(t) for t in tmp]; A = []
for im in B2: f = np.empty(GR[0] * GR[1] * 4, np.float32); im.pixels.foreach_get(f); A.append(f.reshape(GR[1], GR[0], 4))
A = np.concatenate(A, 1); im = bpy.data.images.new('a', A.shape[1], A.shape[0]); im.pixels.foreach_set(A.ravel()); im.filepath_raw = aus; im.file_format = 'JPEG'; im.save(); [os.remove(t) for t in tmp]; print('Bild', aus, A.shape)
