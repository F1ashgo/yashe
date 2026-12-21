"""Build small, texture-independent glTF furniture assets. Coordinates in metres,
Y up. Run with python3 scripts/unit13_furniture.py. No third party libraries."""
from math import sin, cos, pi, sqrt, copysign
from pathlib import Path
import json, struct

OUT = Path(__file__).resolve().parents[1] / 'view/src/assets/furniture'
OUT.mkdir(parents=True, exist_ok=True)
parts = {}


def surface(material, rows, cols, fn, flip=False):
    vertices, indices = parts.setdefault(material, ([], []))
    base = len(vertices)
    for i in range(rows+1):
        for j in range(cols+1):
            vertices.append(fn(i/rows, j/cols))
            if i and j:
                d = base + i*(cols+1)+j
                a, b, c = d-cols-2, d-1, d-cols-1
                indices.extend([a,c,b,b,c,d] if flip else [a,b,c,b,d,c])


def save(name):
    blob = bytearray()
    views, accessors, meshes, materials = [], [], [], []
    def buffer(data, fmt, kind):
        while len(blob)%4:
            blob.append(0)
        start = len(blob)
        for row in data:
            blob.extend(struct.pack('<'+fmt, *row))
        views.append(dict(buffer=0, byteOffset=start, byteLength=len(blob)-start))
        record = dict(bufferView=len(views)-1, componentType=5123 if fmt=='H' else 5126,
                      count=len(data), type=kind)
        if kind == 'VEC3':
            record.update(min=list(map(min,zip(*data))), max=list(map(max,zip(*data))))
        accessors.append(record)
        return len(accessors)-1
    for mat, (verts, idx) in parts.items():
        # Weld coincident poles and seams for smooth directional highlights.
        normals = {}
        keys = [tuple(round(t,6) for t in v[:3]) for v in verts]
        for i in range(0,len(idx),3):
            a,b,c = idx[i:i+3]
            x,y,z = [verts[b][j]-verts[a][j] for j in range(3)]
            u,v,w = [verts[c][j]-verts[a][j] for j in range(3)]
            for k in (a,b,c):
                n = normals.setdefault(keys[k], [0.,0.,0.])
                n[0] += y*w-z*v
                n[1] += z*u-x*w
                n[2] += x*v-y*u
        def unit(n):
            length = sqrt(sum(x*x for x in n))
            return tuple(x/length for x in n) if length else (0,1,0)
        pos = buffer([v[:3] for v in verts], 'fff', 'VEC3')
        norm = buffer([unit(normals[k]) for k in keys], 'fff', 'VEC3')
        color = buffer([(v[3],)*3 for v in verts], 'fff', 'VEC3')
        meshes.append(dict(attributes=dict(POSITION=pos,NORMAL=norm,COLOR_0=color),
                           indices=buffer([(k,) for k in idx],'H','SCALAR'), material=len(materials)))
        materials.append(dict(name=mat,doubleSided=True))
    parts.clear()
    while len(blob)%4:
        blob.append(0)
    doc = dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],
               meshes=[dict(primitives=meshes)],materials=materials,buffers=[dict(byteLength=len(blob))],
               bufferViews=views,accessors=accessors)
    js = json.dumps(doc,separators=(',',':')).encode()
    js += b' '*(-len(js)%4)
    (OUT/(name+'.glb')).write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(blob),len(js),0x4e4f534a)
                                     + js + struct.pack('<II',len(blob),0x004e4942)+blob)


def signed(x,e):
    return copysign(abs(x)**e,x) if abs(x)>1e-8 else 0


def cushion(mat, center, size, power=.38, tilt=0, angle=0, creases=0):
    def sample(u,v):
        a,b = (u-.5)*pi, v*2*pi
        h = signed(sin(a),power)
        r = signed(cos(a),power)
        x,z = signed(cos(b),power)*r, signed(sin(b),power)*r
        f = creases*.025*(sin(z*23+3*x)+.55*sin(x*42-5*z))*(abs(z)**5+abs(x)**5)
        x,y,z = x*size[0]/2,(h+f)*size[1]/2,z*size[2]/2
        x,y = x*cos(tilt)-y*sin(tilt),y*cos(tilt)+x*sin(tilt)
        return center[0]+x*cos(angle)-z*sin(angle),center[1]+y,center[2]+z*cos(angle)+x*sin(angle),.85+.13*h+f
    surface(mat, 16, 40, sample)


