"""Feuer, Explosion und Staub als echte Strömungssimulation (Blender/Mantaflow, nur Prozessor), daraus Bildfolgen für die Partikel im Spiel.
bash tools/blender/rechne.sh feuer.py <ball|flamme|staub|luft> <Zielordner> [Auflösung] [Rauschstufe 0..3] [Bildkante]
Ergebnis: <Ziel>/<art>.npz mit je Bild vier Kanälen: Licht von oben, Licht von links, Glut (roh), Deckung. Zusammenbauen: feuerpack.py
Mit NURBILD=1 wird die fertige Simulation aus <Ziel>/<art>.blend nur neu abgelichtet."""
import bpy, sys, os, math, time, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; art, ziel = A[0], os.path.abspath(A[1]); RES = int(A[2]) if len(A) > 2 else 96; NOISE = int(A[3]) if len(A) > 3 else 0; PX = int(A[4]) if len(A) > 4 else 256
os.makedirs(ziel, exist_ok=True); R = np.random.default_rng({'ball': 4, 'flamme': 9, 'staub': 21, 'luft': 33}[art]); N = {'ball': 64, 'flamme': 150, 'staub': 64, 'luft': 64}[art]; blend = f'{ziel}/{art}.blend'
# Kantenlängen des Raums (m) und Schritt der abgelichteten Bilder
RAUM = {'ball': (8, 8, 8), 'flamme': (3.2, 3.2, 3.2), 'staub': (9, 9, 9), 'luft': (6.6, 6.6, 6.6)}[art]

def quelle(ort, r, art_, menge, tempo, an, aus, warm=1.0, sub=2, form='kugel'):
    if form == 'kugel': bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=ort)
    else: bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=0.12, location=ort)
    o = bpy.context.object; bpy.ops.object.modifier_add(type='FLUID'); m = o.modifiers[-1]; m.fluid_type = 'FLOW'; f = m.flow_settings
    f.flow_type = art_; f.flow_behavior = 'INFLOW'; f.density = menge[0]; f.fuel_amount = menge[1]; f.temperature = warm; f.surface_distance = 0.6; f.subframes = sub
    f.use_initial_velocity = True; f.velocity_factor = 0; f.velocity_normal = 0; f.velocity_coord = tempo
    f.use_inflow = False; f.keyframe_insert('use_inflow', frame=max(0, an - 1)); f.use_inflow = True; f.keyframe_insert('use_inflow', frame=an)
    if aus < N: f.use_inflow = False; f.keyframe_insert('use_inflow', frame=aus)
    return o, f

