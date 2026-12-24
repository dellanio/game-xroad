"""One Microsoft Rocketbox person (MIT) with clips, as a GLB in metres, facing +Z, feet on the ground.
python person.py Female_Adult_01 f_walk_neutral_04,f_idle_neutral_01 out.glb [share of triangles, 1]     then: node pack.mjs out.glb person.glb
Names: git -C ~/rocketbox ls-tree -r --name-only HEAD Assets | grep -E 'Export/|motextr_(xy|static)'"""
import bpy, glob, os, subprocess, sys
who, clips, out = sys.argv[1:4]; share = float(sys.argv[4]) if len(sys.argv) > 4 else 1
R = os.environ.get('ROCKETBOX', os.path.expanduser('~/rocketbox'))
files = subprocess.run(['git', '-C', R, 'ls-tree', '-r', '--name-only', 'HEAD', 'Assets'], capture_output=True, text=True, check=True).stdout.splitlines()
av = next(os.path.dirname(os.path.dirname(f)) for f in files if f.endswith(f'/{who}/Export/{who}.fbx'))
pick = lambda c: sorted((f for f in files if f'/{c}.max.fbx' in f and 'motextr' in f), key=lambda f: 'motextr_xy' not in f)[0]
clip = {c: pick(c) for c in clips.split(',')}
need = [f'{av}/Export/{who}.fbx', *(f for f in files if f.startswith(av + '/Textures/') and f.endswith('.tga')), *clip.values()]
subprocess.run(['git', '-C', R, 'checkout', '-q', 'HEAD', '--', *need], check=True)

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = 30
bpy.ops.import_scene.fbx(filepath=f'{R}/{av}/Export/{who}.fbx', use_anim=False)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); body = [o for o in bpy.data.objects if o.type == 'MESH']
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
if share < 1:
    for o in body: d = o.modifiers.new('far', 'DECIMATE'); d.ratio = share; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_move_to_index(modifier='far', index=0); bpy.ops.object.modifier_apply(modifier='far')

# A clip's skeleton rests in another pose, so copying its action opens the arms: follow it bone by bone in world space and bake.
arm.animation_data_create(); baked = []
for name, path in clip.items():
    old = set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=f'{R}/{path}'); new = set(bpy.data.objects) - old
    src = next(o for o in new if o.type == 'ARMATURE'); act = src.animation_data.action; f0, f1 = (int(v) for v in act.frame_range)
    for b in arm.pose.bones:
        if b.name not in src.data.bones: continue
        for kind in ('COPY_ROTATION', 'COPY_LOCATION')[:2 if b.name in ('Bip01', 'Bip01 Pelvis') else 1]: c = b.constraints.new(kind); c.target = src; c.subtarget = b.name
    arm.animation_data.action = None
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.select_all(action='SELECT')
    bpy.ops.nla.bake(frame_start=f0, frame_end=f1, visual_keying=True, clear_constraints=True, only_selected=False, bake_types={'POSE'})
    bpy.ops.object.mode_set(mode='OBJECT'); done = arm.animation_data.action
    for o in new: bpy.data.objects.remove(o)
    bpy.data.actions.remove(act); done.name = name; done.use_fake_user = True; baked.append(done)

tex = {os.path.basename(f)[:-4].split('_', 1)[1]: f'{R}/{f}' for f in need if f.endswith('.tga')}
for m in {m for o in body for m in o.data.materials}:
    part = next((p for p in ('head', 'opacity', 'body') if p in m.name.lower()), None)
    if not part or part + '_color' not in tex: print('no texture for', m.name); continue
    m.use_nodes = True; n = m.node_tree; n.nodes.clear(); new = n.nodes.new
    end, b, c = new('ShaderNodeOutputMaterial'), new('ShaderNodeBsdfPrincipled'), new('ShaderNodeTexImage'); n.links.new(b.outputs[0], end.inputs[0])
    b.inputs['Roughness'].default_value = .62 if part == 'head' else .82
    c.image = bpy.data.images.load(tex[part + '_color']); n.links.new(c.outputs[0], b.inputs['Base Color'])
    if part == 'opacity': n.links.new(c.outputs[1], b.inputs['Alpha'])
    if part + '_normal' in tex:
        t, k = new('ShaderNodeTexImage'), new('ShaderNodeNormalMap'); t.image = bpy.data.images.load(tex[part + '_normal']); t.image.colorspace_settings.name = 'Non-Color'
        n.links.new(t.outputs[0], k.inputs['Color']); n.links.new(k.outputs[0], b.inputs['Normal'])
bpy.ops.export_scene.gltf(filepath=out, export_animation_mode='ACTIONS')
print(who, sum(len(p.vertices) - 2 for o in body for p in o.data.polygons), 'triangles,', ', '.join(a.name for a in baked))