def leg(mat, start, end, bottom, top):
    def sample(u,v):
        r = bottom*(1-u)+top*u
        x,y,z = [a+(b-a)*u for a,b in zip(start,end)]
        return x+r*cos(v*2*pi),y,z+r*sin(v*2*pi),.56+.42*u
    surface(mat, 1, 12, sample)


# Curved, upholstered dining chair. Back at negative Z.
for x in [-1,1]:
    for z in [-1,1]:
        leg('walnut',(.19*x,0,.18*z),(.16*x,.44,.15*z),.011,.019)
    leg('walnut',(.164*x,.41,-.12),(.203*x,.669,-.11),.012,.014)
cushion('sofaLeather',(0,.44,0),(.46,.085,.425),.53)
for h, radius, thick, mat in [(.674,.043,.023,'walnut'),(.747,.085,.036,'sofaLeather')]:
    def back(u,v):
        a = (u-.5)*2.65
        b = v*2*pi
        r = .213 + thick*signed(cos(b),.65)
        return r*sin(a),h+radius*signed(sin(b),.65)-.04*a*a,-r*cos(a),.85+.15*sin(b)
    surface(mat,32,14,back,True)
    for sign in [-1,1]:
        cushion(mat,(sign*.207,h-.070,-.052),(.051,radius*1.97,.052),.8)
save('chair')

# Two-seat loveseat between the bedroom trim and the window surround.
width = 1.150
arm = .085
seat = (width - 2*arm) / 2
foot = width/2 - .063
for x in [-.316,.316]:
    for z in [-foot,foot]:
        leg('blackGold',(x,.01,z),(x,.17,z),.013,.022)
cushion('sofaLeather',(0,.208,0),(.82,.192,width),.235)
cushion('sofaLeather',(-.327,.52,0),(.15,.55,width-.03),.3,.06)
for sign in [-1,1]:
    cushion('sofaLeather',(.06,.374,seat/2*sign),(.69,.184,seat-.006),.34,creases=.65)
    cushion('sofaLeather',(-.182,.647,seat/2*sign),(.196,.5,seat-.002),.42,.18,creases=.7)
    cushion('sofaLeather',(.016,.443,(width-arm)/2*sign),(.79,.343,arm),.35)
    cushion('pillowSand' if sign>0 else 'bedSheet',(-.018,.608,.312*sign),(.17,.345,.307),.59,.35,.22*sign,1.6)
save('sofa')

# Soft quilt with a folded edge, hanging sides and ribbed charcoal runner.
for name,width,length in [('double',1.509,1.405),('single',.914,1.436)]:
    def cloth(u,v):
        x,z = u*length, (v-.5)*width
        edge = max(0,abs(v-.5)*2-.89)/.11
        ripple = .012*sin(16*x+2*sin(7*z))+.006*sin(35*z+9*x)+.003*sin(90*x-45*z)
        pinch = .009*(abs(cos(5*pi*v))**48+abs(cos(6*pi*u))**42)
        y = .095+ripple-pinch-.255*edge**2.7+.012*sin(54*x)*edge
        return x,y,z+edge*(.014*sin(x*42)+.006*sin(x*69)), .94-3*pinch-.21*edge
    surface('bedSheet',70,64,cloth,True)
    def runner(u,v):
        x,y,z,c = cloth(.1+u*.294,v)
        return x+.012*sin(z*9),y+.026+.006*sin(17*u)+.003*sin(92*u),z*1.018,c
    surface('throw',48,64,runner,True)
    cushion('bedSheet',(length-.121,.092,0),(.299,.105,width*.967),.32,creases=1.3)
    cushion('bedSheet',(.075,.035,0),(.16,.109,width*.952),.32)
    for z in ([0] if name=='single' else [-.353,.353]):
        cushion('bedSheet',(length+.268,.108,z),(.421,.195,.665),.59,.21,creases=2)
    save(name)
