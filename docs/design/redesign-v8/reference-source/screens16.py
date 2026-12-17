# the map legend widget: a docked reference panel
import tok
from ds import *
from screens import A
import screens12
from screens12 import TOP
LW=232; HEAD=48; ROW=30; SEC=30
def _e(t): return t['plat']=='eink'
def well(t,inner):
    p=t['plat']
    st='background:#fff;border:1.5px solid #000;border-radius:6px;' if p=='eink' else f"background:{'rgba(255,255,255,.7)' if t['mode']=='light' else 'rgba(255,255,255,.08)'};border-radius:6px;box-shadow:inset 0 0 0 .5px {t['hair']};"
    return f'<div style="width:44px;height:20px;flex:none;position:relative;overflow:hidden;{st}">{inner}</div>'
def ln(color,w=3,dash=None,y=10,op=1):
    d=f' stroke-dasharray="{dash}"' if dash else ''
    return f'<line x1="4" y1="{y}" x2="40" y2="{y}" stroke="{color}" stroke-width="{w}" stroke-linecap="round" opacity="{op}"{d}/>'
def svg(inner): return f'<svg width="44" height="20" viewBox="0 0 44 20" style="position:absolute;left:0;top:0">{inner}</svg>'
def sw_fill(color,hatch=None,e=False):
    if e: color='#fff'
    h=''
    if hatch=='dots': h=''.join(f'<circle cx="{x}" cy="{y}" r="1" fill="#000" opacity=".55"/>' for x in range(6,44,8) for y in (5,15))
    if hatch=='lines': h=''.join(f'<line x1="{x}" y1="22" x2="{x+12}" y2="-2" stroke="#000" stroke-width="1" opacity=".55"/>' for x in range(-4,48,7))
    if hatch=='trees': h=''.join(f'<circle cx="{x}" cy="{y}" r="2.2" fill="#000" opacity=".6"/>' for x in range(7,44,10) for y in (6,14))
    return svg(f'<rect width="44" height="20" fill="{color}"/>{h}')
def sw_poi(t,glyph,disc,col):
    return f'<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center"><div style="width:16px;height:16px;border-radius:8px;background:{disc};display:flex;align-items:center;justify-content:center">{ic(t,glyph,11,col,fill=True)}</div></div>'
def sw_plate(t,txt):
    e=_e(t)
    return f'<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center"><div style="padding:1px 6px;border-radius:3px;background:{"#fff" if e else "#C62828"};border:{"1.5px solid #000" if e else "1px solid #7f1818"};font:700 10px/12px {t["font"]};color:{"#000" if e else "#fff"}">{txt}</div></div>'
def items(t):
    e=_e(t); s=t['slope']['stroke']
    k='#000' if e else None
    road=svg(ln('#000' if e else '#8A8F96',8)+ln('#fff',5))
    return {
     'route':([('Under 10°',svg(ln('#000',1.5))),('10 – 20°',svg(ln('#000',3))),('20 – 30°',svg(ln('#000',5))),('30 – 40°',svg(ln('#000',5,'6 3'))),('Over 40°',svg(ln('#000',6,'2 3')))] if e else [('Under 10°',svg(ln(s[0],5))),('10 – 20°',svg(ln(s[1],5))),('20 – 30°',svg(ln(s[2],5))),('30 – 40°',svg(ln(s[3],5))),('Over 40°',svg(ln(s[4],5)))]),
     'paths':[('Road',road),('Track',svg(ln('#000' if e else '#8B5E34',3))),('Hiking path',svg(ln('#000' if e else '#D32F2F',2.5,'5 4'))),('Via ferrata',svg(ln('#000' if e else '#7B1FA2',2.5,'2 3')))],
     'areas':[('Forest',sw_fill('#BFDDB4','trees',e)),('Glacier',sw_fill('#DCEFFA','lines',e)),('Lake',sw_fill('#9CCBF0',None,e)),('Built-up',sw_fill('#D9D6D0','dots',e)),('Rock',sw_fill('#E6E0D6','dots',e))],
     'places':[('Summit',sw_poi(t,'triangle','#000' if e else '#7A5C3E','#fff')),('Mountain hut',sw_poi(t,'house','#000' if e else '#C62828','#fff')),('Spring',sw_poi(t,'drop','#000' if e else '#1976D2','#fff')),('Long distance route',sw_plate(t,'GR5'))],
    }
