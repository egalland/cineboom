"""Modèles pour la scène WebGL. Exécuter avec le module bpy dans un processus neuf."""
import bpy, math, sys, pathlib, json, struct
from math import sin, cos, pi, sqrt
from mathutils import Vector
root = pathlib.Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
outputs=[]
# La face avant du modèle est l'axe +Z dans le repère du jeu.
def material(name,color,metallic=0,rough=0.36):
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*color,1)
    mat.metallic=metallic
    mat.roughness=rough
    return mat
night=material('Laque nuit',(.025,.008,.063),.38,.22)
rim=material('Anneau',(.18,.07,.29),.72,.25)
gold=material('Or chaud',(1,.46,.015),.15,.22)
rope=material('Tresse brûlée',(.63,.24,.046))
cream=material('Ivoire',(1,.94,.71))
fire=material('Étincelle',(1,.21,.036))
ink=material('Réglisse',(.019,.003,.024))
pink=material('Framboise',(.98,.084,.225))
def add(ob,name,mat,smooth=True):
    ob.name=name
    if not ob.data.materials:ob.data.materials.append(mat)
    if ob.type=='MESH' and smooth:
        for p in ob.data.polygons:p.use_smooth=True
    outputs.append(ob)
    return ob
def shape(name,v,f,mat,smooth=True):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(v,[],f)
    mesh.update()
    ob=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(ob)
    return add(ob,name,mat,smooth)
def lathe(name,rings,steps,mat):
    v=[];f=[]
    for j,(radius,height) in enumerate(rings):
        for i in range(steps):
            a=2*pi*i/steps
            v.append((radius*sin(a),height,radius*cos(a)))
            if j:
                a=(j-1)*steps+i;b=(j-1)*steps+(i+1)%steps
                f.append([a,b,b+steps,a+steps])
    return shape(name,v,f,mat)
bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32)
add(bpy.context.object,'shell',night)
lathe('crown',[(.28,.92),(.315,.947),(.32,.969),(.29,.991),(.24,1),(.24,1.12),(.25,1.14),(.245,1.157),(.223,1.165),(.08,1.165),(.08,1.13)],40,rim)
lathe('band',[(.242,1.026),(.25,1.033),(.25,1.073),(.242,1.08)],40,gold)
# Trois torons animés en bloc, dont le pivot se trouve à la base de la mèche.
def cable(t):return Vector((.72*t*t,.75*t-.46*t*t,.06*t))
def strand(index):
    v=[];f=[];n=42;sides=7
    for j in range(n):
        t=j/(n-1)
        tangent=(cable(t+.001)-cable(t-.001)).normalized()
        u=tangent.cross(Vector((0,0,1))).normalized();b=tangent.cross(u)
        a=t*7*pi+index*2*pi/3
        c=cable(t)+.038*(u*cos(a)+b*sin(a))
        for i in range(sides):
            ang=2*pi*i/sides
            v.append(c+.045*(u*cos(ang)+b*sin(ang)))
            if j:
                a0=(j-1)*sides+i;a1=(j-1)*sides+(i+1)%sides
                f.append((a0,a1,a1+sides,a0+sides))
    return shape('thread'+str(index),v,f,rope if index!=1 else gold)
for k in range(3):strand(k).location=(0,1.14,0)

# Surfaces courbées sur la coque. Chaque dent et chaque paupière suit sa courbure.
def patch(name,x0,x1,lo,hi,r,mat,n=24,h=4):
    v=[];f=[]
    for j in range(h+1):
        for i in range(n+1):
            t=i/n;x=x0+t*(x1-x0)
            y=lo(t)+(hi(t)-lo(t))*j/h
            v.append((x,y,sqrt(max(.008,r*r-x*x-y*y))))
            if i*j:
                a=j*(n+1)+i
                f.append([a-n-2,a-n-1,a,a-1])
    return shape(name,v,f,mat)
