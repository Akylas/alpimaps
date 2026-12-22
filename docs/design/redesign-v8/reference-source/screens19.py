# action menus: one grammar for the menu of an item (search row, selected item), its sub menu, and a choice menu (samples are mine)
import tok
from ds import *
from screens import A, statusbar
import screens2, screens12
from screens2 import bg_page, sbh, homebar
PW=316
def _e(t): return t['plat']=='eink'
def ink(t): return '#000' if _e(t) else t['ink']
def ink2(t): return '#000' if _e(t) else t['ink2']
def panel(t):
    p=t['plat']
    if p=='ios': return lg(t,'thick',True)+'border-radius:28px;'
    if p=='and': return f"background:{t['c_low']};box-shadow:{t['shadow']};border-radius:24px;"
    return 'background:#fff;border:1.5px solid #000;border-radius:16px;'
def hair(t): return f'<div style="height:{1.5 if _e(t) else 1}px;background:{"#000" if _e(t) else t["hair"]};margin:4px 0;flex:none"></div>'
def head(t,icon,title,sub,back=False):
    e=_e(t); col='#000' if e else t['tint']
    lead=(f'<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;flex:none">{ic(t,"caretleft",20,ink(t))}</div>' if back else
          f'<div style="width:36px;height:36px;border-radius:11px;{"border:1.5px solid #000;" if e else "background:"+alpha(t["tint"],.16)+";"}display:flex;align-items:center;justify-content:center;flex:none">{ic(t,icon,20,col)}</div>')
    return (f'<div style="display:flex;align-items:center;gap:10px;height:52px;padding:0 6px">{lead}<div style="min-width:0"><div style="font:600 16px/20px {t["font"]};color:{ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</div>'
            f'<div style="font:400 12px/16px {t["font"]};color:{ink2(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{sub}</div></div></div>')
def prim(t,icon,label,w):
    e=_e(t)
    st='border:1.5px solid #000;background:#fff;border-radius:14px;' if e else (f"background:{t['fill']};border-radius:16px;" if t['plat']=='ios' else f"background:{t['c_high']};border-radius:16px;")
    col='#000' if e else t['tint']
    return f'<div style="width:{w}px;height:68px;box-sizing:border-box;{st}display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;flex:none">{ic(t,icon,24,col)}<span style="font:600 12px/1 {t["font"]};color:{ink(t)};white-space:nowrap">{label}</span></div>'
def row(t,icon,label,trail=None,check=False,danger=False):
    e=_e(t); c=t['danger'] if danger and not e else ink(t)
    tr=ic(t,'caretright',16,ink2(t)) if trail else (ic(t,'check',18,'#000' if e else t['tint']) if check else '')
    lead=ic(t,icon,22,c if danger else ink2(t)) if icon else '<span style="width:22px"></span>'
    return f'<div style="height:44px;display:flex;align-items:center;gap:14px;padding:0 10px;font:{500 if t["plat"]=="and" else 400} 15px/1 {t["font"]};color:{c}">{lead}<span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{label}</span>{tr}</div>'
def menu(t,header,prim_items,groups,w=PW):
    pw=(w-24-2*8)/3
    pr=f'<div style="display:flex;gap:8px;padding:2px 0 6px">{"".join(prim(t,i,l,pw) for i,l in prim_items)}</div>' if prim_items else ''
    gs=hair(t).join(''.join(row(t,*r) if isinstance(r,tuple) else r for r in g) for g in groups)
    return f'<div style="width:{w}px;box-sizing:border-box;padding:6px 12px 8px;{panel(t)}font-family:{t["font"]};color:{ink(t)}">{header}{hair(t) if prim_items else ""}{pr}{gs}</div>'
def pop(t,x,y,inner,arrow_x=None,w=PW):
    """the popover under its anchor: an arrow on iOS and E-ink, a plain drop down on Android"""
    p=t['plat']; ar=''
    if arrow_x is not None and p!='and':
        bg='#fff' if _e(t) else ('rgba(250,250,252,.9)' if t['mode']=='light' else 'rgba(40,40,44,.92)')
        bd='border-left:1.5px solid #000;border-top:1.5px solid #000;' if _e(t) else ''
        ar=f'<div style="position:absolute;left:{arrow_x-x-8}px;top:{y-8+0}px;width:16px;height:16px;transform:rotate(45deg);background:{bg};{bd}border-radius:3px 0 0 0"></div>'
    return ar+A(x,y,inner)