def section_label(t,txt,accent=False):
    p=t['plat']; e=_e(t)
    col='#000' if e else (t['tint'] if accent else t['ink2'])
    f=f'font:{700 if e else 600} {12 if e else 13}px/1 {t["font"]};color:{col};{"text-transform:uppercase;letter-spacing:.6px;" if e else ""}'
    return f'<div style="height:{SEC}px;display:flex;align-items:flex-end;padding:0 0 6px;{f}">{txt}</div>'
def row(t,label,sw):
    e=_e(t)
    return f'<div style="height:{ROW}px;display:flex;align-items:center;gap:10px">{well(t,sw)}<span style="font:{500 if t["plat"]=="and" else 400} 13px/1.1 {t["font"]};color:{"#000" if e else t["ink"]};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{label}</span></div>'
def body_rows(t,secs):
    it=items(t); out=''
    for key,title,accent in secs:
        out+=section_label(t,title,accent)+''.join(row(t,l,s) for l,s in it[key])
    return out
def panel_style(t):
    p=t['plat']
    if p=='ios': return lg(t,'thick',True)+'border-radius:26px;'
    if p=='and': return f"background:{t['c']};box-shadow:{t['shadow']};border-radius:24px;"
    return 'background:#fff;border:1.5px solid #000;border-radius:14px;'
def header(t):
    p=t['plat']; e=_e(t); col='#000' if e else t['tint']
    close=f'<div style="width:44px;height:44px;display:flex;align-items:center;justify-content:center;flex:none"><div style="width:32px;height:32px;border-radius:16px;display:flex;align-items:center;justify-content:center;{"border:1.5px solid #000;" if e else "background:"+t["fill2"]+";" if p!="and" else "background:"+t["c_high"]+";"}">{ic(t,"x",16,"#000" if e else t["ink"])}</div></div>'
    return (f'<div style="height:{HEAD}px;display:flex;align-items:center;padding:0 2px 0 14px;gap:8px;flex:none;{"border-bottom:1.5px solid #000;" if e else ""}">{ic(t,"listbullets",20,col)}'
            f'<span style="flex:1;font:{600 if p!="and" else 500} 16px/1 {t["font"]};color:{"#000" if e else t["ink"]}">Legend</span>{close}</div>')
def legend_panel(t,state='short',max_h=380):
    p=t['plat']; e=_e(t)
    fade='' if e else 'mask-image:linear-gradient(to bottom,transparent 0,#000 14px,#000 calc(100% - 14px),transparent 100%);-webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 14px,#000 calc(100% - 14px),transparent 100%);'
    if state=='empty':
        c='#000' if e else t['ink2']
        inner=(f'<div style="padding:18px 20px 22px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center">{ic(t,"listbullets",28,c)}'
               f'<div style="font:600 14px/1.25 {t["font"]};color:{"#000" if e else t["ink"]}">Nothing to explain here</div>'
               f'<div style="font:400 13px/1.3 {t["font"]};color:{c}">This map style draws no legend at this zoom.</div></div>')
        return f'<div style="width:{LW}px;overflow:hidden;{panel_style(t)}">{header(t)}{inner}</div>'
    if state=='short':
        rows=body_rows(t,[('paths','Paths',False),('places','Places',False)])
        bh=SEC*2+ROW*8+10
        return f'<div style="width:{LW}px;overflow:hidden;{panel_style(t)}">{header(t)}<div style="padding:0 14px 10px">{rows}</div></div>'
    rows=body_rows(t,[('route','On the route · Slope',True),('paths','Paths',False),('areas','Areas',False),('places','Places',False)])
    off=0 if state=='long' else 150
    avail=max_h-HEAD
    return (f'<div style="width:{LW}px;height:{max_h}px;overflow:hidden;display:flex;flex-direction:column;{panel_style(t)}">{header(t)}'
            f'<div style="flex:1;min-height:0;overflow:hidden;{fade if state=="scrolled" else fade.replace("transparent 0,#000 14px,","#000 0,#000 0,") if fade else ""}"><div style="padding:0 14px;margin-top:-{off}px">{rows}</div></div></div>')
def legend_screen(plat,mode,state='short'):
    t,o=screens12.map_screen2(plat,mode,'idle')
    bh=44 if t['plat']=='ios' else 48
    top=TOP+bh+12
    o+=A(390-8-LW,top,legend_panel(t,state))
    return t,o