for k in range(2):
    # Le haut de l'œil est incliné vers le centre, comme un sourcil froncé.
    def bottom(t):return .171+.294*t-.400*(sin(t*pi)**.54)
    def top(t):return .174+.294*t+.035*sin(t*pi)
    eye=patch('eye'+str(k),.103,.667,bottom,top,1.021,cream,24,7)
    if k==0:eye.scale.x=-1
    brow=patch('brow'+str(k),.04,.74,lambda t:.122+.388*t,lambda t:.127+.388*t+.118*sqrt(sin(t*pi)),1.042,ink)
    if k==0:brow.scale.x=-1
def grin(t):return -.317+.76*(t-.46)**2+.08*t
def chin(t):return grin(t)-.368*(sin(t*pi)**.67)
patch('smile',-.62,.64,lambda t:chin(t)-.015,lambda t:grin(t)+.02,1.02,ink,40,9)
for i in range(7):
    a=i/7+.009;b=(i+1)/7-.009
    patch('tooth'+str(i),-.62+1.26*a,-.62+1.26*b,lambda t:chin(a+(b-a)*t)+.015,lambda t:grin(a+(b-a)*t)-.015,1.031,cream,6,6)
# Petites cornes recourbées, utilisées par les personnages à poils.
def horn():
    v=[];f=[]
    for j in range(16):
        t=j/15
        c=Vector((.12*sin(pi*t)-.035*t,.51*t,-.13*t))
        for i in range(14):
            a=i*pi/7;r=.188*(1-t**1.18)*(.98+.038*sin(8*pi*t))+.006
            v.append(c+Vector((r*sin(a),0,r*cos(a))))
            if j:
                a=(j-1)*14+i;b=(j-1)*14+(i+1)%14
                f.append([a,b,b+14,a+14])
    return shape('horn',v,f,rim)
horn().location=(-2.3,1,0)
# Lettrage volumique avec chanfreins, une géométrie par lettre pour les rebonds.
font=bpy.data.fonts.load(str(root/'LilitaOne-Regular.ttf'))
for i,char in enumerate('BOUM!'):
    bpy.ops.object.text_add(location=(-2.1+i*1.05,-2.3,0))
    ob=bpy.context.object
    cu=ob.data
    cu.body=char
    cu.font=font
    cu.size=1.5
    cu.resolution_u=5
    cu.bevel_depth=.026
    cu.bevel_resolution=3
    cu.extrude=.16
    cu.align_x='CENTER'
    cu.align_y='CENTER'
    bpy.ops.object.convert(target='MESH')
    add(bpy.context.object,'letter'+str(i),gold,False)
# Paquet de géométries quantifiées avec normales de coin. Pas de chemins locaux.
def export():
    blob=bytearray();description={}
    for ob in outputs:
        mesh=ob.data
        mesh.calc_loop_triangles()
        coords=[];indices=[];unique={}
        for tri in mesh.loop_triangles:
            for loop in tri.loops:
                p=mesh.vertices[mesh.loops[loop].vertex_index].co
                normal=mesh.corner_normals[loop].vector
                v=tuple(round(x*10000) for x in p)+tuple(round(x*1000) for x in normal)
                if v not in unique:
                    unique[v]=len(coords);coords.append(v)
                indices.append(unique[v])
        description[ob.name]=[len(blob),len(coords),len(indices)]
        for row in coords: blob.extend(struct.pack('<6h',*row))
        blob.extend(struct.pack('<%dH'%len(indices),*indices))
    header=json.dumps(description,separators=(',',':')).encode('ascii')
    header+=b' '*(-len(header)%4)
    target=root.parent/'client'/'assets'/'models.bin'
    target.write_bytes(struct.pack('<I',len(header))+header+blob)
    print('Meshes:',len(outputs),'Bytes:',target.stat().st_size)
export()
if '--blend' in sys.argv:
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(root.parent.parent/'cineboom.blend'),compress=True)
