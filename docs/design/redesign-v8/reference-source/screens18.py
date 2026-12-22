# search results and proposed routes on the map: one pager, two kinds of card (sample content is mine)
import math
import tok
from ds import *
from screens import A, mapbg, tag, tag_at
import screens12
from screens12 import small, _ink, route_chrome, status_pill
import screens2
CW=326; GAP=10
def _e(t): return t['plat']=='eink'
def pbm(t): return {'ios':34,'and':28,'eink':28}[t['plat']]
def card_style(t):
    p=t['plat']
    if p=='ios': return lg(t,'thick',True)+'border-radius:28px;'
    if p=='and': return f"background:{t['c_low']};box-shadow:{t['shadow']};border-radius:28px;"
    return 'background:#fff;border:1.5px solid #000;border-radius:16px;'
def ink(t): return '#000' if _e(t) else t['ink']
def ink2(t): return '#000' if _e(t) else t['ink2']
def tile(t,icon,size=44,color=None):
    e=_e(t); col='#000' if e else (color or t['tint'])
    st='border:1.5px solid #000;background:#fff;' if e else f'background:{alpha(col,.16)};'
    return f'<div style="width:{size}px;height:{size}px;border-radius:13px;{st}display:flex;align-items:center;justify-content:center;flex:none">{ic(t,icon,size*.5,col,fill=False)}</div>'
def open_chip(t,txt,on=True):
    e=_e(t); c='#000' if e else ('#1E8E3E' if on else t['danger'])
    return f'<span style="display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:13px;box-sizing:border-box;{"border:1px solid #000;" if e else "background:"+alpha(c,.14)+";"}font:600 12px/1 {t["font"]};color:{c};white-space:nowrap"><span style="width:7px;height:7px;border-radius:4px;background:{c}"></span>{txt}</span>'
def icon_btn(t,icon):
    e=_e(t)
    st='border:1.5px solid #000;background:#fff;' if e else (f"background:{t['fill2']};" if t['plat']=='ios' else f"background:{t['c_high']};")
    return f'<div style="width:40px;height:40px;border-radius:20px;{st}display:flex;align-items:center;justify-content:center;flex:none">{ic(t,icon,20,ink(t))}</div>'
def title_row(t,icon,title,sub,right=None):
    r=f'<div style="font:500 12px/1 {t["font"]};color:{ink2(t)};padding-top:4px;white-space:nowrap">{right}</div>' if right else ''
    return (f'<div style="display:flex;align-items:center;gap:12px">{tile(t,icon)}<div style="flex:1;min-width:0"><div style="font:600 17px/21px {t["font"]};color:{ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</div>'
            f'<div style="font:400 13px/18px {t["font"]};color:{ink2(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{sub}</div></div>{r}</div>')
def place_card(t,icon,title,addr,dist,open_txt,pills):
    p=t['plat']
    save=btn(t,'primary','Save','bookmarksimple',h=40) if p!='eink' else btn(t,'primary','Save','bookmarksimple',h=40)
    row3=f'<div style="display:flex;align-items:center;gap:8px"><div style="flex:1;display:flex">{save}</div>{"".join(icon_btn(t,i) for i in pills)}</div>'
    return (f'<div style="width:{CW}px;height:162px;box-sizing:border-box;padding:14px;display:flex;flex-direction:column;gap:10px;font-family:{t["font"]};{card_style(t)}">'
            f'{title_row(t,icon,title,addr,dist)}<div style="display:flex;align-items:center;justify-content:space-between;height:26px">{open_chip(t,open_txt)}<span style="display:flex;align-items:center;gap:10px;font:500 12px/1 {t["font"]};color:{ink2(t)}">{ic(t,"wheelchair",16,ink2(t))}{ic(t,"forkknife",16,ink2(t))}</span></div>{row3}</div>')
