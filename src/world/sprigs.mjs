import { DataTexture, LinearFilter, LinearMipMapLinearFilter } from 'three';
import { scatter } from './ecology.mjs';

// Bake three silhouettes into one small texture at startup. Each channel stores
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
      const light=stem?1:.77+.13*t+.11*rib+(Math.abs(rib)<.075?.24:0);
      data[(j*size+i)*4+channel]=Math.min(255,Math.round(255*tone*light));
    }
  }
  for(let species=0;species<2;species++){
    const pine=species===1;
    for(let i=0;i<12;i++){
      const s=i%2?1:-1, t=(i+.4)/12;
      const end=.52+.33*t;
      const x=.5+s*(.32-.26*t*t)*(.69+.39*rng());
      const y=end-.29*(1-t)*rng();
      const px=.5+s*.022,py=.58*t;
      blade(species,.5,0,px,py,.009,.34,true);
      blade(species,px,py,x,y,.006,.41,true);
      const n=pine?53:26;
      for(let j=0;j<n;j++){
        const q=j/n;
        const a=q*(x-px)+px,b=q*(y-py)+py;
        const sign=j%2?1:-1;
        const angle=Math.atan2(y-py,x-px)+sign*(.47+rng()*.94)*(1-.39*q);
        const l=(pine?.15:.123)*(.44+.75*rng());
        const u=a+l*Math.cos(angle),v=b+l*Math.sin(angle);
        if(u<.012||v>.989||u>.988)continue;
        blade(species,a,b,u,v,l*(pine?.064:.21+.17*rng()),.45+.24*q+.37*rng());
      }
    }
  }
  for(let j=0;j<76;j++){
    const x=.18+.64*rng(),tip=.42+.57*rng();
    const bend=.15*(rng()-.35)+(x-.5)*.43,bright=.52+.42*rng();
    let a=x,b=0;
    for(let i=1;i<=5;i++){
      const t=i/5,u=x+t*t*bend,v=tip*t*(1.12-.13*t);
      blade(2,a,b,u,v,.002+.012*(1-t),bright*(.63+.39*t),true);
      a=u;b=v;
    }
  }
  const texture=new DataTexture(data,size,size);
  texture.generateMipmaps=true;
  texture.magFilter=LinearFilter;
  texture.minFilter=LinearMipMapLinearFilter;
  texture.name='Broadleaf, needle and grass silhouettes';
  texture.userData.shared=true;
  texture.needsUpdate=true;
  return texture;
}