def szene():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(); s = bpy.context.scene; s.frame_start = 1; s.frame_end = N; s.render.fps = 24
    if art == 'ball':   # viele einzelne Brennstoffballen fliegen auseinander und rollen dabei auf
        quelle((0, 0, 2.0), 0.75, 'BOTH', (0.9, 2.4), (0, 0, 5), 1, 4, 2)
        for i in range(17):
            a = i * 2.39996 + R.uniform(-0.3, 0.3); h = R.uniform(-0.1, 1.0); q = math.sqrt(max(0.05, 1 - h * h)); v = R.uniform(9, 19) * (0.75 + 0.45 * max(0, h)); d = (math.cos(a) * q, math.sin(a) * q, h)
            quelle((d[0] * 0.75, d[1] * 0.75, 2.0 + d[2] * 0.75), R.uniform(0.28, 0.5), 'BOTH', (1.0, 2.3), tuple(k * v for k in d), 1, int(R.integers(3, 6)), 2)
    elif art == 'flamme':
        # breite, flache Brennfläche; ein wanderndes Wolkenmuster lässt einzelne Zungen entstehen und abreißen
        t = bpy.data.textures.new('Zungen', 'CLOUDS'); t.noise_scale = 0.42; t.noise_depth = 1; t.contrast = 2.6; t.intensity = 0.95
        for x, y, r in ((0, 0, 0.72), (0.5, 0.25, 0.34), (-0.52, -0.2, 0.36), (0.1, -0.5, 0.3)):
            o, f = quelle((x, y, 0.16), r, 'FIRE', (0.1, 1.25), (0, 0, 0.5), 1, 9999, 1.5, form='scheibe'); f.use_texture = True; f.noise_texture = t; f.texture_size = 1.0; f.texture_offset = 0; f.keyframe_insert('texture_offset', frame=1); f.texture_offset = 7.0; f.keyframe_insert('texture_offset', frame=N)
    elif art == 'luft':   # Zündung im Freien: Rauchstrahlen schießen ungleich weit in alle Richtungen (Splittermantel reißt auf), bremsen hart ab und rollen ein; kein Boden
        quelle((0, 0, 3.2), 0.5, 'BOTH', (1.6, 1.3), (0, 0, 0.5), 1, 4, 2)
        for i in range(54):
            h = 1 - 2 * (i + 0.5) / 54 + R.uniform(-0.04, 0.04); h = min(0.98, max(-0.98, h)); a = i * 2.39996 + R.uniform(-0.35, 0.35); q = math.sqrt(1 - h * h); weit = R.uniform(0, 1) ** 1.6; v = 10 + 24 * weit; w = R.uniform(0.35, 0.75); d = (math.cos(a) * q, math.sin(a) * q, h)
            quelle((d[0] * w, d[1] * w, 3.2 + d[2] * w), R.uniform(0.11, 0.3) * (1 - 0.35 * weit), 'BOTH' if i % 3 == 0 else 'SMOKE', (2.2, 0.9), tuple(k * v for k in d), 1, int(R.integers(3, 6)), 2)
    else:   # Erde und Staub: steiler Auswurf in Strähnen, dazu eine flache Walze am Boden
        for i in range(34):
            a = i * 2.39996 + R.uniform(-0.2, 0.2); flach = i % 4 == 0; h = R.uniform(0.1, 0.22) if flach else R.uniform(0.62, 0.99); q = math.sqrt(max(0.02, 1 - h * h)); v = R.uniform(10, 15) if flach else R.uniform(12, 27); w = R.uniform(0.7, 2.0); d = (math.cos(a) * q, math.sin(a) * q, h)
            quelle((d[0] * w, d[1] * w, 0.25 + d[2] * w), R.uniform(0.13, 0.24), 'SMOKE', (2.6, 0), tuple(k * v for k in d), 1, int(R.integers(3, 7)), 0)
        quelle((0, 0, 0.35), 0.6, 'SMOKE', (2.0, 0), (0, 0, 7), 1, 4, 0)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, RAUM[2] / 2)); D = bpy.context.object; D.name = 'Raum'; D.scale = RAUM; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.modifier_add(type='FLUID'); D.modifiers[-1].fluid_type = 'DOMAIN'; d = D.modifiers[-1].domain_settings
    d.domain_type = 'GAS'; d.resolution_max = RES; d.use_adaptive_domain = False; d.use_adaptive_timesteps = True; d.cfl_condition = 3; d.timesteps_max = 5
    for k in ('left', 'right', 'front', 'back', 'top'): setattr(d, 'use_collision_border_' + k, False)
    d.use_collision_border_bottom = art != 'luft'
    if art == 'ball': d.alpha, d.beta, d.vorticity, d.burning_rate, d.flame_smoke, d.flame_vorticity, d.flame_max_temp, d.flame_ignition, d.time_scale = 0.0, 2.6, 0.1, 0.3, 1.3, 0.3, 2.6, 1.2, 0.8
    elif art == 'flamme': d.alpha, d.beta, d.vorticity, d.burning_rate, d.flame_smoke, d.flame_vorticity, d.flame_max_temp, d.flame_ignition, d.time_scale = 0.0, 1.9, 0.12, 1.15, 0.2, 0.75, 2.8, 1.4, 1.0; d.use_dissolve_smoke = True; d.dissolve_speed = 25
    elif art == 'luft': d.alpha, d.beta, d.vorticity, d.burning_rate, d.flame_smoke, d.flame_vorticity, d.flame_max_temp, d.flame_ignition, d.time_scale = 0.0, 0.22, 0.12, 1.1, 1.0, 0.3, 1.8, 1.2, 0.8; d.cfl_condition = 4
    else: d.alpha, d.beta, d.vorticity, d.time_scale = -0.35, 0.0, 0.06, 0.8; d.cfl_condition = 5; d.timesteps_max = 4
    if NOISE: d.use_noise = True; d.noise_scale = NOISE; d.noise_strength = {'ball': 1.4, 'flamme': 0.8, 'staub': 0.7, 'luft': 1.2}[art]; d.noise_pos_scale = 1.6; d.noise_time_anim = 0.12
    d.cache_directory = f'{ziel}/{art}_cache'; d.cache_frame_start = 1; d.cache_frame_end = N; d.cache_type = 'ALL'; d.cache_data_format = 'UNI'; 
    if NOISE: d.cache_noise_format = 'UNI'
    bpy.ops.wm.save_as_mainfile(filepath=blend); t = time.time(); bpy.context.view_layer.objects.active = D; bpy.ops.fluid.bake_all(); print('Simulation fertig', round(time.time() - t), 's', flush=True); bpy.ops.wm.save_as_mainfile(filepath=blend)

