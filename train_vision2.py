"""Aiden Vision 2: original conditional neural scene generation.
All training and evaluation images are synthetic scenes drawn by this file.
No outside image dataset or pretrained weights. Run with NumPy and Pillow.
"""
import hashlib, json, time
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parent
W=H=256
SUBJECTS=["tree","forest","mountains","sunset","lake","desert","ocean","city"]
TIMES=["day","dusk","night"]
WEATHER=["clear","cloudy"]
SEED=42420
RANK=32
DIMS=[11,96,96,RANK]
STEPS=1600
X,Y=np.meshgrid(np.linspace(0,1,W,dtype=np.float32),np.linspace(0,1,H,dtype=np.float32))
PALETTES=[
  [(.31,.58,.78),(.88,.91,.83),(.45,.65,.71),(.26,.49,.47),(.10,.32,.30),(.98,.94,.72)],
  [(.23,.23,.44),(.98,.56,.34),(.51,.39,.48),(.27,.32,.42),(.12,.23,.29),(1,.86,.52)],
  [(.045,.08,.20),(.24,.34,.49),(.19,.28,.40),(.11,.21,.31),(.065,.15,.23),(.89,.92,.86)]]

def teacher(subject,t,weather,z):
    a,b,c,d,e,f=z
    sky,low,far,mid,near,sun=np.array(PALETTES[t],np.float32)
    if weather:
        gray=np.array([.48,.52,.57])*(1 if t==0 else .65 if t==1 else .35)
        sky=sky*.55+gray*.45; low=low*.76+gray*.24
    gradient=np.clip(Y,0,1)[:,:,None]**.86
    im=sky*(1-gradient)+low*gradient
    def blend(mask,col):
        nonlocal im
        alpha=np.clip(mask,0,1).astype(np.float32)[:,:,None]
        im=im*(1-alpha)+np.asarray(col,dtype=np.float32)*alpha
    def below(line,col):blend((Y-line)*H+.5,col)
    def circle(cx,cy,rx,ry,col):
        blend((1-np.sqrt(((X-cx)/rx)**2+((Y-cy)/ry)**2))*min(rx,ry)*H+.5,col)
    sx=.74+.045*a;sy=(.20 if t!=1 else .40)+.035*b
    if subject in ("sunset","ocean"):sy=.43+.022*b if t==1 else .22+.035*b
    r=.073+.008*c
    if weather==0:
        circle(sx,sy,r,r,sun)
        if t==2:circle(sx+.034,sy-.021,r*.8,r*.8,sky*.83+low*.17)
    else:
        # Soft clouds made of elongated overlapping forms.
        cloud=low*.82+sky*.18
        for k in range(4):
            cx=.10+k*.27+.023*a; cy=.105+(k%2)*.095+.025*b+.015*np.sin(k*3+c)
            for j in range(4):
                circle(cx+(j-1.5)*.041,cy+.012*np.sin(j*3+k),.064+.011*np.cos(k+j),.022+.007*np.sin(k+j),cloud*(.91+.025*j))
    if t==2 and not weather:
        for k in range(23):
            cx=(k*.137+.08)%1;cy=.045+(k*.217)% .35
            circle(cx,cy,.0035,.0035,sun*.78)
    def hills(base,amp,col,phase=0):
        line=base+.014*b+amp*np.sin(X*6+phase+a*.4)+.009*np.sin(X*17+phase*2)
        below(line,col);return line
    def peaks(col,base=.73,snow=True):
        for k,(cx,pk) in enumerate(zip([.13,.40,.69,.96],[.39,.21,.34,.26])):
            cx+=.026*a;pk+=.035*b+.012*c*np.sin(k)
            left=cx-(.23+.022*d);right=cx+.24+.018*e
            slope=np.where(X<cx,(cx-X)/(cx-left),(X-cx)/(right-cx))
            edge=pk+(base-pk)*slope+.014*np.sin(X*53+k)+.006*np.sin(X*97+k)
            mask=(Y-edge)*H+.5
            face=np.where((X<cx)[:,:,None],np.array(col)*.74,np.array(col)*1.02)
            blend(np.clip(mask,0,1)*np.clip((base-Y)*H+.5,0,1),face)
            if snow:
                snowline=pk+.125+.013*np.sin(X*48+k)
                cap=np.clip(mask,0,1)*np.clip((snowline-Y)*H+.5,0,1)
                blend(cap,np.array([.85,.89,.91])*(1 if t==0 else .73 if t==1 else .48))
    def tree(cx,base,size,pine=False):
        trunk=np.array([.25,.18,.13])*(1 if t==0 else .8 if t==1 else .57)
        blend(np.minimum((size*.026-np.abs(X-cx+.014*size*(Y-base)))*W,(Y-(base-size*.66))*H+.5)*np.clip((base-Y)*H+.5,0,1),trunk)
        if pine:
            for k in range(5):
                top=base-size*(.99-k*.144);bot=top+size*.35
                half=size*(.105+.026*k)
                edge=(Y-top)/(bot-top)*half-np.abs(X-cx)
                blend(np.clip(np.minimum((Y-top)*H,edge*W)+.5,0,1)*np.clip((bot-Y)*H+.5,0,1),near*(.84+.105*k))
        else:
            for k,(dx,dy,rr) in enumerate([(-.16,-.63,.15),(.16,-.65,.15),(0,-.81,.18),(.0,-.59,.20),(-.11,-.76,.13),(.12,-.76,.13),(-.04,-.87,.11),(.12,-.87,.09),(-.22,-.72,.09),(.22,-.70,.09)]):
                col=near*(.76+(.14*(k%4)))+mid*(.18+.06*(k%3))
                circle(cx+dx*size,base+dy*size,rr*size,rr*size*.91,col)
            for k in range(18):
                dx=.19*np.sin(k*2.399);dy=-.73+.13*np.cos(k*2.399)
                circle(cx+dx*size,base+dy*size,.021*size,.016*size,mid*(.65+.15*np.sin(k)))
    def water(horizon,base):
        watercol=base*(1-Y[:,:,None]*.24)+sky*(Y[:,:,None]*.15)
        below(horizon,watercol)
        if not weather:
            glimmer=np.exp(-((X-sx)/(.048+.11*np.maximum(Y-horizon,0)))**2)*np.clip((Y-horizon)*3,0,1)
        else:glimmer=np.zeros_like(X)
        for k in range(22):
            cy=horizon+.013+k*(1-horizon)/23; cx=.5+.23*np.sin(k*2.19+a*.2)
            length=.055+.008*k+.02*np.sin(k*1.77+d); thickness=.0024+.00012*k
            mask=np.clip((thickness-np.abs(Y-cy-.0015*np.sin(X*30+k)))*H+.5,0,1)*np.clip((length-np.abs(X-cx))*W+.5,0,1)
            blend(mask,low*(.67+.12*np.sin(k)))
        blend(glimmer*(.14+.20*(np.sin(Y*180+X*9)>0)),sun)
    if subject=="mountains":
        peaks(far);hills(.70,.027,mid,1);hills(.84,.026,near,3)
    elif subject=="lake":
        peaks(far,.64);hills(.58,.019,mid,2);water(.66,far*.78);hills(.94,.026,near,3)
        tree(.09+.025*a,.98,.39+.03*b,True)
    elif subject=="ocean":
        water(.56,np.array([.24,.54,.63])*(1 if t==0 else .54 if t==1 else .32))
        shore=.90+.025*np.sin(X*5+a)
        blend((Y-shore+.018)*H,low*.76);below(shore,np.array([.68,.51,.33])*(1 if t==0 else .72 if t==1 else .38))
    elif subject=="desert":
        warm=np.array([.72,.41,.19])*(1 if t==0 else .72 if t==1 else .34)
        hills(.61,.065,warm*.80,1);hills(.72,.07,warm*1.11,3);hills(.87,.055,warm*.73,5)
        cx=.26+.034*a;base=.95;size=.37+.028*b
        cactus=np.array([.19,.32,.23])*(1 if t==0 else .65 if t==1 else .43)
        blend(np.minimum((.023-np.abs(X-cx))*W,np.minimum((Y-(base-size))*H,(base-Y)*H)),cactus)
        for sgn in (-1,1):
            xx=cx+sgn*.071; yy=base-size*(.57 if sgn<0 else .68)
            blend(np.clip((.018-np.abs(X-xx))*W+.5,0,1)*np.clip((Y-(yy-.09))*H,0,1)*np.clip((yy+.03-Y)*H,0,1),cactus)
            blend(np.clip((.016-np.abs(Y-yy))*H+.5,0,1)*np.clip((.075-np.abs(X-(cx+xx)/2))*W,0,1),cactus)
    elif subject=="city":
        hills(.66,.026,far,2);base=.83
        for k in range(12):
            cx=.035+k*.085+.006*a;half=.027+.006*np.cos(k*2.8)
            top=.47-.22*(.5+.5*np.sin(k*2.37))+.025*b+.011*f*np.cos(k)
            mask=np.clip((half-np.abs(X-cx))*W+.5,0,1)*np.clip((Y-top)*H+.5,0,1)*np.clip((base-Y)*H,0,1)
            col=(mid*.52+near*.48)*(.78+.11*(k%4))
            blend(mask,col)
            wincol=sun*.85 if t!=0 else low*.65
            # Windows align to the building's own local coordinates.
            xx=(X-cx+half)/(.014); yy=(Y-top)/.029
            pattern=(np.mod(xx,1)<.49)&(np.mod(yy,1)<.38)&(Y>top+.024)&(Y<base-.05)
            blend(mask*pattern*(.75 if t!=0 else .45),wincol)
        water(.84,far*.61)
    else:
        hills(.60,.035,far,0);hills(.71,.04,mid,2);hills(.85,.032,near,4)
        if subject=="tree":tree(.43+.045*a,.96,.69+.036*b)
        if subject=="forest":
            for k in range(8):tree(.02+k*.14+.009*a,.83,.38+.026*np.sin(k*2+c),True)
            for k in range(5):tree(.02+k*.245+.018*d,.99,.59+.04*np.cos(k*3+e)+.023*b,True)
    # Fine low-amplitude texture baked into the training images, not postprocessing.
    grain=.004*(np.sin(X*390+Y*317)+np.sin(X*231-Y*347))
    return np.clip(im+grain[:,:,None],0,1).astype(np.float32)

