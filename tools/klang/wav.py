import sys, struct, glob, os, numpy as np
def wav(p):
    d=open(p,'rb').read(); i=12; f=None
    while i+8<=len(d):
        k,n=d[i:i+4],struct.unpack('<I',d[i+4:i+8])[0]
        if k==b'fmt ': f=struct.unpack('<HHIIHH',d[i+8:i+24])
        if k==b'data': r=d[i+8:i+8+n]; break
        i+=8+n+(n&1)
    c,sr,b=f[1],f[2],f[5]
    if b==24: a=np.frombuffer(r[:len(r)//(3*c)*3*c],np.uint8).reshape(-1,3); x=(a[:,0].astype(np.int32)<<8|a[:,1].astype(np.int32)<<16|a[:,2].astype(np.int32)<<24)/2**31
    elif b==16: x=np.frombuffer(r[:len(r)//(2*c)*2*c],'<i2')/32768
    else: x=np.frombuffer(r[:len(r)//(4*c)*4*c],'<f4')
    return x.reshape(-1,c).astype(np.float32),sr,b
def schuesse(x,sr):
    m=np.abs(x).max(1); h=int(sr*.002); e=m[:len(m)//h*h].reshape(-1,h).max(1); t=e.max()*0.35; o=[]; 
    for i in range(1,len(e)):
        if e[i]>t and e[max(0,i-10):i].max()<e[i]*0.45 and (not o or i-o[-1]>25): o.append(i)
    return [i*0.002 for i in o]
if __name__ == "__main__":
    for p in sorted(glob.glob(sys.argv[1]+'/*/*.wav')):
        x,sr,b=wav(p); s=schuesse(x,sr); print(os.path.relpath(p,sys.argv[1]),sr,b,x.shape[1],'dauer %.1f'%(len(x)/sr),'max %.2f'%np.abs(x).max(),'n',len(s),[round(v,2) for v in s[:14]])
