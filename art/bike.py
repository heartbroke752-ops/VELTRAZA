# Converts the supplied motorcycle model into public/models/bike.bin.
#   python art/bike.py path/to/Kawasaki_H2_rr.usdz
import bpy,bmesh,sys,json,struct,array,os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','models')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.usd_import(filepath=os.path.abspath(sys.argv[-1]))
for o in bpy.data.objects:
    if o.parent is None:o.scale=o.scale*100
bpy.context.view_layer.update()
# Axle positions (y,z) and tyre radius, in model metres. The nose faces -y.
AXLES={'front':(-.825,.300,.302),'rear':(.615,.318,.322)}
MID=(AXLES['front'][0]+AXLES['rear'][0])/2
def place(p):return (-p[0],p[2],p[1]-MID)

textures={}
def material(m):
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    base=b.inputs['Base Color']
    out={'color':[1,1,1],'metal':.2,'rough':.35,'tex':None}
    if base.is_linked:
        img=base.links[0].from_node.image
        if img.name not in textures:
            name='bike-%d.webp'%len(textures)
            textures[img.name]=name
            copy=img.copy()
            if max(copy.size)>1024:copy.scale(1024,1024)
            copy.file_format='WEBP'
            copy.filepath_raw=os.path.join(OUT,name)
            copy.save()
        out['tex']=textures[img.name]
    else:
        out['color']=[round(x,4) for x in base.default_value[:3]]
        for key,socket in (('metal','Metallic'),('rough','Roughness')):
            if not b.inputs[socket].is_linked:out[key]=round(b.inputs[socket].default_value,3)
    return out

groups={}
for o in [o for o in bpy.data.objects if o.type=='MESH']:
    o.data.calc_loop_triangles()
    if len(o.data.loop_triangles)>4000:
        mod=o.modifiers.new('d','DECIMATE');mod.ratio=.5
    mesh=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    mesh.transform(o.matrix_world)
    mesh.calc_loop_triangles()
    # Loose parts, joined across texture seams by position.
    parent={}
    def find(a):
        while parent.setdefault(a,a)!=a:
            parent[a]=parent[parent[a]];a=parent[a]
        return a
    key=[tuple(round(c,4) for c in v.co) for v in mesh.vertices]
    for t in mesh.loop_triangles:
        a,b,c=(find(key[i]) for i in t.vertices)
        parent[find(b)]=a;parent[find(c)]=a
    box={}
    for k in key:
        r=find(k);lo,hi=box.setdefault(r,([9]*3,[-9]*3))
        for i in range(3):lo[i]=min(lo[i],k[i]);hi[i]=max(hi[i],k[i])
    where={}
    for r,(lo,hi) in box.items():
        where[r]='body'
        dy,dz=hi[1]-lo[1],hi[2]-lo[2]
        cx,cy,cz=((lo[i]+hi[i])/2 for i in range(3))
        for name,(ay,az,rad) in AXLES.items():
            # A wheel part is round about the axle and no wider than a tyre.
            if abs(cy-ay)<.03 and abs(cz-az)<.03 and abs(dy-dz)<.03*dy+.012 and abs(cx)<.12 and hi[0]-lo[0]<.24 and dy<rad*2+.03:
                where[r]=name
    uv=mesh.uv_layers.active
    normals=mesh.corner_normals
    mat=material(mesh.materials[0])
    for t in mesh.loop_triangles:
        group=where[find(key[t.vertices[0]])]
        g=groups.setdefault((group,o.name),{'group':group,'mat':mat,'map':{},'v':[],'i':[]})
        for vi,li in zip(t.vertices,t.loops):
            p=place(mesh.vertices[vi].co)
            if group!='body':
                ay,az,_=AXLES[group]
                p=(p[0],p[1]-az,p[2]-(ay-MID))
            n=normals[li].vector
            n=(-n[0],n[2],n[1])
            st=uv.data[li].uv if uv and mat['tex'] else (0,0)
            vert=tuple(round(c,5) for c in p)+tuple(round(c,3) for c in n)+(round(st[0],5),round(1-st[1],5))
            at=g['map'].get(vert)
            if at is None:
                at=g['map'][vert]=len(g['v']);g['v'].append(vert)
            g['i'].append(at)

head={'axles':{k:[round(z,4),round(y-MID,4),r] for k,(y,z,r) in AXLES.items()},'parts':[]}
body=b''
for g in groups.values():
    head['parts'].append({'group':g['group'],**g['mat'],'n':len(g['v']),'i':len(g['i'])})
    body+=array.array('f',[c for v in g['v'] for c in v]).tobytes()+array.array('I',g['i']).tobytes()
text=json.dumps(head,separators=(',',':')).encode()
text+=b' '*(-len(text)%4)
with open(os.path.join(OUT,'bike.bin'),'wb') as f:f.write(struct.pack('<I',len(text))+text+body)
tris={}
for g in groups.values():tris[g['group']]=tris.get(g['group'],0)+len(g['i'])//3
print('DONE',tris,list(textures.values()),os.path.getsize(os.path.join(OUT,'bike.bin')))
