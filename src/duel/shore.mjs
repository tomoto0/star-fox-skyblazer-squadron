import { skin } from './stone.mjs';
import { DataTexture,LinearFilter,LinearMipmapLinearFilter } from 'three';
import { landforms } from './relief.mjs';

// One small, stationary atlas per arena. R is overhead cover, G marks
// where a rock meets the fluid, B is the silhouette cast towards the
// leeward side. Mip filtering gives soft shadows without a second camera.
export function coastMask(map,sun){
  const size=512,scale=size/(map.radius*2.4),origin=size/2;
  const data=new Uint8Array(size*size*4);
  const sx=-sun[0]*.86,sz=-sun[2]*.86;
  const pixel=x=>Math.min(size-1,Math.max(0,Math.floor(x)));
  const code=(x,z)=>(x+z*size)*4;
  function ellipse(x,z,w,d,channel){
    const cx=origin+x*scale,cz=origin+z*scale,rx=w*scale,rz=d*scale;
    for(let j=pixel(cz-rz);j<=pixel(cz+rz);j++){
      const span=rx*Math.sqrt(Math.max(0,1-((j+.5-cz)/rz)**2));
      const last=pixel(cx+span);
      for(let i=pixel(cx-span);i<=last;i++)data[code(i,j)+channel]=255;
    }
  }
  const shapes=landforms(map).slice();
  for(const r of map.rocks){
    if(r.seed!==undefined){shapes.push(skin(r));continue;}
    ellipse(r.x,r.z,r.w,r.d,0);
    if(Math.abs(r.y)<r.h){
      const f=Math.sqrt(1-(r.y/r.h)**2);
      ellipse(r.x,r.z,r.w*f,r.d*f,1);
    }
    for(let i=0;i<8;i++){
      const f=i/8,k=Math.sqrt(1-f*f),h=r.y+f*r.h;
      if(h>=0)ellipse(r.x+sx*h,r.z+sz*h,k*r.w,k*r.d,2);
    }
  }
  for(const {vertices,index} of shapes){
    let left=size,right=-1,bottom=size,top=-1;
    for(const project of [false,true]){
      const points=vertices.map(({p})=>{
        const dy=project?Math.max(0,p.y):0;
        return {x:origin+(p.x+sx*dy)*scale,z:origin+(p.z+sz*dy)*scale,h:p.y};
      });
      for(let k=0;k<index.length;k+=3){
        const a=points[index[k]],b=points[index[k+1]],c=points[index[k+2]];
        if(project&&Math.max(a.h,b.h,c.h)<0)continue;
        const dx=b.x-a.x,dz=b.z-a.z,wx=c.x-a.x,wz=c.z-a.z;
        const area=dx*wz-dz*wx;
        if(Math.abs(area)<1e-6)continue;
        const x0=pixel(Math.min(a.x,b.x,c.x)),x1=pixel(Math.max(a.x,b.x,c.x));
        const z0=pixel(Math.min(a.z,b.z,c.z)),z1=pixel(Math.max(a.z,b.z,c.z));
        if(!project){
          left=Math.min(left,x0);right=Math.max(right,x1);
          bottom=Math.min(bottom,z0);top=Math.max(top,z1);
        }
        for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
          const u=i+.5-a.x,v=j+.5-a.z;
          const m=(u*wz-v*wx)/area,n=(v*dx-u*dz)/area;
          if(m<0||n<0||m+n>1)continue;
          const p=code(i,j),y=a.h+(b.h-a.h)*m+(c.h-a.h)*n;
          if(project)data[p+2]=255;
          else if(y>=0){
            data[p]=255;
            // Odd crossing count means solid at sea level. A vertical
            // ray through open water under an arch crosses its roof twice.
            data[p+3]^=255;
          }
        }
      }
    }
    for(let j=bottom;j<=top;j++)for(let i=code(left,j);i<=code(right,j);i+=4){
      data[i+1]|=data[i+3];
      data[i+3]=0;
    }
  }
  const tex=new DataTexture(data,size,size);
  tex.generateMipmaps=true;
  tex.magFilter=LinearFilter;tex.minFilter=LinearMipmapLinearFilter;
  tex.needsUpdate=true;
  return tex;
}
