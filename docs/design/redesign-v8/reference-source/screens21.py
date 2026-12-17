# layers: one sheet, four pages that slide (Layers, Add a layer, Layer options, Offline data). Names, sizes and values are samples of mine.
import tok
from ds import *
from screens import A, mapbg, statusbar, homebar
import screens20 as P20
from screens2 import pb
SHH=576
def _e(t): return t['plat']=='eink'
def ink(t): return '#000' if _e(t) else t['ink']
def ink2(t): return '#000' if _e(t) else t['ink2']
def ink3(t): return '#000' if _e(t) else t['ink3']
def acc(t): return '#000' if _e(t) else t['tint']
def BH(t): return SHH-10-26-pb(t)
FADE='-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 34px),transparent);mask-image:linear-gradient(180deg,#000 calc(100% - 34px),transparent);'

def hdr(t,title,sub=None,back=False,right=''):
    left=f'<span style="flex:none">{iconbtn(t,"arrowleft","standard",40,isz=24)}</span>' if back else ''
    s=f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)}">{sub}</div>' if sub else ''
    return (f'<div style="display:flex;align-items:center;gap:{6 if back else 0}px;height:52px;box-sizing:border-box;padding:0 {12 if back else 16}px 0 {8 if back else 16}px;flex:none">{left}'
            f'<div style="flex:1;min-width:0;padding-left:{4 if back else 0}px"><div style="font:{600 if not _e(t) else 700} 20px/24px {t["font"]};color:{ink(t)}">{title}</div>{s}</div>{right}</div>')
def label(t,text,pad='12px 16px 4px'):
    return f'<div style="padding:{pad};font:{600 if not _e(t) else 700} 13px/16px {t["font"]};color:{ink2(t)}">{text}</div>'

def thumb(t,kind):
    e=_e(t); d=t['mode']=='dark'
    if e:
        bg='#fff'; pat={'topo':'<path d="M0 30 Q12 20 24 28 T48 18M0 40 Q14 30 26 38 T48 30M0 18 Q10 10 22 16 T48 8" stroke="#000" fill="none" stroke-width="1.2"/>',
            'street':'<path d="M0 14H48M0 32H48M16 0V48M34 0V48" stroke="#000" stroke-width="2"/>','image':'<g fill="#000"><circle cx="10" cy="12" r="1.5"/><circle cx="26" cy="20" r="1.5"/><circle cx="38" cy="10" r="1.5"/><circle cx="16" cy="34" r="1.5"/><circle cx="34" cy="38" r="1.5"/></g>',
            'over':'<path d="M0 48L24 8L48 48Z" fill="#000" opacity=".25"/><path d="M0 48L24 8L48 48" stroke="#000" fill="none" stroke-width="1.5"/>'}[kind]
        return f'<svg width="48" height="48" viewBox="0 0 48 48" style="flex:none;border-radius:10px;border:1.5px solid #000;background:#fff">{pat}</svg>'
    base={'topo':('#DCE7C8','#2d3a22'),'street':('#EFEAE0','#34383c'),'image':('#5b6b4a','#1d2619'),'over':('#E7EDF5','#1c2430')}[kind]
    bg=base[1] if d else base[0]
    pat={'topo':'<path d="M0 30 Q12 20 24 28 T48 18M0 40 Q14 30 26 38 T48 30M0 18 Q10 10 22 16 T48 8" stroke="#A9764B" fill="none" stroke-width="1" opacity=".8"/><path d="M0 46 L48 4" stroke="#fff" stroke-width="2.5" opacity=".7"/>',
         'street':'<path d="M0 14H48M0 32H48" stroke="#fff" stroke-width="5"/><path d="M16 0V48M34 0V48" stroke="#E4B04A" stroke-width="3"/>',
         'image':'<circle cx="14" cy="16" r="12" fill="#7d8a5f" opacity=".7"/><circle cx="34" cy="34" r="14" fill="#3f4a2f" opacity=".8"/><path d="M0 40 Q20 30 48 44" stroke="#9aa684" stroke-width="3" fill="none"/>',
         'over':'<path d="M0 48L24 8L48 48Z" fill="#E5484D" opacity=".55"/><path d="M12 48L32 20L48 48Z" fill="#F5A524" opacity=".6"/>'}[kind]
    return f'<svg width="48" height="48" viewBox="0 0 48 48" style="flex:none;border-radius:10px;background:{bg};box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)">{pat}</svg>'

