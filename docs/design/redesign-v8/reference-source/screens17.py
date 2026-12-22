# route drawing on the map: today vs proposal, at four zooms (synthetic base map, my own)
import math
CW,CH=236,150
BLUE='#287bda'
def lin(z,*pts):
    xs=[p[0] for p in pts]
    if z<=xs[0]: return pts[0][1]
    for (a,va),(b,vb) in zip(pts,pts[1:]):
        if z<=b: return va+(vb-va)*(z-a)/(b-a)
    return pts[-1][1]
def centre():
    out=[]
    for i in range(61):
        x=-6+i*(CW+12)/60; u=i/60
        y=CH*0.60-34*math.sin(u*math.pi*1.25)+10*math.sin(u*9)-8*u
        out.append((x,y))
    return out
def pth(pts): return 'M'+' L'.join('%.1f,%.1f'%p for p in pts)
def base(z,e=False):
    P0=centre(); off=lin(z,(8,0),(12,.6),(16,4),(18,9)); P=[]
    for i,(x,y) in enumerate(P0):
        j=min(i+1,len(P0)-1); dx,dy=P0[j][0]-P0[i-1 if i else 0][0],P0[j][1]-P0[i-1 if i else 0][1]; n=math.hypot(dx,dy) or 1
        w=off*math.sin(i/60*7+1); P.append((x-dy/n*w,y+dx/n*w))
    a,b,c=P[:24],P[23:42],P[41:]
    bg='#fff' if e else '#EEEBE2'
    s=f'<rect width="{CW}" height="{CH}" fill="{bg}"/>'
    if not e:
        s+='<path d="M-10,-10 L120,-10 Q95,40 120,70 L-10,80 Z" fill="#D5E6C4" opacity=".8"/><path d="M150,160 Q170,110 250,100 L250,160 Z" fill="#D5E6C4" opacity=".8"/>'
    for k in range(7):
        s+=f'<path d="M-10,{20+k*24} Q80,{4+k*24} 150,{22+k*22} T250,{14+k*26}" fill="none" stroke="{"#000" if e else "#C9B79A"}" stroke-width=".6" opacity="{.5 if e else .7}"/>'
    rw=lin(z,(8,1.2),(12,2.4),(16,6),(18,10)); tw=lin(z,(12,.8),(16,2),(18,3.4)); pw=lin(z,(14,.6),(16,1.3),(18,2.2))
    # a crossing road, so there is more than one road to tell apart
    x_=[(70,-8),(84,60),(120,CH+8)]
    s+=f'<path d="M70,-8 Q92,70 130,{CH+8}" fill="none" stroke="{"#000" if e else "#A39E92"}" stroke-width="{rw+1.4}" stroke-linecap="round"/><path d="M70,-8 Q92,70 130,{CH+8}" fill="none" stroke="{"#fff" if e else "#fff"}" stroke-width="{rw}" stroke-linecap="round"/>'
    s+=f'<path d="{pth(a)}" fill="none" stroke="{"#000" if e else "#A39E92"}" stroke-width="{rw+1.4}" stroke-linecap="round"/><path d="{pth(a)}" fill="none" stroke="#fff" stroke-width="{rw}" stroke-linecap="round"/>'
    if z>=12: s+=f'<path d="{pth(b)}" fill="none" stroke="{"#000" if e else "#8B5E34"}" stroke-width="{tw}" stroke-dasharray="{tw*3:.1f} {tw*1.6:.1f}"/>'
    else: s+=f'<path d="{pth(b)}" fill="none" stroke="{"#000" if e else "#A39E92"}" stroke-width="{rw}"/>'
    if z>=14: s+=f'<path d="{pth(c)}" fill="none" stroke="{"#000" if e else "#D32F2F"}" stroke-width="{pw}" stroke-dasharray="{pw*2.2:.1f} {pw*2:.1f}"/>'
    return s
def chevrons(z,color='#fff',stroke=BLUE):
    if z<10: return ''
    P=centre(); out=''
    for i in range(6,60,9):
        (x0,y0),(x1,y1)=P[i],P[i+1]; ang=math.degrees(math.atan2(y1-y0,x1-x0)); k=lin(z,(10,.55),(18,1))
        out+=f'<g transform="translate({x0:.1f},{y0:.1f}) rotate({ang:.0f}) scale({k:.2f})"><path d="M-5,-4.5 L4,0 L-5,4.5 Z" fill="{color}" stroke="{stroke}" stroke-width="1" stroke-linejoin="round"/></g>'
    return out
