from PIL import Image, ImageDraw, ImageFont
F="/home/claude/PatrolAssist-AI/mobile/node_modules/@expo-google-fonts/"
HEAD=F+"barlow-condensed/600SemiBold/BarlowCondensed_600SemiBold.ttf"; BODY=F+"barlow/400Regular/Barlow_400Regular.ttf"
BG=(10,16,25); INK=(238,242,247); MUTED=(138,152,172); AMBER=(245,165,36); LINE=(40,54,72)
CAP=[("The statute, in seconds","Official text for your state, on your phone. Works with no signal."),
     ("Your whole shift, one tap away","Law lookup, reports, diagrams and training in one place."),
     ("Ask in plain words","Answers point to the official text, with the citation."),
     ("Facts in, narrative out","Built only from what you recorded, in your agency's wording."),
     ("Sketch the scene","Crash and scene diagrams, freehand with Apple Pencil, straight into your report.")]
TARGETS={"iPhone-6.9in":(1290,2796,"phone"),"iPhone-6.5in":(1242,2688,"phone"),"iPad-13in":(2064,2752,"tablet"),
         "Android-phone":(1080,2160,"phone"),"Android-tablet-10in":(1600,2560,"tablet")}
def wrap(d,text,font,maxw):
    words=text.split(); lines=[]; cur=""
    for w in words:
        t=(cur+" "+w).strip()
        if d.textlength(t,font=font)<=maxw: cur=t
        else: lines.append(cur); cur=w
    lines.append(cur); return lines
for name,(W,H,src) in TARGETS.items():
    for i,(h,s) in enumerate(CAP,1):
        c=Image.new("RGB",(W,H),BG)
        # The light-bar glow: red from the top left, blue from the top right, fading into the night.
        import numpy as np
        yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
        def bloom(cx,cy,rx,ry,col,a):
            f=np.clip(1-np.sqrt(((xx-cx)/rx)**2+((yy-cy)/ry)**2),0,1)**1.6*a
            return f[...,None]*np.array(col,np.float32)
        base=np.array(c,np.float32)
        base=base+bloom(0,0,W*0.9,H*0.32,(239,68,68),0.32)+bloom(W,0,W*0.9,H*0.34,(59,130,246),0.42)
        c=Image.fromarray(np.clip(base,0,255).astype("uint8")); d=ImageDraw.Draw(c)
        m=int(W*0.075); hs=int(W*(0.085 if src=="phone" else 0.058)); ss=int(hs*0.42)
        hf=ImageFont.truetype(HEAD,hs); sf=ImageFont.truetype(BODY,ss)
        y=int(H*0.055)
        d.rounded_rectangle((m,y,m+int(hs*0.9),y+int(hs*0.09)),radius=3,fill=AMBER); y+=int(hs*0.4)
        for ln in wrap(d,h,hf,W-2*m): d.text((m,y),ln,font=hf,fill=INK); y+=int(hs*1.02)
        y+=int(ss*0.4)
        for ln in wrap(d,s,sf,W-2*m): d.text((m,y),ln,font=sf,fill=MUTED); y+=int(ss*1.35)
        y+=int(hs*0.55)
        shot=Image.open(f"/tmp/store/raw/{src}-{i}.png").convert("RGB")
        sw=W-2*m if src=="phone" else W-2*int(W*0.06); sx=(W-sw)//2
        sh=int(shot.height*sw/shot.width); shot=shot.resize((sw,sh),Image.LANCZOS)
        r=int(sw*0.06 if src=="phone" else sw*0.03)
        mask=Image.new("L",(sw,sh),0); ImageDraw.Draw(mask).rounded_rectangle((0,0,sw-1,sh-1),radius=r,fill=255)
        c.paste(shot,(sx,y),mask)
        d.rounded_rectangle((sx-1,y-1,sx+sw,y+sh),radius=r,outline=LINE,width=max(2,W//640))
        c.save(f"/tmp/store/out/PatrolAssist-{name}-{i}.png")
print("ok")