def rows_bg(t,rows,hl,chips=True,label='40 results'):
    e=_e(t); W=374
    o=statusbar(t)
    o+=A(8,52,f'<div style="display:flex;align-items:center;gap:4px;width:{W}px">{iconbtn(t,"arrowleft","standard",44,isz=24)}<div style="flex:1">{searchbar(t,"grenoble",W-52,trail="x").replace(t["ink3"],t["ink"],1)}</div></div>')
    y=52+sbh(t)+10
    if chips:
        o+=A(16,y,f'<div style="display:flex;gap:8px">{chip(t,"Around the selection","mappin","filter",False,32)}{chip(t,"Sources","slidershorizontal","filter",False,32)}</div>'); y+=44
    o+=A(20,y,f'<div style="font:600 13px/1 {t["font"]};color:{ink2(t)}">{label}</div>'); y+=22
    RH=88; items=''
    for k,(icon,title,sub,dist) in enumerate(rows):
        on=k==hl
        tl=f'<div style="width:42px;height:42px;border-radius:12px;background:{"#000" if e else t["tint"]};display:flex;align-items:center;justify-content:center;flex:none">{ic(t,icon,22,"#fff" if e else t["ontint"],fill=True)}</div>'
        bg=(f'background:{alpha(t["tint"],.10) if not e else "#eee"};' if on else '')
        items+=(f'<div style="height:{RH}px;box-sizing:border-box;padding:0 4px 0 12px;display:flex;align-items:center;gap:12px;{bg}border-bottom:1px solid {"#000" if e else t["hair"]}">{tl}'
                f'<div style="flex:1;min-width:0"><div style="font:600 16px/20px {t["font"]};color:{ink(t)}">{title}</div><div style="font:400 13px/17px {t["font"]};color:{ink2(t)}">{sub}</div></div>'
                f'<span style="font:400 13px/1 {t["font"]};color:{ink2(t)}">{dist}</span><div style="width:36px;display:flex;justify-content:center">{ic(t,"dotsthreevertical",20,ink(t))}</div></div>')
    sheetbg='background:#fff;' if e else f'background:{t["surface"] if t["plat"]=="ios" else t["c_low"]};'
    o+=A(8,y,f'<div style="width:374px;overflow:hidden;border-radius:16px;{sheetbg}">{items}</div>')
    return o,y+hl*RH+RH
