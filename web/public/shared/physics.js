/* Circulos con reposo individual: una pieza asentada no se mueve por nuevos impactos. */
(() => {
  'use strict';
  function createPile({center,floor,halfWidth,gravity=850,maxBodies=Infinity}) {
    const bodies=[];
    let pairChecks=0,version=0,cachedVersion=-1,cachedCell=0,staticGrid=new Map();
    const key=(x,y)=>`${x},${y}`;
    function add(body){
      if(bodies.length>=maxBodies)return null;
      const item={vx:0,vy:0,angle:0,spin:0,r:19,sleeping:false,quiet:0,...body};
      if(![item.x,item.y,item.r,item.vx,item.vy].every(Number.isFinite)||item.r<=0)return null;
      bodies.push(item);version++;return item;
    }
    function remove(body){const i=bodies.indexOf(body);if(i<0)return false;bodies.splice(i,1);version++;return true}
    function constrain(b){
      if(b.sleeping)return;
      const span=Math.max(b.r,halfWidth(b.y)),left=center-span+b.r,right=center+span-b.r;
      if(b.x<left){b.x=left;b.vx=Math.abs(b.vx)*.22;b.spin*=.7}
      if(b.x>right){b.x=right;b.vx=-Math.abs(b.vx)*.22;b.spin*=.7}
      if(b.y>=floor-b.r){b.y=floor-b.r;b.vy=-Math.abs(b.vy)*.12;b.vx*=.8;b.spin*=.7;b.supported=true}
    }
    function bucket(grid,b,index,cell){const k=key(Math.floor(b.x/cell),Math.floor(b.y/cell));if(!grid.has(k))grid.set(k,[]);grid.get(k).push(index)}
    function step(dt){
      dt=Math.max(0,Math.min(Number.isFinite(dt)?dt:0,1/30));pairChecks=0;
      if(!dt)return;
      const active=[];
      bodies.forEach((b,i)=>{if(!b.sleeping){b.previousX=b.x;b.previousY=b.y;b.supported=false;active.push(i)}});
      if(!active.length)return;
      const cell=Math.max(1,...bodies.map(b=>b.r*2));
      if(cachedVersion!==version||cachedCell!==cell){
        staticGrid=new Map();bodies.forEach((b,i)=>{if(b.sleeping)bucket(staticGrid,b,i,cell)});cachedVersion=version;cachedCell=cell;
      }
      for(let sub=0;sub<2;sub++){
        const h=dt/2;
        for(const i of active){const b=bodies[i];b.vy+=gravity*h;b.vx*=.995;b.x+=b.vx*h;b.y+=b.vy*h;b.angle+=b.spin*h;constrain(b)}
        for(let pass=0;pass<5;pass++){
          const movingGrid=new Map();for(const i of active)bucket(movingGrid,bodies[i],i,cell);
          for(const i of active){
            const a=bodies[i],gx=Math.floor(a.x/cell),gy=Math.floor(a.y/cell);
            for(let ox=-1;ox<=1;ox++)for(let oy=-1;oy<=1;oy++){
              const k=key(gx+ox,gy+oy);
              for(const j of [...(staticGrid.get(k)||[]),...(movingGrid.get(k)||[])]){
                const b=bodies[j];if(j===i||(!b.sleeping&&j<i))continue;
                pairChecks++;
                let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);const min=a.r+b.r;
                if(d>=min+.05)continue;
                if(d<.001){dx=.001;dy=0;d=.001}
                const nx=dx/d,ny=dy/d;
                if(ny>.3)a.supported=true;if(ny<-.3&&!b.sleeping)b.supported=true;
                const weightB=b.sleeping?0:1,weight=1+weightB,overlap=Math.max(0,min-d);
                a.x-=nx*overlap/weight;a.y-=ny*overlap/weight;
                if(weightB){b.x+=nx*overlap/weight;b.y+=ny*overlap/weight}
                const speed=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
                if(speed<0){const impulse=-speed*1.12/weight;a.vx-=impulse*nx;a.vy-=impulse*ny;
                  if(weightB){b.vx+=impulse*nx;b.vy+=impulse*ny;b.spin*=.8}
                  a.vx*=.9;a.spin*=.8;
                }
              }
            }
          }
          for(const i of active)constrain(bodies[i]);
        }
      }
      for(const i of active){
        const b=bodies[i],movement=Math.hypot(b.x-b.previousX,b.y-b.previousY);
        b.quiet=b.supported&&movement<.2&&Math.hypot(b.vx,b.vy)<25?b.quiet+dt:0;
        if(b.quiet>=.3){b.sleeping=true;b.vx=b.vy=b.spin=0;version++}
      }
    }
    function shake(random=Math.random){for(const b of bodies){b.sleeping=false;b.quiet=0;b.vx+=(random()-.5)*240;b.vy-=90+random()*80;b.spin+=(random()-.5)*2}version++}
    return {
      bodies,
      add,
      remove,
      step,
      shake,
      clear() {
        bodies.length = 0;
        version++;
      },
      maxBodies,
      get pairChecks() {
        return pairChecks;
      },
      get revision() {
        return version;
      },
      get active() {
        let count = 0;
        for (const body of bodies) if (!body.sleeping) count++;
        return count;
      },
    };
  }
  window.OverlayPhysics=Object.freeze({createPile});
})();