SEQ=[('Path',.18),('Track',.14),('Path',.2),('Gravel',.14),('Path',.08),('Track',.14),('Paved',.12)]
SCOL={'Path':('#A6AF8F',185),'Track':('#AD9067',150),'Gravel':('#A89070',165),'Paved':('#D7D7D7',45)}
def profile(t,w,h=46):
    e=_e(t); n=64
    ys=[.5+.34*math.sin(i/n*math.pi*1.6)+.12*math.sin(i/n*17)-.18*(i/n) for i in range(n+1)]
    lo,hi=min(ys),max(ys); ys=[(y-lo)/(hi-lo) for y in ys]
    col=t['slope']; cols=[]
    bars=''; step=w/n
    for i in range(n):
        d=abs(ys[i+1]-ys[i])*n/4.2; b=0 if d<.35 else 1 if d<.7 else 2 if d<1.1 else 3
        y0=h-4-ys[i]*(h-12)
        fill='#d9d9d9' if e else col['stroke'][b]
        bars+=f'<rect x="{i*step:.2f}" y="{y0:.1f}" width="{step+.4:.2f}" height="{h-y0:.1f}" fill="{fill}" opacity="{1 if e else .55}"/>'
    line='M'+' L'.join(f'{i*step:.1f},{h-4-ys[i]*(h-12):.1f}' for i in range(n+1))
    return f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" style="display:block;border-radius:6px">{bars}<path d="{line}" fill="none" stroke="{"#000" if e else ink(t)}" stroke-width="{1.6 if e else 1.4}" stroke-linejoin="round"/></svg>'
def surface_strip(t,w):
    e=_e(t); out=''; x=0
    for name,f in SEQ:
        c=SCOL[name]; out+=f'<div style="width:{f*100:.1f}%;background:{"rgb(%d,%d,%d)"%(c[1],c[1],c[1]) if e else c[0]};{"border-right:1px solid #000;" if e else ""}"></div>'
    return f'<div style="display:flex;width:{w}px;height:7px;border-radius:{3 if e else 3.5}px;overflow:hidden;{"border:1px solid #000;" if e else ""}">{out}</div>'
def stat(t,icon,txt):
    return f'<span style="display:inline-flex;align-items:center;gap:5px;font:600 14px/1 {t["font"]};color:{ink(t)};font-feature-settings:\'tnum\' 1;white-space:nowrap">{ic(t,icon,16,ink2(t))}{txt}</span>'
def route_card(t,icon,title,sub,km,up,dur,level,quality,legend):
    e=_e(t); w=CW-28
    lc_={'Easy':'#1E8E3E','Moderate':'#B87E00','Hard':'#C62828'}[level]; lc_='#000' if e else lc_
    lvl=f'<span style="display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;border-radius:12px;{"border:1px solid #000;" if e else "background:"+alpha(lc_,.14)+";"}font:600 12px/1 {t["font"]};color:{lc_};white-space:nowrap"><span style="width:7px;height:7px;border-radius:4px;background:{lc_}"></span>{level}</span>'
    q=f'<span style="display:inline-flex;align-items:center;gap:4px;font:600 12px/1 {t["font"]};color:{ink2(t)}">{ic(t,"sealcheck",15,ink2(t))}{quality}</span>'
    bm=f'<div style="width:36px;height:36px;border-radius:18px;{"border:1.5px solid #000;" if e else "background:"+(t["fill2"] if t["plat"]=="ios" else t["c_high"])+";"}display:flex;align-items:center;justify-content:center;flex:none">{ic(t,"bookmarksimple",18,ink(t))}</div>'
    head=(f'<div style="display:flex;align-items:center;gap:12px">{tile(t,icon)}<div style="flex:1;min-width:0"><div style="font:600 17px/21px {t["font"]};color:{ink(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{title}</div>'
          f'<div style="font:400 13px/18px {t["font"]};color:{ink2(t)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{sub}</div></div>{bm}</div>')
    stats=f'<div style="display:flex;align-items:center;justify-content:space-between">{stat(t,"ruler",km)}{stat(t,"trendup",up)}{stat(t,"timer",dur)}{lvl}</div>'
    prof=f'<div style="display:flex;flex-direction:column;gap:4px">{profile(t,w)}{surface_strip(t,w)}</div>'
    leg=f'<div style="display:flex;align-items:center;justify-content:space-between;font:400 12px/1 {t["font"]};color:{ink2(t)}"><span style="white-space:nowrap">{legend}</span>{q}</div>'
    return (f'<div style="width:{CW}px;height:206px;box-sizing:border-box;padding:14px;display:flex;flex-direction:column;gap:9px;font-family:{t["font"]};{card_style(t)}">{head}{stats}{prof}{leg}</div>')