PLACE_ROWS=[('envelope','Grenoble Île Verte','Post office · 38 Avenue Maréchal Randon, Grenoble','1.5 km'),('buildings','Grenoble Habitat','Estate agent · 44 Avenue Marcel Berthelot','2 km'),('info','Grenoble Institute of Technology','Government · 46 Avenue Félix Viallet','2.5 km'),('envelope','Grenoble Bureau de poste','Post office · 48 Rue de Stalingrad, Grenoble','1.9 km'),('envelope','Grenoble Foch','Post office · Maréchal Foch, Grenoble','2.5 km')]
ROUTE_ROWS=[('personsimplehike','Lac Blanc loop','Hiking · 12.4 km · 3 h 40 · 640 m','1.2 km'),('personsimplebike','Vercors gravel loop','Gravel · 41 km · 2 h 50 · 720 m','4 km'),('personsimplehike','Belvédère short loop','Hiking · 8.9 km · 2 h 20 · 380 m','1.2 km'),('personsimplehike','Crête and descent','Hiking · 16.2 km · 5 h 50 · 1 020 m','1.2 km'),('personsimplebike','Isère valley ride','Gravel · 28 km · 1 h 40 · 210 m','6 km')]
def screen(plat,mode,key):
    t=tok.T(plat,mode)
    if key in('place','share'):
        o,yb=rows_bg(t,PLACE_ROWS,0)
        if key=='place':
            h=head(t,'envelope','Grenoble Île Verte','Post office · 1.5 km')
            m=menu(t,h,[('info','Information'),('bookmarksimple','Save'),('signpost','Directions')],
                   [[('flag','Directions from here')],[('bookopen','Wikipedia'),('moon','Astronomy'),('mountains','3D peaks viewer')],[('globe','Search the web'),('sharenetwork','Share',True)]])
        else:
            h=head(t,None,'Share','Grenoble Île Verte',back=True)
            m=menu(t,h,None,[[('mappin','Address'),('crosshair','Position')],[('sharenetwork','Share as GeoJSON file'),('downloadsimple','Save GeoJSON file')]])
        o+=pop(t,390-8-PW,yb+8,m,arrow_x=390-8-18)
    elif key=='press':
        import screens12
        from screens import mapbg
        o=mapbg(t,'ex')+statusbar(t)+screens12.route_chrome(t,0)
        px,py=195,300
        o+=A(px-26,py-26,f'<div style="width:52px;height:52px;border-radius:26px;background:{alpha(t["tint"],.20) if not _e(t) else "transparent"};{"border:1.5px dashed #000;" if _e(t) else ""}"></div>')
        o+=A(px-19,py-38,f'<div style="width:38px;height:38px;border-radius:19px 19px 19px 4px;transform:rotate(-45deg);background:{"#000" if _e(t) else t["tint"]};border:3px solid {t["solid"]};box-shadow:0 2px 6px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center"><div style="transform:rotate(45deg)">{ic(t,"crosshairsimple",18,"#fff" if _e(t) else t["ontint"])}</div></div>')
        h=head(t,'crosshairsimple','45.9237° N, 6.8694° E','1 042 m · near Les Moussoux')
        m=menu(t,h,[('signpost','Directions'),('bookmarksimple','Save'),('info','What is here')],
               [[('flag','Directions from here'),('cloudsun','Weather here')],[('moon','Astronomy'),('mountains','3D peaks viewer')],[('copy','Copy coordinates'),('sharenetwork','Share position',True)]])
        o+=pop(t,(390-PW)/2,py+16,m,arrow_x=px)
    elif key=='switches':
        keep=screens2._more_pop; screens2._more_pop=lambda t,w=0,ax=0: ''
        t0,o=screens2.plan_screen(plat,mode,'more'); screens2._more_pop=keep
        W=320; e=_e(t)
        def srow(title,sub,on):
            return (f'<div style="display:flex;align-items:center;gap:14px;padding:12px 16px;box-sizing:border-box;width:{W}px"><div style="flex:1;min-width:0"><div style="font:{500 if t["plat"]=="and" else 600} 15px/1.25 {t["font"]};color:{ink(t)}">{title}</div>'
                    f'<div style="font:400 13px/1.3 {t["font"]};color:{ink2(t)};margin-top:2px">{sub}</div></div>{switch(t,on)}</div>')
        rows=[("Récupération automatique du profil d’élévation","Ça prend plus de temps",True),("Récupération automatique des statistiques routières","Ça prend plus de temps",False),("Calcul des étapes","Inclure les instructions pas à pas lors du calcul d’un itinéraire",False)]
        inner=''.join((divider(t,16) if k else '')+srow(*r) for k,r in enumerate(rows))
        y=sbh(t)+4+40+10+144+10+36+10+40+10
        o+=A(390-16-W,y,popover(t,inner,W,'top',250))
        return t,bg_page(t,o)+homebar(t) if False else (t,o)
    elif key=='route':
        o,yb=rows_bg(t,ROUTE_ROWS,0,chips=False,label='6 routes')
        h=head(t,'personsimplehike','Lac Blanc loop','Hiking · 12.4 km')
        m=menu(t,h,[('pencilsimple','Edit'),('navigationarrow','Navigate'),('chartlineup','Profile')],
               [[('chartbar','Stats'),('eyeslash','Hide on the map')],[('sharenetwork','Share',True)],[('trash','Delete',False,False,True)]])
        o+=pop(t,390-8-PW,yb+8,m,arrow_x=390-8-18)
    else:
        o,yb=rows_bg(t,PLACE_ROWS,-1)
        # a choice menu from the Sources chip: one pick, the current one ticked
        h=head(t,'slidershorizontal','Search in','Choose the sources')
        m=menu(t,h,None,[[('globe','Everywhere',False,True),('mappin','Offline maps only'),('house','Saved items')]],w=268)
        o+=pop(t,16,52+sbh(t)+10+32+8,m,arrow_x=16+130,w=268)
    return t,bg_page(t,o)+homebar(t)
