import { DataTexture, LinearFilter, LinearMipMapLinearFilter } from 'three';
import { scatter } from './ecology.mjs';

// Bake four silhouettes into one small texture at startup. Each channel stores
// coverage times brightness, so the mip chain preserves whole groups of leaves
// at a distance. None of these surfaces rotate with the camera.
export function sprigAtlas(size=512) {
  const rng=scatter(78803), data=new Uint8Array(size*size*4);
  const clamp=v=>Math.max(0,Math.min(size-1,v));
  function blade(channel,x,y,u,v,width,tone,stem=false) {
    const dx=u-x,dy=v-y,l2=dx*dx+dy*dy;
    if(l2<.000001)return;
    const length=Math.sqrt(l2);
    const left=clamp(Math.floor((Math.min(x,u)-width)*size));
    const right=clamp(Math.ceil((Math.max(x,u)+width)*size));
    const bottom=clamp(Math.floor((Math.min(y,v)-width)*size));
    const top=clamp(Math.ceil((Math.max(y,v)+width)*size));
    for(let j=bottom;j<=top;j++)for(let i=left;i<=right;i++){
      const xx=(i+.5)/size-x,yy=(j+.5)/size-y;
      const t=(xx*dx+yy*dy)/l2;
      if(t<0||t>1)continue;
      const f=stem ? 1-.57*t : Math.sqrt(4*t*(1-t))*(1.22-.67*t);
      const rib=(xx*dy-yy*dx)/(length*width);
      if(Math.abs(rib)>f)continue;
      const vein=Math.abs(rib);
      const light=stem?1:.72+.21*t+.19*rib+(vein<.094?.22:0)+
        .055*Math.sin(31*t-6*vein)*(1-vein);
      const ix=(j*size+i)*4+channel;
      data[ix]=Math.max(data[ix],Math.min(255,Math.round(255*tone*light)));
    }
  }
  // Leave holes between successive sprays. The silhouette of a fork
  // should survive reduction to just a few pixels from the flight path.
  for(const ch of [0,1,3]){
    const fern=ch===3,pine=ch===1;
    const pairs=fern?13:pine?8:6;
    let x=.5,y=.014;
    for(let j=0;j<pairs;j++){
      const t=(j+.5)/pairs;
      const u=.5+.039*Math.sin(4*t),v=.052+t*.837;
      blade(ch,x,y,u,v,.012-.007*t,.49+.22*t,true);
      for(const side of [-1,1]){
        const span=(.343+.049*rng())*(1-.77*t*t);
        const a=u+side*span,b=v+(.12+.09*rng())*(1-.43*t);
        const yy=v+(side>0?.018:0);
        if(fern){
          // Paired, sweeping pinnae alternate along a curved rachis.
          blade(ch,u,yy,a,b,.031*(1-.5*t),.56+.37*t);
          for(let k=1;k<9;k++){
            const f=k/9, s=k%2?1:-1;
            blade(ch,u+side*f*span,yy+f*(b-yy),
              u+side*(f+.13)*span,yy+f*(b-yy)+s*.045*(1-.42*f),.012,.77+.18*rng());
          }
          continue;
        }
        blade(ch,u,yy,a,b,.006,.42,true);
        const count=pine?24:11;
        for(let k=0;k<count;k++){
          const f=(k+.5)/count,s=k%2?1:-1;
          const ax=u+side*f*span,ay=yy+f*(b-yy);
          const angle=.39+s*(.51+.84*rng())*(1-.31*f);
          const len=(pine?.104:.093)*(.65+.58*rng())*(1-.26*t);
          const bx=ax+side*len*Math.cos(angle),by=ay+len*Math.sin(angle);
          if(by<.01||by>.99||bx<.01||bx>.99)continue;
          blade(ch,ax,ay,bx,by,len*(pine?.066:.24+.13*rng()),.51+.14*f+.15*t+.29*rng());
        }
      }
      x=u;y=v;
    }
    blade(ch,x,y,x-.034,.989,pine?.015:.026,.91);
  }
  for(let j=0;j<52;j++){
    const x=.18+.64*rng(),tip=.42+.57*rng();
    const bend=.15*(rng()-.35)+(x-.5)*.43,bright=.52+.42*rng();
    let a=x,b=0;
    for(let i=1;i<=5;i++){
      const t=i/5,u=x+t*t*bend,v=tip*t*(1.12-.13*t);
      blade(2,a,b,u,v,.002+.012*(1-t),bright*(.63+.39*t),true);
      a=u;b=v;
    }
    if(j%5===0 && b<.91)for(let i=0;i<5;i++){
      const side=i%2===0?1:-1;
      blade(2,a,b+i*.012,a+side*.024,b+i*.012+.045,.008,.92);
    }
  }
  const texture=new DataTexture(data,size,size);
  texture.generateMipmaps=true;
  texture.magFilter=LinearFilter;
  texture.minFilter=LinearMipMapLinearFilter;
  texture.name='Broadleaf, needle, grass and fern silhouettes';
  texture.userData.shared=true;
  texture.needsUpdate=true;
  return texture;
}