def leg_html(t,items):
    out=''
    for name,pc in items:
        c=SCOL[name]; col=('#000' if _e(t) else c[0]); out+=f'<span style="display:inline-flex;align-items:center;gap:5px;margin-right:10px;white-space:nowrap"><span style="width:8px;height:8px;border-radius:4px;background:{"rgb(%d,%d,%d)"%(c[1],c[1],c[1]) if _e(t) else col};{"border:1px solid #000;" if _e(t) else ""}"></span>{name} {pc}%</span>'
    return out
def pager(t,cards,cardh,page,total,label):
    """the page header (query and position, close) and the cards, the neighbours showing 22 pt on each side"""
    x0=(390-CW)/2; bottom=pbm(t)-6
    hdr_y=844-bottom-cardh-10-32
    o=A(16,hdr_y,status_pill(t,f'{label} · {page+1} of {total}',dot=False))
    o+=A(390-16-32,hdr_y,small(t,ic(t,'x',18,_ink(t)),32))
    for k,c in enumerate(cards):
        x=x0+(k-page)*(CW+GAP)
        if x>390 or x+CW<0: continue
        o+=A(x,844-bottom-cardh,c)
    return o,cardh+10+32+bottom
def pin(t,x,y,icon):
    e=_e(t)
    return A(x-19,y-38,f'<div style="width:38px;height:38px;border-radius:19px 19px 19px 4px;transform:rotate(-45deg);background:{"#000" if e else t["tint"]};border:3px solid {t["solid"]};box-shadow:0 2px 6px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center"><div style="transform:rotate(45deg)">{ic(t,icon,18,"#fff" if e else t["ontint"],fill=True)}</div></div>')
def dot(t,x,y,on=False):
    e=_e(t); c='#000' if e else t['tint']
    return A(x-8,y-8,f'<div style="width:16px;height:16px;border-radius:8px;background:{c};border:2.5px solid #fff;box-sizing:border-box;box-shadow:0 1px 3px rgba(0,0,0,.4)"></div>')
PLACES=[('Pizzeria Da Vinci','Rue Lafayette, Grenoble','210 m','Open · until 22:30',True),('Le Petit Bouchon','Place Notre-Dame','340 m','Open · until 23:00',True),('Chez Marcel','4 Rue Saint-Jacques','480 m','Closed · opens 11:30',False),('La Table du Lac','Quai Perrière','620 m','Open · until 21:30',True)]
DOTS=[(95,170),(150,230),(250,190),(300,270),(70,310),(310,360),(130,380),(240,410),(105,470),(290,470),(190,150)]
def places_screen(plat,mode,page=1):
    t=tok.T(plat,mode); e=plat=='eink'
    o=mapbg(t,'ex')+screens12.statusbar(t)
    sel=(195,330)
    for (x,y) in DOTS: o+=dot(t,x,y)
    o+=pin(t,sel[0],sel[1],'forkknife')
    cards=[place_card(t,'forkknife',n,a,d,oo,['info','globe','phone']) for n,a,d,oo,_ in PLACES]
    po,sh=pager(t,cards,162,page,12,'Pizza')
    return t,o+route_chrome(t,sh)+po+screens12.homebar(t)