def dataset(subject,n,rng):
    x=[];y=[]
    for t in range(3):
        for w in range(2):
            for _ in range(n):
                z=rng.uniform(-1,1,6).astype(np.float32)
                v=np.zeros(11,np.float32);v[t]=1;v[3+w]=1;v[5:]=z
                x.append(v);y.append(teacher(subject,t,w,z).reshape(-1))
    return np.stack(x),np.stack(y)

def train(subject,index):
    rng=np.random.default_rng(SEED+index*137)
    x,y=dataset(subject,48,rng); xv,yv=dataset(subject,8,rng)
    mean=y.mean(0);y-=mean
    # Approximate PCA via randomized range finding, then small eigensystem.
    omega=rng.normal(size=(y.shape[1],RANK+8)).astype(np.float32)
    q,_=np.linalg.qr(y@omega); q,_=np.linalg.qr(y@(y.T@q))
    small=q.T@y
    vals,vecs=np.linalg.eigh(small@small.T); ids=np.argsort(vals)[::-1][:RANK]
    basis=(vecs[:,ids].T@small)/np.sqrt(np.maximum(vals[ids,None],1e-9))
    latent=y@basis.T;scale=np.maximum(latent.std(0),.015);target=latent/scale
    params=[]
    for i,o in zip(DIMS,DIMS[1:]):params.extend([(rng.normal(size=(i,o))*np.sqrt(2/i)).astype(np.float32),np.zeros(o,np.float32)])
    m=[np.zeros_like(p) for p in params];v=[np.zeros_like(p) for p in params]
    for step in range(1,STEPS+1):
        idx=rng.integers(0,len(x),64);acts=[x[idx]]
        for j in range(3):
            h=acts[-1]@params[2*j]+params[2*j+1];acts.append(np.maximum(h,0) if j<2 else h)
        g=2*(acts[-1]-target[idx])/acts[-1].size;grads=[]
        for j in range(2,-1,-1):
            grads[0:0]=[acts[j].T@g,g.sum(0)]
            if j:g=(g@params[2*j].T)*(acts[j]>0)
        lr=.0025 if step<1000 else .0009
        for k,(p,g) in enumerate(zip(params,grads)):
            m[k]=.9*m[k]+.1*g;v[k]=.999*v[k]+.001*g*g
            p-=lr*m[k]/(1-.9**step)/(np.sqrt(v[k]/(1-.999**step))+1e-8)
    arrays=[*params,mean,(basis*scale[:,None]).astype(np.float32)]
    parts=[];scales=[];dec=[]
    # int8 per tensor, native full-resolution learned RGB basis.
    for arr in arrays:
        s=max(float(np.max(np.abs(arr)))/127,1e-10);q=np.clip(np.round(arr/s),-127,127).astype(np.int8)
        parts.append(q.tobytes());scales.append(s);dec.append(q.astype(np.float32)*s)
    raw=b"".join(parts);name=f"vision2-{subject}-v1.i8";(ROOT/name).write_bytes(raw)
    h=xv
    for j in range(3):
        h=h@dec[2*j]+dec[2*j+1];h=np.maximum(h,0) if j<2 else h
    pred=np.clip(h@dec[-1]+dec[-2],0,1)
    rmse=float(np.sqrt(np.mean((pred-yv)**2)));baseline=float(np.sqrt(np.mean((mean-yv)**2)))
    record={"id":f"aiden-vision2-{subject}-v1","subject":subject,"weight_file":name,"dims":DIMS,"bytes":len(raw),"sha256":hashlib.sha256(raw).hexdigest(),"scales":scales,"training":{"samples":len(x),"held_out_samples":len(xv),"steps":STEPS,"held_out_rgb_rmse":round(rmse,5),"mean_image_baseline_rmse":round(baseline,5)}}
    print(subject,"RMSE",round(rmse,5),"baseline",round(baseline,5),"bytes",len(raw),flush=True)
    return record,pred[[0,16,40]]