def zoom(a, h, w):
    """glatt auf Bildgröße bringen (kubisch, getrennt je Achse)"""
    for ax, n in ((0, h), (1, w)):
        m = a.shape[ax]; x = (np.arange(n) + 0.5) * m / n - 0.5; i = np.floor(x).astype(int); f = (x - i)[:, None] if ax == 0 else (x - i)[None, :]; g = lambda k: np.take(a, np.clip(i + k, 0, m - 1), ax)
        p0, p1, p2, p3 = g(-1), g(0), g(1), g(2); a = p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)))
    return np.maximum(0, a)

def bild(D, F, dx):
    """Ablichten längs y: D Dichte, F Glut, Achsen (z,y,x)"""
    ks, kf, kl = {'ball': (11, 8.0, 5.0), 'flamme': (1.5, 5.0, 1.0), 'staub': (9, 0, 3.2), 'luft': (7, 7.0, 3.6)}[art]
    D = np.clip(D, 0, 4); F = np.clip(F, 0, 4); s = (ks * D + kf * F) * dx; vor = np.cumsum(s, 1) - s * 0.5; T = np.exp(-vor); w = T * (1 - np.exp(-s))
    licht = lambda tau: 0.72 * np.exp(-tau) + 0.28 * np.exp(-0.22 * tau); l = kl * D * dx
    oben = licht(np.cumsum(l[::-1], 0)[::-1]); links = licht(np.cumsum(l, 2)); a = w.sum(1); q = np.maximum(a, 1e-4)
    return np.stack([zoom(k.astype(np.float32), PX, PX)[::-1] for k in ((w * oben).sum(1) / q * (a > 1e-3), (w * links).sum(1) / q * (a > 1e-3), (T * F ** 1.4).sum(1) * dx, a)], -1)

def ablichten():
    s = bpy.context.scene; D = bpy.data.objects['Raum']; out = []; bilder = range(1, 65) if art != 'flamme' else range(N - 79, N + 1); t = time.time()
    for f in bilder:
        s.frame_set(f); e = D.evaluated_get(bpy.context.evaluated_depsgraph_get()); d = e.modifiers[-1].domain_settings; r = list(d.domain_resolution); g = np.array(d.density_grid, np.float32); k = round((len(g) / (r[0] * r[1] * r[2])) ** (1 / 3)) if len(g) else 1
        if not len(g): print('leer', f, r); out.append(np.zeros((PX, PX, 4), np.float32)); continue
        nx, ny, nz = (int(q * k) for q in r); g = g.reshape(nz, ny, nx); fl = np.array(d.flame_grid, np.float32); fl = fl.reshape(nz, ny, nx) if len(fl) == g.size else np.zeros_like(g)
        if nz != nx:   # quadratisches Bild: unten bündig, seitlich mittig
            n = max(nx, nz); q = np.zeros((n, ny, n), np.float32); p = q.copy(); x0 = (n - nx) // 2; q[:nz, :, x0:x0 + nx] = g; p[:nz, :, x0:x0 + nx] = fl; g, fl = q, p
        out.append(bild(g, fl, RAUM[0] / nx))
        if f % 16 == 0: print('Bild', f, r, 'x', k, 'Dichte', g.max().round(2), 'Glut', fl.max().round(2), round(time.time() - t), 's', flush=True)
    np.savez_compressed(f'{ziel}/{art}.npz', b=np.array(out, np.float16))

if os.environ.get('NURBILD'): bpy.ops.wm.open_mainfile(filepath=blend)
else: szene()
ablichten(); print('fertig')
