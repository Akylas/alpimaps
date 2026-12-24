import tok
from ds import *
from screens import A
import screens12
from screens12 import TOP, _ink

W_MENU=292
TOGGLES=[('circlehalf','Dark',False),('wifislash','Offline',False),('listbullets','Legend',True),('speedometer','Speed',True)]
def TOOLS(p): return [('compass','Compass'),('mountains','Altimeter'),('moonstars','Astronomy'),('camera','Screenshot')]+([('broadcast','Satellites')] if p=='and' else [])
ROWS=[('stack','Map style',None),('polygon','Admin regions','sw'),('downloadsimple','Import data',None),('database','Start tile server',None)]
def _ink2(t): return '#000' if t['plat']=='eink' else t['ink2']
def toggle_tile(t,icon,label,on,w=62,h=60):
    p=t['plat']
    if p=='eink': bg='#000' if on else '#fff'; col='#fff' if on else '#000'; bd='border:1.5px solid #000;'; r=10
    elif p=='ios': bg=t['tintbg'] if on else t['fill']; col=t['tint'] if on else t['ink']; bd=''; r=16
    else: bg=t['tint'] if on else t['c_high']; col=t['ontint'] if on else t['ink']; bd=''; r=16 if on else 22
    return f'<div style="width:{w}px;height:{h}px;box-sizing:border-box;border-radius:{r}px;background:{bg};{bd}color:{col};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;flex:none;font:{700 if on else 500} 11px/1 {t["font"]}">{ic(t,icon,22,col,fill=on and p!="eink")}<span>{label}</span></div>'
def tool_tile(t,icon,label,w=62,h=64):
    p=t['plat']
    if p=='eink': bg='#fff'; bd='border:1.5px solid #000;'; r=10
    elif p=='ios': bg=t['fill']; bd=''; r=16
    else: bg=t['c_low']; bd=''; r=20
    col=_ink(t)
    return f'<div style="width:{w}px;height:{h}px;box-sizing:border-box;border-radius:{r}px;background:{bg};{bd}display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;flex:none;color:{col};font:500 11px/1 {t["font"]}">{ic(t,icon,22,_ink2(t) if p=="ios" else col)}<span>{label}</span></div>'
def sw(t,on):
    p=t['plat']
    if p=='ios': return f'<div style="width:51px;height:31px;border-radius:16px;background:{"#34C759" if on else t["fill2"]};position:relative;flex:none"><div style="position:absolute;top:2px;left:{22 if on else 2}px;width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 2px 4px rgba(0,0,0,.25)"></div></div>'
    if p=='and': return f'<div style="width:46px;height:28px;border-radius:14px;box-sizing:border-box;background:{t["tint"] if on else t["c_hh"]};border:{0 if on else 2}px solid {t["ink3"]};position:relative;flex:none"><div style="position:absolute;top:{4 if on else 2}px;left:{20 if on else 3}px;width:{20 if on else 16}px;height:{20 if on else 16}px;margin-top:{0 if on else 4}px;border-radius:50%;background:{t["ontint"] if on else t["ink3"]}"></div></div>'
    return f'<div style="width:40px;height:22px;border:1.5px solid #000;border-radius:11px;position:relative;flex:none;background:{"#000" if on else "#fff"}"><div style="position:absolute;top:3px;left:{21 if on else 3}px;width:14px;height:14px;border-radius:50%;background:{"#fff" if on else "#000"}"></div></div>'
def row(t,icon,label,trail,last):
    p=t['plat']; h=44 if p=='ios' else 48; col=_ink(t)
    bd='' if last else (f'border-bottom:.5px solid {t["hair"]};' if p=='ios' else (f'' if p=='and' else 'border-bottom:1.5px solid #000;'))
    pad='0 16px' if p!='and' else '0 16px'
    tr=sw(t,True) if trail=='sw' else ''
    return f'<div style="height:{h}px;box-sizing:border-box;display:flex;align-items:center;gap:14px;padding:{pad};{bd}color:{col};font:{400 if p=="ios" else 500} {17 if p=="ios" else 15}px/1 {t["font"]}">{ic(t,icon,22,_ink2(t) if p!="eink" else "#000")}<span style="flex:1">{label}</span>{tr}</div>'
def footer(t,w):
    p=t['plat']; bw=(w-8)//2
    def b(icon,label):
        if p=='eink': st='border:1.5px solid #000;background:#fff;border-radius:10px;color:#000;'
        elif p=='ios': st=lg(t,'thin',False)+'border-radius:22px;color:%s;'%t['ink']
        else: st=f"background:{t['tintbg']};border-radius:22px;color:{t['ontintbg']};"
        return f'<div style="width:{bw}px;height:44px;box-sizing:border-box;{st}display:flex;align-items:center;justify-content:center;gap:8px;font:600 15px/1 {t["font"]}">{ic(t,icon,20,"#000" if p=="eink" else (t["ontintbg"] if p=="and" else t["ink"]))}{label}</div>'
    return f'<div style="display:flex;gap:8px">{b("gear","Settings")}{b("handtap","Gestures")}</div>'
def label(t,text):
    return f'<div style="font:700 11px/1 {t["font"]};letter-spacing:.6px;text-transform:uppercase;color:{_ink2(t) if t["plat"]!="eink" else "#000"};margin:2px 4px 8px">{text}</div>'
def menu_body(t,w=W_MENU):
    p=t['plat']; inner=w-24
    tg=''.join(toggle_tile(t,i,l,on,w=(inner-24)//4) for i,l,on in TOGGLES)
    tools=TOOLS(p); cols=4; tw=(inner-3*8)//4
    trows=''
    for i in range(0,len(tools),cols):
        trows+='<div style="display:flex;gap:8px">'+''.join(tool_tile(t,ic_,lb,w=tw) for ic_,lb in tools[i:i+cols])+'</div>'
    rows=''.join(row(t,i,l,tr_,k==len(ROWS)-1) for k,(i,l,tr_) in enumerate(ROWS))
    if p=='eink': rb=f'border:1.5px solid #000;border-radius:10px;'
    elif p=='ios': rb=f'background:{t["fill"]};border-radius:18px;'
    else: rb=f'background:{t["c_low"]};border-radius:20px;'
    return (f'<div style="width:{w}px;box-sizing:border-box;padding:12px;display:flex;flex-direction:column;gap:14px">'
        f'<div>{label(t,"Quick switches")}<div style="display:flex;gap:8px">{tg}</div></div>'
        f'<div>{label(t,"Tools")}<div style="display:flex;flex-direction:column;gap:8px">{trows}</div></div>'
        f'<div style="{rb}overflow:hidden">{rows}</div>'
        f'{footer(t,inner)}</div>')
def main_menu_screen(plat,mode):
    t,o=screens12.map_screen2(plat,mode,'idle')
    p=t['plat']; bh=44 if p=='ios' else 48
    # the button that opened the menu is lit
    o+=A(390-8-bh,TOP,iconbtn(t,'dotsthreevertical','glass' if p!='and' else 'mapround',bh,isz=22,active=True))
    body=menu_body(t)
    if p=='ios': st=lg(t,'thick',True)+'border-radius:28px;'
    elif p=='and': st=f"background:{t['c']};box-shadow:{t['shadow']};border-radius:28px;"
    else: st='background:#fff;border:1.5px solid #000;border-radius:14px;'
    o+=f'<div style="position:absolute;right:8px;top:{TOP+bh+8}px;{st}">{body}</div>'
    return t,o