# ---- pages --------------------------------------------------------------------
def f_root(t):
    W=358
    add=btn(t,'tonal','Add','plus',h=36)
    chips=f'<div style="display:flex;gap:8px;padding:2px 16px 0">{chip(t,"Contours","waveform","filter",True,32)}{chip(t,"Buildings","buildings","filter",False,32)}{chip(t,"Pitch","cube","filter",False,32)}</div>'
    off=(f'<div style="margin:12px 16px 0;{soft(t,14)}padding:10px 12px;display:flex;align-items:center;gap:12px">{ic(t,"database",24,acc(t))}'
         f'<div style="flex:1;min-width:0"><div style="font:{600 if not _e(t) else 700} 15px/20px {t["font"]};color:{ink(t)}">Offline data</div><div style="font:400 12px/16px {t["font"]};color:{ink2(t)}">World, 2 regions · 1.3 GB</div></div>{ic(t,"caretright",20,ink2(t))}</div>')
    rows=f'{layer_row(t,"Hillshade",0.7,"70 %",W)}{layer_row(t,"Satellite imagery",0.4,"40 %",W)}<div style="opacity:.55">{layer_row(t,"Slope steepness",0.0,"0 %",W)}</div>'
    stack=f'<div style="display:flex;flex-direction:column;gap:8px;padding:0 16px">{rows}</div>'
    return f'{hdr(t,"Layers",right=add)}{chips}{off}{label(t,"Layer stack","14px 16px 6px")}{stack}'

def lrow_add(t,name,sub,kind,added=False):
    r=f'<span style="display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 10px;border-radius:14px;font:500 12px/1 {t["font"]};color:{ink2(t)};{"border:1.5px solid #000;" if _e(t) else "background:"+t["fill"]+";" if t["plat"]=="ios" else "background:"+t["c_high"]+";"}">{ic(t,"check",14,ink2(t))}Added</span>' if added else iconbtn(t,'plus','tonal',36,isz=20)
    return (f'<div style="display:flex;align-items:center;gap:12px;height:64px;box-sizing:border-box;padding:0 16px;{"opacity:.7;" if added else ""}">{thumb(t,kind)}<div style="flex:1;min-width:0"><div style="font:{600 if not _e(t) else 700} 15px/20px {t["font"]};color:{ink(t)}">{name}</div>'
            f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)}">{sub}</div></div>{r}</div>')
def f_add(t):
    srch=f'<div style="padding:2px 16px 8px;flex:none">{searchbar(t,"Search sources",358)}</div>'
    items=[('IGN Plan','Topographic · France','topo',True),('OpenCycleMap','Cycling · Europe','street',False),('OpenStreetMap','Streets · Worldwide','street',False),('OpenTopoMap','Topographic · Worldwide','topo',True),
           ('Satellite imagery','Imagery · Worldwide','image',True),('Slope steepness','Overlay · Alps','over',False),('Swisstopo','Topographic · Switzerland','topo',False),('Waymarked trails','Overlay · Worldwide','over',False)]
    rows=''.join(lrow_add(t,*i) for i in items)
    return f'{hdr(t,"Add a layer","Already added ones are marked",back=True)}{srch}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{rows}</div>'

def swatch(t,hexv):
    return f'<span style="display:inline-flex;align-items:center;gap:8px"><span style="width:26px;height:26px;border-radius:8px;background:{hexv};box-shadow:inset 0 0 0 1px rgba(0,0,0,.25)"></span>{P20.mchip(t,hexv.upper())}</span>'