def main():
    start=time.time();models=[]
    sheet=Image.new("RGB",(4*208,6*232+28),"#101b25");draw=ImageDraw.Draw(sheet)
    draw.text((10,8),"Aiden Vision 2 | held-out quantized neural outputs",fill="white")
    for i,s in enumerate(SUBJECTS):
        record,samples=train(s,i);models.append(record)
        for j,(sample,timeweather) in enumerate(zip(samples,["day / clear","dusk / clear","night / cloudy"])):
            tile=Image.fromarray(np.round(sample.reshape(H,W,3)*255).astype(np.uint8)).resize((200,200),Image.Resampling.LANCZOS)
            left=i%4*208;top=28+(i//4*3+j)*232
            sheet.paste(tile,(left,top));draw.text((left+3,top+203),s+" / "+timeweather,fill="white")
    sheet.save(ROOT/"vision2-samples.png")
    manifest={"schema":2,"id":"aiden-vision2-v1","width":W,"height":H,"description":"Eight original conditional neural generators trained on synthetic scenes","encoding":"int8-per-tensor-scale","subjects":SUBJECTS,"times":TIMES,"weather":WEATHER,"models":models,"training":{"samples":sum(r["training"]["samples"] for r in models),"held_out_samples":sum(r["training"]["held_out_samples"] for r in models),"seed":SEED,"steps_per_model":STEPS,"held_out_rgb_rmse":round(float(np.sqrt(np.mean([r["training"]["held_out_rgb_rmse"]**2 for r in models]))),5),"source":"Original synthetic scenes; no downloaded training data"}}
    (ROOT/"vision2-v1.json").write_text(json.dumps(manifest,indent=2)+"\n")
    print(manifest["training"],"seconds",round(time.time()-start,1),flush=True)
if __name__=="__main__": main()