def line(w,col,op=1,extra=''): return f'<path d="{pth(centre())}" fill="none" stroke="{col}" stroke-width="{w:.2f}" stroke-opacity="{op:.2f}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'
_n=[0]
def ring(w,hole,col,op=1):
    # a stroke of width w with a hole of width `hole` cut out: only the outline is painted
    _n[0]+=1; i=f'm{_n[0]}'; d=pth(centre())
    return (f'<mask id="{i}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="{CW+40}" height="{CH+40}"><rect x="-20" y="-20" width="{CW+40}" height="{CH+40}" fill="#fff"/>'
            f'<path d="{d}" fill="none" stroke="#000" stroke-width="{hole:.2f}" stroke-linecap="round" stroke-linejoin="round"/></mask>'
            f'<path d="{d}" mask="url(#{i})" fill="none" stroke="{col}" stroke-opacity="{op}" stroke-width="{w:.2f}" stroke-linecap="round" stroke-linejoin="round"/>')
def tube(z,e,edge):
    col='#000' if e else BLUE
    inner=lin(z,(8,4),(14,5),(16,7),(18,10)); op=lin(z,(8,1),(13,1),(16,.5),(18,.35))
    if e:  # no transparency: solid when far, an open ribbon when close
        if z<13: return line(inner+3,'#fff')+line(inner,'#000')
        return ring(inner+6,inner+3,'#fff')+ring(inner+3,inner,'#000')+chevrons(z,'#fff','#000')
    if edge: return ring(inner+2*2.4+2*1.2,inner+2*2.4,'#fff',.95)+ring(inner+2*1.2,inner,col)+line(inner,col,op)+chevrons(z,'#fff',col)
    return ring(inner+2*1.5,inner,'#fff',.95)+line(inner,col,op)+chevrons(z,'#fff',col)
def route(kind,z,e=False):
    if kind=='tubeA': return tube(z,e,False)
    if kind=='tubeB': return tube(z,e,True)
    if kind=='tube_unsel':
        col='#000' if e else BLUE; inner=lin(z,(8,3),(14,3.5),(16,4.5),(18,6)); op=lin(z,(8,1),(14,1),(17,.75),(18,.7))
        return ring(inner+2*1.5,inner,'#fff',.95)+line(inner,col,op)
    col='#000' if e else BLUE
    if kind=='today_unsel':
        core=lin(z,(16,2),(18,4)); return line(core*2,'#fff')+line(core,col)
    if kind=='new_unsel':
        core=lin(z,(8,3),(14,3.5),(16,4),(18,5)); return line(core+3,'#fff',.92)+line(core,col)
    if kind=='today_sel':
        core=lin(z,(16,2),(18,4))+2; op=lin(z,(13,1),(18,.9))
        return line(core+3,'#fff')+line(core,col,op)+chevrons(z,'#fff',col)
    if kind=='new_sel':
        band=lin(z,(8,9),(14,12),(16,16),(18,24)); core=lin(z,(8,3.5),(16,3.5),(18,3)); cop=lin(z,(16,1),(18,.75))
        if e:  # no transparency on e-ink: an open ribbon, two thin edges
            return line(band,'#000')+line(band-3,'#fff')+line(core,'#000',1,'stroke-dasharray="1 0"')+chevrons(z,'#fff','#000')
        cas=lin(z,(14,1.2),(16,.5),(17,0))
        return line(band,col,.26)+(line(core+2*cas,'#fff',.9) if cas>0.05 else '')+line(core,col,cop)+chevrons(z,'#fff',col)
def cell(kind,z,e=False):
    return f'<svg width="{CW}" height="{CH}" viewBox="0 0 {CW} {CH}" style="display:block;border-radius:10px;border:1px solid rgba(0,0,0,.18)"><clipPath id="c{kind}{z}{int(e)}"><rect width="{CW}" height="{CH}"/></clipPath><g clip-path="url(#c{kind}{z}{int(e)})">{base(z,e)}{route(kind,z,e)}</g></svg>'
