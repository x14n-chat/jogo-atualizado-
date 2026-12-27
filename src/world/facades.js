import * as THREE from 'three';

// Fachadas originais, feitas com geometria procedural. Nada é baixado da internet.
const styles = [
  { wall:0xd1b698, trim:0x755e49, roof:0x805441, gable:true },
  { wall:0x8faeb1, trim:0x3c626a, roof:0x47545c, gable:false },
  { wall:0xc88f79, trim:0x955d50, roof:0x68434a, gable:true },
  { wall:0xd7d2bb, trim:0x85816b, roof:0x536268, gable:false }
];

// Posições simétricas, sem janelas sobrepostas à porta central.
export function facadeWindows(width, height, hasDoor = false) {
  const columns = Math.max(1, Math.floor((width - 1) / 1.85));
  const spacing = (width - 1) / columns;
  const result = [];
  for(let y=1.45; y<height-.65; y+=1.8) {
    for(let i=0; i<columns; i++) {
      const u = (i-(columns-1)/2)*spacing;
      if(hasDoor && y < 2.25 && Math.abs(u) < 1.1) continue;
      result.push({u,y});
    }
  }
  return result;
}

export function createFacadeBuilder(scene) {
  const boxGeometry = new THREE.BoxGeometry(1,1,1);
  const matrix = new THREE.Matrix4();
  const dummy = new THREE.Object3D();
  const batches = new Map();
  function material(color, roughness = .85, metalness = 0) {
    return new THREE.MeshStandardMaterial({color,roughness,metalness});
  }
  const masonry = styles.map(s=>material(s.wall));
  const trims = styles.map(s=>material(s.trim));
  const roofs = styles.map(s=>material(s.roof));
  const panes = [material(0x52808f,.32,.15),material(0x48616d,.35,.12),material(0x6a8994,.38,.1)];
  const wood = material(0x6e4d3c);
  const stone = material(0xc4c1b3);
  const metal = material(0xbda887,.48,.4);
  function box(mat,x,y,z,w,h,d,yaw=0,cast=false) {
    let batch = batches.get(mat);
    if(!batch){batch={instances:[],cast:false};batches.set(mat,batch);}
    dummy.position.set(x,y,z);dummy.rotation.set(0,yaw,0);dummy.scale.set(w,h,d);dummy.updateMatrix();
    batch.instances.push(dummy.matrix.clone());batch.cast ||= cast;
  }
  function gable(x,z,w,d,h,mat) {
    const span=w+.24, rise=Math.min(1.3,w*.17);
    const shape=new THREE.Shape();
    shape.moveTo(-span/2,0);shape.lineTo(0,rise);shape.lineTo(span/2,0);shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:d+.24,bevelEnabled:false});
    geo.translate(0,0,-(d+.24)/2);
    const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,h+.08,z);
    mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
  }
  function add(x,z,w,d,h,index) {
    const i=index%styles.length,s=styles[i],trim=trims[i];
    box(masonry[i],x,h/2,z,w,h,d,0,true);
    box(stone,x,.15,z,w+.1,.3,d+.1);
    box(trim,x,h-.1,z,w+.15,.2,d+.15);
    if(s.gable) gable(x,z,w,d,h,roofs[i]);
    else box(roofs[i],x,h+.12,z,w+.28,.25,d+.28,0,true);

    const faces=[
      {yaw:0,width:w,offset:d/2,door:true},
      {yaw:Math.PI,width:w,offset:d/2,door:false},
      {yaw:Math.PI/2,width:d,offset:w/2,door:false},
      {yaw:-Math.PI/2,width:d,offset:w/2,door:false}
    ];
    for(const face of faces) {
      const {yaw,width,offset,door}=face;
      const nx=Math.sin(yaw),nz=Math.cos(yaw);
      const tx=Math.cos(yaw),tz=-Math.sin(yaw);
      function faceBox(mat,u,y,depth,ww,hh,dd) {
        box(mat,x+nx*(offset+depth)+tx*u,y,z+nz*(offset+depth)+tz*u,ww,hh,dd,yaw);
      }
      for(const [j,{u,y}] of facadeWindows(width,h,door).entries()) {
        faceBox(trim,u,y,.045,1.04,1.05,.1);
        faceBox(panes[(index+j)%panes.length],u,y,.11,.85,.85,.035);
        faceBox(trim,u,y,.14,.045,.87,.035);
        faceBox(trim,u,y+.1,.14,.87,.045,.035);
        faceBox(stone,u,y-.57,.10,1.12,.1,.21);
      }
      if(door) {
        faceBox(trim,0,1.12,.045,1.32,2.24,.1);
        faceBox(wood,0,1.11,.10,1.13,2.1,.05);
        faceBox(panes[0],0,1.74,.14,.82,.58,.035);
        faceBox(metal,.35,1.08,.155,.11,.035,.04);
        faceBox(stone,0,.09,.12,1.4,.18,.22);
      }
      // Faixa de acabamento alinhada à separação visual dos pavimentos.
      for(let y=2.35;y<h-.45;y+=1.8) faceBox(trim,0,y,.035,width+.04,.09,.07);
    }
  }
  function finish() {
    for(const [mat,batch] of batches) {
      const mesh=new THREE.InstancedMesh(boxGeometry,mat,batch.instances.length);
      batch.instances.forEach((m,i)=>{matrix.copy(m);mesh.setMatrixAt(i,matrix);});
      mesh.instanceMatrix.needsUpdate=true;
      mesh.computeBoundingSphere();
      mesh.castShadow=batch.cast;mesh.receiveShadow=true;
      scene.add(mesh);
    }
  }
  return {add,finish};
}