def f_opts(t):
    P20.PW=390
    pills=f'<div style="display:flex;gap:8px;padding:2px 16px 4px;flex:none">{chip(t,"Download","downloadsimple","filter",False,34)}{chip(t,"Cache only","cloudslash","filter",True,34)}{chip(t,"Tile filter","funnel","filter",False,34)}</div>'
    seg_=f'<div style="padding:10px 16px 12px"><div style="font:{500 if not _e(t) else 700} 15px/20px {t["font"]};color:{ink(t)};margin-bottom:8px">Hillshade method</div>{seg(t,[{"label":x} for x in ("Standard","Combined","Multi")],1,358)}</div>'
    body=(label(t,"Rendering","8px 16px 0")+
          P20.prow(t,'Contrast','1.20',.6,.5,'0','2',True)+P20.prow(t,'Height scale','1.0',.2,.2,'0.5','3')+seg_+
          P20.prow(t,'Illumination direction','315°',.875,.875,'0°','360°')+P20.srowsw(t,'Light rotates with the map','The light stays at the top of the screen',True)+
          label(t,"Colors","12px 16px 0")+''.join(f'<div style="display:flex;align-items:center;height:52px;padding:0 16px;font:{500 if not _e(t) else 700} 15px/1 {t["font"]};color:{ink(t)}"><span style="flex:1">{n}</span>{swatch(t,c)}</div>' for n,c in (('Highlight color','#ffffff'),('Accent color','#c9a46a'),('Shadow color','#27313c'))))
    foot=f'<div style="display:flex;gap:8px;padding:8px 16px 0;flex:none">{btn(t,"tonal","Clear cache","clockcountdown",w=175)}{btn(t,"danger","Remove layer","trash",w=175)}</div>'
    P20.PW=316
    return f'{hdr(t,"Hillshade","Cache · 48 MB",back=True)}{pills}<div style="flex:1;overflow:hidden;{"" if _e(t) else FADE}">{body}</div>{foot}'

def f_off(t):
    def row(icon,title,sub,on=True):
        return (f'<div style="display:flex;align-items:center;gap:12px;height:60px;box-sizing:border-box;padding:0 16px"><span style="width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex:none;{"border:1.5px solid #000;" if _e(t) else "background:"+alpha(t["tint"],.14)+";"}">{ic(t,icon,20,acc(t))}</span>'
                f'<div style="flex:1;min-width:0"><div style="font:{500 if not _e(t) else 700} 15px/20px {t["font"]};color:{ink(t) if on else ink2(t)}">{title}</div><div style="font:400 12px/16px {t["font"]};color:{ink2(t)}">{sub}</div></div>{switch(t,on)}</div>')
    pills=f'<div style="display:flex;gap:8px;padding:2px 16px 4px">{chip(t,"Rescan","arrowsclockwise","filter",False,34)}{chip(t,"Change folder","folderopen","filter",False,34)}</div>'
    body=(label(t,"World","8px 16px 0")+row('globe','Base map','world.mbtiles · 842 MB')+row('mountains','Terrain','world-terrain.mbtiles · 310 MB')+
          label(t,"Regions","12px 16px 0")+row('mountains','Mont Blanc massif','Map, terrain, contours · 118 MB')+row('mountains','Vanoise','Map, terrain · 64 MB',False)+
          f'<div style="padding:10px 16px 0;font:400 12px/1.4 {t["font"]};color:{ink2(t)}">A region is used over the world archives where it has tiles.</div>')
    return f'{hdr(t,"Offline data","Documents/AlpiMaps",back=True)}{pills}<div style="flex:1;overflow:hidden">{body}</div>'

def frame(t,fn,x=0,op=1):
    return f'<div style="position:absolute;left:{x}px;top:0;width:390px;height:{BH(t)}px;display:flex;flex-direction:column;opacity:{op}">{fn(t)}</div>'
def screen(plat,mode,key):
    t=tok.T(plat,mode); o=mapbg(t,'ex')+statusbar(t)
    if key=='slide': inner=frame(t,f_root,-176,.45)+frame(t,f_opts,214,.7)
    else: inner=frame(t,{'root':f_root,'add':f_add,'opts':f_opts,'off':f_off}[key])
    cont=f'<div style="position:relative;width:390px;height:{BH(t)}px;overflow:hidden">{inner}</div>'
    o+=f'<div style="position:absolute;left:0;bottom:0;width:390px">{sheet(t,cont,w=390,h=SHH,pad=0,pb=pb(t))}</div>'
    return t,o+homebar(t)