def routes_screen(plat,mode,page=0,kind='hike'):
    t=tok.T(plat,mode); e=plat=='eink'
    o=mapbg(t,'ex')+screens12.statusbar(t)
    S=(150,470)
    P=[('M150,470 C70,400 60,250 150,190 S300,200 300,300 S210,450 150,470','A','12.4 km'),
       ('M150,470 C120,380 140,300 200,260 S250,330 240,400 S190,460 150,470','B','8.9 km'),
       ('M150,470 C60,430 40,330 70,270 S120,210 110,150 S280,130 330,240 S220,470 150,470','C','16.2 km')]
    order=[k for k in range(3) if k!=page]+[page]
    anchors=[(300,300),(200,262),(110,150)]
    sv=''
    for k in order:
        d,_,_n=P[k]
        if k==page:
            sv+=f'<path d="{d}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="{d}" fill="none" stroke="{"#000" if e else t["route"]}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'
        else:
            sv+=f'<path d="{d}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="{d}" fill="none" stroke="{"#555" if e else "#7C8CA6"}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" {"stroke-dasharray=\"2 5\"" if e else ""}/>'
    o+=f'<svg width="390" height="844" viewBox="0 0 390 844" style="position:absolute;left:0;top:0">{sv}</svg>'
    for k in order:
        x,y=anchors[k]; txt=f'{P[k][1]} · {P[k][2]}'
        o+=A(x-6,y-14,f'<div style="transform:translate(-50%,0)">{tag(t,txt,"dark" if k==page else ("outline" if e else "glass"))}</div>') if False else tag_at(t,x,y,txt) if k==page else pill_chip(t,x,y,txt)
    o+=A(S[0]-13,S[1]-13,f'<div style="width:26px;height:26px;border-radius:13px;background:{"#000" if e else "#1E8E3E"};border:3px solid #fff;box-sizing:border-box;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.4)">{ic(t,"flag",12,"#fff",fill=True)}</div>')
    ic_=('personsimplehike' if kind=='hike' else 'personsimplebike')
    if kind=='hike':
        cards=[route_card(t,ic_,'Lac Blanc loop','Hiking · 1.2 km away','12.4 km','640 m','3 h 40','Moderate',87,leg_html(t,[('Path',46),('Track',28),('Paved',12)])),
           route_card(t,ic_,'Belvédère short loop','Hiking · 1.2 km away','8.9 km','380 m','2 h 20','Easy',92,leg_html(t,[('Track',52),('Path',30),('Paved',18)])),
           route_card(t,ic_,'Crête and descent','Hiking · 1.2 km away','16.2 km','1 020 m','5 h 50','Hard',74,leg_html(t,[('Path',64),('Gravel',20),('Track',16)]))]
        lab_='Hiking routes'
    else:
        cards=[route_card(t,ic_,'Vercors gravel loop','Gravel bike · 1.2 km away','41 km','720 m','2 h 50','Moderate',81,leg_html(t,[('Gravel',48),('Track',30),('Paved',22)])),
           route_card(t,ic_,'Isère valley ride','Gravel bike · 1.2 km away','28 km','210 m','1 h 40','Easy',90,leg_html(t,[('Paved',58),('Gravel',30),('Track',12)])),
           route_card(t,ic_,'Chartreuse climb','Gravel bike · 1.2 km away','63 km','1 480 m','5 h 10','Hard',69,leg_html(t,[('Track',44),('Paved',34),('Gravel',22)]))]
        lab_='Cycling routes'
    po,sh=pager(t,cards,206,page,3,lab_)
    return t,o+route_chrome(t,sh)+po+screens12.homebar(t)
def pill_chip(t,x,y,txt):
    e=_e(t)
    return f'<div style="position:absolute;left:{x}px;top:{y}px;transform:translate(-50%,-50%)">{tag(t,txt,"outline" if e else "glass")}</div>'