F='Inter,sans-serif'
def lab(s,sz=12,w=600,col='#14181B',mt=0): return f'<div style="font:{w} {sz}px/1.3 {F};color:{col};margin-top:{mt}px">{s}</div>'
def grid(rows,zs=(8,12,16,18),e=False):
    head='<div></div>'+''.join(f'<div style="font:700 11px/1 {F};letter-spacing:.7px;color:#5B6370">ZOOM {z}</div>' for z in zs)
    body=''
    for name,sub,kind in rows:
        body+=f'<div style="padding-top:2px;width:150px">{lab(name,13,700)}{lab(sub,11,400,"#5B6370",3)}</div>'+''.join(f'<div>{cell(kind,z,e)}</div>' for z in zs)
    return f'<div style="display:grid;grid-template-columns:150px repeat({len(zs)},{CW}px);gap:12px 16px;align-items:start">{head}{body}</div>'
def board():
    h=lambda s: f'<div style="font:700 13px/1 {F};letter-spacing:.7px;text-transform:uppercase;color:#14181B;margin:34px 0 14px">{s}</div>'
    tbl=lambda rows: '<table style="border-collapse:collapse;font:400 12px/1.35 Inter,sans-serif;color:#14181B;margin-top:6px">'+''.join(('<tr>'+''.join(f'<td style="padding:5px 18px 5px 0;border-bottom:1px solid rgba(0,0,0,.12);{"font-weight:700;" if i==0 else ""}vertical-align:top">{c}</td>' for c in r)+'</tr>') for i,r in enumerate(rows))+'</table>'
    spec=tbl([('pt, at zoom','8','12','16','18'),
      ('Selected today: core, opaque (0.9 at 18)','4','4','4','6'),
      ('Selected A/B: inside width','4','5','7','10'),('Selected A/B: inside opacity','1','1','0.5','0.35'),
      ('Selected A: white outline (outside the inside)','1.5','1.5','1.5','1.5'),('Selected B: white outline, then a route-colour edge line','1.2 + 1.2','1.2 + 1.2','1.2 + 1.2','1.2 + 1.2'),
      ('Unselected today: core, casing','2, 4','2, 4','2, 4','4, 8'),('Unselected solid: core, casing','3, 6','3.4, 6.4','4, 7','5, 8'),
      ('Unselected see-through: inside width, opacity','3, 1','3.5, 1','4.5, 0.9','6, 0.7')])
    return (f'<div style="padding:40px 48px 56px;font-family:{F};color:#14181B;width:1340px">'
      f'<div style="font:700 26px/1.2 {F}">Map · how routes are drawn</div>'
      f'<div style="font:400 14px/1.5 {F};color:#3B424C;max-width:900px;margin-top:8px">Saved routes and tracks, in the inner map style (<code>items</code> and <code>items::selected</code> in <code>voyager.xml</code>). Today an unselected route is a 2 pt line on a 4 pt white casing up to zoom 16, and a selected one is an opaque 4 to 6 pt line, so it hides the road or track under it. The new idea is an outline with a see-through inside: the white outline stays opaque so the route is always found, and the inside is solid when zoomed out (nothing useful is under it) and gets more transparent as you zoom in, so the middle, where the road is, shows. The base map in these tiles is a stand-in I drew: a road, then a track, then a path along the route, plus a crossing road. A recorded route drifts a few metres off the road, about 10 pt at zoom 18. Widths in the table are mine, to tune on device.</div>'
      +h('Selected route')+grid([('Today','Opaque 4 to 6 pt, white edge, hides what is under','today_sel'),('A · Outline, see-through inside','White outline opaque; the inside gets more transparent as you zoom in','tubeA'),('B · Same, with an inner edge line','A thin route-colour line inside the white outline, so it holds on white roads','tubeB'),('First idea (dropped?)','Thin core in a wide band','new_sel')])
      +h('Unselected route')+grid([('Today','2 pt line, 4 pt white casing','today_unsel'),('Bolder, solid','Core 3 to 6 pt, casing +3','new_unsel'),('Bolder, see-through when close','Solid until zoom 14, then the inside lets the map show','tube_unsel')])
      +h('E-ink: no transparency, so the see-through inside becomes an open ribbon')+grid([('Unselected','Black core, white casing','new_unsel'),('Selected','White and black outline, clear inside','tubeA')],e=True)
      +h('Numbers')+spec+'</div>')
